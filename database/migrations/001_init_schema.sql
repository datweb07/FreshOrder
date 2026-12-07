-- ============================================================================
-- Migration 001: Initial 3NF Schema (8 Core Domain Tables)
-- FreshOrder B2B Platform (Nhóm 02 – QLDA CNTT)
-- PostgreSQL 15+ (Supabase compatible)
-- ============================================================================

-- Sequence for human-friendly order codes (FO-1005, FO-1006, ...)
-- Historical seed data uses FO-1001..FO-1004 so first live demo order is FO-1005 (AT-04, AT-05).
CREATE SEQUENCE IF NOT EXISTS order_code_seq
  START WITH 1005
  INCREMENT BY 1
  MINVALUE 1000
  NO MAXVALUE
  CACHE 1;

-- ----------------------------------------------------------------------------
-- 1. users: Tài khoản hệ thống (nhà hàng & quản trị viên nhà cung cấp)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username            VARCHAR(50)  NOT NULL UNIQUE,
  email               VARCHAR(255) NOT NULL UNIQUE,
  password_hash       TEXT         NOT NULL,
  full_name           VARCHAR(150) NOT NULL,
  phone               VARCHAR(20)  NOT NULL,
  role                VARCHAR(20)  NOT NULL CHECK (role IN ('restaurant', 'supplier_admin')),
  is_active           BOOLEAN      NOT NULL DEFAULT TRUE,
  refresh_token_hash  TEXT,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE users IS 'Tài khoản người dùng hệ thống (FR-01). Không bao giờ trả password_hash ra API.';

-- ----------------------------------------------------------------------------
-- 2. restaurants: Hồ sơ nhà hàng B2B (quan hệ 1-1 với tài khoản role=restaurant)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS restaurants (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID          NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  name            VARCHAR(200)  NOT NULL,
  address         TEXT          NOT NULL,
  tax_code        VARCHAR(30),
  contact_name    VARCHAR(150)  NOT NULL,
  credit_limit    NUMERIC(14,0) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  debt_term_days  SMALLINT      NOT NULL DEFAULT 7 CHECK (debt_term_days > 0 AND debt_term_days <= 90),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE restaurants IS 'Thông tin nhà hàng, địa chỉ giao hàng và hạn mức công nợ gối đầu (FR-06, FR-10).';

-- ----------------------------------------------------------------------------
-- 3. categories: Nhóm danh mục sản phẩm
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name         VARCHAR(100) NOT NULL UNIQUE,
  slug         VARCHAR(100) NOT NULL UNIQUE,
  color_token  VARCHAR(30)  NOT NULL DEFAULT 'green',
  sort_order   SMALLINT     NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE categories IS 'Nhóm hàng hóa (rau lá, củ quả, nấm, gia vị, thịt sạch) phục vụ lọc nhanh (FR-02).';

-- ----------------------------------------------------------------------------
-- 4. products: Danh mục sản phẩm sỉ, đơn vị quy đổi kg và tồn kho khả dụng
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id                   UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id          UUID          NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name                 VARCHAR(200)  NOT NULL,
  sku                  VARCHAR(50)   NOT NULL UNIQUE,
  description          TEXT,
  image_url            TEXT,
  unit                 VARCHAR(20)   NOT NULL CHECK (unit IN ('kg', 'bó', 'khay', 'thùng')),
  weight_kg_per_unit   NUMERIC(10,3) NOT NULL CHECK (weight_kg_per_unit > 0),
  price                NUMERIC(12,0) NOT NULL CHECK (price >= 0),
  stock_qty            NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold  NUMERIC(12,2) NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
  min_order_qty        NUMERIC(10,2) NOT NULL DEFAULT 0.5 CHECK (min_order_qty > 0),
  certification        VARCHAR(30)   NOT NULL CHECK (certification IN ('VietGAP', 'GlobalGAP', 'HACCP')),
  origin               VARCHAR(150)  NOT NULL,
  is_active            BOOLEAN       NOT NULL DEFAULT TRUE,
  price_updated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE products IS 'Sản phẩm thực phẩm sạch với ràng buộc stock_qty >= 0 chống bán vượt tồn (FR-02, FR-07, FR-09).';

-- ----------------------------------------------------------------------------
-- 5. orders: Đơn hàng B2B
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code       VARCHAR(20)   NOT NULL UNIQUE,
  restaurant_id    UUID          NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  status           VARCHAR(20)   NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'confirmed', 'delivering', 'delivered', 'cancelled')),
  delivery_date    DATE          NOT NULL,
  delivery_slot    VARCHAR(30)   NOT NULL,
  total_amount     NUMERIC(14,0) NOT NULL CHECK (total_amount >= 0),
  total_weight_kg  NUMERIC(12,3) NOT NULL CHECK (total_weight_kg >= 0),
  payment_method   VARCHAR(20)   NOT NULL CHECK (payment_method IN ('cod', 'vietqr', 'debt')),
  payment_status   VARCHAR(20)   NOT NULL DEFAULT 'unpaid'
                     CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  note             TEXT,
  cancel_reason    TEXT,
  version          INTEGER       NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  confirmed_at     TIMESTAMPTZ,
  delivered_at     TIMESTAMPTZ,
  cancelled_at     TIMESTAMPTZ,
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_orders_cancel_reason
    CHECK (status <> 'cancelled' OR (cancel_reason IS NOT NULL AND length(trim(cancel_reason)) > 0))
);

