# Hướng dẫn Triển khai Online (Deploy Production) - FreshOrder

Tài liệu hướng dẫn deploy độc lập 3 thành phần của FreshOrder lên **Supabase** (Database), **Render** (Backend Fastify API), **Vercel** (Frontend React SPA) và tích hợp **SePay Webhook**, kèm bước kiểm tra xác nhận sau mỗi bước.

---

## Tổng quan luồng triển khai

```mermaid
flowchart LR
  User["Nhà hàng / Admin (Trình duyệt)"] -->|HTTPS| Vercel["Vercel (React SPA /frontend)"]
  Vercel -->|REST API + JWT + CORS| Render["Render Web Service (Fastify /backend - Singapore)"]
  Render -->|TLS Pooler + RLS app_backend| Supabase["Supabase PostgreSQL (ap-southeast-1)"]
  Bank["Ngân hàng (VietQR)"] -->|Biến động số dư| SePay["SePay Gateway"]
  SePay -->|POST /webhooks/sepay + Apikey| Render
  Cron["Keep-Alive Cron (10 phút)"] -->|GET /health| Render
```

---

## Bước 1: Triển khai Cơ sở Dữ liệu trên Supabase

Chi tiết chi tiết hơn xem tại [docs/SUPABASE_SETUP.md](SUPABASE_SETUP.md).

