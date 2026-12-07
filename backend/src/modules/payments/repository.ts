import type { PoolClient } from 'pg';

export interface PaymentDto {
  id: string;
  order_id: string;
  method: 'cod' | 'vietqr' | 'debt' | 'bank_transfer' | 'cash';
  amount: number;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  sepay_transaction_id: string | null;
  note: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface OrderPaymentSnapshot {
  id: string;
  order_code: string;
  status: string;
  payment_method: 'cod' | 'vietqr' | 'debt';
  payment_status: 'unpaid' | 'paid' | 'refunded';
  total_amount: number;
}

function mapPaymentRow(row: Record<string, unknown>): PaymentDto {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    method: row.method as PaymentDto['method'],
    amount: Number(row.amount),
    status: row.status as PaymentDto['status'],
    sepay_transaction_id: row.sepay_transaction_id ? String(row.sepay_transaction_id) : null,
    note: row.note ? String(row.note) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at: String(row.created_at),
  };
}

export async function findOrderForPayment(
  client: PoolClient,
  orderId: string,
  forUpdate = false,
): Promise<OrderPaymentSnapshot | null> {
  const res = await client.query(
    `SELECT id, order_code, status, payment_method, payment_status, total_amount
     FROM orders
     WHERE id = $1
     ${forUpdate ? 'FOR UPDATE' : ''}`,
    [orderId],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    order_code: String(row.order_code),
    status: String(row.status),
    payment_method: row.payment_method as OrderPaymentSnapshot['payment_method'],
    payment_status: row.payment_status as OrderPaymentSnapshot['payment_status'],
    total_amount: Number(row.total_amount),
  };
}

export async function findOrderByCodeForUpdate(
  client: PoolClient,
  orderCode: string,
): Promise<OrderPaymentSnapshot | null> {
  const res = await client.query(
    `SELECT id, order_code, status, payment_method, payment_status, total_amount
     FROM orders
     WHERE upper(order_code) = upper($1)
     FOR UPDATE`,
    [orderCode],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    order_code: String(row.order_code),
    status: String(row.status),
    payment_method: row.payment_method as OrderPaymentSnapshot['payment_method'],
    payment_status: row.payment_status as OrderPaymentSnapshot['payment_status'],
    total_amount: Number(row.total_amount),
  };
}

export async function listPaymentsByOrderId(
  client: PoolClient,
  orderId: string,
): Promise<PaymentDto[]> {
  const res = await client.query(
    `SELECT id, order_id, method, amount, status, sepay_transaction_id, note, paid_at, created_at
     FROM payments
     WHERE order_id = $1
     ORDER BY created_at DESC`,
    [orderId],
  );
  return res.rows.map(mapPaymentRow);
}

export async function findPaymentBySepayTransactionId(
  client: PoolClient,
  sepayTransactionId: string,
): Promise<PaymentDto | null> {
  const res = await client.query(
    `SELECT id, order_id, method, amount, status, sepay_transaction_id, note, paid_at, created_at
     FROM payments
     WHERE sepay_transaction_id = $1
     LIMIT 1`,
    [sepayTransactionId],
  );
  const row = res.rows[0];
  return row ? mapPaymentRow(row) : null;
}

export async function sumPaidAmountForOrder(
  client: PoolClient,
  orderId: string,
): Promise<number> {
  const res = await client.query<{ paid_amount: string }>(
    `SELECT COALESCE(SUM(amount), 0)::TEXT AS paid_amount
     FROM payments
     WHERE order_id = $1 AND status = 'paid'`,
    [orderId],
  );
  return Number(res.rows[0]?.paid_amount ?? 0);
}

export async function insertPaidPayment(
  client: PoolClient,
  params: {
    orderId: string;
    method: 'cod' | 'vietqr' | 'debt' | 'bank_transfer' | 'cash';
    amount: number;
    sepayTransactionId?: string | null;
    note?: string | null;
    rawPayload?: unknown;
  },
): Promise<PaymentDto> {
  const res = await client.query(
    `INSERT INTO payments (
       order_id, method, amount, status, sepay_transaction_id, note, raw_payload, paid_at
     ) VALUES ($1, $2, $3, 'paid', $4, $5, $6, NOW())
     RETURNING id, order_id, method, amount, status, sepay_transaction_id, note, paid_at, created_at`,
    [
      params.orderId,
      params.method,
      Math.round(params.amount),
      params.sepayTransactionId ?? null,
      params.note ?? null,
      params.rawPayload ? JSON.stringify(params.rawPayload) : null,
    ],
  );
  return mapPaymentRow(res.rows[0]!);
}

export async function markOrderPaymentStatusPaid(
  client: PoolClient,
  orderId: string,
): Promise<void> {
  await client.query(
    `UPDATE orders
     SET payment_status = 'paid', version = version + 1
     WHERE id = $1 AND payment_status <> 'paid'`,
    [orderId],
  );
}
