import type { FastifyInstance } from 'fastify';
import {
  adminOrdersQuerySchema,
  adminProductsQuerySchema,
  cancelOrderSchema,
  createProductSchema,
  stockAdjustSchema,
  updateOrderStatusSchema,
  updateProductPriceSchema,
  updateProductSchema,
  uuidParamSchema,
} from './schemas';
import * as adminService from './service';

export async function registerAdminRoutes(app: FastifyInstance): Promise<void> {
  const adminGuard = [app.authenticate, app.requireRole('supplier_admin')];

  // Dashboard (Màn hình 9)
  app.get(
    '/admin/dashboard',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Thống kê tổng quan Dashboard NCC: doanh thu 7 ngày, trạng thái đơn, sắp hết hàng',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const data = await adminService.getDashboard(request.authUser!, app.dbPool);
      return reply.code(200).send({ data });
    },
  );

  // FR-08: Orders management
  app.get(
    '/admin/orders',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Danh sách tất cả đơn hàng B2B với bộ lọc trạng thái/ngày/tìm kiếm (FR-08)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = adminOrdersQuerySchema.parse(request.query);
      const result = await adminService.listOrders(request.authUser!, query, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  app.get(
    '/admin/orders/:id',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Chi tiết đơn hàng phía Admin (kèm liên hệ nhà hàng & lịch sử thanh toán)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const data = await adminService.getOrderDetail(request.authUser!, params.id, app.dbPool);
      return reply.code(200).send({ data });
    },
  );

  app.patch(
    '/admin/orders/:id/status',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Duyệt đơn / chuyển trạng thái hợp lệ (pending → confirmed → delivering → delivered) (FR-08, AT-05)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const body = updateOrderStatusSchema.parse(request.body);
      const data = await adminService.transitionOrderStatus(
        request.authUser!,
        params.id,
        body,
        app.dbPool,
      );
      return reply.code(200).send({ data });
    },
  );

  app.post(
    '/admin/orders/:id/cancel',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Hủy/từ chối đơn (bắt buộc lý do) và hoàn kho tự động theo ACID (FR-08, FR-09)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const body = cancelOrderSchema.parse(request.body);
      const data = await adminService.cancelOrder(request.authUser!, params.id, body, app.dbPool);
      return reply.code(200).send({ data });
    },
  );

  // FR-07: Products, daily wholesale prices & stock adjustments
  app.get(
    '/admin/products',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Quản lý toàn bộ sản phẩm (bao gồm sản phẩm đang ẩn) (FR-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = adminProductsQuerySchema.parse(request.query);
      const result = await adminService.listProducts(request.authUser!, query, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  app.post(
    '/admin/products',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Thêm sản phẩm mới vào danh mục (FR-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = createProductSchema.parse(request.body);
      const data = await adminService.createProduct(request.authUser!, body, app.dbPool);
      return reply.code(201).send({ data });
    },
  );

  app.put(
    '/admin/products/:id',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Cập nhật thông tin hoặc bật/tắt hiển thị sản phẩm (FR-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const body = updateProductSchema.parse(request.body);
      const data = await adminService.updateProduct(request.authUser!, params.id, body, app.dbPool);
      return reply.code(200).send({ data });
    },
  );

  app.delete(
    '/admin/products/:id',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Ẩn sản phẩm khỏi B2B Portal (soft-delete is_active = false) (FR-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const data = await adminService.hideProduct(request.authUser!, params.id, app.dbPool);
      return reply.code(200).send({ data });
    },
  );

  app.patch(
    '/admin/products/:id/price',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Cập nhật giá sỉ theo ngày cho sản phẩm (FR-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const body = updateProductPriceSchema.parse(request.body);
      const data = await adminService.updateProductPrice(
        request.authUser!,
        params.id,
        body,
        app.dbPool,
      );
      return reply.code(200).send({ data });
    },
  );

  app.post(
    '/admin/products/:id/stock-adjust',
    {
      preHandler: adminGuard,
      schema: {
        tags: ['Admin'],
        summary: 'Nhập kho hoặc điều chỉnh tồn kho (ghi nhận inventory_logs theo ACID) (FR-07, FR-09)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = uuidParamSchema.parse(request.params);
      const body = stockAdjustSchema.parse(request.body);
      const data = await adminService.adjustProductStock(
        request.authUser!,
        params.id,
        body,
        app.dbPool,
      );
      return reply.code(200).send({ data });
    },
  );
}
