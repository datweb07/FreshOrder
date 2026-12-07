# Thiết kế Cơ sở Dữ liệu FreshOrder (8 Bảng Chuẩn 3NF)

Tài liệu này mô tả mô hình thực thể kết hợp (ERD) và từ điển dữ liệu chi tiết cho 8 bảng lõi cùng view công nợ `v_debt_summary` của hệ thống **FreshOrder** (Nhóm 02 – QLDA CNTT), triển khai trên **PostgreSQL 15+ (Supabase)**.

> **Lưu ý đối chiếu báo cáo:** Hãy đối chiếu tên 8 bảng bên dưới với hình ERD trong báo cáo của nhóm trước khi bắt đầu Giai đoạn 2 (Backend API).

---

## 1. Sơ đồ ERD (Mermaid `erDiagram`)

```mermaid
erDiagram
  users ||--o| restaurants : "owns profile"
  users ||--o{ inventory_logs : "records"
  categories ||--o{ products : "classifies"
  restaurants ||--o{ orders : "places"
  orders ||--|{ order_items : "contains"
  products ||--o{ order_items : "ordered in"
  orders ||--o{ payments : "settled by"
  products ||--o{ inventory_logs : "tracks stock"
  orders ||--o{ inventory_logs : "triggers"

  users {
    uuid id PK
    varchar username UK
    varchar email UK
    text password_hash
    varchar full_name
    varchar phone
    varchar role
    boolean is_active
    text refresh_token_hash
    timestamptz created_at
    timestamptz updated_at
  }

  restaurants {
    uuid id PK
    uuid user_id FK,UK
    varchar name
    text address
    varchar tax_code
    varchar contact_name
    numeric credit_limit
    smallint debt_term_days
    timestamptz created_at
    timestamptz updated_at
  }

  categories {
    uuid id PK
    varchar name UK
    varchar slug UK
    varchar color_token
    smallint sort_order
    timestamptz created_at
    timestamptz updated_at
  }

  products {
    uuid id PK
    uuid category_id FK
    varchar name
    varchar sku UK
    text description
    text image_url
    varchar unit
    numeric weight_kg_per_unit
    numeric price
    numeric stock_qty
    numeric low_stock_threshold
    numeric min_order_qty
    varchar certification
    varchar origin
    boolean is_active
    timestamptz price_updated_at
    timestamptz created_at
    timestamptz updated_at
  }

  orders {
    uuid id PK
    varchar order_code UK
    uuid restaurant_id FK
    varchar status
    date delivery_date
    varchar delivery_slot
    numeric total_amount
    numeric total_weight_kg
    varchar payment_method
    varchar payment_status
    text note
    text cancel_reason
    integer version
    timestamptz created_at
    timestamptz confirmed_at
    timestamptz delivered_at
    timestamptz cancelled_at
    timestamptz updated_at
  }

  order_items {
    uuid id PK
    uuid order_id FK
    uuid product_id FK
    numeric quantity
    numeric unit_price
    numeric weight_kg_per_unit
    numeric line_total
    timestamptz created_at
  }

  payments {
    uuid id PK
    uuid order_id FK
    varchar method
    numeric amount
    varchar status
    varchar sepay_transaction_id UK
    text note
    jsonb raw_payload
    timestamptz paid_at
    timestamptz created_at
    timestamptz updated_at
  }

  inventory_logs {
    uuid id PK
    uuid product_id FK
    numeric change_qty
    numeric stock_before
    numeric stock_after
    varchar reason
    text note
    uuid order_id FK
    uuid created_by FK
    timestamptz created_at
  }
```

---

## 2. Kiểm chứng chuẩn hóa 3NF

1. **1NF:** Mọi cột đều chứa giá trị nguyên tử (`delivery_slot`, `unit`, `certification`, `order_items` tách dòng hàng khỏi `orders`).
2. **2NF:** Mọi bảng đều có khóa chính đơn `id (UUID)` nên không tồn tại phụ thuộc hàm bộ phận.
3. **3NF:**
   - Thông tin nhà hàng tách khỏi `users` sang `restaurants` (vì tài khoản `supplier_admin` không có mã số thuế / hạn mức công nợ).
   - Danh mục tách sang `categories` để không lặp tên/màu nhóm trên từng `products`.
   - `order_items.unit_price` và `weight_kg_per_unit` là **snapshot lịch sử bất biến** tại thời điểm đặt hàng (khác với giá/quy cách hiện tại trong `products`, phục vụ kế toán và 1-Click Re-order theo giá mới nhất FR-04).
   - Công nợ không lưu trùng lắp ở cột tĩnh trên `restaurants` mà được tổng hợp tức thời từ `orders` + `payments` qua view `v_debt_summary` (tránh sai lệch dữ liệu).

---

