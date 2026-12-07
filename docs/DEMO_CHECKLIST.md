# Checklist & Kịch bản Demo Bảo vệ Đồ án (5 Phút) - FreshOrder

Tài liệu chuẩn bị trước giờ bảo vệ và kịch bản trình diễn trực tiếp 5 phút (Nhóm 02 - QLDA CNTT) bao phủ đầy đủ 8 kịch bản chấp nhận **AT-01 → AT-08**.

---

## 1. Checklist chuẩn bị 15 phút trước giờ bảo vệ

- [ ] **Đánh thức Render Free Tier:** mở `https://<render-domain>.onrender.com/health` xác nhận trả `{"status":"ok","database":"ok"}`.
- [ ] **Kiểm tra dữ liệu sạch trên Supabase:**
  - Tồn **Cà chua Beef Đà Lạt** (`CUQ-001`) = `100 kg` (AT-06).
  - Giá **Cải ngọt VietGAP** (`RAU-005`) = `25.000 ₫/kg` (AT-02).
  - Đơn mẫu **FO-1002** (Nhà hàng A, 5 món, 45 kg) còn nguyên (AT-03).
  - Công nợ **Nhà hàng B** khớp `4.445.000 ₫` tuần / `1.300.000 ₫` quá hạn / `5.745.000 ₫` tổng (AT-07).
- [ ] **Mở sẵn 2 cửa sổ trình duyệt cạnh nhau (Split-screen):**
  - **Cửa sổ 1 (Trái - Normal):** B2B Portal Nhà hàng (`https://<vercel-domain>`).
  - **Cửa sổ 2 (Phải - Incognito):** Admin Panel NCC (`https://<vercel-domain>/admin`), đã đăng nhập `admin_ncc` / `Admin@2026`, bật nút **chuông âm báo** ở góc phải trên!
- [ ] **Mở sẵn 1 tab dự phòng:** Swagger UI (`https://<render-domain>.onrender.com/docs`) + cửa sổ terminal sẵn lệnh PowerShell giả lập SePay webhook (hoặc app ngân hàng sẵn sàng quét QR).

---

## 2. Kịch bản Demo Trực tiếp 5 Phút (Theo luồng nghiệp vụ thực tế)

### Phút 0:00 - 0:45 | Mở đầu & Đăng nhập phân quyền (AT-01)
1. **Mở Landing Page (`/`)** trên cửa sổ trái: nhấn mạnh giao diện tối giản kiểu Google, gõ `"cải"` vào thanh tìm kiếm lớn → hiện gợi ý tức thời + tồn kho thực.
2. Nhấn **Đăng nhập**, dùng nút điền nhanh **Nhà hàng A (`nhahang_dalat` / `Fresh@2026`)** → đăng nhập tức thời (`< 1,5s`).
3. **Chứng minh bảo mật RBAC (AT-01):** gõ thẳng `/admin` trên thanh địa chỉ → hiện ngay trang **403 - Không có quyền truy cập**. Quay lại `/products`.

### Phút 0:45 - 1:45 | Đặt hàng đêm thập phân + 1-Click Re-order (AT-02, AT-03)
1. **AT-02:** Mở **Cải ngọt VietGAP** (`25.000 ₫/kg`), gõ `3,5` (dấu phẩy VN) → thêm vào giỏ → mở `/cart` chỉ rõ **`3,5 kg`** và **`87.500 ₫`** (không sai số làm tròn).
2. **AT-03 (1-Click Re-order):** Vào **Đơn hàng** (`/orders`) → bấm **"Đặt lại đơn này"** trên `FO-1002` → trong ~1 giây giỏ hàng tự nạp đủ **5 món (45 kg)** với **giá sỉ mới nhất** kèm banner thông báo chênh lệch giá.

### Phút 1:45 - 2:45 | Trừ tồn kho tức thời & Checkout VietQR (AT-04, AT-06)
1. Xóa giỏ hoặc thêm **20 kg Cà chua Beef** (tồn đang `100 kg`) + **16 kg Cải ngọt** (hoặc `50 kg` Cải ngọt = `1.250.000 ₫` cho đúng số liệu AT-04).
2. Vào **Checkout (`/checkout`)**: chọn ngày giao sáng mai, chọn khung giờ **`05:00-06:00`**, chọn **Chuyển khoản VietQR**, bấm **Xác nhận đặt hàng**.
3. **Chứng minh AT-06:** Quay sang cửa sổ Admin (hoặc mở tab danh mục) → tồn **Cà chua Beef** giảm ngay từ **`100 kg → 80 kg`** tức thời (không thể bán vượt tồn; nhắc kết quả test 50 người đặt đồng thời = 10 thành công / 40 bị chặn / 0 âm kho).
4. **Chứng minh AT-04:** Trên màn hình `/payment/:orderId`, chỉ rõ mã **VietQR động** đúng số tiền và nội dung chuyển khoản `FOxxxx` có nút sao chép.

