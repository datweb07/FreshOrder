-- ============================================================================
-- Migration 003: Row Level Security (RLS) Policies (FR-01, NFR-02)
-- FreshOrder B2B Platform
--
-- Backend connects via a PostgreSQL role WITHOUT BYPASSRLS (e.g. app_backend)
-- and runs every request inside a transaction that sets:
--   SELECT set_config('app.user_id', '<uuid>', true);
--   SELECT set_config('app.role', '<restaurant|supplier_admin|system_auth|system_webhook>', true);
--
-- Unset session variables default to fail-closed (read-only public catalog only).
-- ============================================================================

-- Helper functions reading transaction-local session configuration safely
CREATE OR REPLACE FUNCTION app_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::UUID;
$$;

CREATE OR REPLACE FUNCTION app_current_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.role', true), '');
$$;

-- Enable RLS on all 8 core tables
ALTER TABLE users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurants    ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories     ENABLE ROW LEVEL SECURITY;
ALTER TABLE products       ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders         ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items    ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. users
-- ============================================================================
DROP POLICY IF EXISTS users_select_policy ON users;
CREATE POLICY users_select_policy ON users
  FOR SELECT
  USING (
    app_current_role() IN ('supplier_admin', 'system_auth')
    OR id = app_current_user_id()
  );

DROP POLICY IF EXISTS users_insert_policy ON users;
CREATE POLICY users_insert_policy ON users
  FOR INSERT
  WITH CHECK (
    app_current_role() = 'supplier_admin'
    OR (app_current_role() = 'system_auth' AND role = 'restaurant')
  );

DROP POLICY IF EXISTS users_update_policy ON users;
CREATE POLICY users_update_policy ON users
  FOR UPDATE
  USING (
    app_current_role() IN ('supplier_admin', 'system_auth')
    OR id = app_current_user_id()
  )
  WITH CHECK (
    app_current_role() IN ('supplier_admin', 'system_auth')
    OR id = app_current_user_id()
  );

DROP POLICY IF EXISTS users_delete_policy ON users;
CREATE POLICY users_delete_policy ON users
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 2. restaurants
-- ============================================================================
DROP POLICY IF EXISTS restaurants_select_policy ON restaurants;
CREATE POLICY restaurants_select_policy ON restaurants
  FOR SELECT
  USING (
    app_current_role() = 'supplier_admin'
    OR user_id = app_current_user_id()
  );

DROP POLICY IF EXISTS restaurants_insert_policy ON restaurants;
CREATE POLICY restaurants_insert_policy ON restaurants
  FOR INSERT
  WITH CHECK (
    app_current_role() IN ('supplier_admin', 'system_auth')
  );

DROP POLICY IF EXISTS restaurants_update_policy ON restaurants;
CREATE POLICY restaurants_update_policy ON restaurants
  FOR UPDATE
  USING (
    app_current_role() = 'supplier_admin'
    OR user_id = app_current_user_id()
  )
  WITH CHECK (
    app_current_role() = 'supplier_admin'
    OR user_id = app_current_user_id()
  );

DROP POLICY IF EXISTS restaurants_delete_policy ON restaurants;
CREATE POLICY restaurants_delete_policy ON restaurants
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 3. categories (public catalog read; admin write)
-- ============================================================================
DROP POLICY IF EXISTS categories_select_policy ON categories;
CREATE POLICY categories_select_policy ON categories
  FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS categories_admin_write_policy ON categories;
