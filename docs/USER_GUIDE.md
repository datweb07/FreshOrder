# Hướng dẫn Sử dụng Hệ thống FreshOrder (User Guide)

Tài liệu hướng dẫn thao tác cho 2 nhóm người dùng chính: **Nhà hàng / Bếp ăn (B2B Portal)** và **Nhà cung cấp thực phẩm sạch (Admin Panel)**.

> **Gợi ý hoàn thiện báo cáo:** Chụp ảnh màn hình tương ứng với từng vị trí `[Ảnh chụp: ...]` bên dưới khi chạy ứng dụng live và chèn vào phụ lục báo cáo.

---

## Phần 1: Dành cho Nhà hàng / Bếp ăn (B2B Portal)

### 1.1. Trang chủ & Tìm kiếm nhanh (Màn hình 1)
1. Truy cập địa chỉ web FreshOrder (`/`).
2. Gõ trực tiếp tên nguyên liệu (VD: *"cải ngọt"*, *"cà chua"*, *"nấm"*) vào ô tìm kiếm trung tâm để xem gợi ý giá sỉ và tồn kho ngay lập tức, hoặc bấm vào các **chip nhóm hàng** (*Rau ăn lá*, *Củ quả*, *Nấm tươi*, *Rau thơm & Gia vị*, *Thịt sạch*).
3. Nhấn nút **Đăng nhập** ở góc trên bên phải để bắt đầu đặt hàng.

`[Ảnh chụp: Màn hình 1 - Trang chủ Landing phong cách tối giản]`

### 1.2. Đăng nhập & Đăng ký tài khoản Nhà hàng (Màn hình 2)
1. Tại `/login`, nhập **Username hoặc Email** và **Mật khẩu** (ví dụ demo: `nhahang_dalat` / `Fresh@2026`).
2. Nếu là nhà hàng mới, chọn tab **Đăng ký mới**, điền đầy đủ tên nhà hàng, địa chỉ giao hàng, số điện thoại liên hệ rồi nhấn **Tạo tài khoản nhà hàng**.

`[Ảnh chụp: Màn hình 2 - Trang Đăng nhập / Đăng ký B2B]`

### 1.3. Duyệt danh mục sỉ & Xem chi tiết sản phẩm (Màn hình 3 & 4)
1. Vào **Danh mục sỉ** (`/products`): tồn kho khả dụng được hệ thống tự động cập nhật mỗi 8 giây.
2. Lọc nhanh theo nhóm hàng, chứng nhận (**VietGAP / GlobalGAP / HACCP**) hoặc sắp xếp theo giá / tồn kho.
3. Nhấn nút **+** / **−** hoặc gõ trực tiếp số lượng thập phân (hỗ trợ dấu phẩy tiếng Việt, VD: `3,5`) rồi bấm **Thêm**.
4. Bấm vào tên/ảnh sản phẩm để mở **Chi tiết sản phẩm** (`/products/:id`), xem xuất xứ, quy đổi kg/đơn vị (VD: `1 thùng = 10 kg`, `1 bó = 0,5 kg`) và thành tiền tạm tính trước khi thêm vào giỏ.

`[Ảnh chụp: Màn hình 3 & 4 - Danh mục giá sỉ & Chi tiết sản phẩm]`

### 1.4. Kiểm tra Giỏ hàng & Tổng tải trọng xe tải (Màn hình 5)
1. Mở **Giỏ hàng** (`/cart`) - trên điện thoại có thanh màu xanh dính ở đáy màn hình hiển thị nhanh số món, tổng kg và tổng tiền.
2. Điều chỉnh số lượng thập phân (`3,5 kg`) bằng bàn phím hoặc nút `+/-` bước `0,5`.
3. Hệ thống tự động tính chính xác **Tổng trọng lượng xe tải (kg)** và **Tổng tiền thanh toán (₫)**. Nếu món nào vượt tồn kho thực tế, khung cảnh báo đỏ sẽ hiện kèm nút **"Điều chỉnh theo tồn kho"**.
4. Nhấn **Tiến hành đặt hàng**.

