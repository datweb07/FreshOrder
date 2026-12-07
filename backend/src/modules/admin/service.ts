import type { Pool } from 'pg';
import { withUserTx, type TxUserContext } from '../../db/tx';
import { canTransitionOrderStatus } from '../../utils/calculations';
import { ConflictError, NotFoundError } from '../../utils/errors';
import * as inventoryRepo from '../inventory/repository';
import * as inventoryService from '../inventory/service';
import * as adminRepo from './repository';
import type {
  AdminOrdersQuery,
  AdminProductsQuery,
  CancelOrderInput,
  CreateProductInput,
  StockAdjustInput,
  UpdateOrderStatusInput,
  UpdateProductInput,
  UpdateProductPriceInput,
} from './schemas';

export async function getDashboard(admin: TxUserContext, pool?: Pool) {
  return withUserTx(admin, (client) => adminRepo.getDashboardData(client), pool);
}

export async function listOrders(
  admin: TxUserContext,
  query: AdminOrdersQuery,
  pool?: Pool,
) {
  const { items, total } = await withUserTx(
    admin,
    (client) => adminRepo.listAdminOrders(client, query),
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

export async function getOrderDetail(admin: TxUserContext, orderId: string, pool?: Pool) {
  const detail = await withUserTx(
    admin,
    (client) => adminRepo.findAdminOrderDetail(client, orderId),
    pool,
  );
  if (!detail) {
    throw new NotFoundError('Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
  }
  return detail;
}

/**
 * FR-08 & AT-05: Admin approves / advances order status along valid transitions.
 * Supports optimistic locking via expected_version for concurrent admin edits.
 */
export async function transitionOrderStatus(
  admin: TxUserContext,
  orderId: string,
  input: UpdateOrderStatusInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const current = await adminRepo.lockOrderById(client, orderId);
      if (!current) {
        throw new NotFoundError('Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }

      if (input.expected_version !== undefined && current.version !== input.expected_version) {
        throw new ConflictError(
          'ORDER_VERSION_CONFLICT',
          'Đơn hàng vừa được cập nhật bởi người khác. Vui lòng tải lại dữ liệu mới nhất.',
          { current_status: current.status, current_version: current.version },
        );
      }

      if (!canTransitionOrderStatus(current.status, input.status)) {
        throw new ConflictError(
          'INVALID_STATUS_TRANSITION',
          `Không thể chuyển đơn hàng ${current.order_code} từ trạng thái "${current.status}" sang "${input.status}".`,
          { current_status: current.status, target_status: input.status },
        );
      }

      await adminRepo.updateOrderStatus(client, orderId, input.status);
      return adminRepo.findAdminOrderDetail(client, orderId);
    },
    pool,
  );
}

/**
 * FR-08 & FR-09: Admin cancels/rejects order with mandatory reason.
 * Restores product stock atomically inside the SAME transaction and logs to inventory_logs.
 * Idempotent if the order is already cancelled.
 */
export async function cancelOrder(
  admin: TxUserContext,
  orderId: string,
  input: CancelOrderInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const current = await adminRepo.lockOrderById(client, orderId);
      if (!current) {
        throw new NotFoundError('Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }

      if (current.status === 'cancelled') {
        const detail = await adminRepo.findAdminOrderDetail(client, orderId);
        return {
          already_cancelled: true,
          order: detail,
        };
      }

      if (input.expected_version !== undefined && current.version !== input.expected_version) {
        throw new ConflictError(
          'ORDER_VERSION_CONFLICT',
          'Đơn hàng vừa được cập nhật bởi người khác. Vui lòng tải lại dữ liệu mới nhất.',
          { current_status: current.status, current_version: current.version },
        );
      }

      if (!canTransitionOrderStatus(current.status, 'cancelled')) {
        throw new ConflictError(
          'ORDER_CANNOT_BE_CANCELLED',
          `Không thể hủy đơn hàng ${current.order_code} đang ở trạng thái "${current.status}".`,
          { current_status: current.status },
        );
      }

      const itemsToRestore = await adminRepo.getRawOrderItemsForRestore(client, orderId);

      await adminRepo.markOrderCancelled(client, orderId, input.reason);
      await inventoryService.restoreOrderStockTx(client, {
        items: itemsToRestore,
        orderId: current.id,
        orderCode: current.order_code,
        adminUserId: admin.id,
        cancelReason: input.reason,
      });

      const detail = await adminRepo.findAdminOrderDetail(client, orderId);
      return {
        already_cancelled: false,
        restored_items_count: itemsToRestore.length,
        order: detail,
      };
    },
    pool,
  );
}

export async function listProducts(
  admin: TxUserContext,
  query: AdminProductsQuery,
  pool?: Pool,
) {
  const { items, total } = await withUserTx(
    admin,
    (client) => adminRepo.listAdminProducts(client, query),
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

export async function createProduct(
  admin: TxUserContext,
  input: CreateProductInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const productId = await adminRepo.insertProduct(client, input);
      if (input.stock_qty > 0) {
        await inventoryRepo.insertInventoryLog(client, {
          productId,
          changeQty: input.stock_qty,
          stockBefore: 0,
          stockAfter: input.stock_qty,
          reason: 'restock',
          note: 'Nhập tồn khởi tạo khi tạo sản phẩm mới',
          orderId: null,
          createdBy: admin.id,
        });
      }
      return adminRepo.findAdminProductById(client, productId);
    },
    pool,
  );
}

export async function updateProduct(
  admin: TxUserContext,
  productId: string,
  input: UpdateProductInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const found = await adminRepo.updateProductFields(client, productId, input);
      if (!found) {
        throw new NotFoundError('Không tìm thấy sản phẩm', 'PRODUCT_NOT_FOUND');
      }
      const product = await adminRepo.findAdminProductById(client, productId);
      if (!product) {
        throw new NotFoundError('Không tìm thấy sản phẩm', 'PRODUCT_NOT_FOUND');
      }
      return product;
    },
    pool,
  );
}

export async function hideProduct(admin: TxUserContext, productId: string, pool?: Pool) {
  return withUserTx(
    admin,
    async (client) => {
      const updated = await adminRepo.softDeactivateProduct(client, productId);
      if (!updated) {
        throw new NotFoundError('Không tìm thấy sản phẩm', 'PRODUCT_NOT_FOUND');
      }
      return adminRepo.findAdminProductById(client, productId);
    },
    pool,
  );
}

export async function updateProductPrice(
  admin: TxUserContext,
  productId: string,
  input: UpdateProductPriceInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const updated = await adminRepo.updateProductPrice(client, productId, input.price);
      if (!updated) {
        throw new NotFoundError('Không tìm thấy sản phẩm', 'PRODUCT_NOT_FOUND');
      }
      return adminRepo.findAdminProductById(client, productId);
    },
    pool,
  );
}

export async function adjustProductStock(
  admin: TxUserContext,
  productId: string,
  input: StockAdjustInput,
  pool?: Pool,
) {
  return withUserTx(
    admin,
    async (client) => {
      const adjustment = await inventoryService.adjustProductStockTx(client, {
        productId,
        deltaQty: input.delta_qty,
        reason: input.reason,
        note: input.note ?? null,
        adminUserId: admin.id,
      });
      const product = await adminRepo.findAdminProductById(client, productId);
      return {
        adjustment,
        product,
      };
    },
    pool,
  );
}
