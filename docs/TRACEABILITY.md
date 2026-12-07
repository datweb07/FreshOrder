# Ma trận Truy vết Yêu cầu (Requirements Traceability Matrix - RTM)

Tài liệu ánh xạ khép kín 100% các yêu cầu chức năng (**FR-01 → FR-10**), phi chức năng (**NFR-01 → NFR-03**) và kịch bản kiểm thử chấp nhận (**AT-01 → AT-08**) trong báo cáo QLDA CNTT (Nhóm 02) tới từng bảng CSDL, module API, màn hình giao diện và bộ test tự động trong kho mã nguồn.

---

## 1. Truy vết Yêu cầu Chức năng (FR-01 → FR-10)

| Mã FR | Mức ưu tiên (MoSCoW) | Mô tả tóm tắt | Bảng / View CSDL | Backend Module & Endpoint | Frontend Screen | Kiểm thử & Kịch bản UAT |
|---|---|---|---|---|---|---|
| **FR-01** | Must | Đăng ký/đăng nhập, JWT + phân quyền RBAC & PostgreSQL RLS | `users`, `restaurants`, RLS policies (`003_rls_policies.sql`) | `modules/auth` (`POST /auth/register`, `/login`, `/refresh`, `/logout`, `GET /auth/me`), `plugins/auth.ts`, `db/tx.ts` (`withUserTx`) | Màn hình (2) `AuthPage`, `ProtectedRoute`, `ForbiddenPage` | `database/tests/rls_test.sql`, `orders.integration.test.ts`, `scripts/security-audit.ts` (`SEC-01..04`), **AT-01** |
| **FR-02** | Must | Danh mục sản phẩm, tìm kiếm debounce, lọc nhóm & tồn kho khả dụng | `categories`, `products` | `modules/catalog` (`GET /categories`, `GET /products`, `GET /products/:id`) | Màn hình (1) `LandingPage`, (3) `CatalogPage` (polling 8s), (4) `ProductDetailPage` | `scripts/load-test.ts`, `scripts/security-audit.ts` (`SEC-05`), **AT-06** |
| **FR-03** | Must | Giỏ hàng nhập số thập phân (`3,5 kg`), tự tính tiền & tổng kg xe tải | `products.weight_kg_per_unit`, `order_items`, `orders.total_weight_kg` | `utils/calculations.ts`, `modules/orders` (`POST /orders`) | Màn hình (5) `CartPage`, `QuantityStepper`, `utils/cart-math.ts`, `stores/cart-store.ts` | `backend/tests/calculations.test.ts`, `frontend/tests/cart-math.test.ts`, `frontend/tests/format.test.ts`, **AT-02** |
| **FR-04** | Should | 1-Click Re-order: nạp lại đơn cũ với giá mới nhất & cảnh báo thiếu tồn | `orders`, `order_items`, `products` | `modules/orders` (`POST /orders/:id/reorder`) | Màn hình (8) `OrdersHistoryPage`, Màn hình (5) `CartPage` (banner cảnh báo) | `orders.integration.test.ts`, `scripts/uat-smoke.ts`, **AT-03** |
| **FR-05** | Must | Xác nhận đặt hàng, bắt buộc khung giờ giao, ghi chú & giờ chốt đơn | `orders` (`delivery_date`, `delivery_slot`, `note`) | `modules/orders` (`GET /orders/settings`, `POST /orders`), `ORDER_CUTOFF_HOUR` | Màn hình (6) `CheckoutPage` | `scripts/uat-smoke.ts`, `scripts/pilot-simulation.ts`, **AT-04** |
| **FR-06** | Must | Thanh toán COD / VietQR động (+ SePay tự xác nhận idempotent) / Công nợ 7 ngày | `orders`, `payments` (`sepay_transaction_id UNIQUE`), `restaurants.credit_limit` | `modules/payments` (`GET /orders/:id/payment`, `POST /webhooks/sepay`, `POST /admin/orders/:id/mark-paid`) | Màn hình (6) `CheckoutPage`, (7) `VietQrPaymentPage` (polling 4s), (10) `AdminOrdersPage` | `calculations.test.ts`, `orders.integration.test.ts`, `scripts/uat-smoke.ts`, `scripts/security-audit.ts` (`SEC-06`), **AT-04** |
| **FR-07** | Must | Admin cập nhật giá sỉ theo ngày, thêm/sửa/ẩn sản phẩm, nhập kho điều chỉnh tồn | `products` (trigger `price_updated_at`), `inventory_logs` | `modules/admin` (`GET/POST/PUT/DELETE /admin/products`, `PATCH /price`, `POST /stock-adjust`), `modules/inventory` | Màn hình (11) `AdminProductsPage` (inline price edit + stock modal + logs) | `inventory-logic.test.ts`, `orders.integration.test.ts` |
| **FR-08** | Must | Admin duyệt đơn, đổi trạng thái hợp lệ, hủy bắt buộc kèm lý do | `orders` (`CHECK cancel_reason`, `version` optimistic lock) | `modules/admin` (`GET /admin/orders`, `PATCH /:id/status`, `POST /:id/cancel`) | Màn hình (9) `AdminDashboardPage`, (10) `AdminOrdersPage` + `DeliverySlipModal` (QR in phiếu) | `calculations.test.ts`, `orders.integration.test.ts`, `scripts/uat-smoke.ts`, **AT-05** |
| **FR-09** | Must | Khóa/trừ tồn kho ACID (`SELECT ... FOR UPDATE ORDER BY id ASC`), hoàn kho khi hủy, không bán vượt tồn | `products` (`CHECK stock_qty >= 0`), `inventory_logs` (`CHECK stock_after = stock_before + change_qty`) | `modules/inventory` (`lockProductsForUpdate`, `applyOrderStockDeductionsTx`, `restoreOrderStockTx`), `modules/orders`, `modules/admin` | Màn hình (3) `CatalogPage`, (5) `CartPage`, (6) `CheckoutPage` (xử lý `409 INSUFFICIENT_STOCK`), (11) `AdminProductsPage` | `inventory-logic.test.ts`, `orders.integration.test.ts` (**50 req song song trên tồn=10**), `scripts/load-test.ts`, **AT-06** |
| **FR-10** | Must | Lịch sử đơn & bảng đối soát công nợ theo nhà hàng, chu kỳ 7 ngày, ghi nhận thu nợ, xuất CSV | `orders`, `payments`, view `v_debt_summary` (`security_invoker = true`) | `modules/debt` (`GET /debts/me`, `GET /admin/debts`, `/:restaurantId`, `POST /payments`, `GET /export.csv`) | Màn hình (8) `OrdersHistoryPage` (tab Công nợ), (12) `AdminDebtsPage` | `database/tests/rls_test.sql`, `calculations.test.ts` (CSV escape), `scripts/uat-smoke.ts`, **AT-07** |