1. Tạo project tại [supabase.com](https://supabase.com), chọn region **Southeast Asia (Singapore) - `ap-southeast-1`**.
2. Lấy **Session Pooler URI** (cổng `5432`, hỗ trợ IPv4) của user `postgres.<project-ref>` điền vào `database/.env` (`DATABASE_URL`).
3. Chạy migration & tạo role ứng dụng `app_backend` (KHÔNG có `BYPASSRLS`):
   ```powershell
   npm run db:migrate
   # Mở Supabase SQL Editor -> chạy database/scripts/setup-app-role.sql (nhớ đổi mật khẩu mạnh)
   npm run db:seed
   ```
4. Lấy **Transaction Pooler URI** (cổng `6543`, user `app_backend.<project-ref>`) điền vào `DATABASE_APP_URL` trong `database/.env`.
5. Bật sao lưu định kỳ:
   - Supabase Pro có Daily Backup tự động; với Free Tier, chạy định kỳ `.\database\scripts\backup.ps1` (hoặc `./database/scripts/backup.sh`) theo NFR-03.

### Kiểm tra sau Bước 1
```powershell
npm run db:test:rls
```
- **Đạt khi:** hiện đủ `[PASS 0]` → `[PASS 4]` và `ALL RLS assertions passed!`.

---

## Bước 2: Triển khai Backend Fastify API trên Render

Repo đã chuẩn bị sẵn file Blueprint [render.yaml](../render.yaml) và [backend/Dockerfile](../backend/Dockerfile).

### Cách triển khai (Web Service)
1. Đẩy mã nguồn lên GitHub (`main` hoặc `develop`).
2. Vào [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service** (hoặc **Blueprint** trỏ tới `render.yaml`).
3. Cấu hình dịch vụ:
   - **Region:** `Singapore` *(BẮT BUỘC chọn Singapore để cùng vùng với Supabase, giữ độ trễ `POST /orders` < 100 ms đáp ứng NFR-01!)*
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm run start`
   - **Health Check Path:** `/health`
4. Khai báo **Environment Variables** trong tab *Environment*:

| Biến môi trường | Giá trị mẫu / Hướng dẫn | Bắt buộc |
|---|---|---|
| `NODE_ENV` | `production` | Có |
| `HOST` | `0.0.0.0` | Có |
| `DATABASE_URL` | `postgresql://app_backend.<ref>:<PASS>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres` | Có |
| `DATABASE_SSL` | `true` | Có |
| `DATABASE_POOL_MAX` | `10` | Khuyến nghị |
| `JWT_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự (`openssl rand -hex 32`) | Có |
| `REFRESH_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự khác `JWT_SECRET` | Có |
| `FRONTEND_URL` | Tạm để `http://localhost:5173`, sau Bước 3 cập nhật thành `https://<ten-app>.vercel.app` (không có dấu `/` ở cuối) | Có |
| `ORDER_CUTOFF_HOUR` | `4` (chốt đơn giao trong ngày lúc 04:00 sáng giờ VN) | Có |
| `BANK_ID` | Mã ngân hàng VietQR (VD: `MB`, `VCB`, `TCB`, `ACB`) | Có |
| `ACCOUNT_NO` | Số tài khoản nhận tiền thật hoặc tài khoản demo | Có |
| `ACCOUNT_NAME` | Tên chủ tài khoản IN HOA KHÔNG DẤU (VD: `FRESHORDER DEPOT`) | Có |
| `SEPAY_API_KEY` | Khóa bí mật webhook tạo trên SePay (≥ 16 ký tự) | Có |

### Chống ngủ đông Render Free Tier (Keep-Alive)
Render Free Tier tự ngủ sau 15 phút không có request (lần mở lại tốn ~20-40 giây):
- **Cách 1 (Khuyên dùng - ổn định nhất):** Đăng ký tài khoản miễn phí tại [cron-job.org](https://cron-job.org) hoặc [UptimeRobot](https://uptimerobot.com), tạo lịch HTTP `GET` gọi `https://<render-domain>.onrender.com/health` **mỗi 10 phút**.
- **Cách 2 (Có sẵn trong repo):** Vào GitHub Repo → *Settings → Secrets → Actions* → thêm secret `RENDER_HEALTH_URL = https://<render-domain>.onrender.com/health`. Workflow [.github/workflows/keep-alive.yml](../.github/workflows/keep-alive.yml) sẽ tự ping `/health` mỗi 10 phút.
- **Trải nghiệm người dùng phía Frontend:** Nếu máy chủ vừa tỉnh dậy chậm hơn 3,5 giây, Frontend tự hiển thị thanh thông báo **"Đang đánh thức máy chủ FreshOrder..."** kèm nút **"Kiểm tra ngay"**.

### Kiểm tra sau Bước 2
```powershell
Invoke-RestMethod "https://<render-domain>.onrender.com/health"
```
- **Đạt khi:** trả HTTP `200` với `{"status":"ok","service":"freshorder-api","database":"ok",...}` và truy cập được Swagger UI tại `https://<render-domain>.onrender.com/docs`.

---

## Bước 3: Triển khai Frontend React SPA trên Vercel

Repo đã cấu hình sẵn SPA rewrite tại [frontend/vercel.json](../frontend/vercel.json) để mọi đường dẫn `/products`, `/orders`, `/admin/orders` không bị lỗi 404 khi tải lại trang.

1. Đăng nhập [vercel.com](https://vercel.com) → **Add New Project** → chọn repo FreshOrder.
2. Cấu hình:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend` *(quan trọng!)*
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Thêm biến môi trường:
   - `VITE_API_URL` = `https://<render-domain>.onrender.com` *(không có dấu `/` ở cuối)*
4. Nhấn **Deploy** và lấy domain live `https://<your-project>.vercel.app`.
5. **Quay lại Render** → cập nhật `FRONTEND_URL` = `https://<your-project>.vercel.app` (hoặc hỗ trợ nhiều domain ngăn cách bằng dấu phẩy `https://<your-project>.vercel.app,http://localhost:5173`) → Render tự restart.

### Kiểm tra sau Bước 3
1. Mở `https://<your-project>.vercel.app`: gõ `"cải"` vào ô tìm kiếm → thấy dropdown gợi ý trả dữ liệu thật từ Render + Supabase.
2. F5 (Reload) trực tiếp tại URL `https://<your-project>.vercel.app/products` và `/admin` → không bị lỗi `404 NOT_FOUND` của Vercel.
3. Mở DevTools → Network → không có lỗi CORS.
4. Chạy lại `npm run test:load` đo thực tế trên Render Singapore:
   ```powershell
   $env:API_URL="https://<render-domain>.onrender.com"
   npm run test:load
   ```

---

## Bước 4: Cấu hình Webhook SePay & Kiểm thử Thanh toán Tự động

> **Lưu ý kiểm tra giao diện SePay:** Tên nhãn trên giao diện web SePay có thể thay đổi nhẹ theo phiên bản, nhưng nguyên tắc xác thực header `Authorization: Apikey <SEPAY_API_KEY>` và phương thức `POST JSON` giữ nguyên.

1. Đăng nhập [my.sepay.vn](https://my.sepay.vn) → liên kết tài khoản ngân hàng nhận tiền (trùng `BANK_ID` và `ACCOUNT_NO` đã khai báo trên Render).
2. Vào mục **Webhooks** → **Thêm Webhook**:
   - **Sự kiện:** Có tiền vào (`In`)
   - **URL gọi đến:** `https://<render-domain>.onrender.com/webhooks/sepay`
   - **Kiểu chứng thực:** `API Key`
   - **API Key:** nhập đúng chuỗi `SEPAY_API_KEY` đã cấu hình trên Render (SePay sẽ gửi header `Authorization: Apikey <SEPAY_API_KEY>`).
   - **Content-Type:** `application/json`
3. Nhấn **Lưu**.

### Kiểm tra sau Bước 4 (Giả lập SePay Webhook bằng `curl` hoặc PowerShell)

1. Tạo một đơn hàng chọn thanh toán **VietQR** trên web (giả sử sinh mã đơn `FO-1006`, tổng `1.250.000 ₫`, nội dung `FO1006`), giữ nguyên màn hình `/payment/:orderId`.
2. Gửi request giả lập SePay:

**Linux / macOS / Git Bash (`curl`):**
```bash
curl -X POST "https://<render-domain>.onrender.com/webhooks/sepay" \
  -H "Content-Type: application/json" \
  -H "Authorization: Apikey <SEPAY_API_KEY>" \
  -d '{
    "id": 20261207001,
    "gateway": "MBBank",
    "transactionDate": "2026-12-07 05:15:00",
    "accountNumber": "0123456789",
    "code": "FO1006",
    "content": "CHUYEN KHOAN FO1006",
    "transferType": "in",
    "transferAmount": 1250000
  }'
```

**Windows PowerShell:**
```powershell
$headers = @{
  "Content-Type"  = "application/json"
  "Authorization" = "Apikey <SEPAY_API_KEY>"
}
$body = @{
  id             = 20261207001
  gateway        = "MBBank"
  transferType   = "in"
  transferAmount = 1250000
  code           = "FO1006"
  content        = "CHUYEN KHOAN FO1006"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "https://<render-domain>.onrender.com/webhooks/sepay" -Headers $headers -Body $body
```

- **Đạt khi:**
  1. Lần gọi 1 trả HTTP `200` với `{"success":true,"order_code":"FO-1006","payment_status":"paid"}`.
  2. Màn hình VietQR trên trình duyệt tự động chuyển sang trạng thái xanh **"Đã thanh toán thành công!"** trong vòng 4 giây.
  3. Gọi lại lần 2 với **cùng `id: 20261207001`** trả HTTP `200` với `{"success":true,"duplicate":true}` (chứng minh **idempotent**).
  4. **Phương án dự phòng khi bảo vệ:** Nếu SePay hoặc mạng ngân hàng gặp sự cố, Admin vào `/admin/orders` mở đơn và nhấn **"Xác nhận đã thu tiền"** (`POST /admin/orders/:id/mark-paid`) - màn hình khách vẫn tự động chuyển xanh sau 4 giây!
