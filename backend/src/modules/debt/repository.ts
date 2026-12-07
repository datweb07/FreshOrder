import type { PoolClient } from 'pg';
import type { AdminDebtListQuery } from './schemas';

export interface DebtSummaryDto {
  restaurant_id: string;
  user_id: string;
  restaurant_name: string;
  contact_name: string;
  phone: string;
  credit_limit: number;
  debt_term_days: number;
  unpaid_delivered_orders_count: number;
  total_billed_debt: number;
  total_paid_debt: number;
  total_debt: number;
  overdue_debt: number;
  current_week_debt: number;
  in_progress_debt: number;
  available_credit: number;
  oldest_unpaid_due_date: string | null;
}

export interface DebtOrderDto {
  order_id: string;
  order_code: string;
  status: string;
  delivery_date: string;
  delivered_at: string | null;
  created_at: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  remaining_debt: number;
  payment_status: string;
  is_overdue: boolean;
  cycle_start_date: string;
  cycle_end_date: string;
}

export interface DebtPaymentRecordDto {
  id: string;
  order_id: string;
  order_code: string;
  method: string;
  amount: number;
  status: string;
  note: string | null;
  paid_at: string | null;
  created_at: string;
}

function mapDebtSummaryRow(row: Record<string, unknown>): DebtSummaryDto {
  return {
    restaurant_id: String(row.restaurant_id),
    user_id: String(row.user_id),
    restaurant_name: String(row.restaurant_name),
    contact_name: String(row.contact_name),
    phone: String(row.phone),
    credit_limit: Number(row.credit_limit),
    debt_term_days: Number(row.debt_term_days),
    unpaid_delivered_orders_count: Number(row.unpaid_delivered_orders_count),
    total_billed_debt: Number(row.total_billed_debt),
    total_paid_debt: Number(row.total_paid_debt),
    total_debt: Number(row.total_debt),
    overdue_debt: Number(row.overdue_debt),
    current_week_debt: Number(row.current_week_debt),
    in_progress_debt: Number(row.in_progress_debt),
    available_credit: Number(row.available_credit),
    oldest_unpaid_due_date: row.oldest_unpaid_due_date ? String(row.oldest_unpaid_due_date) : null,
  };
}

export async function listDebtSummaries(
  client: PoolClient,
  query: AdminDebtListQuery = { only_with_debt: false },
): Promise<DebtSummaryDto[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.q && query.q.length > 0) {
    params.push(`%${query.q}%`);
    conditions.push(
      `(restaurant_name ILIKE $${params.length} OR contact_name ILIKE $${params.length} OR phone ILIKE $${params.length})`,
    );
  }
  if (query.only_with_debt) {
    conditions.push('(total_debt > 0 OR in_progress_debt > 0)');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await client.query(
    `SELECT * FROM v_debt_summary ${whereClause} ORDER BY total_debt DESC, restaurant_name ASC`,
    params,
  );
  return res.rows.map(mapDebtSummaryRow);
}

export async function findDebtSummaryByRestaurantId(
  client: PoolClient,
  restaurantId: string,
): Promise<DebtSummaryDto | null> {
  const res = await client.query(
    'SELECT * FROM v_debt_summary WHERE restaurant_id = $1 LIMIT 1',
    [restaurantId],
  );
  const row = res.rows[0];
  return row ? mapDebtSummaryRow(row) : null;
}

export async function findOwnDebtSummary(client: PoolClient): Promise<DebtSummaryDto | null> {
  const res = await client.query('SELECT * FROM v_debt_summary LIMIT 1');
  const row = res.rows[0];
  return row ? mapDebtSummaryRow(row) : null;
}

