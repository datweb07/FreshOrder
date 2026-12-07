import type { PoolClient } from 'pg';
import type { InventoryLogQuery } from './schemas';

export interface LockedProductRow {
  id: string;
  name: string;
  sku: string;
  unit: 'kg' | 'bó' | 'khay' | 'thùng';
  image_url: string | null;
  price: number;
  stock_qty: number;
  weight_kg_per_unit: number;
  min_order_qty: number;
  is_active: boolean;
}

export interface InventoryLogDto {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  product_unit: string;
  change_qty: number;
  stock_before: number;
  stock_after: number;
  reason: 'order' | 'cancel' | 'restock' | 'adjust';
  note: string | null;
  order_id: string | null;
  order_code: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
}

/**
 * Acquires row-level FOR UPDATE locks on products ordered deterministically
 * by id ASC to prevent PostgreSQL deadlocks under concurrent orders (FR-09).
 */
export async function lockProductsForUpdate(
  client: PoolClient,
  productIds: readonly string[],
): Promise<Map<string, LockedProductRow>> {
  const uniqueSortedIds = [...new Set(productIds)].sort();
  const res = await client.query(
    `SELECT
       id,
       name,
       sku,
       unit,
       image_url,
       price,
       stock_qty,
       weight_kg_per_unit,
       min_order_qty,
       is_active
     FROM products
     WHERE id = ANY($1::uuid[])
     ORDER BY id ASC
     FOR UPDATE`,
    [uniqueSortedIds],
  );

  const map = new Map<string, LockedProductRow>();
  for (const row of res.rows) {
    const mapped: LockedProductRow = {
      id: String(row.id),
      name: String(row.name),
      sku: String(row.sku),
      unit: row.unit as LockedProductRow['unit'],
      image_url: row.image_url ? String(row.image_url) : null,
      price: Number(row.price),
      stock_qty: Number(row.stock_qty),
      weight_kg_per_unit: Number(row.weight_kg_per_unit),
      min_order_qty: Number(row.min_order_qty),
      is_active: Boolean(row.is_active),
    };
    map.set(mapped.id, mapped);
  }
  return map;
}

export async function updateProductStock(
  client: PoolClient,
  productId: string,
  newStockQty: number,
): Promise<number> {
  const res = await client.query<{ stock_qty: string }>(
    'UPDATE products SET stock_qty = $1 WHERE id = $2 RETURNING stock_qty',
    [newStockQty.toFixed(2), productId],
  );
  const updated = res.rows[0];
  if (!updated) {
    throw new Error(`Product ${productId} disappeared during transaction`);
  }
  return Number(updated.stock_qty);
}

export async function batchUpdateProductStocks(
  client: PoolClient,
  updates: ReadonlyArray<{ productId: string; newStockQty: number }>,
): Promise<void> {
  if (updates.length === 0) return;
  if (updates.length === 1) {
    await updateProductStock(client, updates[0]!.productId, updates[0]!.newStockQty);
    return;
  }

  const valuesSql: string[] = [];
  const params: unknown[] = [];
  for (const u of updates) {
    const idIdx = params.push(u.productId);
    const qtyIdx = params.push(u.newStockQty.toFixed(2));
    valuesSql.push(`($${idIdx}::uuid, $${qtyIdx}::numeric(12,2))`);
  }

  await client.query(
    `UPDATE products AS p
     SET stock_qty = v.new_stock_qty
     FROM (VALUES ${valuesSql.join(', ')}) AS v(id, new_stock_qty)
     WHERE p.id = v.id`,
    params,
  );
}

export async function batchInsertInventoryLogs(
  client: PoolClient,
  entries: ReadonlyArray<{
    productId: string;
    changeQty: number;
    stockBefore: number;
    stockAfter: number;
    reason: 'order' | 'cancel' | 'restock' | 'adjust';
    note: string | null;
    orderId: string | null;
    createdBy: string;
  }>,
): Promise<void> {
  if (entries.length === 0) return;

  const valuesSql: string[] = [];
  const params: unknown[] = [];
  for (const e of entries) {
    const i1 = params.push(e.productId);
    const i2 = params.push(e.changeQty.toFixed(2));
    const i3 = params.push(e.stockBefore.toFixed(2));
    const i4 = params.push(e.stockAfter.toFixed(2));
    const i5 = params.push(e.reason);
    const i6 = params.push(e.note);
    const i7 = params.push(e.orderId);
    const i8 = params.push(e.createdBy);
    valuesSql.push(`($${i1}, $${i2}, $${i3}, $${i4}, $${i5}, $${i6}, $${i7}, $${i8})`);
  }

  await client.query(
    `INSERT INTO inventory_logs (
       product_id, change_qty, stock_before, stock_after, reason, note, order_id, created_by
     ) VALUES ${valuesSql.join(', ')}`,
    params,
  );
}

export async function insertInventoryLog(
  client: PoolClient,
  entry: {
    productId: string;
    changeQty: number;
    stockBefore: number;
    stockAfter: number;
    reason: 'order' | 'cancel' | 'restock' | 'adjust';
    note: string | null;
    orderId: string | null;
    createdBy: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO inventory_logs (
       product_id, change_qty, stock_before, stock_after, reason, note, order_id, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      entry.productId,
      entry.changeQty.toFixed(2),
      entry.stockBefore.toFixed(2),
      entry.stockAfter.toFixed(2),
      entry.reason,
      entry.note,
      entry.orderId,
      entry.createdBy,
    ],
  );
}

export async function listInventoryLogs(
  client: PoolClient,
  query: InventoryLogQuery,
): Promise<{ items: InventoryLogDto[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.product_id) {
    params.push(query.product_id);
    conditions.push(`il.product_id = $${params.length}`);
  }
  if (query.reason) {
    params.push(query.reason);
    conditions.push(`il.reason = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await client.query<{ total: string }>(
    `SELECT COUNT(*)::TEXT AS total FROM inventory_logs il ${whereClause}`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  const offset = (query.page - 1) * query.limit;
  params.push(query.limit, offset);

  const dataRes = await client.query(
    `SELECT
       il.id,
       il.product_id,
       p.name AS product_name,
       p.sku AS product_sku,
       p.unit AS product_unit,
       il.change_qty,
       il.stock_before,
       il.stock_after,
       il.reason,
       il.note,
       il.order_id,
       o.order_code,
       il.created_by,
       u.full_name AS created_by_name,
       il.created_at
     FROM inventory_logs il
     JOIN products p ON p.id = il.product_id
     JOIN users u ON u.id = il.created_by
     LEFT JOIN orders o ON o.id = il.order_id
     ${whereClause}
     ORDER BY il.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return {
    items: dataRes.rows.map((row) => ({
      id: String(row.id),
      product_id: String(row.product_id),
      product_name: String(row.product_name),
      product_sku: String(row.product_sku),
      product_unit: String(row.product_unit),
      change_qty: Number(row.change_qty),
      stock_before: Number(row.stock_before),
      stock_after: Number(row.stock_after),
      reason: row.reason as InventoryLogDto['reason'],
      note: row.note ? String(row.note) : null,
      order_id: row.order_id ? String(row.order_id) : null,
      order_code: row.order_code ? String(row.order_code) : null,
      created_by: String(row.created_by),
      created_by_name: String(row.created_by_name),
      created_at: String(row.created_at),
    })),
    total,
  };
}
