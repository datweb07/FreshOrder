# AGENTS.md - FreshOrder Project Guidelines (Nhóm 02 - QLDA CNTT)

## Overview
FreshOrder is a B2B fresh-produce ordering platform connecting a VietGAP/GlobalGAP supplier depot (FreshOrder Depot, TP.HCM) with restaurants/kitchens.

Roles:
- `restaurant`: B2B Portal users ordering produce.
- `supplier_admin`: Supplier staff/warehouse managers using Admin Panel.

## Mandatory Tech Stack
- Monorepo with 3 separated apps: `/frontend`, `/backend`, `/database` (+ `/docs`).
- **Frontend**: React 18 + TypeScript (strict) + Vite (SPA), React Router, TanStack Query, Zustand, React Hook Form + Zod, Tailwind CSS, lucide-react, Recharts. Deploy: Vercel.
- **Backend**: Node.js 20 + TypeScript (strict) + Fastify (`@fastify/cors`, `@fastify/jwt`, `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/swagger`, `@fastify/swagger-ui`), Zod validation, raw `pg` connection pool. Deploy: Render.
- **Database**: PostgreSQL on Supabase, raw SQL migrations & seed (no heavy ORM), 8 normalized 3NF tables + `v_debt_summary` view + RLS enforced via non-`BYPASSRLS` role (`app_backend`) with transaction-local `set_config('app.user_id', ..., true)` and `set_config('app.role', ..., true)`.
- **Auth**: Self-managed JWT (short-lived access token + refresh token), `bcryptjs` password hashing.
- **Payments**: COD, VietQR dynamic QR (`https://img.vietqr.io/image/<BANK_ID>-<ACCOUNT_NO>-compact2.png?amount=...&addInfo=FO<num>&accountName=...`), SePay webhook (`Authorization: Apikey <SEPAY_API_KEY>`, idempotent via unique `sepay_transaction_id`, always return HTTP 200 `{"success": true}` on accepted/duplicate events), 7-day credit limit (`debt`).

## Non-Negotiable Engineering Rules
- Never leave `// TODO` or mock core business logic.
- Always validate all inputs with Zod; never expose `password_hash` or `refresh_token_hash`.
- Stock deduction (FR-09) MUST run inside an ACID transaction with `SELECT ... FOR UPDATE` ordered by `products.id ASC` (deadlock-free) and log every movement to `inventory_logs`. Order cancellation MUST restore stock in a transaction and require `cancel_reason`.
- Preserve exactly 8 core domain tables (`users`, `restaurants`, `categories`, `products`, `orders`, `order_items`, `payments`, `inventory_logs`) to match the project report ERD.
- Keep Vietnamese UI 100%, format currency as `1.250.000 ₫` and decimals with comma `3,5 kg`, minimalist Google-inspired design system.
- Conventional Commits + Git Flow (`main`, `develop`, `feature/*`). Keep requirement tags (`FR-01`..`FR-10`, `NFR-01`..`NFR-03`, `AT-01`..`AT-08`) traceable across code, tests, and docs.
