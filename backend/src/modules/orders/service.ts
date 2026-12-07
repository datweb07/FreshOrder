import type { Pool } from 'pg';
import { getEnv } from '../../config/env';
import { withUserTx, type TxUserContext } from '../../db/tx';
import {
  ALLOWED_DELIVERY_SLOTS,
  buildVietQrUrl,
  calculateLineTotal,
  calculateLineWeightKg,
  calculateOrderTotals,
  getVietnamNow,
} from '../../utils/calculations';
import {
  ConflictError,
  ForbiddenError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
} from '../../utils/errors';
import * as inventoryRepo from '../inventory/repository';
import * as inventoryService from '../inventory/service';
import * as ordersRepo from './repository';
import type { CreateOrderInput, ListMyOrdersQuery } from './schemas';

export function getOrderSettings() {
  const env = getEnv();
  const vnNow = getVietnamNow();
  return {
    cutoff_hour: env.ORDER_CUTOFF_HOUR,
    delivery_slots: ALLOWED_DELIVERY_SLOTS,
    server_vn_date: vnNow.dateStr,
    server_vn_hour: vnNow.hour,
  };
}

export async function createOrder(
  user: TxUserContext,
  input: CreateOrderInput,
  pool?: Pool,
) {
  if (user.role !== 'restaurant') {
    throw new ForbiddenError('Chỉ tài khoản nhà hàng mới có thể tạo đơn đặt hàng');
  }

  const env = getEnv();
  const vnNow = getVietnamNow();

  if (input.delivery_date < vnNow.dateStr) {
    throw new ValidationError('Ngày giao hàng không được ở trong quá khứ');
  }

  if (input.delivery_date === vnNow.dateStr && vnNow.hour >= env.ORDER_CUTOFF_HOUR) {
    throw new ValidationError(
      `Đã quá giờ chốt đơn giao trong ngày (trước ${String(env.ORDER_CUTOFF_HOUR).padStart(2, '0')}:00). Vui lòng chọn ngày giao tiếp theo.`,
      { code: 'ORDER_PAST_CUTOFF', cutoff_hour: env.ORDER_CUTOFF_HOUR },
    );
  }

  return withUserTx(
    user,
    async (client) => {
      // 1. Fetch restaurant profile (acquire FOR UPDATE lock ONLY for debt orders to guard credit_limit)
      const restaurant = await ordersRepo.findRestaurantForUser(
        client,
        user.id,
        input.payment_method === 'debt',
      );
      if (!restaurant) {
        throw new NotFoundError('Không tìm thấy hồ sơ nhà hàng gắn với tài khoản này');
      }

      // 2. Lock all requested products deterministically by id ASC (FR-09: deadlock-free)
      const lockedMap = await inventoryRepo.lockProductsForUpdate(
        client,
        input.items.map((i) => i.product_id),
      );

      // 3. Validate availability, active flags, min_order_qty against locked DB rows
      const plan = inventoryService.evaluateStockDeductionPlan(input.items, lockedMap);
      if (!plan.ok) {
        if (plan.shortages.length > 0) {
          throw new InsufficientStockError(plan.shortages);
        }
        if (plan.missingIds.length > 0 || plan.inactiveProducts.length > 0) {
          throw new ValidationError('Một số sản phẩm không tồn tại hoặc đã ngừng kinh doanh', {
            missing_ids: plan.missingIds,
            inactive_products: plan.inactiveProducts,
          });
        }
        throw new ValidationError('Một số sản phẩm chưa đạt số lượng đặt tối thiểu', {
          below_min_order: plan.belowMinOrder,
        });
      }

      // 4. Server-side price & total kg computation (NEVER trust client prices!)
      const totals = calculateOrderTotals(
        plan.mutations.map((m) => ({
          quantity: Math.abs(m.change_qty),
          unitPrice: m.product.price,
          weightKgPerUnit: m.product.weight_kg_per_unit,
        })),
      );

      // 5. Validate 7-day credit limit if payment_method === 'debt' (FR-06)
      if (input.payment_method === 'debt') {
        if (restaurant.credit_limit <= 0) {
          throw new ValidationError(
            'Nhà hàng chưa được cấp hạn mức công nợ gối đầu 7 ngày. Vui lòng chọn COD hoặc VietQR.',
            { code: 'DEBT_NOT_ENABLED' },
          );
        }
        const creditSummary = await ordersRepo.getAvailableCreditForRestaurant(
          client,
          restaurant.id,
        );
        const availableCredit = creditSummary?.available_credit ?? restaurant.credit_limit;
        if (totals.totalAmount > availableCredit) {
          throw new ConflictError(
            'CREDIT_LIMIT_EXCEEDED',
            'Tổng giá trị đơn hàng vượt quá hạn mức công nợ khả dụng của nhà hàng.',
            {
              credit_limit: restaurant.credit_limit,
              available_credit: availableCredit,
              required_amount: totals.totalAmount,
            },
          );
        }
      }

      // 6. Insert order header with atomic sequence-generated order_code (FO-1005, ...)
      const order = await ordersRepo.insertOrderWithGeneratedCode(client, {
        restaurantId: restaurant.id,
        deliveryDate: input.delivery_date,
        deliverySlot: input.delivery_slot,
        totalAmount: totals.totalAmount,
        totalWeightKg: totals.totalWeightKg,
        paymentMethod: input.payment_method,
        note: input.note ?? null,
      });

      // 7. Batch-insert order line snapshots
      const itemIdByProduct = await ordersRepo.batchInsertOrderItems(
        client,
        plan.mutations.map((mutation, idx) => ({
          orderId: order.id,
          productId: mutation.product_id,
          quantity: Math.abs(mutation.change_qty),
          unitPrice: mutation.product.price,
          weightKgPerUnit: mutation.product.weight_kg_per_unit,
          lineTotal: totals.lines[idx]!.lineTotal,
        })),
      );

      // 8. Deduct product stock and log to inventory_logs inside the SAME transaction
      await inventoryService.applyOrderStockDeductionsTx(client, {
        mutations: plan.mutations,
        orderId: order.id,
        orderCode: order.order_code,
        userId: user.id,
      });

      const items: ordersRepo.OrderItemDto[] = plan.mutations.map((mutation, idx) => ({
        id: itemIdByProduct.get(mutation.product_id) ?? '',
        order_id: order.id,
        product_id: mutation.product_id,
        product_name: mutation.product.name,
        product_sku: mutation.product.sku,
        product_unit: mutation.product.unit,
        product_image_url: mutation.product.image_url,
        quantity: Math.abs(mutation.change_qty),
        unit_price: mutation.product.price,
        weight_kg_per_unit: mutation.product.weight_kg_per_unit,
        line_total: totals.lines[idx]!.lineTotal,
      }));

      let vietqr: {
        bank_id: string;
        account_no: string;
        account_name: string;
        amount: number;
        add_info: string;
        qr_url: string;
      } | null = null;

      if (order.payment_method === 'vietqr') {
        const built = buildVietQrUrl({
          bankId: env.BANK_ID,
          accountNo: env.ACCOUNT_NO,
          accountName: env.ACCOUNT_NAME,
          amount: order.total_amount,
          orderCode: order.order_code,
        });
        vietqr = {
          bank_id: env.BANK_ID,
          account_no: env.ACCOUNT_NO,
          account_name: env.ACCOUNT_NAME,
          amount: order.total_amount,
          add_info: built.addInfo,
          qr_url: built.qrUrl,
        };
      }

      return {
        ...order,
        restaurant_name: restaurant.name,
        item_count: items.length,
        items,
        ...(vietqr ? { vietqr } : {}),
      };
    },
    pool,
  );
}

