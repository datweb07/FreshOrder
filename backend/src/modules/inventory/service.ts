import type { Pool, PoolClient } from 'pg';
import { withUserTx, type TxUserContext } from '../../db/tx';
import { sortByProductIdAsc } from '../../utils/calculations';
import {
  InsufficientStockError,
  NotFoundError,
  ValidationError,
  type StockShortageItem,
} from '../../utils/errors';
import * as inventoryRepo from './repository';
import type { InventoryLogQuery } from './schemas';

export interface RequestedStockItem {
  product_id: string;
  quantity: number;
}

export interface PlannedStockMutation {
  product_id: string;
  stock_before: number;
  change_qty: number;
  stock_after: number;
  product: inventoryRepo.LockedProductRow;
}

function roundQty2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Pure domain logic (unit-testable): validates availability, active status,
 * and min_order_qty against locked product snapshots, returning exact stock
 * deductions ordered by product_id ASC or a detailed shortage list.
 */
export function evaluateStockDeductionPlan(
  requestedItems: readonly RequestedStockItem[],
  lockedMap: ReadonlyMap<string, inventoryRepo.LockedProductRow>,
): {
  ok: true;
  mutations: PlannedStockMutation[];
} | {
  ok: false;
  missingIds: string[];
  inactiveProducts: Array<{ product_id: string; product_name: string; sku: string }>;
  belowMinOrder: Array<{
    product_id: string;
    product_name: string;
    requested_qty: number;
    min_order_qty: number;
  }>;
  shortages: StockShortageItem[];
} {
  const sorted = sortByProductIdAsc(requestedItems);
  const missingIds: string[] = [];
  const inactiveProducts: Array<{ product_id: string; product_name: string; sku: string }> = [];
  const belowMinOrder: Array<{
    product_id: string;
    product_name: string;
    requested_qty: number;
    min_order_qty: number;
  }> = [];
  const shortages: StockShortageItem[] = [];
  const mutations: PlannedStockMutation[] = [];

  for (const item of sorted) {
    const product = lockedMap.get(item.product_id);
    if (!product) {
      missingIds.push(item.product_id);
      continue;
    }
    if (!product.is_active) {
      inactiveProducts.push({
        product_id: product.id,
        product_name: product.name,
        sku: product.sku,
      });
      continue;
    }
    const reqScaled = Math.round(item.quantity * 100);
    const minScaled = Math.round(product.min_order_qty * 100);
    const availScaled = Math.round(product.stock_qty * 100);

    if (reqScaled < minScaled) {
      belowMinOrder.push({
        product_id: product.id,
        product_name: product.name,
        requested_qty: item.quantity,
        min_order_qty: product.min_order_qty,
      });
      continue;
    }

    if (reqScaled > availScaled) {
      shortages.push({
        product_id: product.id,
        product_name: product.name,
        sku: product.sku,
        unit: product.unit,
        requested_qty: item.quantity,
        available_qty: product.stock_qty,
      });
      continue;
    }

    const stockAfter = (availScaled - reqScaled) / 100;
    mutations.push({
      product_id: product.id,
      stock_before: product.stock_qty,
      change_qty: roundQty2(-item.quantity),
      stock_after: stockAfter,
      product,
    });
  }

  if (
    missingIds.length > 0 ||
    inactiveProducts.length > 0 ||
    belowMinOrder.length > 0 ||
    shortages.length > 0
  ) {
    return { ok: false, missingIds, inactiveProducts, belowMinOrder, shortages };
  }

  return { ok: true, mutations };
}

/**
 * Pure domain logic (unit-testable): plans deterministic stock restoration
 * for cancelled/rejected orders (FR-08, FR-09).
 */
export function buildStockRestorationPlan(
  orderItems: readonly RequestedStockItem[],
  lockedMap: ReadonlyMap<string, inventoryRepo.LockedProductRow>,
): PlannedStockMutation[] {
  const sorted = sortByProductIdAsc(orderItems);
  const mutations: PlannedStockMutation[] = [];

  for (const item of sorted) {
    const product = lockedMap.get(item.product_id);
    if (!product) {
      throw new NotFoundError(`Không tìm thấy sản phẩm ${item.product_id} để hoàn kho`);
    }
    const beforeScaled = Math.round(product.stock_qty * 100);
    const restoreScaled = Math.round(item.quantity * 100);
    mutations.push({
      product_id: product.id,
      stock_before: product.stock_qty,
      change_qty: roundQty2(item.quantity),
      stock_after: (beforeScaled + restoreScaled) / 100,
      product,
    });
  }

  return mutations;
}

