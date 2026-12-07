-- ============================================================================
-- Migration 002: Performance Indexes (NFR-01: page < 2.0s, order API < 500ms)
-- FreshOrder B2B Platform
-- ============================================================================

-- Required core indexes (NFR-01)
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created
  ON orders (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status
  ON orders (status);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_products_category_id
  ON products (category_id);

-- Additional operational & reporting indexes
CREATE INDEX IF NOT EXISTS idx_products_active_category
  ON products (is_active, category_id);

CREATE INDEX IF NOT EXISTS idx_products_name_lower
  ON products (lower(name));

CREATE INDEX IF NOT EXISTS idx_orders_delivery_date_status
  ON orders (delivery_date, status);

CREATE INDEX IF NOT EXISTS idx_orders_debt_delivered
  ON orders (restaurant_id, delivered_at DESC)
  WHERE payment_method = 'debt' AND status = 'delivered';

CREATE INDEX IF NOT EXISTS idx_order_items_product_id
  ON order_items (product_id);

CREATE INDEX IF NOT EXISTS idx_payments_order_id
  ON payments (order_id);

CREATE INDEX IF NOT EXISTS idx_payments_paid_at
  ON payments (paid_at DESC)
  WHERE status = 'paid';

CREATE INDEX IF NOT EXISTS idx_inventory_logs_product_created
  ON inventory_logs (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_order_id
  ON inventory_logs (order_id)
  WHERE order_id IS NOT NULL;
