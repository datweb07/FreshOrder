import type { FastifyInstance } from 'fastify';
import { inventoryLogQuerySchema } from './schemas';
import * as inventoryService from './service';

export async function registerInventoryRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/admin/inventory/logs',
    {
      preHandler: [app.authenticate, app.requireRole('supplier_admin')],
      schema: {
        tags: ['Admin'],
        summary: 'Lịch sử biến động tồn kho (nhập/xuất/hoàn/điều chỉnh) (FR-07, FR-09)',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = inventoryLogQuerySchema.parse(request.query);
      const result = await inventoryService.getInventoryLogs(request.authUser!, query, app.dbPool);
      return reply.code(200).send(result);
    },
  );
}
