import { describe, expect, it } from 'vitest';
import {
  calculateCartTotals,
  calculateLineTotal,
  calculateLineWeightKg,
  parseDecimalInput,
} from '../src/utils/cart-math';

describe('cart-math (FR-03, AT-02)', () => {
  it('AT-02: computes 3,5 kg Cai ngot @ 25.000đ/kg = 87.500đ exact', () => {
    expect(calculateLineTotal(3.5, 25_000)).toBe(87_500);
    expect(calculateLineWeightKg(3.5, 1)).toBe(3.5);
  });

  it('prevents IEEE-754 float drift on decimal quantities and unit conversions', () => {
    expect(calculateLineTotal(0.3, 10_000)).toBe(3_000);
    expect(calculateLineTotal(1.15, 20_000)).toBe(23_000);
    expect(calculateLineWeightKg(3, 0.2)).toBe(0.6);
    expect(calculateLineWeightKg(7, 0.3)).toBe(2.1);
  });

  it('calculates total truck weight kg and amount across mixed units (kg, bo, khay, thung)', () => {
    const totals = calculateCartTotals([
      { quantity: 10, price: 24_000, weight_kg_per_unit: 1 }, // 10 kg
      { quantity: 10, price: 25_000, weight_kg_per_unit: 1 }, // 10 kg
      { quantity: 10, price: 26_000, weight_kg_per_unit: 1 }, // 10 kg
      { quantity: 1, price: 320_000, weight_kg_per_unit: 10 }, // 1 thung = 10 kg
      { quantity: 5, price: 85_000, weight_kg_per_unit: 1 }, // 5 kg
    ]);

    expect(totals.itemCount).toBe(5);
    expect(totals.totalWeightKg).toBe(45);
    expect(totals.totalAmount).toBe(1_495_000);

    const mixed = calculateCartTotals([
      { quantity: 3, price: 22_000, weight_kg_per_unit: 0.5 }, // 1.5 kg
      { quantity: 5, price: 18_000, weight_kg_per_unit: 0.2 }, // 1.0 kg
    ]);
    expect(mixed.totalWeightKg).toBe(2.5);
    expect(mixed.totalAmount).toBe(156_000);
  });

  it('parses Vietnamese comma decimal input as well as dot decimal input', () => {
    expect(parseDecimalInput('3,5')).toBe(3.5);
    expect(parseDecimalInput('3.5')).toBe(3.5);
    expect(parseDecimalInput(' 12,25 ')).toBe(12.25);
    expect(parseDecimalInput('0')).toBeNull();
    expect(parseDecimalInput('-5')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
  });
});
