import { z } from 'zod';

export const inventoryLogQuerySchema = z.object({
  product_id: z.string().uuid().optional(),
  reason: z.enum(['order', 'cancel', 'restock', 'adjust']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export type InventoryLogQuery = z.infer<typeof inventoryLogQuerySchema>;
