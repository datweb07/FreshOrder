import type { PoolClient } from 'pg';
import type { OrderStatus } from '../../utils/calculations';
import { mapProductRow, type ProductDto } from '../catalog/repository';
import {
  findOrderItemsByOrderId,
  mapOrderRow,
  type OrderDetailDto,
  type OrderSummaryDto,
} from '../orders/repository';
import { listPaymentsByOrderId, type PaymentDto } from '../payments/repository';
import type {
  AdminOrdersQuery,
  AdminProductsQuery,
  CreateProductInput,
  UpdateProductInput,
} from './schemas';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AdminOrderListItem extends OrderSummaryDto {
  restaurant_name: string;
  restaurant_phone: string;
  restaurant_address: string;
  item_count: number;
}

export interface AdminOrderDetail extends OrderDetailDto {
  restaurant_name: string;
  restaurant_phone: string;
  restaurant_address: string;
  restaurant_contact_name: string;
  payments: PaymentDto[];
}

export async function getDashboardData(client: PoolClient) {
  const kpiRes = await client.query<{
    today_revenue: string;
    today_orders: string;
    pending_orders: string;
    total_orders_7d: string;
    revenue_7d: string;
  }>(`
    SELECT
      COALESCE(SUM(total_amount) FILTER (
        WHERE status <> 'cancelled'
          AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE
      ), 0)::TEXT AS today_revenue,
      COUNT(*) FILTER (
        WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE
      )::TEXT AS today_orders,
      COUNT(*) FILTER (WHERE status = 'pending')::TEXT AS pending_orders,
      COUNT(*) FILTER (
        WHERE created_at >= NOW() - INTERVAL '7 days' AND status <> 'cancelled'
      )::TEXT AS total_orders_7d,
      COALESCE(SUM(total_amount) FILTER (
        WHERE created_at >= NOW() - INTERVAL '7 days' AND status <> 'cancelled'
      ), 0)::TEXT AS revenue_7d
    FROM orders
  `);

  const debtRes = await client.query<{ total_debt: string; overdue_debt: string }>(`
    SELECT
      COALESCE(SUM(total_debt), 0)::TEXT AS total_debt,
      COALESCE(SUM(overdue_debt), 0)::TEXT AS overdue_debt
    FROM v_debt_summary
  `);

  // Continuous 7-day daily revenue series in Asia/Ho_Chi_Minh timezone
  const dailyRes = await client.query<{
    day: Date | string;
    revenue: string;
    order_count: string;
  }>(`
    WITH days AS (
      SELECT generate_series(
        ((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE - INTERVAL '6 days')::DATE,
        (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE,
        INTERVAL '1 day'
      )::DATE AS day
    )
    SELECT
      d.day,
      COALESCE(SUM(o.total_amount) FILTER (WHERE o.status <> 'cancelled'), 0)::TEXT AS revenue,
      COUNT(o.id) FILTER (WHERE o.status <> 'cancelled')::TEXT AS order_count
    FROM days d
    LEFT JOIN orders o
      ON (o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE = d.day
    GROUP BY d.day
    ORDER BY d.day ASC
  `);

  const statusRes = await client.query<{ status: OrderStatus; count: string }>(`
    SELECT status, COUNT(*)::TEXT AS count
    FROM orders
    GROUP BY status
  `);

  const statusMap: Record<OrderStatus, number> = {
    pending: 0,
    confirmed: 0,
    delivering: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const row of statusRes.rows) {
    statusMap[row.status] = Number(row.count);
  }

  const lowStockRes = await client.query(`
    SELECT
      p.id,
      p.category_id,
      c.name AS category_name,
      c.slug AS category_slug,
      c.color_token AS category_color,
      p.name,
      p.sku,
      p.description,
      p.image_url,
      p.unit,
      p.weight_kg_per_unit,
      p.price,
      p.stock_qty,
      p.low_stock_threshold,
      p.min_order_qty,
      p.certification,
      p.origin,
      p.is_active,
      p.price_updated_at
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = TRUE AND p.stock_qty <= p.low_stock_threshold
    ORDER BY p.stock_qty ASC, p.name ASC
    LIMIT 20
  `);

  const kpi = kpiRes.rows[0]!;
  const debt = debtRes.rows[0]!;
  const lowStockProducts = lowStockRes.rows.map(mapProductRow);

  return {
    kpis: {
      today_revenue: Number(kpi.today_revenue),
      today_orders: Number(kpi.today_orders),
      pending_orders: Number(kpi.pending_orders),
      revenue_7d: Number(kpi.revenue_7d),
      total_orders_7d: Number(kpi.total_orders_7d),
      total_receivable_debt: Number(debt.total_debt),
      total_overdue_debt: Number(debt.overdue_debt),
      low_stock_count: lowStockProducts.length,
    },
    revenue_by_day: dailyRes.rows.map((r) => ({
      date: r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day).slice(0, 10),
      revenue: Number(r.revenue),
      order_count: Number(r.order_count),
    })),
    orders_by_status: (Object.keys(statusMap) as OrderStatus[]).map((status) => ({
      status,
      count: statusMap[status],
    })),
    low_stock_products: lowStockProducts,
  };
}

