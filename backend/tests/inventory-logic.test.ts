import { describe, expect, it } from 'vitest';
import type { LockedProductRow } from '../src/modules/inventory/repository';
import {
  buildStockRestorationPlan,
  evaluateStockDeductionPlan,
} from '../src/modules/inventory/service';

function makeProduct(overrides: Partial<LockedProductRow> & { id: string }): LockedProductRow {
  return {
    name: 'Cà chua Beef Đà Lạt',
    sku: 'CUQ-001',
    unit: 'kg',
    image_url: null,
    price: 35_000,
    stock_qty: 100,
    weight_kg_per_unit: 1,
    min_order_qty: 0.5,
    is_active: true,
    ...overrides,
  };
}

describe('inventory stock deduction & cancellation restoration logic (FR-08, FR-09, AT-06)', () => {
  it('AT-06: deducts 20 kg from 100 kg stock leaving exactly 80 kg in deterministic product_id ASC order', () => {
    const idB = '44444444-4444-4444-8444-000000000006';
    const idA = '44444444-4444-4444-8444-000000000005';

    const lockedMap = new Map<string, LockedProductRow>([
      [idA, makeProduct({ id: idA, name: 'Cải ngọt', sku: 'RAU-005', stock_qty: 120, price: 25_000 })],
      [idB, makeProduct({ id: idB, name: 'Cà chua Beef', sku: 'CUQ-001', stock_qty: 100, price: 35_000 })],
    ]);

    // Input intentionally unsorted (idB before idA) to verify deterministic sorting
    const plan = evaluateStockDeductionPlan(
      [
        { product_id: idB, quantity: 20 },
        { product_id: idA, quantity: 3.5 },
      ],
      lockedMap,
    );

    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.mutations.map((m) => m.product_id)).toEqual([idA, idB]);
      expect(plan.mutations[0]?.stock_before).toBe(120);
      expect(plan.mutations[0]?.change_qty).toBe(-3.5);
      expect(plan.mutations[0]?.stock_after).toBe(116.5);

      expect(plan.mutations[1]?.stock_before).toBe(100);
      expect(plan.mutations[1]?.change_qty).toBe(-20);
      expect(plan.mutations[1]?.stock_after).toBe(80);
    }
  });

  it('rejects order with exact shortage list when requested quantity exceeds stock', () => {
    const idTomato = '44444444-4444-4444-8444-000000000006';
    const lockedMap = new Map<string, LockedProductRow>([
      [idTomato, makeProduct({ id: idTomato, stock_qty: 10 })],
    ]);

    const plan = evaluateStockDeductionPlan(
      [{ product_id: idTomato, quantity: 10.5 }],
      lockedMap,
    );

    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.shortages).toEqual([
        {
          product_id: idTomato,
          product_name: 'Cà chua Beef Đà Lạt',
          sku: 'CUQ-001',
          unit: 'kg',
          requested_qty: 10.5,
          available_qty: 10,
        },
      ]);
    }
  });

  it('rejects inactive products and quantities below min_order_qty', () => {
    const idInactive = '44444444-4444-4444-8444-000000000001';
    const idBelowMin = '44444444-4444-4444-8444-000000000002';

    const lockedMap = new Map<string, LockedProductRow>([
      [idInactive, makeProduct({ id: idInactive, is_active: false })],
      [idBelowMin, makeProduct({ id: idBelowMin, min_order_qty: 1 })],
    ]);

    const plan = evaluateStockDeductionPlan(
      [
        { product_id: idInactive, quantity: 2 },
        { product_id: idBelowMin, quantity: 0.5 },
      ],
      lockedMap,
    );

    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.inactiveProducts).toHaveLength(1);
      expect(plan.belowMinOrder).toHaveLength(1);
    }
  });

  it('FR-08/FR-09: plans full stock restoration on order cancellation', () => {
    const idTomato = '44444444-4444-4444-8444-000000000006';
    const lockedMap = new Map<string, LockedProductRow>([
      [idTomato, makeProduct({ id: idTomato, stock_qty: 80 })],
    ]);

    const restorations = buildStockRestorationPlan(
      [{ product_id: idTomato, quantity: 20 }],
      lockedMap,
    );

    expect(restorations).toHaveLength(1);
    expect(restorations[0]?.stock_before).toBe(80);
    expect(restorations[0]?.change_qty).toBe(20);
    expect(restorations[0]?.stock_after).toBe(100);
  });
});
