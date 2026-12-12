/**
 * Vercel serverless entry point.
 * Every /api/* request lands here (see vercel.json). The first request on a
 * cold start also creates the tables and demo data if the database is empty.
 */
import { ensureSchema } from '../src/db.js';
import { seedIfEmpty } from '../src/seed.js';
import { createApp } from '../src/app.js';

const app = createApp();

let ready = null;
function boot() {
  if (!ready) {
    ready = (async () => {
      await ensureSchema();
      if (process.env.SEED !== 'off') await seedIfEmpty();
    })().catch((err) => {
      console.error('[boot] failed', err);
      ready = null;
      throw err;
    });
  }
  return ready;
}

export default async function handler(req, res) {
  await boot();
  return app(req, res);
}
