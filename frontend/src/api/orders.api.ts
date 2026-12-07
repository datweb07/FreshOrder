import { apiRequest } from '../lib/api-client';
import type {
  OrderDetailDto,
  OrderSettingsDto,
  OrderStatus,
  OrderSummaryDto,
  PaginatedResponse,
  PaymentMethod,
  ReorderPreviewDto,
} from '../types/api';

export interface CreateOrderPayload {
  delivery_date: string;
  delivery_slot: string;
  payment_method: PaymentMethod;
  note?: string;
  items: Array<{
    product_id: string;
    quantity: number;
  }>;
}

export const ordersApi = {
  getSettings: () =>
    apiRequest<{ data: OrderSettingsDto }>('/orders/settings', { auth: false }).then(
      (r) => r.data,
    ),

  createOrder: (payload: CreateOrderPayload) =>
    apiRequest<{ data: OrderDetailDto }>('/orders', {
      method: 'POST',
      body: payload,
    }).then((r) => r.data),

  listMyOrders: (params: { status?: OrderStatus; page?: number; limit?: number } = {}) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set('status', params.status);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return apiRequest<PaginatedResponse<OrderSummaryDto>>(`/orders${qs ? `?${qs}` : ''}`);
  },

  getOrderById: (id: string) =>
    apiRequest<{ data: OrderDetailDto }>(`/orders/${encodeURIComponent(id)}`).then((r) => r.data),

  reorderOrder: (id: string) =>
    apiRequest<{ data: ReorderPreviewDto }>(`/orders/${encodeURIComponent(id)}/reorder`, {
      method: 'POST',
    }).then((r) => r.data),
};