## 3. Từ điển dữ liệu chi tiết

### 3.1. Bảng `users` (Tài khoản hệ thống - FR-01, NFR-02)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh duy nhất người dùng |
| `username` | `VARCHAR(50)` | NOT NULL, UNIQUE | Tên đăng nhập (VD: `admin_ncc`, `nhahang_dalat`) |
| `email` | `VARCHAR(255)` | NOT NULL, UNIQUE | Email đăng nhập & liên hệ |
| `password_hash` | `TEXT` | NOT NULL | Mật khẩu băm bcrypt (cost 10); tuyệt đối không trả qua API |
| `full_name` | `VARCHAR(150)` | NOT NULL | Họ tên người đại diện / nhân viên |
| `phone` | `VARCHAR(20)` | NOT NULL | Số điện thoại liên hệ giao nhận |
| `role` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('restaurant', 'supplier_admin')` | Vai trò phân quyền RBAC + RLS |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | Trạng thái hoạt động tài khoản |
| `refresh_token_hash` | `TEXT` | NULL | Hash của refresh token hiện hành (phục vụ revoke/logout) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Tự động cập nhật qua trigger |

### 3.2. Bảng `restaurants` (Hồ sơ nhà hàng - FR-01, FR-06, FR-10)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh nhà hàng |
| `user_id` | `UUID` | NOT NULL, UNIQUE, FK → `users(id)` | Tài khoản sở hữu (quan hệ 1-1) |
| `name` | `VARCHAR(200)` | NOT NULL | Tên nhà hàng / bếp ăn |
| `address` | `TEXT` | NOT NULL | Địa chỉ giao hàng tại TP.HCM |
| `tax_code` | `VARCHAR(30)` | NULL | Mã số thuế doanh nghiệp |
| `contact_name` | `VARCHAR(150)` | NOT NULL | Người nhận hàng / bếp trưởng |
| `credit_limit` | `NUMERIC(14,0)` | NOT NULL, DEFAULT `0`, `CHECK >= 0` | Hạn mức công nợ (VND); `0` = chưa cấp công nợ |
| `debt_term_days` | `SMALLINT` | NOT NULL, DEFAULT `7`, `CHECK 1..90` | Chu kỳ gối đầu công nợ (mặc định 7 ngày) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Tự động cập nhật qua trigger |

### 3.3. Bảng `categories` (Nhóm hàng - FR-02)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh nhóm hàng |
| `name` | `VARCHAR(100)` | NOT NULL, UNIQUE | Tên hiển thị tiếng Việt (VD: Rau ăn lá) |
| `slug` | `VARCHAR(100)` | NOT NULL, UNIQUE | Đường dẫn/mã lọc URL (`rau-an-la`) |
| `color_token` | `VARCHAR(30)` | NOT NULL, DEFAULT `'green'` | Màu chip UI (`green`, `orange`, `amber`, `lime`, `rose`) |
| `sort_order` | `SMALLINT` | NOT NULL, DEFAULT `0` | Thứ tự sắp xếp trên thanh chip |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Tự động cập nhật qua trigger |

### 3.4. Bảng `products` (Sản phẩm & tồn kho - FR-02, FR-03, FR-07, FR-09)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh sản phẩm |
| `category_id` | `UUID` | NOT NULL, FK → `categories(id)` | Nhóm sản phẩm |
| `name` | `VARCHAR(200)` | NOT NULL | Tên sản phẩm sỉ |
| `sku` | `VARCHAR(50)` | NOT NULL, UNIQUE | Mã hàng hóa (VD: `RAU-005`) |
| `description` | `TEXT` | NULL | Mô tả quy cách đóng gói/chất lượng |
| `image_url` | `TEXT` | NULL | Đường dẫn ảnh minh họa |
| `unit` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('kg','bó','khay','thùng')` | Đơn vị bán |
| `weight_kg_per_unit` | `NUMERIC(10,3)` | NOT NULL, `CHECK > 0` | Khối lượng quy đổi sang kg/đơn vị (tính tải xe) |
| `price` | `NUMERIC(12,0)` | NOT NULL, `CHECK >= 0` | Giá sỉ hiện hành (VND, số nguyên không sai số) |
| `stock_qty` | `NUMERIC(12,2)` | NOT NULL, DEFAULT `0`, `CHECK >= 0` | Tồn kho khả dụng (chặn bán vượt tồn ở tầng DB) |
| `low_stock_threshold` | `NUMERIC(12,2)` | NOT NULL, DEFAULT `10`, `CHECK >= 0` | Ngưỡng cảnh báo sắp hết hàng trên Admin Dashboard |
| `min_order_qty` | `NUMERIC(10,2)` | NOT NULL, DEFAULT `0.5`, `CHECK > 0` | Số lượng đặt tối thiểu |
| `certification` | `VARCHAR(30)` | NOT NULL, `CHECK IN ('VietGAP','GlobalGAP','HACCP')` | Chứng nhận an toàn thực phẩm |
| `origin` | `VARCHAR(150)` | NOT NULL | Nguồn gốc vùng trồng/nhà cung cấp |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | Hiển thị trên B2B Portal hay đang ẩn |
| `price_updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm cập nhật giá gần nhất (trigger tự ghi) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Tự động cập nhật qua trigger |

### 3.5. Bảng `orders` (Đơn hàng - FR-05, FR-06, FR-08, FR-09)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh đơn hàng |
| `order_code` | `VARCHAR(20)` | NOT NULL, UNIQUE | Mã đơn hiển thị (`FO-1005` từ `order_code_seq`; VietQR `addInfo` dùng `FO1005`) |
| `restaurant_id` | `UUID` | NOT NULL, FK → `restaurants(id)` | Nhà hàng đặt hàng |
| `status` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('pending','confirmed','delivering','delivered','cancelled')` | Trạng thái vòng đời đơn |
| `delivery_date` | `DATE` | NOT NULL | Ngày giao hàng dự kiến |
| `delivery_slot` | `VARCHAR(30)` | NOT NULL | Khung giờ nhận hàng (VD: `05:00-06:00`) |
| `total_amount` | `NUMERIC(14,0)` | NOT NULL, `CHECK >= 0` | Tổng giá trị đơn (VND) |
| `total_weight_kg` | `NUMERIC(12,3)` | NOT NULL, `CHECK >= 0` | Tổng trọng lượng quy đổi kg xe tải |
| `payment_method` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('cod','vietqr','debt')` | Phương thức thanh toán |
| `payment_status` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('unpaid','paid','refunded')` | Trạng thái thanh toán |
| `note` | `TEXT` | NULL | Ghi chú bếp trưởng/giao hàng |
| `cancel_reason` | `TEXT` | `CHECK` bắt buộc khi `status = 'cancelled'` | Lý do hủy/từ chối đơn (FR-08) |
| `version` | `INTEGER` | NOT NULL, DEFAULT `1`, `CHECK >= 1` | Khóa lạc quan chống xung đột khi nhiều admin cùng thao tác |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo đơn |
| `confirmed_at` | `TIMESTAMPTZ` | NULL | Thời điểm admin duyệt đơn |
| `delivered_at` | `TIMESTAMPTZ` | NULL | Thời điểm giao hàng thành công (mốc tính chu kỳ công nợ) |
| `cancelled_at` | `TIMESTAMPTZ` | NULL | Thời điểm hủy đơn |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Tự động cập nhật qua trigger |

