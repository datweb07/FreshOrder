# Tài liệu REST API - FreshOrder Backend (`v1.0.0`)

- **Base URL (Local):** `http://localhost:4000`
- **Base URL (Production):** `https://<render-domain>.onrender.com`
- **Swagger UI tương tác:** `GET /docs` (OpenAPI 3.0.3)
- **Postman Collection:** [backend/postman/FreshOrder.postman_collection.json](../backend/postman/FreshOrder.postman_collection.json)

---

## 1. Quy ước chung

### Xác thực (Authentication)
- **JWT Bearer:** `Authorization: Bearer <access_token>` (hết hạn mặc định `15m`, làm mới bằng `POST /auth/refresh`).
- **SePay Webhook:** `Authorization: Apikey <SEPAY_API_KEY>`.

### Định dạng lỗi thống nhất
Mọi lỗi `4xx` / `5xx` đều trả JSON theo cấu trúc chuẩn:
```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Một số sản phẩm không đủ tồn kho khả dụng. Vui lòng điều chỉnh số lượng.",
    "details": {
      "shortages": [
        {
          "product_id": "44444444-4444-4444-8444-000000000006",
          "product_name": "Cà chua Beef Đà Lạt",
          "sku": "CUQ-001",
          "unit": "kg",
          "requested_qty": 25,
          "available_qty": 10
        }
      ]
    }
  }
}
```

Các mã lỗi nghiệp vụ chính: `VALIDATION_ERROR` (400), `UNAUTHORIZED` / `INVALID_CREDENTIALS` / `INVALID_REFRESH_TOKEN` (401), `FORBIDDEN` (403), `NOT_FOUND` / `ORDER_NOT_FOUND` / `PRODUCT_NOT_FOUND` (404), `INSUFFICIENT_STOCK` / `CREDIT_LIMIT_EXCEEDED` / `ORDER_VERSION_CONFLICT` / `INVALID_STATUS_TRANSITION` (409), `TOO_MANY_REQUESTS` (429).

---

