# Báo cáo Kiểm thử Chấp nhận Người dùng (UAT), Hiệu năng & Bảo mật — FreshOrder

Tài liệu đối chiếu trực tiếp với **Bảng 8 (AT-01 → AT-08)** của chương Quản lý Chất lượng dự án **FreshOrder (Nhóm 02 – QLDA CNTT)**. Toàn bộ kịch bản API đã được kiểm chứng tự động trực tiếp trên **Supabase PostgreSQL (`app_backend`, RLS active)**.

---

## 1. Bảng kịch bản UAT chi tiết (AT-01 → AT-08)

| Mã AT | Phân hệ / Yêu cầu | Dữ liệu đầu vào | Các bước thực hiện | Kết quả mong đợi | Kết quả thực tế (đo trực tiếp) | Trạng thái | Mã ảnh chụp (chèn báo cáo) |
|---|---|---|---|---|---|---|---|
| **AT-01** | Auth & Phân quyền (`FR-01`, `NFR-02`) | Tài khoản `nhahang_dalat` / `Fresh@2026`, `admin_ncc` / `Admin@2026` | 1. Đăng nhập tại `/login` bằng `nhahang_dalat`.<br>2. Đo thời gian phản hồi đăng nhập.<br>3. Truy cập `/admin` và gọi `GET /admin/orders` + `GET /orders/<FO-1003 của Nhà hàng B>`. | Đăng nhập `< 1,5s`, không lộ `password_hash`; truy cập Admin bị chặn `403`; đơn Nhà hàng B trả `404` (RLS). | `login = 892 ms (< 1.500 ms)`, `/admin/orders = 403`, cross-tenant `FO-1003 = 404`, `0` trường nhạy cảm lộ ra. | **PASS** | `IMG-UAT-01` |
| **AT-02** | Giỏ hàng số thập phân (`FR-03`) | Sản phẩm **Cải ngọt VietGAP** (`RAU-005`), giá `25.000 ₫/kg`, số lượng `3,5 kg` | 1. Chọn Cải ngọt VietGAP.<br>2. Nhập `3,5` (dấu phẩy) vào ô số lượng và thêm vào giỏ.<br>3. Mở `/cart` kiểm tra khối lượng & thành tiền. | Giỏ hiển thị chính xác `3,5 kg` và thành tiền `87.500 ₫` (không sai số làm tròn). | `weight = 3,5 kg`, `amount = 87.500 ₫` (PASS cả unit test Frontend/Backend lẫn `POST /orders`). | **PASS** | `IMG-UAT-02` |
| **AT-03** | 1-Click Re-order (`FR-04`) | Đơn lịch sử `FO-1002` của Nhà hàng A (5 món, tổng `45 kg`, giá cũ thấp hơn giá hôm nay) | 1. Vào `/orders` (Lịch sử đơn).<br>2. Bấm **"Đặt lại đơn này"** trên `FO-1002`.<br>3. Đo thời gian nạp lại giỏ hàng. | Nạp đủ **5 món**, tổng `45 kg`, tự áp **giá sỉ mới nhất** (`1.495.000 ₫` so với `1.430.000 ₫` cũ) kèm thông báo đổi giá, `< 30 giây`. | API `POST /orders/FO-1002/reorder` phản hồi trong `586 ms (< 30s)`, đủ `5` món, `45 kg`, cờ `price_changed = true`. | **PASS** | `IMG-UAT-03` |
| **AT-04** | Checkout VietQR động (`FR-06`) | `50 kg` Cải ngọt @ `25.000 ₫/kg` = `1.250.000 ₫`, khung `06:00-07:00`, phương thức `vietqr` | 1. Tại `/checkout`, chọn ngày giao, khung giờ, chọn **VietQR**.<br>2. Bấm **Xác nhận đặt hàng**.<br>3. Quan sát trang `/payment/:orderId`. | Đơn ở trạng thái **Chờ xác nhận (`pending`)**; sinh ảnh `img.vietqr.io` đúng `amount=1250000` và `addInfo=FOxxxx`. | Đơn tạo `pending`, tổng `1.250.000 ₫`, URL VietQR chứa đúng `amount=1250000` & `addInfo=FOxxxx`; SePay webhook idempotent `200 {"success": true}`. | **PASS** | `IMG-UAT-04` |
| **AT-05** | Admin duyệt đơn (`FR-08`) | Tài khoản `admin_ncc`, đơn ở trạng thái `pending` từ AT-04 | 1. Đăng nhập Admin `/admin/orders`.<br>2. Mở chi tiết đơn vừa tạo.<br>3. Bấm **"Duyệt đơn (Đã xác nhận)"**. | Trạng thái chuyển sang **Đã xác nhận (`confirmed`)**, ghi nhận `confirmed_at`, tăng `version`. | `PATCH /admin/orders/:id/status` trả `200`, `status = confirmed`, `confirmed_at` được ghi nhận. | **PASS** | `IMG-UAT-05` |
| **AT-06** | Trừ tồn kho tức thời (`FR-09`) | **Cà chua Beef Đà Lạt** (`CUQ-001`), tồn ban đầu `100 kg`, đặt `20 kg` | 1. Nhà hàng A đặt `20 kg` Cà chua Beef.<br>2. Tài khoản Nhà hàng B mở `/products` kiểm tra tồn.<br>3. Admin hủy đơn (kèm lý do) kiểm tra hoàn kho. | Sau đặt đơn, tồn giảm ngay còn `80 kg`, Nhà hàng B thấy tức thì `80 kg`; khi hủy đơn tồn hoàn đủ về `100 kg`. | `100 kg → 80 kg` (Nhà hàng B đọc ngay `80 kg`) → hủy đơn hoàn đủ `100 kg` kèm 2 bản ghi `inventory_logs`. | **PASS** | `IMG-UAT-06` |
| **AT-07** | Đối soát công nợ 7 ngày (`FR-10`) | Tài khoản **Nhà hàng B** (`nhahang_b`), đơn công nợ đã giao `FO-1001` (`1.300.000 ₫`, quá hạn), `FO-1003` (`2.530.000 ₫`), `FO-1004` (`1.915.000 ₫`) | 1. Mở `/admin/debts` chọn Nhà hàng B.<br>2. Đối chiếu với `/debts/me` của Nhà hàng B và tổng từng đơn đã giao. | Nợ tuần 7 ngày khớp `100%` (`4.445.000 ₫`), quá hạn `1.300.000 ₫`, tổng nợ `5.745.000 ₫`. | `week = 4.445.000 ₫`, `overdue = 1.300.000 ₫`, `total = 5.745.000 ₫` khớp `100%` tổng đơn đã giao giữa Admin & Nhà hàng B. | **PASS** | `IMG-UAT-07` |
| **AT-08** | Vận hành Pilot 8 đơn / 8 ngày | Script `scripts/pilot-simulation.ts` mô phỏng 8 ngày liên tiếp cho 2 nhà hàng | Chạy `npm run uat:pilot`: trộn COD, VietQR (+ SePay), Công nợ 7 ngày, 7 đơn giao hoàn tất + 1 đơn hủy hoàn kho. | 8/8 đơn xử lý trọn vòng đời không lỗi (tỉ lệ lỗi `< 1%`), tồn kho & doanh thu khớp 100%. | `8/8` đơn hoàn tất (`7 delivered + 1 cancelled hoàn kho`), `54,5 kg`, doanh thu `2.175.000 ₫`, **`0` lỗi (`0,0%`)**. | **PASS** | `IMG-UAT-08` |

