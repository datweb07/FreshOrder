import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';

const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations');

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Missing DATABASE_URL in database/.env');
  }

  const client = new Client({
    connectionString,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  await client.connect();
  console.log('[migrate] Connected to PostgreSQL.');

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version     VARCHAR(255) PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRes = await client.query<{ version: string }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC',
    );
    const applied = new Set(appliedRes.rows.map((row) => row.version));

    const entries = await fs.readdir(MIGRATIONS_DIR);
    const sqlFiles = entries.filter((name) => /^\d+_.+\.sql$/.test(name)).sort();

    if (sqlFiles.length === 0) {
      console.log('[migrate] No migration files found.');
      return;
    }

    let executedCount = 0;
    for (const file of sqlFiles) {
      if (applied.has(file)) {
        console.log(`[migrate] SKIP  ${file} (already applied)`);
        continue;
      }

      const fullPath = path.join(MIGRATIONS_DIR, file);
      const sql = await fs.readFile(fullPath, 'utf8');

      console.log(`[migrate] APPLY ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        executedCount += 1;
        console.log(`[migrate] DONE  ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[migrate] FAIL  ${file} — rolled back.`);
        throw err;
      }
    }

    console.log(`[migrate] Completed. Newly applied migrations: ${executedCount}.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[migrate] Error:', err);
  process.exit(1);
});
