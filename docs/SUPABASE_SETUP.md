# Hướng dẫn Thiết lập Supabase, Role RLS & Sao lưu CSDL (FreshOrder)

Tài liệu này hướng dẫn từng bước tạo cơ sở dữ liệu PostgreSQL trên **Supabase**, cấu hình **Connection Pooler (Supavisor)** đúng chuẩn cho Render, tạo role ứng dụng `app_backend` không có quyền `BYPASSRLS`, chạy migration/seed và kiểm chứng RLS.

---

## Bước 1: Tạo Project Supabase

1. Đăng nhập tại [supabase.com](https://supabase.com) và nhấn **New Project**.
2. Điền thông tin:
   - **Name:** `freshorder-prod` (hoặc `freshorder-dev`)
   - **Database Password:** tạo mật khẩu mạnh (lưu lại an toàn, không chứa ký tự chưa URL-encode nếu copy trực tiếp vào URI, hoặc URL-encode các ký tự đặc biệt như `@` → `%40`, `#` → `%23`).
   - **Region:** chọn **Southeast Asia (Singapore) — `ap-southeast-1`** để độ trễ về TP.HCM thấp nhất (< 40 ms, đáp ứng NFR-01).
3. Chờ 1–2 phút đến khi trạng thái project chuyển sang **Active**.

---

## Bước 2: Lấy Connection String (Lưu ý quan trọng về Supavisor Pooler)

Nhấn nút **Connect** trên thanh công cụ Supabase → tab **Connection string** → chọn **URI**:

| Mục đích | Loại kết nối nên dùng | Cổng | Ghi chú kỹ thuật |
|---|---|---|---|
| Chạy `migrate.ts`, `seed.ts`, `pg_dump` (tài khoản `postgres`) | **Session pooler** | `5432` | Hỗ trợ IPv4 đầy đủ từ máy local Windows và Render. |
| Backend Fastify (`app_backend`, chạy trong `withUserTx`) | **Transaction pooler** (hoặc Session pooler) | `6543` (hoặc `5432`) | Xem phân tích Supavisor + `set_config` bên dưới. |

> **Cảnh báo IPv6 trên Supabase Free Tier:** Kết nối **Direct connection** (`db.<project-ref>.supabase.co:5432`) mặc định chỉ hỗ trợ IPv6. Máy tính Việt Nam hoặc Render Free Tier dùng IPv4 có thể bị lỗi `ENETUNREACH`. Vì vậy hãy dùng địa chỉ **Pooler** (`aws-0-ap-southeast-1.pooler.supabase.com`).
>
> **Cần kiểm tra trên dashboard của bạn:** Kiểm tra đúng định dạng username mà Supabase hiển thị ở mục **Connect → Pooler** (thông thường là `postgres.<project-ref>` cho admin và `app_backend.<project-ref>` cho role ứng dụng) và đúng hostname vùng (`aws-0-...` hoặc `aws-1-...`).

### Phân tích tương thích `set_config(..., true)` với Supabase Connection Pooler

Hệ thống FreshOrder dùng mẫu `withUserTx(user, fn)`:
1. Mở transaction tường minh `BEGIN` trên 1 client lấy từ `pg.Pool`.
2. Gọi `SELECT set_config('app.user_id', $1, true), set_config('app.role', $2, true);` (tham số `is_local = true` tương đương `SET LOCAL`, chỉ có hiệu lực trong transaction hiện tại và tự động xóa khi `COMMIT`/`ROLLBACK`).
3. Thực thi truy vấn nghiệp vụ và `COMMIT` (hoặc `ROLLBACK` nếu lỗi).

- **Với Transaction Pooler (port `6543`):** Supavisor giữ nguyên một kết nối Postgres thực trong suốt vòng đời một transaction `BEGIN ... COMMIT`, nên `set_config(..., true)` **hoạt động đúng** và không bao giờ rò rỉ context sang request khác. Lưu ý duy nhất: **không sử dụng named prepared statements** (`{ name: '...' }` trong `pg`), chỉ dùng câu truy vấn tham số hóa chuẩn `client.query(sql, params)`.
- **Phương án dự phòng nếu gặp giới hạn Transaction Pooler:** Đổi sang **Session Pooler (port `5432`)** cùng host pooler với `pg.Pool({ max: 10 })` — vẫn hỗ trợ IPv4, vẫn dùng chung mẫu `BEGIN ... set_config(..., true) ... COMMIT` mà **không cần tắt RLS**.

---

## Bước 3: Chạy Migration (001 → 004)

Trên máy local (thư mục gốc `d:\FreshOrder`):

```powershell
# 1. Cài đặt dependencies của /database
npm --prefix database install

# 2. Tạo file .env từ mẫu
Copy-Item database\.env.example database\.env
```

Mở `database\.env` và điền `DATABASE_URL` bằng **Session Pooler URI** của tài khoản `postgres` (ví dụ):

```env
DATABASE_URL=postgresql://postgres.<project-ref>:<POSTGRES_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
DATABASE_SSL=true
```

Chạy migration:

```powershell
npm run db:migrate
```

Kết quả mong đợi: `001_init_schema.sql`, `002_indexes.sql`, `003_rls_policies.sql`, `004_views_triggers.sql` đều báo `DONE` và được ghi vào bảng `schema_migrations`. Chạy lại lần 2 tất cả sẽ báo `SKIP`.

---

## Bước 4: Tạo Role `app_backend` (KHÔNG có `BYPASSRLS`)

Mặc định tài khoản `postgres` của Supabase có thuộc tính `rolbypassrls = true`, tức là **bỏ qua toàn bộ RLS**. Backend bắt buộc kết nối bằng một role riêng không có `BYPASSRLS`.

1. Mở **Supabase Dashboard → SQL Editor → New query**.
2. Copy toàn bộ nội dung file [database/scripts/setup-app-role.sql](../database/scripts/setup-app-role.sql).
3. Thay `'CHANGE_ME_STRONG_PASSWORD'` bằng mật khẩu mạnh của bạn (lưu lại).
4. Nhấn **Run** và kiểm tra bảng kết quả cuối cùng phải hiện:

| rolname | rolsuper | rolbypassrls |
|---|---|---|
| `app_backend` | `false` | `false` |

5. Cập nhật `DATABASE_APP_URL` trong `database\.env` (và `DATABASE_URL` trong `backend\.env`):

```env
DATABASE_APP_URL=postgresql://app_backend.<project-ref>:<APP_BACKEND_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres
```

> **Lưu ý kiểm tra trên Supabase:** Nếu Supabase báo lỗi xác thực `Tenant or user not found` với `app_backend.<project-ref>` trên cổng `6543`, hãy kiểm tra lại đúng tên pooler host trên màn hình **Connect**, hoặc thử kiểm tra xem role mới tạo đã có mật khẩu đúng chưa (không dùng ký tự đặc biệt chưa URL-encode).

---

## Bước 5: Nạp dữ liệu mẫu (`seed.sql`)

```powershell
# (Tùy chọn) Nếu muốn tự tạo hash mới cho mật khẩu demo:
npm run db:hash-passwords

# Nạp dữ liệu mẫu (idempotent — chạy lại nhiều lần không tạo bản ghi trùng)
npm run db:seed
```

Kiểm tra nhanh kết quả bảng tóm tắt sau khi chạy:
- `users_count`: **3** (`admin_ncc`, `nhahang_dalat`, `nhahang_b`)
- `restaurants_count`: **2** (Nhà hàng Đà Lạt Phố, Nhà hàng Bếp Sài Gòn)
- `categories_count`: **5**
- `products_count`: **15** (gồm Cải ngọt `25.000đ/kg`, Cà chua Beef tồn `100 kg`)
- `orders_count`: **4** (`FO-1001`..`FO-1004`; đơn tiếp theo sẽ là `FO-1005`)

---

## Bước 6: Kiểm chứng Row Level Security (Bằng chứng FR-01, NFR-02)

Chạy kiểm chứng tự động thông qua role `app_backend`:

```powershell
npm run db:test:rls
```

(Hoặc bằng `psql` nếu đã cài PostgreSQL Client Tools:)

```bash
psql "$DATABASE_APP_URL" -v ON_ERROR_STOP=1 -f database/tests/rls_test.sql
```

Kết quả mong đợi phải hiện đủ 5 dòng `[PASS 0]` → `[PASS 4]` và `ALL RLS assertions passed!`:
- `[PASS 0]` Xác nhận role kết nối là `app_backend`, `rolsuper = false`, `rolbypassrls = false`.
- `[PASS 1]` Request ẩn danh không đọc được bất kỳ đơn hàng/nhà hàng/người dùng/công nợ nào, chỉ đọc được 15 sản phẩm đang hoạt động.
- `[PASS 2]` Nhà hàng A (`nhahang_dalat`) chỉ thấy đơn `FO-1002` của mình, thấy **0** đơn của Nhà hàng B, bị chặn khi cố chèn/sửa đơn của Nhà hàng B, bị chặn sửa giá sản phẩm và tự nâng hạn mức công nợ.
- `[PASS 3]` Nhà hàng B (`nhahang_b`) không thấy đơn `FO-1002` của Nhà hàng A, chỉ thấy 3 đơn của mình và view `v_debt_summary` khớp chính xác `4.445.000 đ` nợ tuần, `1.300.000 đ` quá hạn, `5.745.000 đ` tổng nợ (AT-07).
- `[PASS 4]` Tài khoản `supplier_admin` (`admin_ncc`) thấy đầy đủ toàn bộ dữ liệu.

Chụp màn hình kết quả chạy `npm run db:test:rls` để đính kèm vào báo cáo môn học làm bằng chứng RLS!

---

## Bước 7: Sao lưu và Khôi phục CSDL (NFR-03)

### 7.1. Sao lưu thủ công bằng `pg_dump`

Yêu cầu cài sẵn PostgreSQL Client Tools (`pg_dump`, `pg_restore` phiên bản 15+).

- **Windows PowerShell:**
  ```powershell
  $env:DATABASE_URL="postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
  .\database\scripts\backup.ps1
  ```
- **Linux / macOS:**
  ```bash
  export DATABASE_URL="postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
  chmod +x database/scripts/backup.sh
  ./database/scripts/backup.sh
  ```

File backup được lưu tại `database/backups/freshorder_YYYYMMDD_HHMMSS.dump` (đã được đưa vào `.gitignore` để tránh lộ dữ liệu lên Git).

### 7.2. Khôi phục từ file backup

```bash
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --dbname="$DATABASE_URL" \
  database/backups/freshorder_YYYYMMDD_HHMMSS.dump
```

Sau khi khôi phục, chạy lại `database/scripts/setup-app-role.sql` để đảm bảo quyền `GRANT` cho role `app_backend` và chạy `npm run db:test:rls` để xác nhận hệ thống nguyên vẹn.
