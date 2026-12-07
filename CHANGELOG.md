# Changelog - FreshOrder

Mọi thay đổi quan trọng của dự án **FreshOrder (Nhóm 02 - QLDA CNTT)** được ghi nhận theo chuẩn [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/) và quy ước **Conventional Commits**.

---

## [1.0.0] - 2026-12-07 - Hoàn thiện triển khai & Tài liệu bàn giao (Giai đoạn 6)

### Added
- Workflow CI GitHub Actions (`.github/workflows/ci.yml`) chạy tự động `typecheck`, `eslint`, `vitest`, `build` cho PR vào `develop`/`main`.
- Workflow keep-alive tùy chọn (`.github/workflows/keep-alive.yml`) ping `/health` mỗi 10 phút chống ngủ đông Render Free Tier.
- Nút **"Kiểm tra ngay"** trên thanh trạng thái đánh thức máy chủ của Frontend (`ToastContainer.tsx`).
- Bộ tài liệu bàn giao hoàn chỉnh: `README.md` tổng (kèm sơ đồ kiến trúc Mermaid), `docs/API.md`, `docs/DEPLOY.md`, `docs/USER_GUIDE.md`, `docs/TRACEABILITY.md`, `docs/DEMO_CHECKLIST.md` và `CHANGELOG.md`.

---

## [0.5.0] - 2026-12-07 - Kiểm thử UAT, Hiệu năng 50 VU & Bảo mật (Giai đoạn 5)

### Added
- `scripts/uat-smoke.ts`: kiểm thử tự động AT-01 → AT-07 trên Supabase thật (**7/7 PASS**).
- `scripts/pilot-simulation.ts`: mô phỏng AT-08 (8 đơn / 8 ngày cho 2 nhà hàng, **0% lỗi**).
- `scripts/security-audit.ts`: kiểm chứng 8 hạng mục bảo mật `SEC-01`..`SEC-08` (**8/8 PASS**).
- `scripts/load-test.ts` & `scripts/load-test.k6.js`: đo tải 50 người dùng đồng thời trên `GET /products` và `POST /orders`.
- `docs/UAT.md` (bảng AT-01..AT-08 + số liệu thực đo) và `docs/BUG_LOG.md` (nhật ký 9 lỗi, Checksheet & Pareto).

### Changed / Fixed
- (`BUG-005`) Pre-warm kết nối TLS PostgreSQL khi server khởi động → thời gian đăng nhập AT-01 giảm từ `1.587 ms` xuống `892 ms`.
- (`BUG-006`) Sửa callback `@fastify/cors` từ chối origin lạ êm bằng `cb(null, false)` thay vì bắn lỗi `500`.
- (`BUG-007`) Tối ưu `GET /products` dùng 1 truy vấn duy nhất với `COUNT(*) OVER()` → 50 VU `p95` giảm từ `3.929 ms` còn `1.043 ms` (`60,9 req/s`, nhanh hơn `4,1×`).

---

## [0.4.0] - 2026-12-07 - Frontend Admin Panel Nhà cung cấp (Giai đoạn 4)

### Added
- `AdminLayout.tsx` với sidebar trắng tối giản, huy hiệu đếm đơn chờ duyệt / sản phẩm sắp hết hàng, âm báo nhẹ Web Audio khi có đơn mới.
- 4 màn hình Admin (9-12, code-split tách riêng chunk Recharts):
  - `AdminDashboardPage`: KPI, biểu đồ cột doanh thu 7 ngày, biểu đồ donut trạng thái, danh sách sắp hết hàng.
  - `AdminOrdersPage` + `DeliverySlipModal`: duyệt/đổi trạng thái, hủy kèm lý do bắt buộc (hoàn kho ACID), xử lý xung đột `expected_version`, in phiếu xuất kho có mã QR.
  - `AdminProductsPage`: chỉnh giá sỉ inline, modal nhập/điều chỉnh tồn, bật/tắt hiển thị, thêm/sửa sản phẩm, nhật ký tồn kho.
  - `AdminDebtsPage`: bảng công nợ theo nhà hàng, gom chu kỳ 7 ngày, ghi nhận thanh toán (FIFO / theo đơn), xuất CSV UTF-8 BOM.

