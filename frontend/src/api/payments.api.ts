import { apiRequest } from '../lib/api-client';
import type { OrderPaymentInfoDto } from '../types/api';

export const paymentsApi = {
  getOrderPayment: (orderId: string) =>
    apiRequest<{ data: OrderPaymentInfoDto }>(
      `/orders/${encodeURIComponent(orderId)}/payment`,
    ).then((r) => r.data),
};