## 2. Health Check (`NFR-03`)

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/health` | Kiểm tra dịch vụ & kết nối DB (`SELECT 1`). Trả `200 { status: "ok", database: "ok" }` hoặc `503`. |

---

## 3. Xác thực & Phân quyền - Auth (`FR-01`, `NFR-02`)

| Method | Endpoint | Auth | Request Body / Params | Phản hồi chính |
|---|---|---|---|---|
| `POST` | `/auth/register` | Public (rate-limit 10/phút) | `{ username, email, password, full_name, phone, restaurant_name, address, tax_code?, contact_name? }` | `201 { access_token, refresh_token, user, restaurant }` (`role` luôn là `restaurant`) |
| `POST` | `/auth/login` | Public (rate-limit 15/phút) | `{ identifier, password }` *(chấp nhận `username` hoặc `email`)* | `200 { access_token, refresh_token, user, restaurant }` (không bao giờ trả `password_hash`) |
| `POST` | `/auth/refresh` | Public (rate-limit 30/phút) | `{ refresh_token }` | `200` xoay vòng cặp token mới |
| `POST` | `/auth/logout` | Bearer | - | `200 { success: true }` (xóa `refresh_token_hash`) |
| `GET` | `/auth/me` | Bearer | - | `200 { user, restaurant }` |

---

## 4. Danh mục & Tồn kho công khai - Catalog (`FR-02`)

| Method | Endpoint | Query / Params | Phản hồi chính |
|---|---|---|---|
| `GET` | `/categories` | - | `200 { data: CategoryDto[] }` kèm `color_token`, `product_count` |
| `GET` | `/products` | `?q=&category=<slug\|uuid>&certification=&in_stock=&sort=&page=1&limit=24` | `200 { data: ProductDto[], pagination }` - chỉ trả sản phẩm `is_active = true` kèm `stock_qty` khả dụng |
| `GET` | `/products/:id` | `id: UUID` | `200 { data: ProductDto }` hoặc `404` |

---

## 5. Đơn hàng & 1-Click Re-order - Orders (`FR-03..FR-05`, `FR-09`)

| Method | Endpoint | Auth / Role | Request Body / Query | Phản hồi chính |
|---|---|---|---|---|
| `GET` | `/orders/settings` | Public | - | `200 { data: { cutoff_hour, delivery_slots, server_vn_date, server_vn_hour } }` |
| `POST` | `/orders` | `restaurant` | `{ delivery_date, delivery_slot, payment_method: "cod"\|"vietqr"\|"debt", note?, items: [{ product_id, quantity }] }` | `201 { data: OrderDetailDto }` (trừ kho ACID bằng `SELECT ... FOR UPDATE ORDER BY id ASC`, ghi `inventory_logs`, trả kèm `vietqr` nếu chọn VietQR). Thiếu tồn trả `409 INSUFFICIENT_STOCK`. |
| `GET` | `/orders` | Bearer (RLS) | `?status=&page=1&limit=20` | `200 { data: OrderSummaryDto[], pagination }` (chỉ trả đơn của chính nhà hàng) |
| `GET` | `/orders/:id` | Bearer (RLS) | `id: UUID` | `200 { data: OrderDetailDto }` (đơn nhà hàng khác trả `404` do RLS) |
| `POST` | `/orders/:id/reorder` | `restaurant` | `id: UUID` | `200 { data: ReorderPreviewDto }` nạp danh sách món kèm **giá sỉ mới nhất**, tự điều chỉnh `suggested_quantity` theo tồn hiện tại và liệt kê `warnings` |

**Ví dụ `POST /orders`:**
```json
{
  "delivery_date": "2026-12-08",
  "delivery_slot": "05:00-06:00",
  "payment_method": "vietqr",
  "note": "Giao cửa bếp sau lúc 5h15",
  "items": [
    { "product_id": "44444444-4444-4444-8444-000000000005", "quantity": 50 }
  ]
}
```

---

## 6. Thanh toán VietQR & Webhook SePay - Payments (`FR-06`)

| Method | Endpoint | Auth / Role | Request Body | Phản hồi chính |
|---|---|---|---|---|
| `GET` | `/orders/:id/payment` | Bearer (RLS) | - | `200 { data: { order_code, payment_status, total_amount, paid_amount, remaining_amount, vietqr: { bank_id, account_no, account_name, amount, add_info, qr_url }, payments } }` |
| `POST` | `/webhooks/sepay` | `Apikey` Header | `{ id, gateway, transferType, transferAmount, code?, content?, description? }` | `200 { success: true, order_code?, payment_status?, duplicate?, ignored? }`. Sai/thiếu Apikey trả `401`. |
| `POST` | `/admin/orders/:id/mark-paid` | `supplier_admin` | `{ method?: "cod"\|"vietqr"\|"bank_transfer"\|"cash", note? }` | `200 { data: { order_code, payment_status: "paid", already_paid } }` |

---

## 7. Công nợ & Đối soát 7 ngày - Debt (`FR-10`)

| Method | Endpoint | Auth / Role | Request / Query | Phản hồi chính |
|---|---|---|---|---|
| `GET` | `/debts/me` | `restaurant` (RLS) | - | `200 { data: { summary, cycles, orders, payments } }` |
| `GET` | `/admin/debts` | `supplier_admin` | `?q=&only_with_debt=true` | `200 { data: DebtSummaryDto[], totals }` |
| `GET` | `/admin/debts/:restaurantId` | `supplier_admin` | `restaurantId: UUID` | `200 { data: { summary, cycles, orders, payments } }` gom theo chu kỳ 7 ngày |
| `POST` | `/admin/debts/:restaurantId/payments` | `supplier_admin` | `{ amount, method: "bank_transfer"\|"cash"\|"vietqr", order_id?, note? }` | `201 { data: { paid_amount, allocations, summary } }` (chọn đơn cụ thể hoặc tự phân bổ FIFO từ đơn nợ cũ nhất) |
| `GET` | `/admin/debts/export.csv` | `supplier_admin` | - | `200 text/csv; charset=utf-8` (UTF-8 BOM, đã chống CSV formula injection) |

---

## 8. Quản trị Nhà cung cấp - Admin (`FR-07`, `FR-08`, `FR-09`)

| Method | Endpoint | Role | Request Body / Query | Phản hồi chính |
|---|---|---|---|---|
| `GET` | `/admin/dashboard` | `supplier_admin` | - | `200 { data: { kpis, revenue_by_day, orders_by_status, low_stock_products } }` |
| `GET` | `/admin/orders` | `supplier_admin` | `?status=&payment_status=&payment_method=&delivery_date=&date_from=&date_to=&q=&page=1&limit=25` | `200 { data: AdminOrderListItemDto[], pagination }` |
| `GET` | `/admin/orders/:id` | `supplier_admin` | `id: UUID` | `200 { data: AdminOrderDetailDto }` |
| `PATCH` | `/admin/orders/:id/status` | `supplier_admin` | `{ status: "confirmed"\|"delivering"\|"delivered", expected_version? }` | `200 { data: AdminOrderDetailDto }` (`409 ORDER_VERSION_CONFLICT` nếu có xung đột) |
| `POST` | `/admin/orders/:id/cancel` | `supplier_admin` | `{ reason (min 3 ký tự), expected_version? }` | `200 { data: { already_cancelled, order } }` (hoàn kho ACID + `inventory_logs`, idempotent) |
| `GET` | `/admin/products` | `supplier_admin` | `?q=&category=&is_active=&low_stock=true` | `200 { data: ProductDto[], pagination }` |
| `POST` | `/admin/products` | `supplier_admin` | `AdminProductPayload` | `201 { data: ProductDto }` |
| `PUT` | `/admin/products/:id` | `supplier_admin` | `Partial<AdminProductPayload>` | `200 { data: ProductDto }` |
| `DELETE` | `/admin/products/:id` | `supplier_admin` | `id: UUID` | `200 { data: ProductDto }` (soft-hide `is_active = false`) |
| `PATCH` | `/admin/products/:id/price` | `supplier_admin` | `{ price: number }` | `200 { data: ProductDto }` (trigger tự cập nhật `price_updated_at`) |
| `POST` | `/admin/products/:id/stock-adjust` | `supplier_admin` | `{ delta_qty, reason: "restock"\|"adjust", note? }` | `200 { data: { adjustment, product } }` |
| `GET` | `/admin/inventory/logs` | `supplier_admin` | `?product_id=&reason=&page=1&limit=30` | `200 { data: InventoryLogDto[], pagination }` |
