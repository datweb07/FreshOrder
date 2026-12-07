import { z } from 'zod';

export const orderIdParamSchema = z.object({
  id: z.string().uuid('Mã đơn hàng (UUID) không hợp lệ'),
});

export const sepayWebhookSchema = z.object({
  id: z.union([z.number(), z.string()]).transform((v) => String(v).trim()),
  gateway: z.string().optional().nullable(),
  transactionDate: z.string().optional().nullable(),
  accountNumber: z.string().optional().nullable(),
  code: z.string().optional().nullable(),
  content: z.string().optional().nullable(),
  transferType: z.string().optional().default('in'),
  transferAmount: z.coerce.number().nonnegative(),
  accumulated: z.coerce.number().optional().nullable(),
  subAccount: z.string().optional().nullable(),
  referenceCode: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
});

export const markPaidBodySchema = z
  .object({
    method: z.enum(['cod', 'vietqr', 'bank_transfer', 'cash']).optional(),
    note: z.string().trim().max(500).optional().nullable(),
  })
  .optional()
  .default({});

export type SepayWebhookInput = z.infer<typeof sepayWebhookSchema>;
export type MarkPaidBody = z.infer<typeof markPaidBodySchema>;