### Fixed
- (`BUG-004`) Tách `DeliverySlipModal` khỏi wrapper `print:hidden` để bản in phiếu xuất kho hiển thị đầy đủ trên giấy A4.

---

## [0.3.0] - 2026-12-07 - Frontend B2B Portal Nhà hàng (Giai đoạn 3)

### Added
- Hệ thống giao diện tối giản phong cách Google (Tailwind design tokens, tiếng Việt 100%, định dạng `1.250.000 ₫` & `3,5 kg`, mobile-first).
- `api-client.ts` tự động xoay vòng refresh token (single-flight lock), Zustand persist cho auth & giỏ hàng, TanStack Query polling tồn kho 8s & thanh toán VietQR 4s.
- 8 màn hình B2B Portal (1-8): `LandingPage`, `AuthPage`, `CatalogPage`, `ProductDetailPage`, `CartPage`, `CheckoutPage`, `VietQrPaymentPage`, `OrdersHistoryPage` (kèm 1-Click Re-order & tab Công nợ 7 ngày), `ProtectedRoute` & `ForbiddenPage` (403).
- 7 unit test Vitest cho tính tiền/kg và định dạng tiếng Việt.

### Fixed
- (`BUG-003`, `BUG-008`) Sửa đường dẫn import `ForbiddenPage.tsx` và cảnh báo `react-hooks/exhaustive-deps` ở `CatalogPage.tsx`.

---

## [0.2.0] - 2026-12-07 - Backend Fastify TypeScript API (Giai đoạn 2)

### Added
- Kiến trúc module đầy đủ (`auth`, `catalog`, `inventory`, `orders`, `payments`, `debt`, `admin`) với Zod validation, `withUserTx` / `withSystemTx` tôn trọng PostgreSQL RLS, Swagger UI `/docs`, Pino logger, Helmet, CORS, Rate-limit.
- Trừ kho & hoàn kho ACID (`SELECT ... FOR UPDATE ORDER BY id ASC`) ghi `inventory_logs`, khóa lạc quan `version`, VietQR động, SePay webhook idempotent, đối soát công nợ 7 ngày & xuất CSV chống formula injection.
- 16 bài test Vitest (11 unit + 5 integration chạy live trên Supabase gồm **test đồng thời 50 request đặt hàng trên tồn=10**).
- `backend/Dockerfile`, `render.yaml`, `FreshOrder.postman_collection.json`, `docs/API_ENDPOINT_MAPPING.md`.

### Fixed
- (`BUG-001`) Chuẩn hóa trường `vietqr` trả về từ `POST /orders` sang snake_case (`qr_url`, `add_info`).
- (`BUG-002`) Tối ưu batch SQL & cấu hình `DATABASE_POOL_MAX=10` giải quyết lỗi timeout dưới tải 50 request đồng thời trên Supabase Free Tier.

---

## [0.1.0] - 2026-12-07 - Khung Monorepo & Cơ sở Dữ liệu 3NF (Giai đoạn 1)

### Added
- Khung monorepo 3 phân hệ `/frontend`, `/backend`, `/database` (+ `/docs`), `AGENTS.md`, `.editorconfig`, `.gitignore`, `.prettierrc`.
- 4 migration SQL (`001_init_schema.sql`..`004_views_triggers.sql`) định nghĩa đúng **8 bảng chuẩn 3NF**, 13 index, trigger bảo vệ cột, view `v_debt_summary` (`security_invoker = true`) và chính sách RLS toàn hệ thống.
- `seed.sql` (15 sản phẩm VietGAP/GlobalGAP/HACCP, 3 tài khoản demo hash bcrypt thật, đơn `FO-1001`..`FO-1004`), `database/schema.md` (Mermaid ERD + từ điển dữ liệu), `database/tests/rls_test.sql`, script backup `pg_dump`, và `docs/SUPABASE_SETUP.md`.
