# Nhật ký Lỗi & Kiểm soát Chất lượng (Bug Log, Checksheet & Pareto) — FreshOrder

Tài liệu ghi nhận trung thực toàn bộ các lỗi thực tế được phát hiện trong quá trình xây dựng, tích hợp, kiểm thử tải 50 VU và rà soát bảo mật (Giai đoạn 1 → 5), phục vụ lập **Phiếu kiểm tra (Checksheet)** và **Biểu đồ Pareto** cho chương Quản lý Chất lượng báo cáo QLDA CNTT (Nhóm 02).

---

## 1. Bảng theo dõi lỗi chi tiết (Bug Log)

| Bug ID | Phân hệ | Mức độ | Mô tả lỗi phát hiện | Nguyên nhân gốc rễ | Giải pháp khắc phục | Trạng thái |
|---|---|---|---|---|---|---|
| **BUG-001** | Backend — Orders / Payments | High | Phản hồi `POST /orders` trả về đối tượng `vietqr` có khóa camelCase (`qrUrl`, `addInfo`) không khớp chuẩn snake_case (`qr_url`, `add_info`) của `GET /orders/:id/payment`, làm thất bại test tích hợp AT-06/AT-04. | Spread trực tiếp kết quả `buildVietQrUrl()` thay vì map tường minh sang snake_case. | Map rõ `{ add_info: built.addInfo, qr_url: built.qrUrl }` trong `backend/src/modules/orders/service.ts`. | **Closed** |
| **BUG-002** | Backend — Orders / DB Pool | Critical | Khi bắn 50 request `POST /orders` đồng thời lên Supabase Free Tier, 31/50 request trả lỗi `500` (timeout kết nối / vượt giới hạn pool). | `pg.Pool` mở tới `max: 20` vượt ngưỡng pool Supabase Free Tier; `POST /orders` khóa `restaurants FOR UPDATE` cả với đơn COD/VietQR và chạy 11 vòng truy vấn tuần tự. | Hạ `DATABASE_POOL_MAX=10`, nâng `connectionTimeoutMillis=30000`, chỉ khóa `restaurants` cho đơn `debt`, gộp sinh `order_code` + batch-insert `order_items`/`inventory_logs` → 50/50 request xử lý sạch (`10` thành công, `40` trả `409`, `0` lỗi `5xx`). | **Closed** |
| **BUG-003** | Frontend — Auth / Routing | Medium | Trang `ForbiddenPage.tsx` báo lỗi biên dịch TS2307 không tìm thấy `auth-store`. | Đường dẫn import tương đối thừa một cấp (`../../stores/auth-store` thay vì `../stores/auth-store`). | Sửa đường dẫn import thành `../stores/auth-store` và chạy `tsc --noEmit` xác nhận 0 lỗi. | **Closed** |
| **BUG-004** | Frontend — Admin Orders | High | Khi bấm **"In phiếu xuất kho"** trên màn hình Admin Đơn hàng, bản in bị trống hoàn toàn. | `DeliverySlipModal` được render bên trong thẻ cha có class `print:hidden` của `AdminOrdersPage.tsx`. | Tách `DeliverySlipModal` ra ngoài khối `print:hidden` bằng React Fragment `<>...</>`. | **Closed** |
| **BUG-005** | Backend — Auth / Performance | Medium | Lần đăng nhập đầu tiên trong `AT-01` đạt `1.587 ms`, vượt ngưỡng mục tiêu `< 1.500 ms`. | Kết nối TLS đầu tiên từ `pg.Pool` tới Supabase Singapore khởi tạo nguội ngay trong request đăng nhập đầu tiên. | Pre-warm pool bằng `SELECT 1` khi server Fastify khởi động (`backend/src/server.ts`) → thời gian đăng nhập giảm còn `892 ms` (**PASS AT-01**). | **Closed** |
| **BUG-006** | Backend — Security / CORS | Medium | Request giả mạo từ `Origin` không nằm trong danh sách `FRONTEND_URL` trả mã `500 Internal Server Error` và ghi lỗi rác vào log hệ thống. | Callback cấu hình `@fastify/cors` truyền `cb(new Error(...), false)` thay vì từ chối êm. | Đổi sang `cb(null, false)` trong `backend/src/app.ts` để bỏ header `Access-Control-Allow-Origin` mà không gây lỗi `500` (**PASS SEC-07**). | **Closed** |
| **BUG-007** | Backend — Catalog / Performance | High | Đo tải 50 VU trên `GET /products` ghi nhận `p95 = 3.929 ms`, vượt ngưỡng `< 2.000 ms` của NFR-01. | Endpoint đọc công khai mở transaction `BEGIN + set_config + COUNT(*) + SELECT + COMMIT` (5 vòng gọi WAN sang Singapore mỗi request). | Dùng trực tiếp truy vấn đơn với `COUNT(*) OVER()` trên pool `app_backend` (RLS tự fail-closed về `is_active = TRUE`), giảm từ 5 xuống 1 round-trip → `p95` giảm từ `3.929 ms` còn **`1.043 ms`**, throughput tăng `4,1×` (`60,9 req/s`). | **Closed** |
| **BUG-008** | Frontend — Catalog | Low | Cảnh báo ESLint `react-hooks/exhaustive-deps` ở `CatalogPage.tsx` do khởi tạo mảng fallback `productsRes?.data ?? []` trước `useEffect`. | Tham chiếu mảng mới mỗi lần render kích hoạt effect không cần thiết. | Đọc trực tiếp `productsRes?.data` trong `useEffect`, đạt `0` lỗi và `0` cảnh báo ESLint. | **Closed** |
| **BUG-009** | Scripts / Tooling | Low | Lệnh `npm run uat:smoke` không tìm thấy module `dotenv`/`pg` khi chạy từ thư mục gốc `/scripts`. | Monorepo tách riêng `node_modules` trong `/backend`, không cài dependencies ở thư mục gốc. | Tạo helper `scripts/_env.ts` dùng `node:fs` nội bộ và re-export `createPool`/`buildApp` từ `/backend` → chạy sạch cả 4 script QA. | **Closed** |

