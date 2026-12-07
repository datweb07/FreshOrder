import type { PoolClient } from 'pg';
import type { AppRole } from '../../db/tx';

export interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string;
  role: AppRole;
  is_active: boolean;
  refresh_token_hash: string | null;
  created_at: string;
}

export interface SafeUser {
  id: string;
  username: string;
  email: string;
  full_name: string;
  phone: string;
  role: AppRole;
  is_active: boolean;
  created_at: string;
}

export interface RestaurantProfile {
  id: string;
  user_id: string;
  name: string;
  address: string;
  tax_code: string | null;
  contact_name: string;
  credit_limit: number;
  debt_term_days: number;
}

export function toSafeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

function mapRestaurantRow(row: Record<string, unknown>): RestaurantProfile {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    address: String(row.address),
    tax_code: row.tax_code ? String(row.tax_code) : null,
    contact_name: String(row.contact_name),
    credit_limit: Number(row.credit_limit),
    debt_term_days: Number(row.debt_term_days),
  };
}

export async function findUserByIdentifier(
  client: PoolClient,
  identifier: string,
): Promise<UserRow | null> {
  const res = await client.query<UserRow>(
    `SELECT id, username, email, password_hash, full_name, phone, role, is_active, refresh_token_hash, created_at
     FROM users
     WHERE lower(username) = lower($1) OR lower(email) = lower($1)
     LIMIT 1`,
    [identifier],
  );
  return res.rows[0] ?? null;
}

export async function findUserById(client: PoolClient, userId: string): Promise<UserRow | null> {
  const res = await client.query<UserRow>(
    `SELECT id, username, email, password_hash, full_name, phone, role, is_active, refresh_token_hash, created_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId],
  );
  return res.rows[0] ?? null;
}

export async function findRestaurantByUserId(
  client: PoolClient,
  userId: string,
): Promise<RestaurantProfile | null> {
  const res = await client.query(
    `SELECT id, user_id, name, address, tax_code, contact_name, credit_limit, debt_term_days
     FROM restaurants
     WHERE user_id = $1
     LIMIT 1`,
    [userId],
  );
  const row = res.rows[0];
  return row ? mapRestaurantRow(row) : null;
}

export async function createRestaurantAccount(
  client: PoolClient,
  params: {
    username: string;
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string;
    restaurantName: string;
    address: string;
    taxCode: string | null;
    contactName: string;
  },
): Promise<{ user: UserRow; restaurant: RestaurantProfile }> {
  const userRes = await client.query<UserRow>(
    `INSERT INTO users (username, email, password_hash, full_name, phone, role, is_active)
     VALUES ($1, $2, $3, $4, $5, 'restaurant', TRUE)
     RETURNING id, username, email, password_hash, full_name, phone, role, is_active, refresh_token_hash, created_at`,
    [params.username, params.email, params.passwordHash, params.fullName, params.phone],
  );

  const user = userRes.rows[0];
  if (!user) {
    throw new Error('Failed to create user account');
  }

  const restRes = await client.query(
    `INSERT INTO restaurants (user_id, name, address, tax_code, contact_name, credit_limit, debt_term_days)
     VALUES ($1, $2, $3, $4, $5, 0, 7)
     RETURNING id, user_id, name, address, tax_code, contact_name, credit_limit, debt_term_days`,
    [user.id, params.restaurantName, params.address, params.taxCode, params.contactName],
  );

  const restRow = restRes.rows[0];
  if (!restRow) {
    throw new Error('Failed to create restaurant profile');
  }

  return {
    user,
    restaurant: mapRestaurantRow(restRow),
  };
}

export async function updateRefreshTokenHash(
  client: PoolClient,
  userId: string,
  refreshTokenHash: string | null,
): Promise<void> {
  await client.query('UPDATE users SET refresh_token_hash = $1 WHERE id = $2', [
    refreshTokenHash,
    userId,
  ]);
}
