import type { PoolClient } from 'pg';
import type { OrderStatus } from '../../utils/calculations';
import type { ListMyOrdersQuery } from './schemas';

export interface OrderSummaryDto {
  id: string;
  order_code: string;
  restaurant_id: string;
  restaurant_name?: string;
  status: OrderStatus;
  delivery_date: string;
  delivery_slot: string;
  total_amount: number;
  total_weight_kg: number;
  payment_method: 'cod' | 'vietqr' | 'debt';
  payment_status: 'unpaid' | 'paid' | 'refunded';
  note: string | null;
  cancel_reason: string | null;
  version: number;
  item_count?: number;
  created_at: string;
  confirmed_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
}

export interface OrderItemDto {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  product_unit: string;
  product_image_url: string | null;
  quantity: number;
  unit_price: number;
  weight_kg_per_unit: number;
  line_total: number;
}

export interface OrderDetailDto extends OrderSummaryDto {
  items: OrderItemDto[];
}

export interface ReorderSourceItemRow {
  product_id: string;
  product_name: string;
  product_sku: string;
  product_unit: string;
  product_image_url: string | null;
  old_quantity: number;
  old_unit_price: number;
  current_price: number;
  current_stock_qty: number;
  weight_kg_per_unit: number;
  min_order_qty: number;
  is_active: boolean;
}

export function mapOrderRow(row: Record<string, unknown>): OrderSummaryDto {
  const deliveryDate =
    row.delivery_date instanceof Date
      ? row.delivery_date.toISOString().slice(0, 10)
      : String(row.delivery_date).slice(0, 10);

  return {
    id: String(row.id),
    order_code: String(row.order_code),
    restaurant_id: String(row.restaurant_id),
    ...(row.restaurant_name !== undefined ? { restaurant_name: String(row.restaurant_name) } : {}),
    status: row.status as OrderStatus,
    delivery_date: deliveryDate,
    delivery_slot: String(row.delivery_slot),
    total_amount: Number(row.total_amount),
    total_weight_kg: Number(row.total_weight_kg),
    payment_method: row.payment_method as OrderSummaryDto['payment_method'],
    payment_status: row.payment_status as OrderSummaryDto['payment_status'],
    note: row.note ? String(row.note) : null,
    cancel_reason: row.cancel_reason ? String(row.cancel_reason) : null,
    version: Number(row.version),
    ...(row.item_count !== undefined ? { item_count: Number(row.item_count) } : {}),
    created_at: String(row.created_at),
    confirmed_at: row.confirmed_at ? String(row.confirmed_at) : null,
    delivered_at: row.delivered_at ? String(row.delivered_at) : null,
    cancelled_at: row.cancelled_at ? String(row.cancelled_at) : null,
  };
}

export async function findRestaurantForUser(
  client: PoolClient,
  userId: string,
  forUpdate = false,
): Promise<{ id: string; name: string; credit_limit: number; debt_term_days: number } | null> {
  const res = await client.query(
    `SELECT id, name, credit_limit, debt_term_days
     FROM restaurants
     WHERE user_id = $1
     ${forUpdate ? 'FOR UPDATE' : ''}`,
    [userId],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    credit_limit: Number(row.credit_limit),
    debt_term_days: Number(row.debt_term_days),
  };
}

export async function getAvailableCreditForRestaurant(
  client: PoolClient,
  restaurantId: string,
): Promise<{
  credit_limit: number;
  total_debt: number;
  in_progress_debt: number;
  available_credit: number;
} | null> {
  const res = await client.query(
    `SELECT credit_limit, total_debt, in_progress_debt, available_credit
     FROM v_debt_summary
     WHERE restaurant_id = $1`,
    [restaurantId],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    credit_limit: Number(row.credit_limit),
    total_debt: Number(row.total_debt),
    in_progress_debt: Number(row.in_progress_debt),
    available_credit: Number(row.available_credit),
  };
}

export async function insertOrderWithGeneratedCode(
  client: PoolClient,
  params: {
    restaurantId: string;
    deliveryDate: string;
    deliverySlot: string;
    totalAmount: number;
    totalWeightKg: number;
    paymentMethod: 'cod' | 'vietqr' | 'debt';
    note: string | null;
  },
): Promise<OrderSummaryDto> {
  const res = await client.query(
    `INSERT INTO orders (
       order_code, restaurant_id, status, delivery_date, delivery_slot,
       total_amount, total_weight_kg, payment_method, payment_status, note
     ) VALUES (
       'FO-' || nextval('order_code_seq')::TEXT,
       $1, 'pending', $2::date, $3, $4, $5, $6, 'unpaid', $7
     )
     RETURNING *`,
    [
      params.restaurantId,
      params.deliveryDate,
      params.deliverySlot,
      params.totalAmount,
      params.totalWeightKg.toFixed(3),
      params.paymentMethod,
      params.note,
    ],
  );
  return mapOrderRow(res.rows[0]!);
}

