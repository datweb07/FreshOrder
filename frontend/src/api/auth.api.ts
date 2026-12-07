import { apiRequest } from '../lib/api-client';
import type { AuthResponse, RestaurantProfile, SafeUser } from '../types/api';

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  full_name: string;
  phone: string;
  restaurant_name: string;
  address: string;
  tax_code?: string;
  contact_name?: string;
}

export const authApi = {
  login: (payload: LoginPayload) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: payload, auth: false }),

  register: (payload: RegisterPayload) =>
    apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: payload, auth: false }),

  logout: () => apiRequest<{ success: boolean }>('/auth/logout', { method: 'POST' }),

  me: () =>
    apiRequest<{ user: SafeUser; restaurant: RestaurantProfile | null }>('/auth/me', {
      method: 'GET',
    }),
};