`[Ảnh chụp: Màn hình 5 - Giỏ hàng với số thập phân 3,5 kg và tổng tiền]`

### 1.5. Xác nhận đặt hàng & Khung giờ giao sáng sớm (Màn hình 6)
1. Tại `/checkout`, kiểm tra lại địa chỉ giao hàng của nhà hàng.
2. Chọn **Ngày giao hàng** và bắt buộc chọn **Khung giờ nhận hàng** (`04:00-05:00`, `05:00-06:00`, `06:00-07:00`, `07:00-08:00`, `08:00-09:00`). *Lưu ý: đặt giao cùng ngày cần gửi trước 04:00 sáng.*
3. Chọn **Phương thức thanh toán**:
   - **Chuyển khoản VietQR:** sinh mã QR động, tự xác nhận qua SePay.
   - **Tiền mặt khi nhận hàng (COD).**
   - **Công nợ gối đầu 7 ngày:** khả dụng với các nhà hàng đã được FreshOrder Depot cấp hạn mức.
4. Nhập ghi chú giao hàng (nếu có) và nhấn **Xác nhận đặt hàng**. Tồn kho sẽ được khóa ngay lập tức.

`[Ảnh chụp: Màn hình 6 - Trang Checkout chọn khung giờ & phương thức thanh toán]`

### 1.6. Thanh toán VietQR tự động (Màn hình 7)
1. Khi chọn VietQR, màn hình tự chuyển sang `/payment/:orderId` hiển thị ảnh **VietQR động** đã nhúng sẵn đúng số tiền và nội dung chuyển khoản `FOxxxx`.
2. Quét mã QR bằng ứng dụng ngân hàng bất kỳ (hoặc dùng nút **Sao chép** STK và nội dung `FOxxxx`).
3. Giữ nguyên trang - hệ thống tự động kiểm tra trạng thái thanh toán mỗi 4 giây và tự chuyển sang thông báo xanh **"Đã thanh toán thành công!"** ngay khi SePay báo tiền vào.

`[Ảnh chụp: Màn hình 7 - Trang VietQR chờ thanh toán & màn hình Đã thanh toán thành công]`

### 1.7. Lịch sử đơn, 1-Click Re-order & Công nợ của tôi (Màn hình 8)
1. Vào **Đơn hàng** (`/orders`): lọc đơn theo trạng thái, bấm **Chi tiết** để xem danh sách món và giá tại thời điểm đặt.
2. **Đặt lại nhanh 1 chạm (1-Click Re-order):** nhấn nút **"Đặt lại đơn này"** trên bất kỳ đơn cũ nào (VD: `FO-1002`). Hệ thống tự động nạp toàn bộ món vào giỏ với **giá sỉ mới nhất**, tự điều chỉnh các món thiếu tồn và báo rõ thay đổi.
3. Chọn tab **Công nợ 7 ngày** (`/orders?tab=debt`) để xem tổng nợ, nợ tuần gần nhất, nợ quá hạn và hạn mức còn khả dụng.

`[Ảnh chụp: Màn hình 8 - Lịch sử đơn hàng, nút Đặt lại đơn này & Tab Công nợ 7 ngày]`

---

## Phần 2: Dành cho Nhà cung cấp (Admin Panel - `/admin`)

Đăng nhập bằng tài khoản quản trị (`admin_ncc` / `Admin@2026`). Hệ thống tự điều hướng sang `/admin`.

### 2.1. Tổng quan Dashboard (Màn hình 9)
- Xem nhanh 4 chỉ số KPI (Doanh thu 7 ngày / hôm nay, Đơn mới chờ xác nhận, Tổng công nợ phải thu / quá hạn, Số sản phẩm sắp hết hàng).
- Theo dõi **biểu đồ cột doanh thu 7 ngày**, **biểu đồ donut trạng thái đơn** và danh sách mặt hàng dưới ngưỡng tồn an toàn.
- Biểu tượng **chuông** ở thanh trên cùng bật/tắt âm báo nhẹ mỗi khi có đơn đặt hàng mới từ nhà hàng.