export async function listMyOrders(
  user: TxUserContext,
  query: ListMyOrdersQuery,
  pool?: Pool,
) {
  const { items, total } = await withUserTx(
    user,
    (client) => ordersRepo.listOrdersForCurrentUser(client, query),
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

export async function getOrderById(
  user: TxUserContext,
  orderId: string,
  pool?: Pool,
): Promise<ordersRepo.OrderDetailDto> {
  const order = await withUserTx(
    user,
    (client) => ordersRepo.findOrderDetailById(client, orderId),
    pool,
  );
  if (!order) {
    throw new NotFoundError('Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
  }
  return order;
}

/**
 * FR-04 & AT-03: 1-Click Re-order
 * Loads items from a previous order using LATEST wholesale prices and live stock.
 * Automatically adjusts quantities if stock is lower than previous order and warns clearly.
 */
export async function buildReorderPreview(
  user: TxUserContext,
  orderId: string,
  pool?: Pool,
) {
  const source = await withUserTx(
    user,
    (client) => ordersRepo.findReorderSourceItems(client, orderId),
    pool,
  );

  if (!source) {
    throw new NotFoundError('Không tìm thấy đơn hàng cũ để đặt lại', 'ORDER_NOT_FOUND');
  }

  const warnings: string[] = [];
  let availableCount = 0;
  let adjustedCount = 0;
  let unavailableCount = 0;
  let estimatedTotalAmount = 0;
  let estimatedTotalGrams = 0;

  const items = source.items.map((item) => {
    const priceChanged = item.current_price !== item.old_unit_price;
    let status: 'available' | 'adjusted' | 'out_of_stock' | 'inactive' = 'available';
    let suggestedQty = item.old_quantity;
    let warning: string | null = null;

    if (!item.is_active) {
      status = 'inactive';
      suggestedQty = 0;
      unavailableCount += 1;
      warning = `${item.product_name} hiện đã ngừng kinh doanh và được bỏ qua.`;
      warnings.push(warning);
    } else if (item.current_stock_qty <= 0) {
      status = 'out_of_stock';
      suggestedQty = 0;
      unavailableCount += 1;
      warning = `${item.product_name} hiện đã hết hàng trong kho.`;
      warnings.push(warning);
    } else if (item.current_stock_qty < item.old_quantity) {
      status = 'adjusted';
      suggestedQty = item.current_stock_qty;
      adjustedCount += 1;
      warning = `${item.product_name} chỉ còn tồn ${item.current_stock_qty} ${item.product_unit} (đã điều chỉnh từ ${item.old_quantity}).`;
      warnings.push(warning);
    } else {
      availableCount += 1;
    }

    if (priceChanged && suggestedQty > 0) {
      warnings.push(
        `${item.product_name} đã cập nhật giá sỉ mới: ${item.current_price.toLocaleString('vi-VN')} ₫ (trước đây ${item.old_unit_price.toLocaleString('vi-VN')} ₫).`,
      );
    }

    const lineTotal = suggestedQty > 0 ? calculateLineTotal(suggestedQty, item.current_price) : 0;
    const lineWeightKg =
      suggestedQty > 0 ? calculateLineWeightKg(suggestedQty, item.weight_kg_per_unit) : 0;

    estimatedTotalAmount += lineTotal;
    estimatedTotalGrams += Math.round(lineWeightKg * 1000);

    return {
      product_id: item.product_id,
      product_name: item.product_name,
      product_sku: item.product_sku,
      unit: item.product_unit,
      image_url: item.product_image_url,
      old_quantity: item.old_quantity,
      suggested_quantity: suggestedQty,
      old_unit_price: item.old_unit_price,
      current_price: item.current_price,
      price_changed: priceChanged,
      available_stock: item.current_stock_qty,
      weight_kg_per_unit: item.weight_kg_per_unit,
      min_order_qty: item.min_order_qty,
      line_total: lineTotal,
      line_weight_kg: lineWeightKg,
      status,
      warning,
    };
  });

  return {
    source_order_id: orderId,
    source_order_code: source.orderCode,
    items,
    warnings,
    summary: {
      total_items: items.length,
      available_items: availableCount,
      adjusted_items: adjustedCount,
      unavailable_items: unavailableCount,
      estimated_total_amount: estimatedTotalAmount,
      estimated_total_weight_kg: estimatedTotalGrams / 1000,
    },
  };
}