export async function batchInsertOrderItems(
  client: PoolClient,
  items: ReadonlyArray<{
    orderId: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    weightKgPerUnit: number;
    lineTotal: number;
  }>,
): Promise<Map<string, string>> {
  const valuesSql: string[] = [];
  const params: unknown[] = [];

  for (const item of items) {
    const i1 = params.push(item.orderId);
    const i2 = params.push(item.productId);
    const i3 = params.push(item.quantity.toFixed(2));
    const i4 = params.push(item.unitPrice);
    const i5 = params.push(item.weightKgPerUnit.toFixed(3));
    const i6 = params.push(item.lineTotal);
    valuesSql.push(`($${i1}, $${i2}, $${i3}, $${i4}, $${i5}, $${i6})`);
  }

  const res = await client.query<{ id: string; product_id: string }>(
    `INSERT INTO order_items (
       order_id, product_id, quantity, unit_price, weight_kg_per_unit, line_total
     ) VALUES ${valuesSql.join(', ')}
     RETURNING id, product_id`,
    params,
  );

  const idByProductId = new Map<string, string>();
  for (const row of res.rows) {
    idByProductId.set(row.product_id, row.id);
  }
  return idByProductId;
}

export async function listOrdersForCurrentUser(
  client: PoolClient,
  query: ListMyOrdersQuery,
): Promise<{ items: OrderSummaryDto[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.status) {
    params.push(query.status);
    conditions.push(`o.status = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await client.query<{ total: string }>(
    `SELECT COUNT(*)::TEXT AS total FROM orders o ${whereClause}`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  const offset = (query.page - 1) * query.limit;
  params.push(query.limit, offset);

  const res = await client.query(
    `SELECT
       o.*,
       r.name AS restaurant_name,
       (SELECT COUNT(*)::INTEGER FROM order_items oi WHERE oi.order_id = o.id) AS item_count
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     ${whereClause}
     ORDER BY o.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return {
    items: res.rows.map(mapOrderRow),
    total,
  };
}

export async function findOrderItemsByOrderId(
  client: PoolClient,
  orderId: string,
): Promise<OrderItemDto[]> {
  const res = await client.query(
    `SELECT
       oi.id,
       oi.order_id,
       oi.product_id,
       p.name AS product_name,
       p.sku AS product_sku,
       p.unit AS product_unit,
       p.image_url AS product_image_url,
       oi.quantity,
       oi.unit_price,
       oi.weight_kg_per_unit,
       oi.line_total
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     ORDER BY p.name ASC`,
    [orderId],
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    order_id: String(row.order_id),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    product_sku: String(row.product_sku),
    product_unit: String(row.product_unit),
    product_image_url: row.product_image_url ? String(row.product_image_url) : null,
    quantity: Number(row.quantity),
    unit_price: Number(row.unit_price),
    weight_kg_per_unit: Number(row.weight_kg_per_unit),
    line_total: Number(row.line_total),
  }));
}

export async function findOrderDetailById(
  client: PoolClient,
  orderId: string,
): Promise<OrderDetailDto | null> {
  const res = await client.query(
    `SELECT o.*, r.name AS restaurant_name
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.id = $1
     LIMIT 1`,
    [orderId],
  );
  const row = res.rows[0];
  if (!row) return null;

  const items = await findOrderItemsByOrderId(client, orderId);
  return {
    ...mapOrderRow(row),
    item_count: items.length,
    items,
  };
}

export async function findReorderSourceItems(
  client: PoolClient,
  orderId: string,
): Promise<{ orderCode: string; items: ReorderSourceItemRow[] } | null> {
  const orderRes = await client.query<{ order_code: string }>(
    'SELECT order_code FROM orders WHERE id = $1 LIMIT 1',
    [orderId],
  );
  const orderRow = orderRes.rows[0];
  if (!orderRow) return null;

  const itemsRes = await client.query(
    `SELECT
       oi.product_id,
       p.name AS product_name,
       p.sku AS product_sku,
       p.unit AS product_unit,
       p.image_url AS product_image_url,
       oi.quantity AS old_quantity,
       oi.unit_price AS old_unit_price,
       p.price AS current_price,
       p.stock_qty AS current_stock_qty,
       p.weight_kg_per_unit,
       p.min_order_qty,
       p.is_active
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     ORDER BY p.name ASC`,
    [orderId],
  );

  return {
    orderCode: orderRow.order_code,
    items: itemsRes.rows.map((row) => ({
      product_id: String(row.product_id),
      product_name: String(row.product_name),
      product_sku: String(row.product_sku),
      product_unit: String(row.product_unit),
      product_image_url: row.product_image_url ? String(row.product_image_url) : null,
      old_quantity: Number(row.old_quantity),
      old_unit_price: Number(row.old_unit_price),
      current_price: Number(row.current_price),
      current_stock_qty: Number(row.current_stock_qty),
      weight_kg_per_unit: Number(row.weight_kg_per_unit),
      min_order_qty: Number(row.min_order_qty),
      is_active: Boolean(row.is_active),
    })),
  };
}
