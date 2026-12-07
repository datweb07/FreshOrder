# FreshOrder — Nền tảng Đặt hàng Thực phẩm Sạch B2B (Nhóm 02 – QLDA CNTT)

FreshOrder là nền tảng đặt hàng B2B kết nối nhà cung cấp thực phẩm sạch (**FreshOrder Depot, TP.HCM** — đạt chuẩn VietGAP / GlobalGAP / HACCP) với các nhà hàng, bếp ăn và đại lý bán lẻ.

## Kiến trúc Monorepo

```text
FreshOrder/
├── frontend/    # React 18 + TypeScript + Vite (SPA) + Tailwind CSS → Deploy Vercel
├── backend/     # Node.js 20 + TypeScript + Fastify + Zod + pg       → Deploy Render
├── database/    # PostgreSQL SQL migrations, seed, RLS tests, ERD    → Supabase
└── docs/        # Hướng dẫn Supabase, UAT, API, Deploy, Traceability
```

> **Ghi chú điều chỉnh công nghệ (báo cáo QLDA):** Next.js được thay bằng React SPA (Vite) + Fastify API tách riêng để deploy độc lập (Vercel / Render), dễ kiểm thử và phân chia công việc giữa các thành viên.

## Tài khoản Demo mặc định (Seed Data)

| Vai trò | Username | Email | Mật khẩu mặc định | Ghi chú |
|---|---|---|---|---|
| Nhà cung cấp (`supplier_admin`) | `admin_ncc` | `admin@freshorder.vn` | `Admin@2026` | Toàn quyền Admin Panel |
| Nhà hàng A (`restaurant`) | `nhahang_dalat` | `dalat@freshorder.vn` | `Fresh@2026` | Có sẵn đơn `FO-1002` (5 món, 45 kg) để demo Re-order (AT-03) |
| Nhà hàng B (`restaurant`) | `nhahang_b` | `saigonb@freshorder.vn` | `Fresh@2026` | Hạn mức công nợ 50.000.000 ₫ (7 ngày), có đơn nợ demo (AT-07) |

## Khởi chạy nhanh (Giai đoạn 1 — Database & Khung dự án)

### 1. Thiết lập Cơ sở dữ liệu (Supabase PostgreSQL)
Xem hướng dẫn chi tiết từng bước tại [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).

```powershell
# Cài đặt thư viện cho database
npm --prefix database install

# Tạo file biến môi trường
Copy-Item database\.env.example database\.env
# → Điền DATABASE_URL (postgres/admin) và DATABASE_APP_URL (role app_backend)

# Chạy migration (001 → 004)
npm run db:migrate

# (Tùy chọn) Tự sinh lại bcrypt hash mật khẩu nếu muốn đổi mật khẩu seed
npm run db:hash-passwords

# Nạp dữ liệu mẫu (15 sản phẩm, 3 tài khoản, đơn FO-1001..FO-1004)
npm run db:seed

# Chạy kiểm chứng Row Level Security (RLS)
npm run db:test:rls
```

### 2. Chạy khung Backend & Frontend

```powershell
# Backend (http://localhost:4000/health)
npm --prefix backend install
Copy-Item backend\.env.example backend\.env
npm run dev:backend

# Frontend (http://localhost:5173)
npm --prefix frontend install
Copy-Item frontend\.env.example frontend\.env
npm run dev:frontend
```

## Tài liệu liên quan

- Sơ đồ ERD & Từ điển dữ liệu (8 bảng 3NF): [database/schema.md](database/schema.md)
- Hướng dẫn thiết lập Supabase, RLS & Backup: [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)

## Quy ước Git (Git Flow & Conventional Commits)

- Nhánh chính: `main` (production), `develop` (tích hợp), `feature/<fr-code>-<ten-ngan>`
- Commit mẫu: `feat(db): add 3NF schema migrations and RLS policies (FR-01, FR-09)`
