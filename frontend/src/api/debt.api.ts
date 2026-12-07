import { apiRequest } from '../lib/api-client';
import type { MyDebtResponseDto } from '../types/api';

export const debtApi = {
  getMyDebt: () => apiRequest<{ data: MyDebtResponseDto }>('/debts/me').then((r) => r.data),
};