### 3.6. Bảng `order_items` (Chi tiết đơn hàng - FR-03, FR-04)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh dòng hàng |
| `order_id` | `UUID` | NOT NULL, FK → `orders(id) ON DELETE CASCADE` | Đơn hàng cha |
| `product_id` | `UUID` | NOT NULL, FK → `products(id)` | Sản phẩm được đặt (UNIQUE cùng `order_id`) |
| `quantity` | `NUMERIC(12,2)` | NOT NULL, `CHECK > 0` | Số lượng thập phân (VD: `3.50`) |
| `unit_price` | `NUMERIC(12,0)` | NOT NULL, `CHECK >= 0` | Snapshot đơn giá (VND) tại thời điểm đặt |
| `weight_kg_per_unit` | `NUMERIC(10,3)` | NOT NULL, `CHECK > 0` | Snapshot khối lượng kg/đơn vị tại thời điểm đặt |
| `line_total` | `NUMERIC(14,0)` | NOT NULL, `CHECK >= 0` | Thành tiền dòng hàng (`ROUND(quantity * unit_price)`) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo |

### 3.7. Bảng `payments` (Giao dịch thanh toán - FR-06, FR-10)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh giao dịch |
| `order_id` | `UUID` | NOT NULL, FK → `orders(id)` | Đơn hàng được thanh toán |
| `method` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('cod','vietqr','debt','bank_transfer','cash')` | Kênh thanh toán / thu nợ |
| `amount` | `NUMERIC(14,0)` | NOT NULL, `CHECK > 0` | Số tiền thanh toán (VND) |
| `status` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('pending','paid','failed','refunded')` | Trạng thái giao dịch |
| `sepay_transaction_id` | `VARCHAR(100)` | UNIQUE, NULL | Mã giao dịch từ SePay webhook (chống xử lý trùng idempotent) |
| `note` | `TEXT` | NULL | Ghi chú phiếu thu / mã tham chiếu ngân hàng |
| `raw_payload` | `JSONB` | NULL | Payload JSON gốc từ webhook SePay để đối soát |
| `paid_at` | `TIMESTAMPTZ` | NULL | Thời điểm xác nhận tiền vào |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Tự động cập nhật qua trigger |

