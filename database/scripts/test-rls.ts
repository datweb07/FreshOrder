import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';

const RLS_TEST_FILE = path.resolve(__dirname, '../tests/rls_test.sql');

async function main() {
  const connectionString = process.env.DATABASE_APP_URL;
  if (!connectionString) {
    throw new Error(
      'Missing DATABASE_APP_URL in database/.env (must connect using non-BYPASSRLS role app_backend)',
    );
  }

  const sql = await fs.readFile(RLS_TEST_FILE, 'utf8');
  const client = new Client({
    connectionString,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  client.on('notice', (msg) => {
    if (msg.message) {
      console.log(`[RLS] ${msg.message}`);
    }
  });

  await client.connect();
  console.log('[test:rls] Connected via DATABASE_APP_URL.');

  try {
    await client.query(sql);
    console.log('[test:rls] ALL RLS assertions passed!');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[test:rls] RLS verification FAILED:', err);
  process.exit(1);
});
