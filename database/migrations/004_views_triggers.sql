-- ============================================================================
-- Migration 004: Triggers, Column-Level Guards & Reporting View (v_debt_summary)
-- FreshOrder B2B Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Automatic updated_at trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_restaurants_updated_at ON restaurants;
CREATE TRIGGER trg_restaurants_updated_at
  BEFORE UPDATE ON restaurants
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Track wholesale price updates automatically (FR-07)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_products_track_price_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price THEN
    NEW.price_updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_price_updated_at ON products;
CREATE TRIGGER trg_products_price_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION fn_products_track_price_change();

-- ----------------------------------------------------------------------------
-- 3. Defense-in-depth column guards for non-admin updates
-- ----------------------------------------------------------------------------

-- Restaurant role may only deduct products.stock_qty during checkout (FR-09);
-- it can NEVER tamper with prices, names, SKU, or active status.
CREATE OR REPLACE FUNCTION fn_guard_products_non_admin_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF app_current_role() = 'restaurant' THEN
    IF NEW.category_id IS DISTINCT FROM OLD.category_id
       OR NEW.name IS DISTINCT FROM OLD.name
       OR NEW.sku IS DISTINCT FROM OLD.sku
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.image_url IS DISTINCT FROM OLD.image_url
       OR NEW.unit IS DISTINCT FROM OLD.unit
       OR NEW.weight_kg_per_unit IS DISTINCT FROM OLD.weight_kg_per_unit
       OR NEW.price IS DISTINCT FROM OLD.price
       OR NEW.low_stock_threshold IS DISTINCT FROM OLD.low_stock_threshold
       OR NEW.min_order_qty IS DISTINCT FROM OLD.min_order_qty
       OR NEW.certification IS DISTINCT FROM OLD.certification
       OR NEW.origin IS DISTINCT FROM OLD.origin
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.stock_qty >= OLD.stock_qty
    THEN
      RAISE EXCEPTION 'Forbidden: restaurant role may only deduct stock_qty during checkout'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_guard_non_admin_update ON products;
CREATE TRIGGER trg_products_guard_non_admin_update
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION fn_guard_products_non_admin_update();

-- Restaurant role cannot self-raise credit_limit or debt_term_days.
CREATE OR REPLACE FUNCTION fn_guard_restaurants_non_admin_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF app_current_role() = 'restaurant' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.credit_limit IS DISTINCT FROM OLD.credit_limit
       OR NEW.debt_term_days IS DISTINCT FROM OLD.debt_term_days
    THEN
      RAISE EXCEPTION 'Forbidden: restaurant role cannot modify credit terms or owner'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restaurants_guard_non_admin_update ON restaurants;
CREATE TRIGGER trg_restaurants_guard_non_admin_update
  BEFORE UPDATE ON restaurants
  FOR EACH ROW EXECUTE FUNCTION fn_guard_restaurants_non_admin_update();

-- Restaurant role cannot escalate role or reactivate own account.
CREATE OR REPLACE FUNCTION fn_guard_users_non_admin_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF app_current_role() = 'restaurant' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.username IS DISTINCT FROM OLD.username
    THEN
      RAISE EXCEPTION 'Forbidden: restaurant role cannot modify role, username, or active status'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_guard_non_admin_update ON users;
CREATE TRIGGER trg_users_guard_non_admin_update
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION fn_guard_users_non_admin_update();

-- ----------------------------------------------------------------------------
-- 4. View v_debt_summary (FR-10, AT-07)
-- Uses security_invoker = true (PostgreSQL 15+) so RLS policies on underlying
-- tables (restaurants, users, orders, payments) are ALWAYS enforced for the caller!
-- Aggregates payments per order first to prevent JOIN fan-out / double counting.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_debt_summary
WITH (security_invoker = true) AS
WITH payment_totals AS (
  SELECT
    p.order_id,
    COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'paid'), 0)::NUMERIC(14, 0) AS paid_amount
  FROM payments p
  GROUP BY p.order_id
),
debt_orders AS (
  SELECT
    o.id AS order_id,
    o.restaurant_id,
    o.status,
    o.total_amount,
    o.payment_status,
    o.created_at,
    o.delivered_at,
    COALESCE(pt.paid_amount, 0)::NUMERIC(14, 0) AS paid_amount,
    CASE
      WHEN o.status = 'delivered' AND o.payment_status <> 'paid'
        THEN GREATEST(o.total_amount - COALESCE(pt.paid_amount, 0), 0)
      ELSE 0
    END::NUMERIC(14, 0) AS remaining_debt,
    COALESCE(o.delivered_at, o.created_at) + make_interval(days => r.debt_term_days) AS due_date
  FROM orders o
  JOIN restaurants r ON r.id = o.restaurant_id
  LEFT JOIN payment_totals pt ON pt.order_id = o.id
  WHERE o.payment_method = 'debt'
)
SELECT
  r.id AS restaurant_id,
  r.user_id,
  r.name AS restaurant_name,
  r.contact_name,
  u.phone,
  r.credit_limit,
  r.debt_term_days,
  COUNT(d.order_id) FILTER (WHERE d.status = 'delivered' AND d.remaining_debt > 0)::INTEGER
    AS unpaid_delivered_orders_count,
  COALESCE(SUM(d.total_amount) FILTER (WHERE d.status = 'delivered'), 0)::NUMERIC(14, 0)
    AS total_billed_debt,
  COALESCE(SUM(d.paid_amount) FILTER (WHERE d.status = 'delivered'), 0)::NUMERIC(14, 0)
    AS total_paid_debt,
  COALESCE(SUM(d.remaining_debt) FILTER (WHERE d.status = 'delivered'), 0)::NUMERIC(14, 0)
    AS total_debt,
  COALESCE(
    SUM(d.remaining_debt) FILTER (
      WHERE d.status = 'delivered'
        AND d.remaining_debt > 0
        AND NOW() > d.due_date
    ),
    0
  )::NUMERIC(14, 0) AS overdue_debt,
  COALESCE(
    SUM(d.remaining_debt) FILTER (
      WHERE d.status = 'delivered'
        AND COALESCE(d.delivered_at, d.created_at) >= NOW() - INTERVAL '7 days'
    ),
    0
  )::NUMERIC(14, 0) AS current_week_debt,
  COALESCE(
    SUM(d.total_amount) FILTER (WHERE d.status IN ('pending', 'confirmed', 'delivering')),
    0
  )::NUMERIC(14, 0) AS in_progress_debt,
  GREATEST(
    r.credit_limit
      - COALESCE(SUM(d.remaining_debt) FILTER (WHERE d.status = 'delivered'), 0)
      - COALESCE(SUM(d.total_amount) FILTER (WHERE d.status IN ('pending', 'confirmed', 'delivering')), 0),
    0
  )::NUMERIC(14, 0) AS available_credit,
  MIN(d.due_date) FILTER (WHERE d.status = 'delivered' AND d.remaining_debt > 0)
    AS oldest_unpaid_due_date
FROM restaurants r
JOIN users u ON u.id = r.user_id
LEFT JOIN debt_orders d ON d.restaurant_id = r.id
GROUP BY
  r.id,
  r.user_id,
  r.name,
  r.contact_name,
  u.phone,
  r.credit_limit,
  r.debt_term_days;

COMMENT ON VIEW v_debt_summary IS 'Tổng hợp công nợ theo nhà hàng, quá hạn và chu kỳ 7 ngày; tôn trọng RLS (FR-10, AT-07).';