CREATE POLICY categories_admin_write_policy ON categories
  FOR ALL
  USING (app_current_role() = 'supplier_admin')
  WITH CHECK (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 4. products
-- - Public & restaurants see active products (restaurants also see inactive
--   products referenced in their own historical orders for Re-order display).
-- - Restaurant UPDATE is restricted to stock deduction via trigger in 004.
-- ============================================================================
DROP POLICY IF EXISTS products_select_policy ON products;
CREATE POLICY products_select_policy ON products
  FOR SELECT
  USING (
    is_active = TRUE
    OR app_current_role() = 'supplier_admin'
    OR (
      app_current_role() = 'restaurant'
      AND EXISTS (
        SELECT 1
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN restaurants r ON r.id = o.restaurant_id
        WHERE oi.product_id = products.id
          AND r.user_id = app_current_user_id()
      )
    )
  );

DROP POLICY IF EXISTS products_insert_policy ON products;
CREATE POLICY products_insert_policy ON products
  FOR INSERT
  WITH CHECK (app_current_role() = 'supplier_admin');

DROP POLICY IF EXISTS products_update_policy ON products;
CREATE POLICY products_update_policy ON products
  FOR UPDATE
  USING (
    app_current_role() = 'supplier_admin'
    OR (app_current_role() = 'restaurant' AND is_active = TRUE)
  )
  WITH CHECK (
    app_current_role() = 'supplier_admin'
    OR (app_current_role() = 'restaurant' AND is_active = TRUE AND stock_qty >= 0)
  );

DROP POLICY IF EXISTS products_delete_policy ON products;
CREATE POLICY products_delete_policy ON products
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 5. orders
-- ============================================================================
DROP POLICY IF EXISTS orders_select_policy ON orders;
CREATE POLICY orders_select_policy ON orders
  FOR SELECT
  USING (
    app_current_role() IN ('supplier_admin', 'system_webhook')
    OR EXISTS (
      SELECT 1
      FROM restaurants r
      WHERE r.id = orders.restaurant_id
        AND r.user_id = app_current_user_id()
    )
  );

DROP POLICY IF EXISTS orders_insert_policy ON orders;
CREATE POLICY orders_insert_policy ON orders
  FOR INSERT
  WITH CHECK (
    app_current_role() = 'supplier_admin'
    OR (
      app_current_role() = 'restaurant'
      AND status = 'pending'
      AND payment_status = 'unpaid'
      AND EXISTS (
        SELECT 1
        FROM restaurants r
        WHERE r.id = orders.restaurant_id
          AND r.user_id = app_current_user_id()
      )
    )
  );

DROP POLICY IF EXISTS orders_update_policy ON orders;
CREATE POLICY orders_update_policy ON orders
  FOR UPDATE
  USING (app_current_role() IN ('supplier_admin', 'system_webhook'))
  WITH CHECK (app_current_role() IN ('supplier_admin', 'system_webhook'));

DROP POLICY IF EXISTS orders_delete_policy ON orders;
CREATE POLICY orders_delete_policy ON orders
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 6. order_items
-- ============================================================================
DROP POLICY IF EXISTS order_items_select_policy ON order_items;
CREATE POLICY order_items_select_policy ON order_items
  FOR SELECT
  USING (
    app_current_role() = 'supplier_admin'
    OR EXISTS (
      SELECT 1
      FROM orders o
      JOIN restaurants r ON r.id = o.restaurant_id
      WHERE o.id = order_items.order_id
        AND r.user_id = app_current_user_id()
    )
  );

DROP POLICY IF EXISTS order_items_insert_policy ON order_items;
CREATE POLICY order_items_insert_policy ON order_items
  FOR INSERT
  WITH CHECK (
    app_current_role() = 'supplier_admin'
    OR (
      app_current_role() = 'restaurant'
      AND EXISTS (
        SELECT 1
        FROM orders o
        JOIN restaurants r ON r.id = o.restaurant_id
        WHERE o.id = order_items.order_id
          AND o.status = 'pending'
          AND r.user_id = app_current_user_id()
      )
    )
  );

DROP POLICY IF EXISTS order_items_update_policy ON order_items;
CREATE POLICY order_items_update_policy ON order_items
  FOR UPDATE
  USING (app_current_role() = 'supplier_admin')
  WITH CHECK (app_current_role() = 'supplier_admin');

DROP POLICY IF EXISTS order_items_delete_policy ON order_items;
CREATE POLICY order_items_delete_policy ON order_items
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 7. payments
-- ============================================================================
DROP POLICY IF EXISTS payments_select_policy ON payments;
CREATE POLICY payments_select_policy ON payments
  FOR SELECT
  USING (
    app_current_role() IN ('supplier_admin', 'system_webhook')
    OR EXISTS (
      SELECT 1
      FROM orders o
      JOIN restaurants r ON r.id = o.restaurant_id
      WHERE o.id = payments.order_id
        AND r.user_id = app_current_user_id()
    )
  );

DROP POLICY IF EXISTS payments_insert_policy ON payments;
CREATE POLICY payments_insert_policy ON payments
  FOR INSERT
  WITH CHECK (app_current_role() IN ('supplier_admin', 'system_webhook'));

DROP POLICY IF EXISTS payments_update_policy ON payments;
CREATE POLICY payments_update_policy ON payments
  FOR UPDATE
  USING (app_current_role() IN ('supplier_admin', 'system_webhook'))
  WITH CHECK (app_current_role() IN ('supplier_admin', 'system_webhook'));

DROP POLICY IF EXISTS payments_delete_policy ON payments;
CREATE POLICY payments_delete_policy ON payments
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');

-- ============================================================================
-- 8. inventory_logs
-- ============================================================================
DROP POLICY IF EXISTS inventory_logs_select_policy ON inventory_logs;
CREATE POLICY inventory_logs_select_policy ON inventory_logs
  FOR SELECT
  USING (
    app_current_role() = 'supplier_admin'
    OR (
      app_current_role() = 'restaurant'
      AND order_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM orders o
        JOIN restaurants r ON r.id = o.restaurant_id
        WHERE o.id = inventory_logs.order_id
          AND r.user_id = app_current_user_id()
      )
    )
  );

DROP POLICY IF EXISTS inventory_logs_insert_policy ON inventory_logs;
CREATE POLICY inventory_logs_insert_policy ON inventory_logs
  FOR INSERT
  WITH CHECK (
    app_current_role() = 'supplier_admin'
    OR (
      app_current_role() = 'restaurant'
      AND reason = 'order'
      AND change_qty < 0
      AND created_by = app_current_user_id()
      AND order_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM orders o
        JOIN restaurants r ON r.id = o.restaurant_id
        WHERE o.id = inventory_logs.order_id
          AND r.user_id = app_current_user_id()
      )
    )
  );

DROP POLICY IF EXISTS inventory_logs_update_policy ON inventory_logs;
CREATE POLICY inventory_logs_update_policy ON inventory_logs
  FOR UPDATE
  USING (app_current_role() = 'supplier_admin')
  WITH CHECK (app_current_role() = 'supplier_admin');

DROP POLICY IF EXISTS inventory_logs_delete_policy ON inventory_logs;
CREATE POLICY inventory_logs_delete_policy ON inventory_logs
  FOR DELETE
  USING (app_current_role() = 'supplier_admin');
