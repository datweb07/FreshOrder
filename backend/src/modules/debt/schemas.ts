import { z } from 'zod';

export const adminDebtListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  only_with_debt: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const restaurantIdParamSchema = z.object({
  restaurantId: z.string().uuid('Mã nhà hàng (UUID) không hợp lệ'),
});

export const recordDebtPaymentSchema = z.object({
  amount: z.number().int('Số tiền phải là số nguyên VND').positive('Số tiền thanh toán phải lớn hơn 0'),
  method: z.enum(['bank_transfer', 'cash', 'vietqr']).default('bank_transfer'),
  order_id: z.string().uuid('Mã đơn hàng không hợp lệ').optional(),
  note: z.string().trim().max(500).optional().nullable(),
});

export type AdminDebtListQuery = z.infer<typeof adminDebtListQuerySchema>;
export type RecordDebtPaymentInput = z.infer<typeof recordDebtPaymentSchema>;
