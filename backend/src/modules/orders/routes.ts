import type { FastifyInstance } from 'fastify';
import { createOrderSchema, listMyOrdersQuerySchema, orderIdParamSchema } from './schemas';
import * as ordersService from './service';

export async function registerOrderRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/orders/settings',
    {
      schema: {
        tags: ['Orders'],
        summary: 'Lấy cấu hình khung giờ giao và giờ chốt đơn (FR-05)',
      },
    },
    async (_request, reply) => {
      return reply.code(200).send({ data: ordersService.getOrderSettings() });
    },
  );

  // FR-03, FR-05, FR-06, FR-09: Create order in single ACID transaction with FOR UPDATE stock deduction
  app.post(
    '/orders',
    {
      preHandler: [app.authenticate, app.requireRole('restaurant')],
      schema: {
        tags: ['Orders'],
        summary: 'Tạo đơn đặt hàng B2B và trừ tồn kho tự động theo ACID (FR-03, FR-05, FR-09)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = createOrderSchema.parse(request.body);
      const created = await ordersService.createOrder(request.authUser!, body, app.dbPool);
      return reply.code(201).send({ data: created });
    },
  );

  // FR-10: List own order history
  app.get(
    '/orders',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Orders'],
        summary: 'Lịch sử đơn hàng của nhà hàng hiện tại (FR-10)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = listMyOrdersQuerySchema.parse(request.query);
      const result = await ordersService.listMyOrders(request.authUser!, query, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  // FR-10: Order details (RLS protected)
  app.get(
    '/orders/:id',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Orders'],
        summary: 'Chi tiết một đơn hàng (FR-10)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = orderIdParamSchema.parse(request.params);
      const order = await ordersService.getOrderById(request.authUser!, params.id, app.dbPool);
      return reply.code(200).send({ data: order });
    },
  );

  // FR-04, AT-03: 1-Click Re-order with latest prices and live stock checks
  app.post(
    '/orders/:id/reorder',
    {
      preHandler: [app.authenticate, app.requireRole('restaurant')],
      schema: {
        tags: ['Orders'],
        summary: '1-Click Re-order: nạp lại món từ đơn cũ với giá mới nhất & kiểm tra tồn (FR-04, AT-03)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = orderIdParamSchema.parse(request.params);
      const preview = await ordersService.buildReorderPreview(
        request.authUser!,
        params.id,
        app.dbPool,
      );
      return reply.code(200).send({ data: preview });
    },
  );
}
