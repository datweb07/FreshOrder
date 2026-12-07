# Bảng đối chiếu Backend Endpoint ↔ Yêu cầu Chức năng (FR / NFR / AT)

Tài liệu ánh xạ chi tiết toàn bộ REST API của FreshOrder (`/backend`, tài liệu Swagger UI tại `/docs`) với các mã yêu cầu trong báo cáo QLDA CNTT (Nhóm 02).

| Method | Endpoint | Quyền truy cập | Mã yêu cầu | Kịch bản UAT | Mô tả nghiệp vụ |
|---|---|---|---|---|---|
| `GET` | `/health` | Public | `NFR-03` | - | Kiểm tra trạng thái API & kết nối PostgreSQL (`SELECT 1`), dùng cho Render health check & keep-alive |
| `GET` | `/docs` | Public | `NFR-03` | - | Tài liệu OpenAPI / Swagger UI tương tác |
| `POST` | `/auth/register` | Public (rate-limit) | `FR-01`, `NFR-02` | `AT-01` | Đăng ký tài khoản nhà hàng (`role='restaurant'`), băm mật khẩu bcrypt, cấp JWT |
| `POST` | `/auth/login` | Public (rate-limit) | `FR-01`, `NFR-02` | `AT-01` | Đăng nhập bằng `username` hoặc `email`, trả `access_token` + `refresh_token` |
| `POST` | `/auth/refresh` | Public (rate-limit) | `FR-01`, `NFR-02` | - | Xác thực & xoay vòng cặp `access_token` / `refresh_token` |
| `POST` | `/auth/logout` | Authenticated | `FR-01`, `NFR-02` | - | Thu hồi `refresh_token_hash` trong CSDL |
| `GET` | `/auth/me` | Authenticated | `FR-01` | `AT-01` | Trả hồ sơ người dùng + nhà hàng (tuyệt đối không lộ `password_hash`) |
| `GET` | `/categories` | Public | `FR-02` | - | Danh sách nhóm hàng kèm `color_token` và số sản phẩm đang bán |
| `GET` | `/products` | Public | `FR-02`, `NFR-01` | `AT-02`, `AT-06` | Tìm kiếm (`q`), lọc nhóm (`category`), chứng nhận, phân trang, trả tồn kho khả dụng tức thời |
| `GET` | `/products/:id` | Public | `FR-02` | `AT-06` | Chi tiết sản phẩm & tồn kho hiện tại |
| `GET` | `/orders/settings` | Public | `FR-05` | - | Cấu hình khung giờ giao hàng & giờ chốt đơn (`ORDER_CUTOFF_HOUR`) |
| `POST` | `/orders` | `restaurant` | `FR-03`, `FR-05`, `FR-06`, `FR-09`, `NFR-01` | `AT-02`, `AT-04`, `AT-06` | Tạo đơn B2B: tính giá/kg phía server, khóa `SELECT ... FOR UPDATE ORDER BY id ASC`, kiểm tra hạn mức công nợ, trừ tồn kho & ghi `inventory_logs` trong 1 transaction ACID |
| `GET` | `/orders` | Authenticated (RLS) | `FR-10`, `FR-01` | `AT-03` | Lịch sử đơn của nhà hàng hiện tại (cô lập tuyệt đối bằng RLS) |
| `GET` | `/orders/:id` | Authenticated (RLS) | `FR-10`, `FR-01` | `AT-04` | Chi tiết đơn hàng cùng snapshot dòng hàng (nhà hàng khác nhận 404 do RLS) |
| `POST` | `/orders/:id/reorder` | `restaurant` | `FR-04` | `AT-03` | 1-Click Re-order: nạp lại món từ đơn cũ (`FO-1002`) với **giá sỉ mới nhất**, tự điều chỉnh/cảnh báo món thiếu tồn hoặc hết hàng |
| `GET` | `/orders/:id/payment` | Authenticated (RLS) | `FR-06` | `AT-04` | Trả trạng thái thanh toán & ảnh VietQR động (`img.vietqr.io`, nội dung `FO1005`) |
| `POST` | `/webhooks/sepay` | `Apikey` Header | `FR-06`, `NFR-02` | `AT-04` | Webhook SePay: xác thực `Authorization: Apikey`, chống trùng idempotent qua `sepay_transaction_id`, tự đánh dấu đơn `paid` và trả HTTP 200 `{"success": true}` |
| `POST` | `/admin/orders/:id/mark-paid` | `supplier_admin` | `FR-06` | - | Admin xác nhận thu tiền mặt COD hoặc chuyển khoản thủ công (dự phòng khi SePay lỗi) |
| `GET` | `/debts/me` | `restaurant` (RLS) | `FR-10`, `FR-01` | `AT-07` | Nhà hàng xem tổng hợp & chi tiết công nợ chu kỳ 7 ngày của chính mình |
| `GET` | `/admin/debts` | `supplier_admin` | `FR-10` | `AT-07` | Bảng tổng hợp công nợ tất cả nhà hàng từ view `v_debt_summary` |
| `GET` | `/admin/debts/:restaurantId` | `supplier_admin` | `FR-10` | `AT-07` | Chi tiết công nợ nhà hàng gom theo chu kỳ 7 ngày + lịch sử thu nợ |
| `POST` | `/admin/debts/:restaurantId/payments` | `supplier_admin` | `FR-10` | - | Ghi nhận thanh toán công nợ (theo đơn chỉ định hoặc phân bổ FIFO từ đơn cũ nhất) |
| `GET` | `/admin/debts/export.csv` | `supplier_admin` | `FR-10` | - | Xuất bảng đối soát công nợ CSV chuẩn UTF-8 BOM (chống CSV formula injection) |
| `GET` | `/admin/dashboard` | `supplier_admin` | `FR-07`, `FR-08`, `FR-10` | - | Chỉ số KPI, doanh thu 7 ngày, đơn theo trạng thái, danh sách sản phẩm sắp hết hàng |
| `GET` | `/admin/orders` | `supplier_admin` | `FR-08` | `AT-05` | Danh sách đơn hàng toàn hệ thống với bộ lọc trạng thái/ngày/tìm kiếm |
| `GET` | `/admin/orders/:id` | `supplier_admin` | `FR-08` | `AT-05` | Chi tiết đơn hàng phía Admin (kèm liên hệ nhà hàng & lịch sử thanh toán) |
| `PATCH` | `/admin/orders/:id/status` | `supplier_admin` | `FR-08` | `AT-05` | Duyệt đơn & chuyển trạng thái hợp lệ (`pending → confirmed → delivering → delivered`), hỗ trợ khóa lạc quan `expected_version` |
| `POST` | `/admin/orders/:id/cancel` | `supplier_admin` | `FR-08`, `FR-09` | - | Hủy/từ chối đơn (bắt buộc `reason`), idempotent, hoàn kho tự động trong 1 transaction ACID + ghi `inventory_logs` |
| `GET` | `/admin/products` | `supplier_admin` | `FR-07` | - | Danh sách toàn bộ sản phẩm (kể cả sản phẩm đang ẩn & cảnh báo sắp hết hàng) |
| `POST` | `/admin/products` | `supplier_admin` | `FR-07` | - | Thêm sản phẩm mới (ghi `inventory_logs` nếu có tồn đầu) |
| `PUT` | `/admin/products/:id` | `supplier_admin` | `FR-07` | - | Chỉnh sửa thông tin hoặc bật/tắt hiển thị sản phẩm |
| `DELETE` | `/admin/products/:id` | `supplier_admin` | `FR-07` | - | Ẩn sản phẩm (`is_active = false`) bảo toàn dữ liệu đơn cũ |
| `PATCH` | `/admin/products/:id/price` | `supplier_admin` | `FR-07` | - | Cập nhật giá sỉ theo ngày (trigger tự cập nhật `price_updated_at`) |
| `POST` | `/admin/products/:id/stock-adjust` | `supplier_admin` | `FR-07`, `FR-09` | - | Nhập kho / điều chỉnh tồn kho theo transaction ACID + ghi `inventory_logs` |
| `GET` | `/admin/inventory/logs` | `supplier_admin` | `FR-07`, `FR-09` | - | Sổ cái kiểm toán mọi biến động nhập/xuất/hoàn/điều chỉnh tồn kho |
