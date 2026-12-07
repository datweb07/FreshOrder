import type { Pool } from 'pg';
import { getPool } from '../../db/pool';
import { NotFoundError } from '../../utils/errors';
import * as catalogRepo from './repository';
import type { ProductListQuery } from './schemas';

/**
 * Public catalog reads run directly on the non-BYPASSRLS pool with unset app.role
 * (PostgreSQL RLS fails closed to is_active = TRUE), saving 4 WAN round-trips per request (NFR-01).
 */
export async function getCategories(pool?: Pool): Promise<catalogRepo.CategoryDto[]> {
  return catalogRepo.listCategories(pool ?? getPool());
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
  const { items, total } = await catalogRepo.listActiveProducts(pool ?? getPool(), query);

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
  const product = await catalogRepo.findActiveProductById(pool ?? getPool(), productId);
  if (!product) {
    throw new NotFoundError(
      'Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng kinh doanh',
      'PRODUCT_NOT_FOUND',
    );
  }
  return product;
}
