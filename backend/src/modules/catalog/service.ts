import type { Pool } from 'pg';
import { withUserTx } from '../../db/tx';
import { NotFoundError } from '../../utils/errors';
import * as catalogRepo from './repository';
import type { ProductListQuery } from './schemas';

export async function getCategories(pool?: Pool): Promise<catalogRepo.CategoryDto[]> {
  return withUserTx(null, (client) => catalogRepo.listCategories(client), pool);
}

export async function getProducts(
  query: ProductListQuery,
  pool?: Pool,
): Promise<{
  data: catalogRepo.ProductDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}> {
  const { items, total } = await withUserTx(
    null,
    (client) => catalogRepo.listActiveProducts(client, query),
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

export async function getProductById(
  productId: string,
  pool?: Pool,
): Promise<catalogRepo.ProductDto> {
  const product = await withUserTx(
    null,
    (client) => catalogRepo.findActiveProductById(client, productId),
    pool,
  );
  if (!product) {
    throw new NotFoundError('Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng kinh doanh', 'PRODUCT_NOT_FOUND');
  }
  return product;
}
