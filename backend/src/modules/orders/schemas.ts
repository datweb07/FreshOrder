import { z } from 'zod';
import { ALLOWED_DELIVERY_SLOTS } from '../../utils/calculations';

const orderItemInputSchema = z.object({
  product_id: z.string().uuid('Mã sản phẩm không hợp lệ'),
  quantity: z
    .number()
    .positive('Số lượng phải lớn hơn 0')
    .max(10_000, 'Số lượng vượt quá giới hạn cho phép')
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, {
      message: 'Số lượng chỉ hỗ trợ tối đa 2 chữ số thập phân',
    }),
});

export const createOrderSchema = z
  .object({
    delivery_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày giao hàng phải có định dạng YYYY-MM-DD'),
    delivery_slot: z.enum(ALLOWED_DELIVERY_SLOTS, {
      errorMap: () => ({
        message: `Khung giờ giao phải thuộc một trong các khung: ${ALLOWED_DELIVERY_SLOTS.join(', ')}`,
      }),
    }),
    payment_method: z.enum(['cod', 'vietqr', 'debt'], {
      errorMap: () => ({ message: 'Phương thức thanh toán phải là cod, vietqr hoặc debt' }),
    }),
    note: z.string().trim().max(1000, 'Ghi chú tối đa 1000 ký tự').optional().nullable(),
    items: z
      .array(orderItemInputSchema)
      .min(1, 'Đơn hàng phải có ít nhất 1 sản phẩm')
      .max(100, 'Đơn hàng tối đa 100 dòng sản phẩm'),
  })
  .refine(
    (data) => {
      const ids = data.items.map((i) => i.product_id);
      return new Set(ids).size === ids.length;
    },
    {
      message: 'Danh sách sản phẩm bị trùng lặp; vui lòng gộp số lượng cùng một sản phẩm',
      path: ['items'],
    },
  );

export const listMyOrdersQuerySchema = z.object({
  status: z.enum(['pending', 'confirmed', 'delivering', 'delivered', 'cancelled']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const orderIdParamSchema = z.object({
  id: z.string().uuid('Mã đơn hàng (UUID) không hợp lệ'),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListMyOrdersQuery = z.infer<typeof listMyOrdersQuerySchema>;
