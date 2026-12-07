import type { FastifyInstance } from 'fastify';
import { markPaidBodySchema, orderIdParamSchema, sepayWebhookSchema } from './schemas';
import * as paymentsService from './service';

export async function registerPaymentRoutes(app: FastifyInstance): Promise<void> {
  // FR-06 & AT-04: Dynamic VietQR URL & payment status polling endpoint
  app.get(
    '/orders/:id/payment',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Payments'],
        summary: 'Lấy thông tin thanh toán & ảnh VietQR động cho đơn hàng (FR-06, AT-04)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = orderIdParamSchema.parse(request.params);
      const info = await paymentsService.getOrderPaymentInfo(
        request.authUser!,
        params.id,
        app.dbPool,
      );
      return reply.code(200).send({ data: info });
    },
  );

  // FR-06: SePay Webhook (Authorization: Apikey <SEPAY_API_KEY>, idempotent, HTTP 200 {"success": true})
  app.post(
    '/webhooks/sepay',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Webhook nhận biến động số dư từ SePay (FR-06, idempotent)',
        security: [{ sepayApikey: [] }],
      },
    },
    async (request, reply) => {
      paymentsService.verifySepayAuthorizationHeader(request.headers.authorization);
      const payload = sepayWebhookSchema.parse(request.body);
      const result = await paymentsService.handleSepayWebhook(payload, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  // FR-06: Supplier admin marks COD / manual transfer order as paid
  app.post(
    '/admin/orders/:id/mark-paid',
    {
      preHandler: [app.authenticate, app.requireRole('supplier_admin')],
      schema: {
        tags: ['Payments', 'Admin'],
        summary: 'Admin xác nhận đã thu tiền mặt (COD) hoặc chuyển khoản thủ công (FR-06)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const params = orderIdParamSchema.parse(request.params);
      const body = markPaidBodySchema.parse(request.body ?? {});
      const result = await paymentsService.markOrderPaidByAdmin(
        request.authUser!,
        params.id,
        body,
        app.dbPool,
      );
      return reply.code(200).send({ data: result });
    },
  );
}