/**
 * Applies planned order stock deductions & inventory audit logs inside an active ACID transaction.
 */
export async function applyOrderStockDeductionsTx(
  client: PoolClient,
  params: {
    mutations: readonly PlannedStockMutation[];
    orderId: string;
    orderCode: string;
    userId: string;
  },
): Promise<void> {
  await inventoryRepo.batchUpdateProductStocks(
    client,
    params.mutations.map((m) => ({
      productId: m.product_id,
      newStockQty: m.stock_after,
    })),
  );

  await inventoryRepo.batchInsertInventoryLogs(
    client,
    params.mutations.map((m) => ({
      productId: m.product_id,
      changeQty: m.change_qty,
      stockBefore: m.stock_before,
      stockAfter: m.stock_after,
      reason: 'order',
      note: `Trừ kho cho đơn hàng ${params.orderCode}`,
      orderId: params.orderId,
      createdBy: params.userId,
    })),
  );
}

/**
 * Restores stock for all items of a cancelled order inside an active ACID transaction.
 */
export async function restoreOrderStockTx(
  client: PoolClient,
  params: {
    items: readonly RequestedStockItem[];
    orderId: string;
    orderCode: string;
    adminUserId: string;
    cancelReason: string;
  },
): Promise<void> {
  if (params.items.length === 0) return;

  const lockedMap = await inventoryRepo.lockProductsForUpdate(
    client,
    params.items.map((i) => i.product_id),
  );
  const mutations = buildStockRestorationPlan(params.items, lockedMap);

  await inventoryRepo.batchUpdateProductStocks(
    client,
    mutations.map((m) => ({
      productId: m.product_id,
      newStockQty: m.stock_after,
    })),
  );

  await inventoryRepo.batchInsertInventoryLogs(
    client,
    mutations.map((m) => ({
      productId: m.product_id,
      changeQty: m.change_qty,
      stockBefore: m.stock_before,
      stockAfter: m.stock_after,
      reason: 'cancel',
      note: `Hoàn kho hủy đơn ${params.orderCode}: ${params.cancelReason}`,
      orderId: params.orderId,
      createdBy: params.adminUserId,
    })),
  );
}

/**
 * Admin stock adjustment/restock inside an active ACID transaction (FR-07).
 */
export async function adjustProductStockTx(
  client: PoolClient,
  params: {
    productId: string;
    deltaQty: number;
    reason: 'restock' | 'adjust';
    note: string | null;
    adminUserId: string;
  },
): Promise<{
  product_id: string;
  stock_before: number;
  change_qty: number;
  stock_after: number;
}> {
  const lockedMap = await inventoryRepo.lockProductsForUpdate(client, [params.productId]);
  const product = lockedMap.get(params.productId);
  if (!product) {
    throw new NotFoundError('Không tìm thấy sản phẩm để điều chỉnh tồn kho', 'PRODUCT_NOT_FOUND');
  }

  const beforeScaled = Math.round(product.stock_qty * 100);
  const deltaScaled = Math.round(params.deltaQty * 100);
  if (deltaScaled === 0) {
    throw new ValidationError('Số lượng điều chỉnh tồn kho phải khác 0');
  }
  const afterScaled = beforeScaled + deltaScaled;
  if (afterScaled < 0) {
    throw new InsufficientStockError([
      {
        product_id: product.id,
        product_name: product.name,
        sku: product.sku,
        unit: product.unit,
        requested_qty: Math.abs(params.deltaQty),
        available_qty: product.stock_qty,
      },
    ]);
  }

  const stockAfter = afterScaled / 100;
  const changeQty = deltaScaled / 100;

  await inventoryRepo.updateProductStock(client, product.id, stockAfter);
  await inventoryRepo.insertInventoryLog(client, {
    productId: product.id,
    changeQty,
    stockBefore: product.stock_qty,
    stockAfter,
    reason: params.reason,
    note: params.note,
    orderId: null,
    createdBy: params.adminUserId,
  });

  return {
    product_id: product.id,
    stock_before: product.stock_qty,
    change_qty: changeQty,
    stock_after: stockAfter,
  };
}

export async function getInventoryLogs(
  admin: TxUserContext,
  query: InventoryLogQuery,
  pool?: Pool,
) {
  const { items, total } = await withUserTx(
    admin,
    (client) => inventoryRepo.listInventoryLogs(client, query),
    pool,
  );
  return {
    data: items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