### 3.8. Bảng `inventory_logs` (Nhật ký tồn kho - FR-07, FR-09)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` | Định danh bản ghi nhật ký |
| `product_id` | `UUID` | NOT NULL, FK → `products(id)` | Sản phẩm biến động tồn |
| `change_qty` | `NUMERIC(12,2)` | NOT NULL, `CHECK <> 0` | Biến động số lượng (âm khi xuất đơn, dương khi hoàn/nhập kho) |
| `stock_before` | `NUMERIC(12,2)` | NOT NULL, `CHECK >= 0` | Tồn kho trước giao dịch |
| `stock_after` | `NUMERIC(12,2)` | NOT NULL, `CHECK = stock_before + change_qty` | Tồn kho sau giao dịch |
| `reason` | `VARCHAR(20)` | NOT NULL, `CHECK IN ('order','cancel','restock','adjust')` | Nguyên nhân biến động |
| `note` | `TEXT` | NULL | Ghi chú phiếu nhập/điều chỉnh |
| `order_id` | `UUID` | NULL, FK → `orders(id) ON DELETE SET NULL` | Đơn hàng liên quan (nếu `reason` là `order`/`cancel`) |
| `created_by` | `UUID` | NOT NULL, FK → `users(id)` | Người thao tác |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | Thời điểm ghi nhận |

---

## 4. View `v_debt_summary` (FR-10, AT-07)

View sử dụng `WITH (security_invoker = true)` để luôn áp dụng chính sách RLS của người gọi, tổng hợp `payments` theo từng `order_id` trước khi join với `orders` nhằm tránh nhân bản số tiền.

| Cột | Mô tả |
|---|---|
| `restaurant_id`, `restaurant_name`, `contact_name`, `phone` | Định danh & liên hệ nhà hàng |
| `credit_limit`, `debt_term_days` | Hạn mức công nợ và số ngày gối đầu (mặc định 7 ngày) |
| `unpaid_delivered_orders_count` | Số đơn công nợ đã giao nhưng chưa tất toán |
| `total_billed_debt`, `total_paid_debt` | Tổng giá trị đơn công nợ đã giao & tổng đã thu |
| `total_debt` | Tổng công nợ còn phải thu trên các đơn đã giao |
| `overdue_debt` | Công nợ quá hạn thanh toán (`NOW() > delivered_at + debt_term_days`) |
| `current_week_debt` | Tổng công nợ chưa thanh toán của các đơn giao trong 7 ngày gần nhất (AT-07) |
| `in_progress_debt` | Giá trị đơn công nợ đang chờ duyệt / đang giao (dùng giữ hạn mức) |
| `available_credit` | Hạn mức còn khả dụng (`credit_limit - total_debt - in_progress_debt`) |
| `oldest_unpaid_due_date` | Hạn thanh toán gần nhất/cũ nhất còn nợ |

---

## 5. Ma trận phân quyền Row Level Security (RLS)

| Bảng / View | Anonymous (chưa đăng nhập) | `restaurant` (Nhà hàng) | `supplier_admin` (NCC) | `system_auth` / `system_webhook` |
|---|---|---|---|---|
| `users` | Không thấy | SELECT/UPDATE chính mình (trigger chặn đổi `role`/`is_active`) | Toàn quyền | `system_auth`: SELECT, INSERT (`role='restaurant'`), UPDATE refresh token |
| `restaurants` | Không thấy | SELECT/UPDATE chính mình (trigger chặn đổi `credit_limit`) | Toàn quyền | `system_auth`: INSERT khi đăng ký |
| `categories` | SELECT | SELECT | Toàn quyền | - |
| `products` | SELECT (`is_active = TRUE`) | SELECT active + SP trong đơn cũ; UPDATE chỉ được trừ `stock_qty` khi đặt đơn (trigger chặn đổi giá/thông tin) | Toàn quyền | - |
| `orders` | Không thấy | SELECT đơn của mình; INSERT đơn `pending`/`unpaid` của mình | Toàn quyền | `system_webhook`: SELECT & UPDATE `payment_status` |
| `order_items` | Không thấy | SELECT dòng hàng thuộc đơn của mình; INSERT vào đơn `pending` của mình | Toàn quyền | - |
| `payments` | Không thấy | SELECT giao dịch thuộc đơn của mình | Toàn quyền | `system_webhook`: SELECT, INSERT, UPDATE |
| `inventory_logs` | Không thấy | SELECT log gắn với đơn của mình; INSERT log `reason='order'` khi đặt đơn | Toàn quyền | - |
| `v_debt_summary` | Không thấy | Chỉ thấy 1 dòng công nợ của chính mình (`security_invoker = true`) | Thấy tất cả nhà hàng | - |