export async function listDebtOrdersForRestaurant(
  client: PoolClient,
  restaurantId: string,
): Promise<DebtOrderDto[]> {
  const res = await client.query(
    `WITH payment_totals AS (
       SELECT order_id, COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::NUMERIC(14,0) AS paid_amount
       FROM payments
       GROUP BY order_id
     )
     SELECT
       o.id AS order_id,
       o.order_code,
       o.status,
       o.delivery_date,
       o.delivered_at,
       o.created_at,
       o.total_amount,
       o.payment_status,
       COALESCE(pt.paid_amount, 0)::NUMERIC(14,0) AS paid_amount,
       CASE
         WHEN o.status = 'delivered' AND o.payment_status <> 'paid'
           THEN GREATEST(o.total_amount - COALESCE(pt.paid_amount, 0), 0)
         ELSE 0
       END::NUMERIC(14,0) AS remaining_debt,
       COALESCE(o.delivered_at, o.created_at) + make_interval(days => r.debt_term_days) AS due_date,
       (
         o.status = 'delivered'
         AND o.payment_status <> 'paid'
         AND GREATEST(o.total_amount - COALESCE(pt.paid_amount, 0), 0) > 0
         AND NOW() > (COALESCE(o.delivered_at, o.created_at) + make_interval(days => r.debt_term_days))
       ) AS is_overdue,
       date_trunc('week', COALESCE(o.delivered_at, o.created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE AS cycle_start_date,
       (date_trunc('week', COALESCE(o.delivered_at, o.created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE + 6) AS cycle_end_date
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     LEFT JOIN payment_totals pt ON pt.order_id = o.id
     WHERE o.restaurant_id = $1 AND o.payment_method = 'debt'
     ORDER BY COALESCE(o.delivered_at, o.created_at) DESC`,
    [restaurantId],
  );

  return res.rows.map((row) => ({
    order_id: String(row.order_id),
    order_code: String(row.order_code),
    status: String(row.status),
    delivery_date:
      row.delivery_date instanceof Date
        ? row.delivery_date.toISOString().slice(0, 10)
        : String(row.delivery_date).slice(0, 10),
    delivered_at: row.delivered_at ? String(row.delivered_at) : null,
    created_at: String(row.created_at),
    due_date: String(row.due_date),
    total_amount: Number(row.total_amount),
    paid_amount: Number(row.paid_amount),
    remaining_debt: Number(row.remaining_debt),
    payment_status: String(row.payment_status),
    is_overdue: Boolean(row.is_overdue),
    cycle_start_date:
      row.cycle_start_date instanceof Date
        ? row.cycle_start_date.toISOString().slice(0, 10)
        : String(row.cycle_start_date).slice(0, 10),
    cycle_end_date:
      row.cycle_end_date instanceof Date
        ? row.cycle_end_date.toISOString().slice(0, 10)
        : String(row.cycle_end_date).slice(0, 10),
  }));
}

export async function listDebtPaymentHistory(
  client: PoolClient,
  restaurantId: string,
): Promise<DebtPaymentRecordDto[]> {
  const res = await client.query(
    `SELECT
       p.id,
       p.order_id,
       o.order_code,
       p.method,
       p.amount,
       p.status,
       p.note,
       p.paid_at,
       p.created_at
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE o.restaurant_id = $1 AND o.payment_method = 'debt'
     ORDER BY COALESCE(p.paid_at, p.created_at) DESC`,
    [restaurantId],
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    order_id: String(row.order_id),
    order_code: String(row.order_code),
    method: String(row.method),
    amount: Number(row.amount),
    status: String(row.status),
    note: row.note ? String(row.note) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at: String(row.created_at),
  }));
}

export async function lockUnpaidDeliveredDebtOrdersFifo(
  client: PoolClient,
  restaurantId: string,
  specificOrderId?: string,
): Promise<Array<{ id: string; order_code: string; total_amount: number; paid_amount: number }>> {
  const params: unknown[] = [restaurantId];
  let filterOrderSql = '';
  if (specificOrderId) {
    params.push(specificOrderId);
    filterOrderSql = 'AND o.id = $2';
  }

  const ordersRes = await client.query<{
    id: string;
    order_code: string;
    total_amount: string;
  }>(
    `SELECT o.id, o.order_code, o.total_amount::TEXT
     FROM orders o
     WHERE o.restaurant_id = $1
       AND o.payment_method = 'debt'
       AND o.status = 'delivered'
       AND o.payment_status <> 'paid'
       ${filterOrderSql}
     ORDER BY COALESCE(o.delivered_at, o.created_at) ASC, o.id ASC
     FOR UPDATE`,
    params,
  );

  const result: Array<{ id: string; order_code: string; total_amount: number; paid_amount: number }> =
    [];

  for (const row of ordersRes.rows) {
    const paidRes = await client.query<{ paid_amount: string }>(
      `SELECT COALESCE(SUM(amount), 0)::TEXT AS paid_amount
       FROM payments
       WHERE order_id = $1 AND status = 'paid'`,
      [row.id],
    );
    const totalAmount = Number(row.total_amount);
    const paidAmount = Number(paidRes.rows[0]?.paid_amount ?? 0);
    if (totalAmount > paidAmount) {
      result.push({
        id: row.id,
        order_code: row.order_code,
        total_amount: totalAmount,
        paid_amount: paidAmount,
      });
    }
  }

  return result;
}