---

## 2. Truy vết Yêu cầu Phi chức năng (NFR-01 → NFR-03)

| Mã NFR | Mô tả yêu cầu | Giải pháp kỹ thuật đã triển khai | Minh chứng kiểm thử |
|---|---|---|---|
| **NFR-01** | Trang < 2,0s; API tạo đơn/tồn < 500ms; chịu 50 người dùng đồng thời | 13 index (`002_indexes.sql`), single-query `COUNT(*) OVER()` cho `GET /products`, batch-insert cho `POST /orders`, `React.lazy` code-splitting (FE runtime 70 kB gzip), deploy đồng vùng Singapore (Render + Supabase). | `scripts/load-test.ts`: `GET /products` 50 VU `p95 = 1.043 ms (< 2s)`, `60,9 req/s`, `0` lỗi 5xx; `POST /orders` 50 VU `0` lỗi 5xx / `0` oversell. |
| **NFR-02** | Bảo mật: bcrypt, JWT, HTTPS, RLS, rate-limit, helmet, Zod, ẩn `password_hash` | `bcryptjs` cost 10, `@fastify/jwt` (access + refresh rotation), `@fastify/helmet`, `@fastify/rate-limit`, strict CORS allowlist, Zod mọi input, role DB `app_backend` `NOBYPASSRLS` + trigger bảo vệ cột. | `database/tests/rls_test.sql` (PASS), `scripts/security-audit.ts` (**8/8 PASS**). |
| **NFR-03** | Khả năng vận hành: `/health`, backup `pg_dump` & hướng dẫn khôi phục, CI | Endpoint `GET /health` kiểm tra `SELECT 1`, scripts `database/scripts/backup.ps1` & `backup.sh`, GitHub Actions `.github/workflows/ci.yml` & `keep-alive.yml`, hướng dẫn `docs/SUPABASE_SETUP.md` & `docs/DEPLOY.md`. | `GET /health` trả `200`, CI pass lint/typecheck/test/build. |

---

## 3. Truy vết Kịch bản Nghiệm thu (AT-01 → AT-08)

| Mã AT | Yêu cầu liên quan | Script tự động / Test file | Kết quả xác nhận |
|---|---|---|---|
| **AT-01** | `FR-01`, `NFR-02` | `scripts/uat-smoke.ts`, `orders.integration.test.ts`, `database/tests/rls_test.sql` | **PASS** (`login = 892 ms`, Admin `403`, cross-tenant `404`) |
| **AT-02** | `FR-03` | `backend/tests/calculations.test.ts`, `frontend/tests/cart-math.test.ts`, `scripts/uat-smoke.ts` | **PASS** (`3,5 kg × 25.000 = 87.500 ₫`) |
| **AT-03** | `FR-04` | `orders.integration.test.ts`, `scripts/uat-smoke.ts` | **PASS** (`FO-1002`: 5 món, `45 kg`, giá mới nhất, `586 ms`) |
| **AT-04** | `FR-05`, `FR-06` | `backend/tests/calculations.test.ts`, `scripts/uat-smoke.ts` | **PASS** (`1.250.000 ₫`, QR động `FOxxxx`, trạng thái `pending`) |
| **AT-05** | `FR-08` | `scripts/uat-smoke.ts`, `orders.integration.test.ts` | **PASS** (`pending → confirmed`) |
| **AT-06** | `FR-09` | `orders.integration.test.ts`, `scripts/uat-smoke.ts`, `scripts/load-test.ts` | **PASS** (`100 kg → 80 kg` tức thời, hủy hoàn `100 kg`, 50 VU `0` oversell) |
| **AT-07** | `FR-10` | `database/tests/rls_test.sql`, `scripts/uat-smoke.ts` | **PASS** (Nhà hàng B: `4.445.000 ₫` tuần / `5.745.000 ₫` tổng khớp 100%) |
| **AT-08** | Tổng hợp E2E | `scripts/pilot-simulation.ts` | **PASS** (`8/8` đơn / `8` ngày, `54,5 kg`, `2.175.000 ₫`, **`0` lỗi**) |
