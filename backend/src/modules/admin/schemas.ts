import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Mã định danh (UUID) không hợp lệ'),
});

export const adminOrdersQuerySchema = z.object({
  status: z.enum(['pending', 'confirmed', 'delivering', 'delivered', 'cancelled']).optional(),
  payment_status: z.enum(['unpaid', 'paid', 'refunded']).optional(),
  payment_method: z.enum(['cod', 'vietqr', 'debt']).optional(),
  delivery_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  date_from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  date_to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['confirmed', 'delivering', 'delivered'], {
    errorMap: () => ({
      message: 'Trạng thái chuyển đổi hợp lệ là confirmed, delivering hoặc delivered (hủy đơn dùng endpoint /cancel)',
    }),
  }),
  expected_version: z.number().int().positive().optional(),
});

export const cancelOrderSchema = z
  .object({
    reason: z.string().trim().min(3, 'Lý do hủy đơn phải có ít nhất 3 ký tự').max(500).optional(),
    cancel_reason: z.string().trim().min(3, 'Lý do hủy đơn phải có ít nhất 3 ký tự').max(500).optional(),
    expected_version: z.number().int().positive().optional(),
  })
  .transform((val) => ({
    reason: (val.reason ?? val.cancel_reason ?? '').trim(),
    expected_version: val.expected_version,
  }))
  .refine((val) => val.reason.length >= 3, {
    message: 'Bắt buộc nhập lý do hủy/từ chối đơn (tối thiểu 3 ký tự)',
    path: ['reason'],
  });

export const adminProductsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  is_active: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  low_stock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const createProductSchema = z.object({
  category_id: z.string().uuid('Mã danh mục không hợp lệ'),
  name: z.string().trim().min(2, 'Tên sản phẩm tối thiểu 2 ký tự').max(200),
  sku: z
    .string()
    .trim()
    .min(2, 'Mã SKU tối thiểu 2 ký tự')
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/, 'Mã SKU chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới'),
  description: z.string().trim().max(2000).optional().nullable(),
  image_url: z.string().trim().url('URL ảnh không hợp lệ').max(1000).optional().nullable(),
  unit: z.enum(['kg', 'bó', 'khay', 'thùng']),
  weight_kg_per_unit: z.number().positive('Khối lượng quy đổi phải lớn hơn 0').max(1000),
  price: z.number().int('Giá sỉ phải là số nguyên VND').nonnegative('Giá sỉ không được âm'),
  stock_qty: z.number().nonnegative('Tồn kho không được âm').max(100_000).default(0),
  low_stock_threshold: z.number().nonnegative().max(100_000).default(10),
  min_order_qty: z.number().positive('Số lượng tối thiểu phải lớn hơn 0').max(1000).default(0.5),
  certification: z.enum(['VietGAP', 'GlobalGAP', 'HACCP']),
  origin: z.string().trim().min(2, 'Vui lòng nhập xuất xứ').max(150),
  is_active: z.boolean().default(true),
});

export const updateProductSchema = z.object({
  category_id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(200).optional(),
  sku: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  image_url: z.string().trim().url('URL ảnh không hợp lệ').max(1000).optional().nullable(),
  unit: z.enum(['kg', 'bó', 'khay', 'thùng']).optional(),
  weight_kg_per_unit: z.number().positive().max(1000).optional(),
  price: z.number().int().nonnegative().optional(),
  low_stock_threshold: z.number().nonnegative().max(100_000).optional(),
  min_order_qty: z.number().positive().max(1000).optional(),
  certification: z.enum(['VietGAP', 'GlobalGAP', 'HACCP']).optional(),
  origin: z.string().trim().min(2).max(150).optional(),
  is_active: z.boolean().optional(),
});

export const updateProductPriceSchema = z.object({
  price: z.number().int('Giá sỉ phải là số nguyên VND').nonnegative('Giá sỉ không được âm'),
});

export const stockAdjustSchema = z.object({
  delta_qty: z
    .number()
    .refine((v) => v !== 0, 'Số lượng điều chỉnh phải khác 0')
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, {
      message: 'Số lượng điều chỉnh tối đa 2 chữ số thập phân',
    }),
  reason: z.enum(['restock', 'adjust']).default('restock'),
  note: z.string().trim().max(500).optional().nullable(),
});

export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type AdminProductsQuery = z.infer<typeof adminProductsQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type UpdateProductPriceInput = z.infer<typeof updateProductPriceSchema>;
export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;
