export type UserRole = 'restaurant' | 'supplier_admin';
export type ProductUnit = 'kg' | 'bó' | 'khay' | 'thùng';
export type ProductCertification = 'VietGAP' | 'GlobalGAP' | 'HACCP';
export type OrderStatus = 'pending' | 'confirmed' | 'delivering' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cod' | 'vietqr' | 'debt';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export interface SafeUser {
  id: string;
  username: string;
  email: string;
  full_name: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface RestaurantProfile {
  id: string;
  user_id: string;
  name: string;
  address: string;
  tax_code: string | null;
  contact_name: string;
  credit_limit: number;
  debt_term_days: number;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: SafeUser;
  restaurant: RestaurantProfile | null;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  color_token: string;
  sort_order: number;
  product_count: number;
}

export interface ProductDto {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  category_color: string;
  name: string;
  sku: string;
  description: string | null;
  image_url: string | null;
  unit: ProductUnit;
  weight_kg_per_unit: number;
  price: number;
  stock_qty: number;
  low_stock_threshold: number;
  min_order_qty: number;
  certification: ProductCertification;
  origin: string;
  is_active: boolean;
  price_updated_at: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface OrderSettingsDto {
  cutoff_hour: number;
  delivery_slots: string[];
  server_vn_date: string;
  server_vn_hour: number;
}

export interface OrderItemDto {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  product_unit: ProductUnit;
  product_image_url: string | null;
  quantity: number;
  unit_price: number;
  weight_kg_per_unit: number;
  line_total: number;
}

export interface VietQrInfoDto {
  bank_id: string;
  account_no: string;
  account_name: string;
  amount: number;
  add_info: string;
  qr_url: string;
}

export interface OrderSummaryDto {
  id: string;
  order_code: string;
  restaurant_id: string;
  restaurant_name?: string;
  status: OrderStatus;
  delivery_date: string;
  delivery_slot: string;
  total_amount: number;
  total_weight_kg: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  note: string | null;
  cancel_reason: string | null;
  version: number;
  item_count?: number;
  created_at: string;
  confirmed_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
}

export interface OrderDetailDto extends OrderSummaryDto {
  items: OrderItemDto[];
  vietqr?: VietQrInfoDto;
}

export interface ReorderPreviewItemDto {
  product_id: string;
  product_name: string;
  product_sku: string;
  unit: ProductUnit;
  image_url: string | null;
  old_quantity: number;
  suggested_quantity: number;
  old_unit_price: number;
  current_price: number;
  price_changed: boolean;
  available_stock: number;
  weight_kg_per_unit: number;
  min_order_qty: number;
  line_total: number;
  line_weight_kg: number;
  status: 'available' | 'adjusted' | 'out_of_stock' | 'inactive';
  warning: string | null;
}

export interface ReorderPreviewDto {
  source_order_id: string;
  source_order_code: string;
  items: ReorderPreviewItemDto[];
  warnings: string[];
  summary: {
    total_items: number;
    available_items: number;
    adjusted_items: number;
    unavailable_items: number;
    estimated_total_amount: number;
    estimated_total_weight_kg: number;
  };
}

export interface PaymentRecordDto {
  id: string;
  order_id: string;
  method: string;
  amount: number;
  status: string;
  sepay_transaction_id: string | null;
  note: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface OrderPaymentInfoDto {
  order_id: string;
  order_code: string;
  order_status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  vietqr: VietQrInfoDto;
  payments: PaymentRecordDto[];
}

export interface StockShortageItem {
  product_id: string;
  product_name: string;
  sku: string;
  unit: string;
  requested_qty: number;
  available_qty: number;
}

export interface DebtSummaryDto {
  restaurant_id: string;
  user_id: string;
  restaurant_name: string;
  contact_name: string;
  phone: string;
  credit_limit: number;
  debt_term_days: number;
  unpaid_delivered_orders_count: number;
  total_billed_debt: number;
  total_paid_debt: number;
  total_debt: number;
  overdue_debt: number;
  current_week_debt: number;
  in_progress_debt: number;
  available_credit: number;
  oldest_unpaid_due_date: string | null;
}

export interface DebtOrderDto {
  order_id: string;
  order_code: string;
  status: OrderStatus;
  delivery_date: string;
  delivered_at: string | null;
  created_at: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  remaining_debt: number;
  payment_status: PaymentStatus;
  is_overdue: boolean;
  cycle_start_date: string;
  cycle_end_date: string;
}

export interface DebtCycleGroupDto {
  cycle_label: string;
  cycle_start_date: string;
  cycle_end_date: string;
  order_count: number;
  total_billed: number;
  total_paid: number;
  total_remaining: number;
  orders: DebtOrderDto[];
}

export interface MyDebtResponseDto {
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

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
