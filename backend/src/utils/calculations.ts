export type OrderStatus = 'pending' | 'confirmed' | 'delivering' | 'delivered' | 'cancelled';

export const ALLOWED_DELIVERY_SLOTS = [
  '04:00-05:00',
  '05:00-06:00',
  '06:00-07:00',
  '07:00-08:00',
  '08:00-09:00',
] as const;

export const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['delivering', 'cancelled'],
  delivering: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * Computes exact VND line total without IEEE-754 floating-point drift.
 * Example (AT-02): quantity = 3.5 kg, unitPrice = 25000 -> 87500 VND exact.
 */
export function calculateLineTotal(quantity: number, unitPrice: number): number {
  const qtyScaled = Math.round(quantity * 100);
  const priceInt = Math.round(unitPrice);
  return Math.round((qtyScaled * priceInt) / 100);
}

/**
 * Computes exact line weight in kg (to 3 decimal places) using integer grams.
 * Supports non-kg units (bó, khay, thùng) via weightKgPerUnit.
 */
export function calculateLineWeightKg(quantity: number, weightKgPerUnit: number): number {
  const qtyScaled = Math.round(quantity * 100);
  const unitGrams = Math.round(weightKgPerUnit * 1000);
  const lineGrams = Math.round((qtyScaled * unitGrams) / 100);
  return lineGrams / 1000;
}

export interface OrderLineCalcInput {
  quantity: number;
  unitPrice: number;
  weightKgPerUnit: number;
}

export interface OrderTotals {
  totalAmount: number;
  totalWeightKg: number;
  lines: Array<{
    lineTotal: number;
    lineWeightKg: number;
  }>;
}

export function calculateOrderTotals(items: readonly OrderLineCalcInput[]): OrderTotals {
  let totalAmount = 0;
  let totalGrams = 0;
  const lines: Array<{ lineTotal: number; lineWeightKg: number }> = [];

  for (const item of items) {
    const lineTotal = calculateLineTotal(item.quantity, item.unitPrice);
    const qtyScaled = Math.round(item.quantity * 100);
    const unitGrams = Math.round(item.weightKgPerUnit * 1000);
    const lineGrams = Math.round((qtyScaled * unitGrams) / 100);

    totalAmount += lineTotal;
    totalGrams += lineGrams;
    lines.push({
      lineTotal,
      lineWeightKg: lineGrams / 1000,
    });
  }

  return {
    totalAmount,
    totalWeightKg: totalGrams / 1000,
    lines,
  };
}

/**
 * Builds VietQR dynamic payment content code without hyphens (e.g. FO-1005 -> FO1005)
 * matching AT-04 and Vietnamese bank transfer memo conventions.
 */
export function formatVietQrAddInfo(orderCode: string): string {
  return orderCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export interface VietQrParams {
  bankId: string;
  accountNo: string;
  accountName: string;
  amount: number;
  orderCode: string;
}

export function buildVietQrUrl(params: VietQrParams): {
  qrUrl: string;
  addInfo: string;
} {
  const addInfo = formatVietQrAddInfo(params.orderCode);
  const amountInt = Math.max(0, Math.round(params.amount));
  const query = new URLSearchParams({
    amount: String(amountInt),
    addInfo,
    accountName: params.accountName,
  });

  const bankId = encodeURIComponent(params.bankId);
  const accountNo = encodeURIComponent(params.accountNo);
  const qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?${query.toString()}`;
  return { qrUrl, addInfo };
}

/**
 * Extracts normalized order_code (`FO-<number>`) from SePay webhook `code`/`content`/`description`.
 * Accepts both `FO1005` and `FO-1005` (case-insensitive).
 */
export function extractOrderCodeFromTransferText(...texts: Array<string | null | undefined>): string | null {
  for (const raw of texts) {
    if (!raw) continue;
    const match = raw.match(/\bFO-?(\d{3,10})\b/i);
    if (match?.[1]) {
      return `FO-${match[1]}`;
    }
  }
  return null;
}

/**
 * Returns current date (YYYY-MM-DD) and hour (0-23) in Vietnam timezone (UTC+7).
 */
export function getVietnamNow(now: Date = new Date()): { dateStr: string; hour: number } {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnTime.getUTCDate()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    hour: vnTime.getUTCHours(),
  };
}

/**
 * Escapes CSV cell and mitigates spreadsheet formula injection (=, +, -, @).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Deterministic ascending sort by product_id to prevent PostgreSQL FOR UPDATE deadlocks (FR-09).
 */
export function sortByProductIdAsc<T extends { product_id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.product_id < b.product_id ? -1 : a.product_id > b.product_id ? 1 : 0));
}