### Phút 2:45 - 3:45 | Admin nhận chuông đơn mới, duyệt đơn & SePay tự xác nhận (AT-05, FR-06)
1. Trên cửa sổ Admin bên phải: nghe **âm báo nhẹ** + thấy **huy hiệu đỏ** tăng lên trên mục Đơn hàng.
2. Mở đơn mới ở `/admin/orders`:
   - Bấm **"Duyệt đơn (Đã xác nhận)"** → trạng thái đổi sang xanh dương **Đã xác nhận** (AT-05).
   - Bấm **"In phiếu xuất kho"** để giảng viên thấy phiếu xuất kho có **mã QR đơn hàng** và ô tick kiểm hàng.
3. **Chứng minh SePay Webhook tự động:** Chạy lệnh giả lập SePay webhook (hoặc chuyển khoản thật) → sau 3-4 giây, cửa sổ Nhà hàng bên trái **tự động chuyển sang màn hình xanh "Đã thanh toán thành công!"** không cần F5! *(Dự phòng nếu SePay chậm: bấm "Xác nhận đã thu tiền" bên Admin - hiệu ứng tự chuyển xanh y hệt!)*

### Phút 3:45 - 4:40 | Cập nhật giá sỉ, Công nợ gối đầu 7 ngày & Xuất CSV (FR-07, AT-07)
1. Sang `/admin/products`: sửa nhanh giá sỉ 1 sản phẩm inline ngay trên bảng + mở tab **Nhật ký kho (`inventory_logs`)** chứng minh mọi lần trừ/hoàn/nhập kho đều có dấu vết kiểm toán.
2. Sang `/admin/debts`: bấm vào **Nhà hàng Bếp Sài Gòn (Nhà hàng B)** → đối chiếu bảng chi tiết theo **chu kỳ 7 ngày** (`4.445.000 ₫` nợ tuần, `1.300.000 ₫` quá hạn, `5.745.000 ₫` tổng nợ - khớp 100% AT-07) → bấm **"Xuất CSV đối soát"**.

### Phút 4:40 - 5:00 | Chốt bằng chứng QA & Chuyển sang Q&A
- Chiếu nhanh biểu đồ **Dashboard (`/admin`)** (doanh thu 7 ngày + donut trạng thái + cảnh báo Nấm rơm sắp hết hàng) và tóm tắt số liệu kiểm thử: **16/16 test Backend (gồm 50 VU đồng thời 0 oversell), 7/7 test Frontend, 8/8 AT PASS, 8/8 bảo mật PASS, 9/9 bug đã đóng**.

---

## 3. Các câu hỏi giảng viên thường hỏi & Gợi ý trả lời ngắn gọn

1. **Hỏi: Báo cáo ghi Next.js nhưng sao code dùng React Vite + Fastify tách riêng?**
   - *Trả lời:* Nhóm đã chủ động điều chỉnh sang **React SPA (Vite) + Fastify REST API** tách riêng để deploy độc lập (Vercel cho FE, Render cho BE), dễ phân chia công việc song song giữa các thành viên (nhóm 4 dev), dễ test tải/tích hợp độc lập qua Swagger/Postman và giảm độ phức tạp SSR cho bài toán B2B Portal. Điều chỉnh này đã ghi rõ trong chương Ràng buộc/Kết luận và `README.md`.
2. **Hỏi: Làm sao đảm bảo 50 nhà hàng đặt cùng lúc không bán vượt tồn?**
   - *Trả lời:* Toàn bộ thao tác tạo đơn chạy trong **1 transaction PostgreSQL ACID**, khóa hàng bằng `SELECT ... FOR UPDATE ORDER BY id ASC` (sắp xếp theo ID để tránh deadlock), kiểm tra tồn ngay trên bản ghi đã khóa rồi trừ và ghi `inventory_logs`, đồng thời có `CHECK (stock_qty >= 0)` ở tầng DB. Đã chứng minh bằng test tự động 50 request song song trên tồn 10 → đúng 10 thành công, 40 trả `409`, 0 lỗi 500, tồn cuối đúng 0.
3. **Hỏi: RLS hoạt động thế nào khi backend kết nối chung 1 connection pool?**
   - *Trả lời:* Backend kết nối bằng role riêng `app_backend` có thuộc tính **`NOBYPASSRLS`** (không dùng `postgres`). Mỗi request chạy trong transaction `withUserTx` gọi `set_config('app.user_id', ..., true)` và `set_config('app.role', ..., true)` với cờ `is_local = true` - tự động xóa sạch khi transaction kết thúc nên không bao giờ rò rỉ dữ liệu giữa các nhà hàng trên Supavisor Pooler. Đã có script `database/tests/rls_test.sql` chứng minh.
4. **Hỏi: Nếu webhook SePay gửi trùng 2 lần hoặc bị gián đoạn thì sao?**
   - *Trả lời:* Bảng `payments` có ràng buộc `UNIQUE(sepay_transaction_id)` và endpoint kiểm tra trùng trước khi chèn nên nhận trùng luôn bỏ qua và trả HTTP `200 {"success": true}` (idempotent). Nếu dịch vụ SePay gián đoạn, Admin có nút dự phòng **"Xác nhận đã thu tiền"** để không nghẽn quy trình giao hàng.
