import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';

const SEED_FILE = path.resolve(__dirname, '../seed.sql');

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Missing DATABASE_URL in database/.env');
  }

  const sql = await fs.readFile(SEED_FILE, 'utf8');
  const client = new Client({
    connectionString,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  await client.connect();
  console.log('[seed] Connected to PostgreSQL.');

  try {
    await client.query(sql);
    console.log('[seed] Seed data applied successfully.');

    const summary = await client.query<{
      users_count: string;
      restaurants_count: string;
      categories_count: string;
      products_count: string;
      orders_count: string;
    }>(`
      SELECT
        (SELECT COUNT(*) FROM users)       AS users_count,
        (SELECT COUNT(*) FROM restaurants) AS restaurants_count,
        (SELECT COUNT(*) FROM categories)  AS categories_count,
        (SELECT COUNT(*) FROM products)    AS products_count,
        (SELECT COUNT(*) FROM orders)      AS orders_count
    `);
    console.table(summary.rows);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[seed] Error:', err);
  process.exit(1);
});