COMMENT ON TABLE orders IS 'Đơn đặt hàng từ nhà hàng với vòng đời trạng thái và khóa lạc quan version (FR-05, FR-06, FR-08).';

-- ----------------------------------------------------------------------------
-- 6. order_items: Chi tiết từng dòng sản phẩm trong đơn hàng (snapshot giá & kg)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID          NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id          UUID          NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity            NUMERIC(12,2) NOT NULL CHECK (quantity > 0),
  unit_price          NUMERIC(12,0) NOT NULL CHECK (unit_price >= 0),
  weight_kg_per_unit  NUMERIC(10,3) NOT NULL CHECK (weight_kg_per_unit > 0),
  line_total          NUMERIC(14,0) NOT NULL CHECK (line_total >= 0),
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_order_items_order_product UNIQUE (order_id, product_id)
);

COMMENT ON TABLE order_items IS 'Chi tiết dòng hàng, lưu snapshot đơn giá và khối lượng quy đổi tại thời điểm đặt (FR-03, FR-04).';

-- ----------------------------------------------------------------------------
-- 7. payments: Lịch sử giao dịch thanh toán (COD, VietQR/SePay, đối soát công nợ)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id              UUID          NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  method                VARCHAR(20)   NOT NULL CHECK (method IN ('cod', 'vietqr', 'debt', 'bank_transfer', 'cash')),
  amount                NUMERIC(14,0) NOT NULL CHECK (amount > 0),
  status                VARCHAR(20)   NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  sepay_transaction_id  VARCHAR(100)  UNIQUE,
  note                  TEXT,
  raw_payload           JSONB,
  paid_at               TIMESTAMPTZ,
  created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE payments IS 'Giao dịch thanh toán; sepay_transaction_id UNIQUE đảm bảo webhook SePay idempotent (FR-06, FR-10).';

-- ----------------------------------------------------------------------------
-- 8. inventory_logs: Nhật ký kiểm toán mọi biến động tồn kho
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_logs (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    UUID          NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  change_qty    NUMERIC(12,2) NOT NULL CHECK (change_qty <> 0),
  stock_before  NUMERIC(12,2) NOT NULL CHECK (stock_before >= 0),
  stock_after   NUMERIC(12,2) NOT NULL CHECK (stock_after >= 0),
  reason        VARCHAR(20)   NOT NULL CHECK (reason IN ('order', 'cancel', 'restock', 'adjust')),
  note          TEXT,
  order_id      UUID          REFERENCES orders(id) ON DELETE SET NULL,
  created_by    UUID          NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_inventory_logs_balance CHECK (stock_after = stock_before + change_qty)
);

COMMENT ON TABLE inventory_logs IS 'Sổ cái kiểm toán nhập/xuất/hoàn kho mọi giao dịch ACID (FR-07, FR-09).';
