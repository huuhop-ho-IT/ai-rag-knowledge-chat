import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';
import 'dotenv/config';

/**
 * Applies every .sql file in db/migrations in lexical order.
 * Used for local dev when Postgres isn't started via docker-entrypoint-initdb.d
 * (that hook only runs on a *fresh* volume, so re-running docker-compose up
 * won't re-apply new migrations against an existing volume).
 */
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const migrationsDir = join(__dirname, '../../../db/migrations');
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    console.log(`Applying migration: ${file}`);
    await pool.query(sql);
  }

  console.log(`Done. Applied ${files.length} migration file(s).`);
  await pool.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