---

## 2. Checksheet phân loại lỗi theo Phân hệ & Mức độ (phục vụ Chương Chất lượng)

### 2.1. Tổng hợp theo Phân hệ (dữ liệu vẽ Biểu đồ Pareto)

| STT | Phân hệ | Số lỗi | Tỉ lệ (%) | Tỉ lệ tích lũy (%) |
|---|---|---:|---:|---:|
| 1 | Backend — Hiệu năng & DB Pool (`Orders`, `Catalog`, `Auth`) | 3 | 33,3% | 33,3% |
| 2 | Backend — Hợp đồng API & Bảo mật (`CORS`, `Payments`) | 2 | 22,2% | 55,6% |
| 3 | Frontend — Giao diện & In ấn (`Admin`, `Catalog`) | 2 | 22,2% | 77,8% |
| 4 | Frontend — Routing & Import | 1 | 11,1% | 88,9% |
| 5 | Scripts & Công cụ kiểm thử | 1 | 11,1% | 100,0% |
| | **Tổng cộng** | **9** | **100,0%** | — |

> **Nhận xét nguyên tắc Pareto (80/20):** 3 nhóm đầu (Hiệu năng/DB Pool, API/Bảo mật, Giao diện Admin/Catalog) chiếm **77,8%** tổng số lỗi phát hiện — tập trung xử lý triệt để 3 nhóm này giúp hệ thống đạt `0` lỗi tồn đọng trước khi triển khai thực tế.

### 2.2. Biểu đồ cột số lỗi theo Phân hệ (Mermaid `xychart-beta`)

```mermaid
xychart-beta
  title "Phân bố lỗi theo phân hệ (FreshOrder QA - Nhóm 02)"
  x-axis ["Hiệu năng & DB", "API & Bảo mật", "UI Admin/Catalog", "Routing", "QA Tooling"]
  y-axis "Số lượng lỗi" 0 --> 4
  bar [3, 2, 2, 1, 1]
```

### 2.3. Tổng hợp theo Mức độ nghiêm trọng

| Mức độ | Tổng phát hiện | Đã khắc phục (Closed) | Còn mở (Open) | Tỉ lệ đóng (%) |
|---|---:|---:|---:|---:|
| Critical | 1 | 1 | 0 | 100% |
| High | 3 | 3 | 0 | 100% |
| Medium | 3 | 3 | 0 | 100% |
| Low | 2 | 2 | 0 | 100% |
| **Tổng** | **9** | **9** | **0** | **100%** |
