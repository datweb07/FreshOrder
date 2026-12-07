import { Pool } from 'pg';
import { getEnv } from '../config/env';

let poolInstance: Pool | null = null;

export function createPool(connectionString?: string): Pool {
  const env = getEnv();
  const uri = connectionString ?? env.DATABASE_URL;
  const useSsl =
    env.DATABASE_SSL === 'true' ||
    (env.DATABASE_SSL === 'auto' &&
      (uri.includes('supabase.com') || uri.includes('sslmode=require')));

  return new Pool({
    connectionString: uri,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: env.DATABASE_POOL_MAX,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 30_000,
  });
}

export function getPool(): Pool {
  if (!poolInstance) {
    poolInstance = createPool();
  }
  return poolInstance;
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