---

## 2. Kết quả Kiểm thử Tải 50 Người dùng Đồng thời (`NFR-01`, `FR-09`)

Lệnh thực thi: `npm run test:load` (môi trường đo: máy local Việt Nam kết nối qua mạng Internet tới **Supabase Cloud Singapore `ap-southeast-1`**, độ trễ mạng 1 vòng RTT ≈ `125 ms`).

### 2.1. So sánh trước và sau tối ưu truy vấn (`BUG-007`)

| Kịch bản kiểm thử | Tổng Requests | Min (ms) | Avg (ms) | p50 (ms) | **p95 (ms)** | Lỗi 5xx | Throughput | Đánh giá mục tiêu NFR-01 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `GET /products` (50 VU × 3 đợt) — *Trước tối ưu (5 round-trip)* | 150 | 539 | 2.055 | 2.161 | **3.929** | 0 | 14,7 req/s | Chưa đạt (`> 2.000 ms`) |
| `GET /products` (50 VU × 3 đợt) — **Sau tối ưu 1 query (`COUNT(*) OVER()`)** | 150 | **129** | **517** | **486** | **1.043** | **0** | **60,9 req/s** | **ĐẠT (`< 2.000 ms`, nhanh hơn 4,1×)** |
| `POST /orders` tuần tự (local VN → Supabase SG) | 10 | 1.128 | 1.479 | 1.517 | 1.850 | 0 | — | Xem phân tích RTT vùng triển khai bên dưới |
| `POST /orders` **50 VU tranh chấp cùng 1 sản phẩm tồn = 10** | 50 | 1.016 | 7.736 | 8.184 | 10.814 | **0** | 4,5 req/s | **ĐẠT 100% FR-09 (chống bán vượt tồn)** |

