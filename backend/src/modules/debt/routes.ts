import type { FastifyInstance } from 'fastify';
import {
  adminDebtListQuerySchema,
  recordDebtPaymentSchema,
  restaurantIdParamSchema,
} from './schemas';
import * as debtService from './service';

export async function registerDebtRoutes(app: FastifyInstance): Promise<void> {
  // FR-10 & AT-07: Restaurant views its own debt reconciliation
  app.get(
    '/debts/me',
    {
      preHandler: [app.authenticate, app.requireRole('restaurant')],
      schema: {
        tags: ['Debt'],
        summary: 'Nhà hàng xem tổng hợp và chi tiết công nợ 7 ngày của chính mình (FR-10, AT-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const data = await debtService.getMyDebt(request.authUser!, app.dbPool);
      return reply.code(200).send({ data });
    },
  );

  // FR-10: Admin views debt list across all restaurants
  app.get(
    '/admin/debts',
    {
      preHandler: [app.authenticate, app.requireRole('supplier_admin')],
      schema: {
        tags: ['Debt', 'Admin'],
        summary: 'Admin xem bảng tổng hợp công nợ tất cả nhà hàng (FR-10)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = adminDebtListQuerySchema.parse(request.query);
      const result = await debtService.listAdminDebts(request.authUser!, query, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  // FR-10: Export CSV (registered BEFORE /admin/debts/:restaurantId)
  app.get(
    '/admin/debts/export.csv',
    {
      preHandler: [app.authenticate, app.requireRole('supplier_admin')],
      schema: {
        tags: ['Debt', 'Admin'],
        summary: 'Xuất bảng đối soát công nợ định dạng CSV (FR-10)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const csv = await debtService.exportAdminDebtsCsv(request.authUser!, app.dbPool);
      const dateStamp = new Date().toISOString().slice(0, 10);
      return reply
        .code(200)
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="freshorder-cong-no-${dateStamp}.csv"`)
        .send(csv);
    },
  );

  // FR-10 & AT-07: Detailed restaurant debt by 7-day cycle
  app.get(
    '/admin/debts/:restaurantId',
    {
      preHandler: [app.authenticate, app.requireRole('supplier_admin')],
      schema: {
        tags: ['Debt', 'Admin'],
        summary: 'Chi tiết công nợ theo chu kỳ 7 ngày của một nhà hàng (FR-10, AT-07)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = restaurantIdParamSchema.parse(request.params);
      const data = await debtService.getAdminRestaurantDebtDetail(
        request.authUser!,
        params.restaurantId,
        app.dbPool,
      );
      return reply.code(200).send({ data });
    },
  );

  // FR-10: Record debt settlement payment (specific order or FIFO)
  app.post(
    '/admin/debts/:restaurantId/payments',
    {
      preHandler: [app.authenticate, app.requireRole('supplier_admin')],
      schema: {
        tags: ['Debt', 'Admin'],
        summary: 'Ghi nhận thanh toán công nợ cho nhà hàng (FR-10)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = restaurantIdParamSchema.parse(request.params);
      const body = recordDebtPaymentSchema.parse(request.body);
      const data = await debtService.recordRestaurantDebtPayment(
        request.authUser!,
        params.restaurantId,
        body,
        app.dbPool,
      );
      return reply.code(201).send({ data });
    },
  );
}
