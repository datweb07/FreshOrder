import type { FastifyInstance } from 'fastify';
import { productIdParamSchema, productListQuerySchema } from './schemas';
import * as catalogService from './service';

export async function registerCatalogRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/categories',
    {
      schema: {
        tags: ['Catalog'],
        summary: 'Danh sách nhóm sản phẩm (FR-02)',
      },
    },
    async (_request, reply) => {
      const categories = await catalogService.getCategories(app.dbPool);
      return reply.code(200).send({ data: categories });
    },
  );

  app.get(
    '/products',
    {
      schema: {
        tags: ['Catalog'],
        summary: 'Tìm kiếm & lọc danh mục sản phẩm sỉ cùng tồn kho khả dụng (FR-02)',
      },
    },
    async (request, reply) => {
      const query = productListQuerySchema.parse(request.query);
      const result = await catalogService.getProducts(query, app.dbPool);
      return reply.code(200).send(result);
    },
  );

  app.get(
    '/products/:id',
    {
      schema: {
        tags: ['Catalog'],
        summary: 'Chi tiết sản phẩm và tồn kho hiện tại (FR-02)',
      },
    },
    async (request, reply) => {
      const params = productIdParamSchema.parse(request.params);
      const product = await catalogService.getProductById(params.id, app.dbPool);
      return reply.code(200).send({ data: product });
    },
  );
}