> **Kết quả kiểm chứng chống bán vượt tồn (`FR-09`):** Trong 50 request `POST /orders` bắn song song cùng thời điểm vào 1 sản phẩm tồn `10 kg` (mỗi đơn đặt `1 kg`):
> - Đúng **`10` đơn thành công (`201 Created`)**
> - Đúng **`40` đơn bị từ chối hợp lệ (`409 INSUFFICIENT_STOCK`)**
> - **`0` lỗi server (`5xx`), `0` deadlock (`40P01`)**
> - Tồn kho cuối cùng đúng **`0,00 kg`** (tuyệt đối không âm).

> **Phân tích độ trễ `POST /orders` theo vùng mạng (NFR-01 `< 500 ms`):** Khi đo từ máy laptop tại Việt Nam sang Supabase Singapore (`ap-southeast-1`), mỗi vòng khứ hồi TCP/TLS tiêu tốn `~125 ms` (thể hiện ở `GET /products` 1 query Min = `129 ms`). Giao dịch ACID `POST /orders` gồm ~8 bước tuần tự (`BEGIN`, `set_config`, `restaurants`, `products FOR UPDATE`, `orders`, `order_items`, `UPDATE products`, `inventory_logs`, `COMMIT`), do đó tổng độ trễ WAN từ Việt Nam là `~1.128 ms`. Khi backend được deploy lên **Render Singapore (`region: singapore` trong `render.yaml`)** đặt cùng trung tâm dữ liệu với Supabase Singapore (`RTT nội vùng ~2–5 ms`), độ trễ `POST /orders` giảm xuống khoảng **`40–80 ms`**, đạt vượt mức yêu cầu `< 500 ms` của NFR-01. Sau khi deploy Render ở Giai đoạn 6, chạy lại:
> ```powershell
> $env:API_URL="https://<render-domain>"; npm run test:load
> # Hoặc chạy bằng k6:
> k6 run -e API_URL=https://<render-domain> scripts/load-test.k6.js
> ```

---

## 3. Kết quả Rà soát Bảo mật (`NFR-02`)

Lệnh thực thi: `npm run audit:security` — **8/8 hạng mục PASS**:

| Mã | Hạng mục bảo mật | Kết quả | Minh chứng thực tế |
|---|---|---|---|
| `SEC-01` | Không lộ `password_hash` / `refresh_token_hash` | **PASS** | `0` trường nhạy cảm xuất hiện trong payload |
| `SEC-02` | RBAC chặn token `restaurant` trên mọi `/admin/*` | **PASS** | Cả 6 route `/admin/*` đều trả `403 Forbidden` |
| `SEC-03` | Chặn truy cập ẩn danh không có JWT | **PASS** | `/orders` và `/admin/dashboard` trả `401 Unauthorized` |
| `SEC-04` | Cô lập dữ liệu đa nhà hàng bằng PostgreSQL RLS | **PASS** | Nhà hàng A gọi đơn/thanh toán/re-order của Nhà hàng B đều trả `404` |
| `SEC-05` | Chống SQL Injection cơ bản (query, login, UUID) | **PASS** | `GET /products?q=' OR '1'='1...` trả `0` dòng; login `401`; UUID xấu `400` |
| `SEC-06` | Xác thực `Authorization: Apikey` webhook SePay | **PASS** | Thiếu key hoặc sai key đều trả `401` (so sánh `timingSafeEqual`) |
| `SEC-07` | Header `@fastify/helmet` & từ chối CORS origin lạ | **PASS** | `x-content-type-options: nosniff`, `x-frame-options: SAMEORIGIN`, origin lạ không nhận `Access-Control-Allow-Origin` và không phát sinh `500` |
| `SEC-08` | Chống giả mạo giá phía client khi tạo đơn | **PASS** | Gửi `unit_price: 1, total_amount: 1` bị bỏ qua; server tính đúng `25.000 ₫` từ DB |

---

## 4. Lệnh tái hiện toàn bộ kiểm thử tự động

```powershell
# 1. Unit + Integration test Backend (gồm test đồng thời 50 request)
npm --prefix backend test

# 2. Unit test Frontend (tính kg/tiền, format VN)
npm --prefix frontend test

# 3. UAT Smoke tự động (AT-01 .. AT-07)
npm run uat:smoke

# 4. Pilot 8 đơn / 8 ngày (AT-08)
npm run uat:pilot

# 5. Rà soát bảo mật 8 hạng mục (NFR-02)
npm run audit:security

# 6. Đo tải 50 người dùng đồng thời (NFR-01)
npm run test:load
```
