/**
 * Exact integer-scaled calculations matching backend FR-03 (zero IEEE-754 float drift).
 * Example (AT-02): 3.5 kg * 25,000 VND = 87,500 VND exact.
 */

export function roundQty2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function calculateLineTotal(quantity: number, unitPrice: number): number {
  const qtyScaled = Math.round(quantity * 100);
  const priceInt = Math.round(unitPrice);
  return Math.round((qtyScaled * priceInt) / 100);
}

export function calculateLineWeightKg(quantity: number, weightKgPerUnit: number): number {
  const qtyScaled = Math.round(quantity * 100);
  const unitGrams = Math.round(weightKgPerUnit * 1000);
  const lineGrams = Math.round((qtyScaled * unitGrams) / 100);
  return lineGrams / 1000;
}

export interface CartMathItem {
  quantity: number;
  price: number;
  weight_kg_per_unit: number;
}

export interface CartTotals {
  itemCount: number;
  totalAmount: number;
  totalWeightKg: number;
}

export function calculateCartTotals(items: readonly CartMathItem[]): CartTotals {
  let totalAmount = 0;
  let totalGrams = 0;

  for (const item of items) {
    if (item.quantity <= 0) continue;
    totalAmount += calculateLineTotal(item.quantity, item.price);
    const qtyScaled = Math.round(item.quantity * 100);
    const unitGrams = Math.round(item.weight_kg_per_unit * 1000);
    totalGrams += Math.round((qtyScaled * unitGrams) / 100);
  }

  return {
    itemCount: items.length,
    totalAmount,
    totalWeightKg: totalGrams / 1000,
  };
}

/**
 * Parses Vietnamese decimal user input (accepts both "3,5" and "3.5").
 * Returns null if invalid or non-positive.
 */
export function parseDecimalInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned || !/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return roundQty2(num);
}
