/** Local entry point: prepare the database, then listen. */
import { ensureSchema, dbKind } from './src/db.js';
import { seedIfEmpty } from './src/seed.js';
import { runDataFixes } from './src/maintenance.js';
import { createApp } from './src/app.js';

const PORT = Number(process.env.PORT || 3000);

async function main() {
  const created = await ensureSchema();
  if (created) console.log('[db] tables created');
  if (process.env.SEED !== 'off') {
    const result = await seedIfEmpty();
    if (result.seeded) console.log('[db] demo data seeded');
  }
  const fix = await runDataFixes();
  if (fix.applied) console.log('[db] one-time data fix applied', JSON.stringify(fix));

  const kind = await dbKind();

  const app = createApp();
  app.listen(PORT, () => {
    console.log('');
    console.log('  Horizon Travel - نظام إدارة الفنادق والرحلات السياحية');
    console.log(`  http://localhost:${PORT}`);
    console.log(`  database: ${kind === 'postgres' ? 'PostgreSQL (DATABASE_URL)' : 'embedded Postgres (PGlite) in ./.data/pglite'}`);
    console.log('');
    console.log('  Admin:    admin@horizon-travel.com / Admin@12345');
    console.log('  Customer: sara@example.com / Customer@123');
    console.log('');
  });
}

main().catch((err) => {
  console.error('[boot] failed:', err);
  process.exit(1);
});
