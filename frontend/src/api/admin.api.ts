import { apiRequest } from '../lib/api-client';
import { useAuthStore } from '../stores/auth-store';
import type {
  AdminDashboardDto,
  AdminDebtsListResponse,
  AdminOrderDetailDto,
  AdminOrderListItemDto,
  AdminOrdersFilter,
  AdminProductPayload,
  AdminRestaurantDebtDetailDto,
  InventoryLogDto,
} from '../types/admin';
import type { PaginatedResponse, ProductDto } from '../types/api';

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

export const adminApi = {
  getDashboard: () =>
    apiRequest<{ data: AdminDashboardDto }>('/admin/dashboard').then((r) => r.data),

  listOrders: (filter: AdminOrdersFilter = {}) => {
    const sp = new URLSearchParams();
    if (filter.status) sp.set('status', filter.status);
    if (filter.payment_status) sp.set('payment_status', filter.payment_status);
    if (filter.payment_method) sp.set('payment_method', filter.payment_method);
    if (filter.delivery_date) sp.set('delivery_date', filter.delivery_date);
    if (filter.q) sp.set('q', filter.q);
    if (filter.page) sp.set('page', String(filter.page));
    if (filter.limit) sp.set('limit', String(filter.limit));
    const qs = sp.toString();
    return apiRequest<PaginatedResponse<AdminOrderListItemDto>>(
      `/admin/orders${qs ? `?${qs}` : ''}`,
    );
  },

  getOrderDetail: (id: string) =>
    apiRequest<{ data: AdminOrderDetailDto }>(`/admin/orders/${encodeURIComponent(id)}`).then(
      (r) => r.data,
    ),

  updateOrderStatus: (
    id: string,
    payload: { status: 'confirmed' | 'delivering' | 'delivered'; expected_version?: number },
  ) =>
    apiRequest<{ data: AdminOrderDetailDto }>(
      `/admin/orders/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: payload },
    ).then((r) => r.data),

  cancelOrder: (id: string, payload: { reason: string; expected_version?: number }) =>
    apiRequest<{ data: { already_cancelled: boolean; order: AdminOrderDetailDto } }>(
      `/admin/orders/${encodeURIComponent(id)}/cancel`,
      { method: 'POST', body: payload },
    ).then((r) => r.data),

  markOrderPaid: (
    id: string,
    payload: { method?: 'cod' | 'vietqr' | 'bank_transfer' | 'cash'; note?: string } = {},
  ) =>
    apiRequest<{ data: { order_id: string; order_code: string; payment_status: 'paid' } }>(
      `/admin/orders/${encodeURIComponent(id)}/mark-paid`,
      { method: 'POST', body: payload },
    ).then((r) => r.data),

  listProducts: (
    params: {
      q?: string;
      category?: string;
      is_active?: boolean;
      low_stock?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.is_active !== undefined) sp.set('is_active', String(params.is_active));
    if (params.low_stock) sp.set('low_stock', 'true');
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return apiRequest<PaginatedResponse<ProductDto>>(`/admin/products${qs ? `?${qs}` : ''}`);
  },

  createProduct: (payload: AdminProductPayload) =>
    apiRequest<{ data: ProductDto }>('/admin/products', { method: 'POST', body: payload }).then(
      (r) => r.data,
    ),

  updateProduct: (id: string, payload: Partial<AdminProductPayload>) =>
    apiRequest<{ data: ProductDto }>(`/admin/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    }).then((r) => r.data),

  updateProductPrice: (id: string, price: number) =>
    apiRequest<{ data: ProductDto }>(`/admin/products/${encodeURIComponent(id)}/price`, {
      method: 'PATCH',
      body: { price },
    }).then((r) => r.data),

  adjustProductStock: (
    id: string,
    payload: { delta_qty: number; reason: 'restock' | 'adjust'; note?: string },
  ) =>
    apiRequest<{
      data: {
        adjustment: { stock_before: number; change_qty: number; stock_after: number };
        product: ProductDto;
      };
    }>(`/admin/products/${encodeURIComponent(id)}/stock-adjust`, {
      method: 'POST',
      body: payload,
    }).then((r) => r.data),

  listInventoryLogs: (params: { product_id?: string; reason?: string; limit?: number } = {}) => {
    const sp = new URLSearchParams();
    if (params.product_id) sp.set('product_id', params.product_id);
    if (params.reason) sp.set('reason', params.reason);
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return apiRequest<PaginatedResponse<InventoryLogDto>>(
      `/admin/inventory/logs${qs ? `?${qs}` : ''}`,
    );
  },

  listDebts: (params: { q?: string; only_with_debt?: boolean } = {}) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.only_with_debt) sp.set('only_with_debt', 'true');
    const qs = sp.toString();
    return apiRequest<AdminDebtsListResponse>(`/admin/debts${qs ? `?${qs}` : ''}`);
  },

  getRestaurantDebtDetail: (restaurantId: string) =>
    apiRequest<{ data: AdminRestaurantDebtDetailDto }>(
      `/admin/debts/${encodeURIComponent(restaurantId)}`,
    ).then((r) => r.data),

  recordDebtPayment: (
    restaurantId: string,
    payload: {
      amount: number;
      method: 'bank_transfer' | 'cash' | 'vietqr';
      order_id?: string;
      note?: string;
    },
  ) =>
    apiRequest<{ data: { paid_amount: number; allocations: unknown[] } }>(
      `/admin/debts/${encodeURIComponent(restaurantId)}/payments`,
      { method: 'POST', body: payload },
    ).then((r) => r.data),

  downloadDebtsCsv: async (): Promise<void> => {
    const token = useAuthStore.getState().accessToken;
    const response = await fetch(`${API_BASE_URL}/admin/debts/export.csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error('Không thể xuất file CSV công nợ');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `freshorder-cong-no-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
