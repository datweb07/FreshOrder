import { z } from 'zod';

export const productListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  certification: z.enum(['VietGAP', 'GlobalGAP', 'HACCP']).optional(),
  in_stock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  sort: z
    .enum(['name_asc', 'price_asc', 'price_desc', 'stock_desc', 'newest'])
    .default('name_asc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

export const productIdParamSchema = z.object({
  id: z.string().uuid('Mã sản phẩm (UUID) không hợp lệ'),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;
