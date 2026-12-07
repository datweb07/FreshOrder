import type { Pool, PoolClient } from 'pg';
import { getPool } from './pool';

export type AppRole = 'restaurant' | 'supplier_admin';
export type SystemRole = 'system_auth' | 'system_webhook';

export interface TxUserContext {
  id: string;
  role: AppRole;
}

/**
 * Executes a callback inside an explicit PostgreSQL transaction.
 * Required for Supavisor Transaction Pooler compatibility with set_config(..., true).
 */
export async function withTx<T>(
  fn: (client: PoolClient) => Promise<T>,
  customPool?: Pool,
): Promise<T> {
  const pool = customPool ?? getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors if connection already closed
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes a callback inside a transaction with RLS session context set
 * (transaction-local via is_local = true so it never leaks across pooled connections).
 */
export async function withUserTx<T>(
  user: TxUserContext | null,
  fn: (client: PoolClient) => Promise<T>,
  customPool?: Pool,
): Promise<T> {
  return withTx(async (client) => {
    await client.query("SELECT set_config('app.user_id', $1, true), set_config('app.role', $2, true)", [
      user?.id ?? '',
      user?.role ?? '',
    ]);
    return fn(client);
  }, customPool);
}

/**
 * Executes a trusted server-side transaction for unauthenticated auth flows
 * (login/register/refresh) or external webhooks (SePay) with strictly scoped RLS role.
 */
export async function withSystemTx<T>(
  systemRole: SystemRole,
  fn: (client: PoolClient) => Promise<T>,
  customPool?: Pool,
): Promise<T> {
  return withTx(async (client) => {
    await client.query("SELECT set_config('app.user_id', '', true), set_config('app.role', $1, true)", [
      systemRole,
    ]);
    return fn(client);
  }, customPool);
}