`[Ảnh chụp: Màn hình 9 - Admin Dashboard với biểu đồ Recharts & cảnh báo sắp hết hàng]`

### 2.2. Duyệt đơn, Hủy hoàn kho & In phiếu xuất kho (Màn hình 10)
1. Vào **Đơn hàng** (`/admin/orders`): lọc theo trạng thái (`Chờ xác nhận` luôn ưu tiên lên đầu), ngày giao hoặc tìm mã đơn / tên nhà hàng.
2. Bấm vào dòng đơn hàng để mở ngăn kéo chi tiết bên phải:
   - Nhấn **"Duyệt đơn (Đã xác nhận)"** → **"Chuyển Đang giao"** → **"Xác nhận Đã giao"** theo đúng luồng trạng thái hợp lệ.
   - Nhấn **"Xác nhận đã thu tiền"** khi thu tiền mặt COD hoặc xác nhận chuyển khoản thủ công.
   - Nhấn **"Hủy đơn"** → bắt buộc nhập **lý do hủy** (tối thiểu 3 ký tự) → hệ thống tự động hoàn tồn kho theo ACID.
   - Nhấn **"In phiếu xuất kho"** để mở bản in A4 kèm **mã QR đơn hàng** và cột tick kiểm đếm kho.
3. Nếu một nhân viên khác vừa đổi trạng thái đơn hàng đó trước, hệ thống sẽ báo xung đột và tự tải lại trạng thái mới nhất để tránh thao tác nhầm.

`[Ảnh chụp: Màn hình 10 - Quản lý đơn hàng, Drawer chi tiết & Phiếu xuất kho có QR]`

### 2.3. Quản lý Sản phẩm, Cập nhật Giá sỉ theo ngày & Tồn kho (Màn hình 11)
1. Vào **Sản phẩm & Giá sỉ** (`/admin/products`).
2. **Sửa giá sỉ hàng ngày cực nhanh:** gõ trực tiếp giá mới vào ô giá ngay trên dòng sản phẩm và nhấn nút **Lưu** (hoặc phím `Enter`).
3. **Nhập kho / Điều chỉnh tồn:** bấm **"Nhập/Sửa tồn"**, chọn loại (`Restock` nhập mới hoặc `Adjust` kiểm kê), nhập số lượng dương hoặc âm (hỗ trợ dấu phẩy thập phân), kiểm tra tồn trước → tồn sau rồi xác nhận.
4. Bấm nút **Đang bán / Đang ẩn** để bật/tắt hiển thị sản phẩm trên B2B Portal, hoặc nhấn **Thêm sản phẩm** để tạo mặt hàng mới.
5. Chuyển sang tab **Nhật ký kho** để tra cứu lịch sử mọi biến động nhập/xuất/hoàn kho.

`[Ảnh chụp: Màn hình 11 - Bảng chỉnh giá sỉ inline, modal nhập kho & Nhật ký kho]`

### 2.4. Đối soát Công nợ 7 ngày & Xuất CSV (Màn hình 12)
1. Vào **Công nợ & Đối soát** (`/admin/debts`) để xem tổng dư nợ, nợ tuần hiện tại và nợ quá hạn của tất cả nhà hàng.
2. Bấm vào tên một nhà hàng (VD: *Nhà hàng Bếp Sài Gòn*) để mở chi tiết công nợ gom theo từng **chu kỳ 7 ngày**.
3. Nhấn **"Ghi nhận thanh toán nợ"** (hoặc **"Thu đơn này"** trên từng đơn) → chọn thu theo đơn cụ thể hoặc tự phân bổ **FIFO** từ đơn cũ nhất → nhập số tiền và mã tham chiếu ngân hàng.
4. Nhấn **"Xuất CSV đối soát"** để tải file `.csv` (UTF-8 BOM) mở trực tiếp bằng Microsoft Excel không lỗi phông tiếng Việt.

`[Ảnh chụp: Màn hình 12 - Bảng công nợ theo chu kỳ 7 ngày & Modal ghi nhận thanh toán]`
