/**
 * Database layer.
 *
 * Two backends, one SQL dialect (PostgreSQL):
 *   - DATABASE_URL set   -> real Postgres (Neon / Supabase / Railway / local PG) through `pg`.
 *                           This is the path used on Vercel.
 *   - DATABASE_URL unset -> embedded Postgres compiled to WebAssembly (PGlite) stored in
 *                           ./.data/pglite, so the project runs on a laptop with one command
 *                           and no database server to install.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let backend = null;

async function init() {
  if (backend) return backend;

  if (process.env.DATABASE_URL) {
    const pgMod = await import('pg');
    const Pool = pgMod.default?.Pool ?? pgMod.Pool;
    const url = process.env.DATABASE_URL;
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new Pool({
      connectionString: url,
      ssl: local || process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
      max: Number(process.env.PG_POOL_MAX || 5),
    });
    backend = {
      kind: 'postgres',
      pool,
      query: async (sql, params = []) => (await pool.query(sql, params)).rows,
      exec: async (sql) => { await pool.query(sql); },
      close: async () => { await pool.end(); },
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dataDir = process.env.PGLITE_DIR || path.join(process.cwd(), '.data', 'pglite');
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    const db = await PGlite.create({ dataDir });
    backend = {
      kind: 'pglite',
      db,
      query: async (sql, params = []) => (await db.query(sql, params)).rows,
      exec: async (sql) => { await db.exec(sql); },
      close: async () => { await db.close(); },
    };
  }
  return backend;
}

export async function q(sql, params = []) {
  const b = await init();
  return b.query(sql, params);
}

export async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0] ?? null;
}

export async function scalar(sql, params = [], column = null) {
  const row = await one(sql, params);
  if (!row) return null;
  if (column) return row[column];
  return Object.values(row)[0];
}

export async function exec(sql) {
  const b = await init();
  return b.exec(sql);
}

export async function dbKind() {
  return (await init()).kind;
}

export async function closeDb() {
  if (backend) { await backend.close(); backend = null; }
}

/** Create the tables if this is a fresh database. Safe to call on every boot. */
export async function ensureSchema() {
  const existing = await scalar(`SELECT to_regclass('public.users') AS t`);
  if (existing) return false;
  await exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  return true;
}

/**
 * Run `fn` inside a transaction. `fn` receives a runner with the same
 * (sql, params) -> rows signature as `q`.
 */
export async function withTx(fn) {
  const b = await init();
  if (b.kind === 'pglite') {
    await b.exec('BEGIN');
    try {
      const result = await fn({ q: async (sql, params = []) => (await b.db.query(sql, params)).rows });
      await b.exec('COMMIT');
      return result;
    } catch (err) {
      await b.exec('ROLLBACK');
      throw err;
    }
  }
  const client = await b.pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn({ q: async (sql, params = []) => (await client.query(sql, params)).rows });
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
