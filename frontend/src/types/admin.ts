import type {
  DebtCycleGroupDto,
  DebtOrderDto,
  DebtSummaryDto,
  OrderDetailDto,
  OrderStatus,
  OrderSummaryDto,
  PaymentMethod,
  PaymentRecordDto,
  PaymentStatus,
  ProductCertification,
  ProductDto,
  ProductUnit,
} from './api';

export interface AdminDashboardDto {
  kpis: {
    today_revenue: number;
    today_orders: number;
    pending_orders: number;
    revenue_7d: number;
    total_orders_7d: number;
    total_receivable_debt: number;
    total_overdue_debt: number;
    low_stock_count: number;
  };
  revenue_by_day: Array<{
    date: string;
    revenue: number;
    order_count: number;
  }>;
  orders_by_status: Array<{
    status: OrderStatus;
    count: number;
  }>;
  low_stock_products: ProductDto[];
}

export interface AdminOrderListItemDto extends OrderSummaryDto {
  restaurant_name: string;
  restaurant_phone: string;
  restaurant_address: string;
  item_count: number;
}

export interface AdminOrderDetailDto extends OrderDetailDto {
  restaurant_name: string;
  restaurant_phone: string;
  restaurant_address: string;
  restaurant_contact_name: string;
  payments: PaymentRecordDto[];
}

export interface InventoryLogDto {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  product_unit: string;
  change_qty: number;
  stock_before: number;
  stock_after: number;
  reason: 'order' | 'cancel' | 'restock' | 'adjust';
  note: string | null;
  order_id: string | null;
  order_code: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
}

export interface AdminDebtsListResponse {
  data: DebtSummaryDto[];
  totals: {
    total_receivable: number;
    total_overdue: number;
    total_current_week: number;
    total_in_progress: number;
  };
}

export interface AdminRestaurantDebtDetailDto {
  summary: DebtSummaryDto;
  cycles: DebtCycleGroupDto[];
  orders: DebtOrderDto[];
  payments: Array<{
    id: string;
    order_id: string;
    order_code: string;
    method: string;
    amount: number;
    status: string;
    note: string | null;
    paid_at: string | null;
    created_at: string;
  }>;
}

export interface AdminProductPayload {
  category_id: string;
  name: string;
  sku: string;
  description?: string | null;
  image_url?: string | null;
  unit: ProductUnit;
  weight_kg_per_unit: number;
  price: number;
  stock_qty?: number;
  low_stock_threshold: number;
  min_order_qty: number;
  certification: ProductCertification;
  origin: string;
  is_active: boolean;
}

export interface AdminOrdersFilter {
  status?: OrderStatus;
  payment_status?: PaymentStatus;
  payment_method?: PaymentMethod;
  delivery_date?: string;
  q?: string;
  page?: number;
  limit?: number;
}