export async function listAdminOrders(
  client: PoolClient,
  query: AdminOrdersQuery,
): Promise<{ items: AdminOrderListItem[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.status) {
    params.push(query.status);
    conditions.push(`o.status = $${params.length}`);
  }
  if (query.payment_status) {
    params.push(query.payment_status);
    conditions.push(`o.payment_status = $${params.length}`);
  }
  if (query.payment_method) {
    params.push(query.payment_method);
    conditions.push(`o.payment_method = $${params.length}`);
  }
  if (query.delivery_date) {
    params.push(query.delivery_date);
    conditions.push(`o.delivery_date = $${params.length}::date`);
  }
  if (query.date_from) {
    params.push(query.date_from);
    conditions.push(`(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE >= $${params.length}::date`);
  }
  if (query.date_to) {
    params.push(query.date_to);
    conditions.push(`(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE <= $${params.length}::date`);
  }
  if (query.q && query.q.length > 0) {
    params.push(`%${query.q}%`);
    const idx = params.length;
    conditions.push(`(o.order_code ILIKE $${idx} OR r.name ILIKE $${idx} OR u.phone ILIKE $${idx})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await client.query<{ total: string }>(
    `SELECT COUNT(*)::TEXT AS total
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     JOIN users u ON u.id = r.user_id
     ${whereClause}`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  const offset = (query.page - 1) * query.limit;
  params.push(query.limit, offset);

  const res = await client.query(
    `SELECT
       o.*,
       r.name AS restaurant_name,
       r.address AS restaurant_address,
       u.phone AS restaurant_phone,
       (SELECT COUNT(*)::INTEGER FROM order_items oi WHERE oi.order_id = o.id) AS item_count
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     JOIN users u ON u.id = r.user_id
     ${whereClause}
     ORDER BY
       CASE WHEN o.status = 'pending' THEN 0 ELSE 1 END ASC,
       o.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return {
    items: res.rows.map((row) => ({
      ...mapOrderRow(row),
      restaurant_name: String(row.restaurant_name),
      restaurant_phone: String(row.restaurant_phone),
      restaurant_address: String(row.restaurant_address),
      item_count: Number(row.item_count),
    })),
    total,
  };
}

export async function findAdminOrderDetail(
  client: PoolClient,
  orderId: string,
): Promise<AdminOrderDetail | null> {
  const res = await client.query(
    `SELECT
       o.*,
       r.name AS restaurant_name,
       r.address AS restaurant_address,
       r.contact_name AS restaurant_contact_name,
       u.phone AS restaurant_phone
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     JOIN users u ON u.id = r.user_id
     WHERE o.id = $1
     LIMIT 1`,
    [orderId],
  );
  const row = res.rows[0];
  if (!row) return null;

  const [items, payments] = await Promise.all([
    findOrderItemsByOrderId(client, orderId),
    listPaymentsByOrderId(client, orderId),
  ]);

  return {
    ...mapOrderRow(row),
    restaurant_name: String(row.restaurant_name),
    restaurant_phone: String(row.restaurant_phone),
    restaurant_address: String(row.restaurant_address),
    restaurant_contact_name: String(row.restaurant_contact_name),
    item_count: items.length,
    items,
    payments,
  };
}

export async function lockOrderById(
  client: PoolClient,
  orderId: string,
): Promise<OrderSummaryDto | null> {
  const res = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
  const row = res.rows[0];
  return row ? mapOrderRow(row) : null;
}

export async function updateOrderStatus(
  client: PoolClient,
  orderId: string,
  nextStatus: 'confirmed' | 'delivering' | 'delivered',
): Promise<OrderSummaryDto> {
  const timestampCol =
    nextStatus === 'confirmed'
      ? ', confirmed_at = COALESCE(confirmed_at, NOW())'
      : nextStatus === 'delivered'
        ? ', delivered_at = COALESCE(delivered_at, NOW())'
        : '';

  const res = await client.query(
    `UPDATE orders
     SET status = $1, version = version + 1 ${timestampCol}
     WHERE id = $2
     RETURNING *`,
    [nextStatus, orderId],
  );
  return mapOrderRow(res.rows[0]!);
}

export async function markOrderCancelled(
  client: PoolClient,
  orderId: string,
  cancelReason: string,
): Promise<OrderSummaryDto> {
  const res = await client.query(
    `UPDATE orders
     SET status = 'cancelled',
         cancel_reason = $1,
         cancelled_at = NOW(),
         version = version + 1
     WHERE id = $2
     RETURNING *`,
    [cancelReason, orderId],
  );
  return mapOrderRow(res.rows[0]!);
}

export async function getRawOrderItemsForRestore(
  client: PoolClient,
  orderId: string,
): Promise<Array<{ product_id: string; quantity: number }>> {
  const res = await client.query<{ product_id: string; quantity: string }>(
    `SELECT product_id, quantity::TEXT
     FROM order_items
     WHERE order_id = $1
     ORDER BY product_id ASC`,
    [orderId],
  );
  return res.rows.map((r) => ({
    product_id: r.product_id,
    quantity: Number(r.quantity),
  }));
}

export async function listAdminProducts(
  client: PoolClient,
  query: AdminProductsQuery,
): Promise<{ items: ProductDto[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.q && query.q.length > 0) {
    params.push(`%${query.q}%`);
    const idx = params.length;
    conditions.push(`(p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR p.origin ILIKE $${idx})`);
  }
  if (query.category && query.category.length > 0) {
    params.push(query.category);
    const idx = params.length;
    if (UUID_REGEX.test(query.category)) {
      conditions.push(`p.category_id = $${idx}::uuid`);
    } else {
      conditions.push(`c.slug = $${idx}`);
    }
  }
  if (query.is_active !== undefined) {
    params.push(query.is_active);
    conditions.push(`p.is_active = $${params.length}`);
  }
  if (query.low_stock) {
    conditions.push('p.stock_qty <= p.low_stock_threshold');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await client.query<{ total: string }>(
    `SELECT COUNT(*)::TEXT AS total
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${whereClause}`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  const offset = (query.page - 1) * query.limit;
  params.push(query.limit, offset);

  const res = await client.query(
    `SELECT
       p.id,
       p.category_id,
       c.name AS category_name,
       c.slug AS category_slug,
       c.color_token AS category_color,
       p.name,
       p.sku,
       p.description,
       p.image_url,
       p.unit,
       p.weight_kg_per_unit,
       p.price,
       p.stock_qty,
       p.low_stock_threshold,
       p.min_order_qty,
       p.certification,
       p.origin,
       p.is_active,
       p.price_updated_at
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${whereClause}
     ORDER BY p.is_active DESC, c.sort_order ASC, p.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return {
    items: res.rows.map(mapProductRow),
    total,
  };
}

export async function findAdminProductById(
  client: PoolClient,
  productId: string,
): Promise<ProductDto | null> {
  const res = await client.query(
    `SELECT
       p.id,
       p.category_id,
       c.name AS category_name,
       c.slug AS category_slug,
       c.color_token AS category_color,
       p.name,
       p.sku,
       p.description,
       p.image_url,
       p.unit,
       p.weight_kg_per_unit,
       p.price,
       p.stock_qty,
       p.low_stock_threshold,
       p.min_order_qty,
       p.certification,
       p.origin,
       p.is_active,
       p.price_updated_at
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1
     LIMIT 1`,
    [productId],
  );
  const row = res.rows[0];
  return row ? mapProductRow(row) : null;
}

export async function insertProduct(
  client: PoolClient,
  input: CreateProductInput,
): Promise<string> {
  const res = await client.query<{ id: string }>(
    `INSERT INTO products (
       category_id, name, sku, description, image_url,
       unit, weight_kg_per_unit, price, stock_qty, low_stock_threshold,
       min_order_qty, certification, origin, is_active
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING id`,
    [
      input.category_id,
      input.name,
      input.sku.toUpperCase(),
      input.description ?? null,
      input.image_url ?? null,
      input.unit,
      input.weight_kg_per_unit.toFixed(3),
      input.price,
      input.stock_qty.toFixed(2),
      input.low_stock_threshold.toFixed(2),
      input.min_order_qty.toFixed(2),
      input.certification,
      input.origin,
      input.is_active,
    ],
  );
  return res.rows[0]!.id;
}

export async function updateProductFields(
  client: PoolClient,
  productId: string,
  input: UpdateProductInput,
): Promise<boolean> {
  const sets: string[] = [];
  const params: unknown[] = [];

  const pushField = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  if (input.category_id !== undefined) pushField('category_id', input.category_id);
  if (input.name !== undefined) pushField('name', input.name);
  if (input.sku !== undefined) pushField('sku', input.sku.toUpperCase());
  if (input.description !== undefined) pushField('description', input.description);
  if (input.image_url !== undefined) pushField('image_url', input.image_url);
  if (input.unit !== undefined) pushField('unit', input.unit);
  if (input.weight_kg_per_unit !== undefined) {
    pushField('weight_kg_per_unit', input.weight_kg_per_unit.toFixed(3));
  }
  if (input.price !== undefined) pushField('price', input.price);
  if (input.low_stock_threshold !== undefined) {
    pushField('low_stock_threshold', input.low_stock_threshold.toFixed(2));
  }
  if (input.min_order_qty !== undefined) {
    pushField('min_order_qty', input.min_order_qty.toFixed(2));
  }
  if (input.certification !== undefined) pushField('certification', input.certification);
  if (input.origin !== undefined) pushField('origin', input.origin);
  if (input.is_active !== undefined) pushField('is_active', input.is_active);

  if (sets.length === 0) return true;

  params.push(productId);
  const res = await client.query(
    `UPDATE products SET ${sets.join(', ')} WHERE id = $${params.length}`,
    params,
  );
  return (res.rowCount ?? 0) > 0;
}

export async function updateProductPrice(
  client: PoolClient,
  productId: string,
  price: number,
): Promise<boolean> {
  const res = await client.query('UPDATE products SET price = $1 WHERE id = $2', [
    price,
    productId,
  ]);
  return (res.rowCount ?? 0) > 0;
}

export async function softDeactivateProduct(
  client: PoolClient,
  productId: string,
): Promise<boolean> {
  const res = await client.query('UPDATE products SET is_active = FALSE WHERE id = $1', [
    productId,
  ]);
  return (res.rowCount ?? 0) > 0;
}
