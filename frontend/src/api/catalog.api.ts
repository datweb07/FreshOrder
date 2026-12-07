import { apiRequest } from '../lib/api-client';
import type {
  CategoryDto,
  PaginatedResponse,
  ProductCertification,
  ProductDto,
} from '../types/api';

export interface ProductsQueryParams {
  q?: string;
  category?: string;
  certification?: ProductCertification;
  in_stock?: boolean;
  sort?: 'name_asc' | 'price_asc' | 'price_desc' | 'stock_desc' | 'newest';
  page?: number;
  limit?: number;
}

export const catalogApi = {
  getCategories: () =>
    apiRequest<{ data: CategoryDto[] }>('/categories', { auth: false }).then((r) => r.data),

  getProducts: (params: ProductsQueryParams = {}) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.certification) sp.set('certification', params.certification);
    if (params.in_stock !== undefined) sp.set('in_stock', String(params.in_stock));
    if (params.sort) sp.set('sort', params.sort);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return apiRequest<PaginatedResponse<ProductDto>>(`/products${qs ? `?${qs}` : ''}`, {
      auth: false,
    });
  },

  getProductById: (id: string) =>
    apiRequest<{ data: ProductDto }>(`/products/${encodeURIComponent(id)}`, {
      auth: false,
    }).then((r) => r.data),
};
