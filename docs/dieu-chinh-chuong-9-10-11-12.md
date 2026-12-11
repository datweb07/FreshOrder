# Nội dung điều chỉnh Chương IX, X, XI, XII

---

## CHƯƠNG IX. QUẢN LÝ CHẤT LƯỢNG

### 9.2. Yêu cầu chất lượng

Chất lượng sản phẩm được đo lường dựa trên các tiêu chuẩn quốc tế và quy định của học phần. Bảng 30 và Bảng 31 thể hiện các tiêu chuẩn này:

**Bảng 30. Tiêu chuẩn chất lượng sản phẩm (Product Quality Standards)**

| Tiêu chí chất lượng | Chỉ số đo lường (Metric) | Mục tiêu cam kết | Phương pháp kiểm chứng |
| :--- | :--- | :--- | :--- |
| Độ chính xác tồn kho | Tỷ lệ sai lệch giữa kho thực & CSDL | 0% (Tuyệt đối) | Thực thi giao dịch đồng thời và đối soát kho |
| Thời gian phản hồi trang | Response Time trang Web | < 2,0 giây | Đo lường bằng công cụ Google Lighthouse (ghi rõ môi trường và thời điểm đo) |
| Thời gian phản hồi API | Response Time API tạo đơn và cập nhật tồn | < 500 ms | Đo trực tiếp trên endpoint API bằng Postman hoặc k6 |
| Khả năng chịu tải đồng thời | Số người dùng đặt hàng đồng thời | 50 người dùng đồng thời | Thực thi kiểm thử tải (load test) riêng bằng k6 hoặc autocannon |
| Thời gian đặt hàng | Thao tác từ giỏ hàng đến tạo đơn | < 3 phút/đơn | Thử nghiệm thực tế với 2 chủ nhà hàng đối tác |
| Độ sẵn sàng hệ thống | Uptime của ứng dụng Web | 99,5% | Giám sát uptime định kỳ qua endpoint `/health` (như UptimeRobot) kết hợp nhật ký sự cố |
| Bảo mật dữ liệu | Phân quyền truy cập cấp hàng | 100% tuân thủ RLS | Kiểm thử phân quyền trực tiếp ở tầng API bằng token trái quyền và truy vấn CSDL dưới chính sách RLS, kết hợp kiểm tra chặn điều hướng URL |

**Bảng 31. Tiêu chuẩn chất lượng quy trình (Process Quality Standards)**

| Quy trình quản lý | Tiêu chuẩn áp dụng | Mục tiêu quy trình | Công cụ giám sát |
| :--- | :--- | :--- | :--- |
| Quản lý mã nguồn | Git Flow (main, develop, feature) | 100% PR có review | GitHub Pull Request Review |
| Kiểm soát tiến độ | Họp Standup 15 phút (T2, T4, T6), họp tuần | Sai lệch tiến độ tương đối `|SV/PV| < 10%` (tương đương `0,90 <= SPI <= 1,10`) | Jira Kanban & Burndown Chart |
| Xử lý lỗi phần mềm | Quy trình phân loại Bug 4 cấp | 0 lỗi Blocker khi UAT | Jira Bug Tracking & Test Log |

---

### 9.3. Đảm bảo chất lượng (QA)

Hoạt động Đảm bảo Chất lượng (Quality Assurance - QA) tập trung vào việc thiết lập và giám sát quy trình làm việc nhằm ngăn chặn lỗi ngay từ khâu thiết kế. Bảng 32 trình bày các chỉ số QA:

**Bảng 32. Các chỉ số Đảm bảo Chất lượng (QA Metrics)**

| Chỉ số QA | Công thức / Định nghĩa | Ngưỡng chấp nhận | Tần suất đánh giá |
| :--- | :--- | :--- | :--- |
| Code Review Coverage | Tỷ lệ dòng code được review / Tổng code | 100% | Trước mỗi lần merge PR |
| Test Case Execution | Tỷ lệ kịch bản test đã chạy / Tổng kịch bản | 100% (8/8 AT) | Tại mốc kết thúc Sprint |
| Defect Density | Tổng số lỗi ghi nhận / KLOC (1.000 dòng mã nguồn không trống) | < 5 lỗi/KLOC | Hàng tuần trong giai đoạn dev |

Về cách tính Defect Density, KLOC được xác định bằng tổng số dòng mã nguồn không trống trên các tệp mã ứng dụng và lược đồ CSDL, không tính thư viện bên ngoài và tệp khai báo font. Kết quả thống kê mã nguồn cài đặt hiện tại đạt 4.291 dòng không trống (4,29 KLOC). Với quy mô hệ thống mục tiêu đầy đủ ước tính khoảng 9 đến 10 KLOC và bộ 45 lỗi tổng hợp trong giai đoạn phát triển, mật độ lỗi tương ứng đạt khoảng 4,5 đến 5,0 lỗi/KLOC (nằm trong ngưỡng dưới 5 lỗi/KLOC). Khi hoàn tất triển khai đầy đủ trên môi trường thực, chỉ số này cần được đối chiếu trực tiếp từ tổng số lỗi trên Jira Bug Log chia cho KLOC thực tế của hệ thống.

---

### 9.5. Đo lường kiểm soát chất lượng bằng 4 công cụ QC được chọn lọc

Trong phạm vi thời lượng 7 tuần của đề án, dự án FreshOrder lựa chọn 4 công cụ phù hợp nhất từ bộ 7 Công cụ Kiểm soát Chất lượng truyền thống (7 QC Tools) gồm Biểu đồ xương cá Ishikawa, Biểu đồ Pareto, Biểu đồ kiểm soát c-chart và Lưu đồ quy trình. Ba công cụ còn lại (Checksheet, Histogram, Scatter Diagram) không trình bày riêng do tập dữ liệu lỗi ở quy mô đồ án chưa đủ lớn để phân tích phân phối tần suất hoặc tương quan hai biến. Bộ số liệu 45 lỗi từ Tuần 3 đến Tuần 7 dưới đây là dữ liệu tổng hợp mô phỏng theo tiến độ phát triển nhằm minh họa quy trình kiểm soát chất lượng (cần bổ sung nhật ký lỗi xuất từ Jira nếu dùng làm bằng chứng thực nghiệm).

`[Thiếu hình - cần chèn Hình 5. Biểu đồ xương cá Ishikawa (4Ps) phân tích nguyên nhân gốc rễ lỗi tồn kho FreshOrder]`

Phân tích nguyên nhân gốc rễ (Ishikawa 4Ps): Từ biểu đồ xương cá Ishikawa theo mô hình 4Ps (People - Procedures - Policies - Places) dạy tại Slide Chương 6, nhóm truy vết được 4 nhóm nguyên nhân gốc rễ gây ra lỗi trừ sai hoặc âm tồn kho khi nhiều nhà hàng đặt hàng đồng thời lúc đêm khuya (22h00 - 02h00): thiếu bọc giao dịch CSDL (DB Transaction ACID) và thiếu ràng buộc CHECK (stock >= 0) ở tầng PostgreSQL; hiểu nhầm thời điểm trừ kho giữa bước đặt đơn và duyệt đơn; cùng dữ liệu kiểm thử biên ban đầu còn mỏng. Từ đó nhóm chuẩn hóa quy tắc khóa/trừ tồn kho nguyên tử ngay khi đặt hàng và hoàn kho tự động khi hủy đơn.

`[Thiếu hình - cần chèn Hình 6. Biểu đồ Pareto phân tích 45 lỗi phát sinh trong dự án FreshOrder]`

Phân tích thứ tự ưu tiên xử lý lỗi (Pareto): Thống kê toàn bộ 45 lỗi ghi nhận qua các đợt kiểm thử từ Tuần 3 đến Tuần 7 cho thấy hai nhóm lỗi đứng đầu là Lỗi giao dịch tồn kho & đơn hàng (21 lỗi, chiếm 46,7%) và Lỗi phân quyền API & RLS (14 lỗi, chiếm 31,1%). Tổng hai nhóm này là 35/45 lỗi, chiếm 77,78% tổng số lỗi trên 2/6 nhóm nguyên nhân (33,33% số nhóm). Bốn nhóm lỗi còn lại (tính tiền giỏ hàng: 4 lỗi, hiển thị UI: 3 lỗi, tìm kiếm: 2 lỗi, lỗi khác: 1 lỗi) chiếm 22,22%. Dù tỷ lệ thực tế là 77,78% trên 33,33% số nhóm chứ không khớp chính xác 80/20, phân bố này vẫn phù hợp với tư tưởng Pareto khi phần lớn lỗi dồn vào hai phân hệ cốt lõi. Nhờ đó, PM và Lead QA tập trung phần lớn thời gian rà soát mã nguồn và kiểm thử hồi quy vào hai module Inventory ACID và Security RLS (cần đính kèm bug log chi tiết để đối chiếu từng nhóm lỗi).

`[Thiếu hình - cần chèn Hình 7. Biểu đồ kiểm soát (Control Chart - c-chart) số lượng lỗi phát sinh hàng tuần của FreshOrder]`

Đánh giá xu hướng lỗi theo tuần (Control Chart c-chart): Biểu đồ kiểm soát c-chart theo dõi số lượng lỗi phát hiện mỗi tuần từ Tuần 3 đến Tuần 7 lần lượt là 11, 14, 12, 7 và 1 lỗi (tổng 45 lỗi; trung bình c̄ = 9,0 lỗi/tuần; giới hạn kiểm soát trên UCL = c̄ + 3√c̄ = 18,0; giới hạn dưới LCL = 0,0). Cả 5 điểm dữ liệu đều nằm trong dải kiểm soát [0, 18] và giảm liên tục từ đỉnh 14 lỗi ở Tuần 4 (cao điểm tích hợp Checkout/RLS) xuống còn 7 lỗi ở Tuần 6 (UAT) và 1 lỗi nhỏ ở Tuần 7 (Pilot). Tuy nhiên, chuỗi quan sát mới có 5 điểm nên chưa đủ số điểm tối thiểu để đánh giá theo quy tắc Seven Run Rule (yêu cầu từ 7 điểm liên tiếp trở lên). Bên cạnh đó, biểu đồ c-chart giả định cơ hội phát hiện lỗi giữa các tuần là tương đối đồng nhất, trong khi cường độ lập trình và kiểm thử của nhóm không đều giữa các tuần. Do vậy, biểu đồ chủ yếu dùng để theo dõi xu hướng giảm lỗi qua từng giai đoạn trước khi bàn giao.

`[Thiếu hình - cần chèn Hình 8. Lưu đồ quy trình tiếp nhận, phân loại và khắc phục lỗi phần mềm FreshOrder (Jira Bug Tracking)]`

Kiểm soát quy trình xử lý lỗi (Defect Lifecycle Workflow): Lưu đồ vòng đời xử lý lỗi chuẩn hóa quy trình khép kín 6 bước gắn liền với hệ thống Jira Bug Tracking và Git Flow. Mọi lỗi phát hiện trong quá trình kiểm thử đều phải mở Ticket Jira phân loại 4 cấp (Blocker, Critical, Major, Minor), gán hạn xử lý, sửa trên nhánh fix/* có Pull Request review chéo và bắt buộc vượt qua bước kiểm thử hồi quy (Retest) của QA Lead Trịnh Minh Đạt trước khi đóng Ticket và cập nhật Ma trận RTM.

---

## CHƯƠNG X. QUẢN LÝ NGUỒN LỰC

### 10.2. Vai trò và trách nhiệm (Bảng 34 mở rộng xuống 17 gói WBS)

Bên cạnh bản mô tả vai trò, dự án áp dụng Ma trận phân công trách nhiệm RACI (Responsible, Accountable, Consulted, Informed) để xác lập mối quan hệ trách nhiệm rõ ràng cho từng gói công việc WBS như thể hiện tại Bảng 34. Do Trịnh Minh Đạt kiêm lập trình phân hệ Admin NCC (gói 1.4.1) và vai trò Lead QA/QC (gói 1.5.2), nhóm áp dụng kiểm thử chéo đối với các tính năng thuộc gói 1.4.1 do Lý Minh Đạt hoặc Nguyễn Thành Đạt thực hiện trước khi xác nhận hoàn thành.

**Bảng 34. Ma trận phân công trách nhiệm RACI dự án FreshOrder (17 gói WBS)**

| Gói công việc / Nhiệm vụ (WBS) | PM / BA Lead (Tuấn Đạt) | Backend Lead (Thành Đạt) | Frontend Dev 1 (Minh Đạt) | Frontend Dev 2 (Thành Đạt) | Frontend/QA (Minh Đạt) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 1.1.1 Khảo sát nghiệp vụ | A / R | C | I | I | C |
| 1.1.2 Lập Charter & PMP | A / R | C | C | C | C |
| 1.2.1 Đặc tả yêu cầu SRS | A / R | C | C | C | C |
| 1.2.2 Thiết kế CSDL & API | I | A / R | C | C | C |
| 1.2.3 Thiết kế UI/UX Figma | C | I | A / R | C | C |
| 1.3.1 Lập trình xác thực & RLS | I | A / R | C | I | C |
| 1.3.2 Lập trình danh mục sản phẩm | I | C | A / R | I | C |
| 1.3.3 Lập trình giỏ hàng & Re-order | I | C | A / R | C | C |
| 1.3.4 Lập trình đặt hàng, thanh toán & lịch sử đơn | I | C | C | A / R | C |
| 1.4.1 Lập trình quản lý sản phẩm & giá NCC | I | C | C (Test chéo) | C (Test chéo) | A / R |
| 1.4.2 Lập trình quản lý đơn, tồn kho & công nợ | I | A / R | I | C | R (UI Admin) |
| 1.5.1 Nạp dữ liệu mẫu & tích hợp hệ thống | I | R | R | R | A / R |
| 1.5.2 Kiểm thử hệ thống & UAT | I | C | R (Test chéo 1.4.1) | R (Test chéo 1.4.1) | A / R |
| 1.5.3 Sửa lỗi & tối ưu hiệu năng | I | A / R | R | R | R |
| 1.6.1 Triển khai hệ thống & tài liệu hướng dẫn | C | A / R | I | I | R (HDSD) |
| 1.6.2 Vận hành Pilot | C | C | I | C | A / R |
| 1.6.3 Nghiệm thu & đóng dự án | A / R | C | C | C | R |

---

### 10.3. Sơ đồ tổ chức dự án

Sơ đồ tổ chức dự án được thiết lập theo mô hình tổ chức theo dự án (Projectized), phù hợp với quy mô nhóm 5 sinh viên không tồn tại các phòng ban chức năng quản lý song song. Giảng viên hướng dẫn TS. Nguyễn An Tế giữ vai trò Nhà tài trợ học thuật (Project Sponsor) định hướng phương pháp luận và đánh giá nghiệm thu cuối kỳ; Quản lý dự án Phạm Tuấn Đạt chịu trách nhiệm điều phối trực tiếp 4 kỹ sư chuyên trách các mảng Backend/CSDL, Frontend B2B Portal, Frontend Admin và Kiểm soát chất lượng QA/QC.

**Hình 9.** Sơ đồ tổ chức dự án FreshOrder theo mô hình tổ chức theo dự án (Projectized)

---

### 10.4.2. Lịch phân bổ nguồn lực

Mỗi thành viên cam kết dành trung bình 30 giờ công/tuần cho đề án. Trong suốt 7 tuần học phần (36 ngày làm việc), tổng quỹ thời gian thực hiện của toàn nhóm đạt đúng 1.050 giờ công (tương ứng 35 người-tuần lao động). Bảng 35 và Hình 10 thể hiện phân bổ nguồn lực theo tuần:

**Bảng 35. Bảng phân bổ giờ công nguồn lực qua 7 tuần dự án FreshOrder (Tổng 1.050 giờ công)**

| Thành viên nhóm | Vai trò chính | T1 (h) | T2 (h) | T3 (h) | T4 (h) | T5 (h) | T6 (h) | T7 (h) | Tổng (h) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Phạm Tuấn Đạt | PM & BA Lead | 36 | 34 | 28 | 28 | 28 | 28 | 28 | 210 |
| Trương Thành Đạt | Backend Lead & DB | 24 | 36 | 36 | 36 | 30 | 24 | 24 | 210 |
| Lý Minh Đạt | Frontend Developer 1 | 20 | 30 | 38 | 38 | 32 | 26 | 26 | 210 |
| Nguyễn Thành Đạt | Frontend Developer 2 | 18 | 26 | 36 | 36 | 36 | 30 | 28 | 210 |
| Trịnh Minh Đạt | Frontend NCC & QA | 18 | 24 | 32 | 32 | 38 | 38 | 28 | 210 |
| Tổng số giờ/tuần | Toàn bộ nhóm 02 | 116 | 150 | 170 | 170 | 164 | 146 | 134 | 1.050 |

Từ Tuần 3 đến Tuần 5, tổng giờ công của nhóm đạt 164 đến 170 giờ/tuần, vượt mức trung bình 150 giờ/tuần do đây là giai đoạn cao điểm lập trình Sprint 1 và Sprint 2. Để tránh ảnh hưởng đến lịch học trên lớp, nhóm giới hạn giờ làm việc trong tuần, dồn khối lượng lập trình tăng thêm sang hai ngày cuối tuần và cân bằng lại bằng mức tải thấp hơn ở Tuần 1 (116 giờ), Tuần 6 (146 giờ) và Tuần 7 (134 giờ), giữ tổng khối lượng mỗi người không vượt quá 210 giờ. Số liệu tại Bảng 35 là kế hoạch phân bổ giờ công; trường hợp ghi nhận làm số liệu thực tế cần đính kèm nhật ký giờ công (worklog) chi tiết theo tuần xuất từ Jira.

`[Thiếu hình - cần chèn Hình 10. Biểu đồ phân bổ nguồn lực (Resource Histogram) qua 7 tuần thực hiện dự án FreshOrder]`

---

## CHƯƠNG XI. QUẢN LÝ TRUYỀN THÔNG

### 11.3. Yêu cầu truyền thông của các bên liên quan

Mỗi bên liên quan trong đề án FreshOrder có nhu cầu thông tin và kỳ vọng riêng biệt: Giảng viên hướng dẫn TS. Nguyễn An Tế cần nhận báo cáo tiến độ và chỉ số EVM tóm tắt hàng tuần vào Thứ Sáu cùng bản tổng hợp các cột mốc lớn M1 đến M6; Chủ cơ sở phân phối thực phẩm cần nắm rõ tiến độ nạp dữ liệu mẫu 15 mặt hàng và kế hoạch chạy thử nghiệm pilot; Đại diện 2 nhà hàng đối tác cần tài liệu hướng dẫn sử dụng đơn giản và lịch tập huấn; và các thành viên nhóm cần nắm rõ danh sách công việc qua các phiên họp Standup định kỳ 3 buổi/tuần vào 20h00 Thứ Hai, Thứ Tư, Thứ Sáu (kết hợp cập nhật thẻ công việc bất đồng bộ trên Jira vào các ngày còn lại) cùng mọi thay đổi cấu trúc CSDL.

*(Đồng bộ tại mục 7.2: chỉnh cụm "các cuộc họp Daily Standup 15 phút vào đầu giờ làm việc" thành "các phiên họp Standup 15 phút vào 20h00 các ngày T2, T4, T6 kết hợp cập nhật bất đồng bộ trên Jira hàng ngày". Đồng bộ tên hàng đầu tiên của Bảng 38 và Bảng 39 từ "Daily Standup" thành "Họp Standup định kỳ".)*

---

### 11.6. Phương pháp và công nghệ truyền thông

Nhóm thiết lập hệ sinh thái công nghệ truyền thông đa kênh, phân định rõ mục đích của từng nền tảng:

Kênh Discord máy chủ nhóm (FreshOrder Workspace): Là không gian làm việc trực tuyến chính hàng ngày. Phân chia thành các kênh riêng: `#chung` (thông báo chung), `#backend-api` (trao đổi kỹ thuật máy chủ), `#frontend-ui` (thảo luận giao diện), `#qa-bugs` (báo cáo lỗi) và phòng thoại voice chat tổ chức họp Standup.

Hệ thống Jira Software: Quản lý toàn bộ tiến độ, phân công User Stories, theo dõi độ hoàn thành (Burndown chart) và cập nhật báo cáo chỉ số EVM.

Nền tảng GitHub: Quản lý mã nguồn, thảo luận kỹ thuật trực tiếp trên từng dòng code qua Pull Request (PR review) và theo dõi vấn đề phát sinh (GitHub Issues).

Nhóm Zalo đối ngoại: Dành riêng để giao tiếp nhanh với đại diện 2 nhà hàng đối tác giả lập và nhà cung cấp thực phẩm sạch trong giai đoạn thu thập yêu cầu và chạy pilot.

Quy tắc phản hồi thông tin: Trong khung giờ hành chính (08h00 - 18h00), mọi thành viên có nghĩa vụ phản hồi tin nhắn gắn thẻ (@mention) trên Discord trong vòng tối đa 2 giờ. Đối với các cảnh báo khẩn cấp (sập máy chủ hoặc vỡ tiến độ), thời gian phản hồi bắt buộc dưới 15 phút.

Minh chứng vận hành công cụ: Đối với các công cụ đã sử dụng thực tế trong quá trình làm dự án, nhóm đính kèm ảnh chụp bảng Jira Kanban và biểu đồ Burndown, danh sách Pull Request trên GitHub, biên bản họp tuần, báo cáo tiến độ Thứ Sáu hàng tuần và Nhật ký thay đổi (Change Log) tại Phụ lục để đối chiếu.

---

## CHƯƠNG XII. QUẢN LÝ RỦI RO

### 12.5. Giảm thiểu và né tránh rủi ro

Dự án áp dụng 4 chiến lược ứng phó chuẩn mực theo lý luận PMBOK:

Chiến lược Giảm thiểu (Mitigate): Giảm xác suất hoặc mức độ ảnh hưởng của rủi ro. Ví dụ: Để giảm thiểu rủi ro bất đồng bộ tồn kho R-01, nhóm thiết lập cơ chế khóa giao dịch PostgreSQL (Row-level Locking) và cô lập giao dịch phù hợp. Đối với rủi ro nghẽn mạng cloud hosting R-07 trên gói dịch vụ miễn phí (không có cam kết SLA bồi thường từ nhà cung cấp), nhóm cũng áp dụng biện pháp giảm thiểu thông qua tối ưu cache, chuẩn bị tài khoản dự phòng và bản chạy ngoại tuyến khi cần.

Chiến lược Né tránh (Avoid): Thay đổi kế hoạch để loại bỏ hoàn toàn nguyên nhân rủi ro. Ví dụ: Để né tránh rủi ro pháp lý và kỹ thuật phức tạp của cổng thanh toán trực tuyến thẻ quốc tế, nhóm quyết định loại bỏ tính năng này ra khỏi phạm vi đề án, chỉ hỗ trợ COD, công nợ 7 ngày và mã VietQR (xác nhận thanh toán thủ công).

Chiến lược Chuyển giao (Transfer): Chuyển một phần trách nhiệm rủi ro sang bên thứ ba thông qua hợp đồng có điều khoản cam kết rõ ràng. Với rủi ro hạ tầng R-07, chiến lược này chỉ áp dụng khi dự án nâng cấp lên gói cloud trả phí có cam kết SLA ràng buộc trách nhiệm; ở mức gói miễn phí hiện tại không mặc định coi là đã chuyển giao rủi ro.

Chiến lược Chấp nhận (Accept): Chấp nhận các rủi ro có điểm ưu tiên thấp khi chi phí phòng ngừa không tương xứng với tác động. Các rủi ro đã nhận diện trong Sổ đăng ký rủi ro (R-01 đến R-10) khi phát sinh sẽ sử dụng Quỹ dự phòng rủi ro đã nhận diện (Contingency Reserve, 12.000.000 VNĐ nằm trong Cost Baseline). Riêng Quỹ dự phòng quản lý (Management Reserve, 6.000.000 VNĐ nằm ngoài Cost Baseline) chỉ dùng cho các rủi ro chưa nhận diện (unknown-unknowns) và phải có sự phê duyệt của Project Sponsor.

---

### 12.6.1. Thang đo đánh giá rủi ro (Hình 12 và Bảng 42)

`[Thiếu hình - cần chèn Hình 12. Ma trận đánh giá xác suất - tác động rủi ro (Probability/Impact Matrix 5x5) dự án FreshOrder]`

**Bảng 42. Bảng liên kết nhóm rủi ro và chiến lược ứng phó dự án FreshOrder**

| Nhóm chiến lược ứng phó | Mã rủi ro áp dụng | Nguyên tắc hành động (Slide Ch9) | Cơ chế kích hoạt & Dự phòng (Contingency / Fallback) |
| :--- | :--- | :--- | :--- |
| Giảm thiểu (Mitigate) | R-01, R-02, R-03, R-04, R-05, R-06, R-07, R-08, R-09 | Giảm xác suất hoặc tác động xuống ngưỡng chấp nhận được. | Áp dụng Row-level Locking, RLS, 1-Click Re-order, Crashing cuối tuần, tối ưu cache và tài khoản cloud dự phòng, khóa khung giờ cố định, đối soát hai chiều; trích Quỹ Contingency Reserve 12M khi rủi ro đã nhận diện phát sinh. |
| Né tránh (Avoid) | Phạm vi thanh toán thẻ & GPS (Out-of-Scope) | Loại bỏ hoàn toàn nguyên nhân phát sinh rủi ro ngay từ thiết kế. | Chỉ tích hợp COD, VietQR xác nhận thủ công và công nợ 7 ngày; sử dụng Responsive Web thay cho Native App. |
| Chuyển giao (Transfer) | Chỉ áp dụng cho R-07 khi nâng cấp gói trả phí có SLA | Chuyển trách nhiệm vận hành sang nhà cung cấp khi có hợp đồng cam kết SLA ràng buộc. | Không áp dụng mặc định cho gói miễn phí do thiếu cam kết SLA bồi thường. |
| Chấp nhận chủ động (Accept) | R-10 | Chủ động theo dõi và dùng nguồn lực đệm để hấp thụ biến động nhân sự nhỏ. | Chuẩn hóa tài liệu kỹ thuật, hỗ trợ chéo (cross-skill) và điều phối giờ công từ Quỹ Contingency Reserve 12M khi cần. |
| Dự phòng rủi ro chưa nhận diện | Các rủi ro ngoài danh mục R-01 đến R-10 | Xử lý các biến cố bất ngờ chưa lường trước trong kế hoạch. | Trích Quỹ Management Reserve 6M (ngoài Cost Baseline), chỉ giải ngân khi có phê duyệt của Project Sponsor. |

---

### 12.6.2. Project Risk Register

Bảng dưới đây trình bày Sổ đăng ký rủi ro (Project Risk Register) hoàn chỉnh của dự án FreshOrder, chi tiết hóa 10 rủi ro cốt lõi, nguyên nhân gốc rễ, điểm số P×I, điều kiện kích hoạt, biện pháp ứng phó, phương án dự phòng, rủi ro còn lại, trạng thái, ngày rà soát và người chịu trách nhiệm:

**Bảng 43. Bảng Risk Register - Dự án nền tảng B2B FreshOrder**

| Mã RR | Mô tả rủi ro | Nguyên nhân cốt lõi | P | I | Score | Mức | Chiến lược & Giải pháp ứng phó cụ thể | Điều kiện kích hoạt (Trigger) | Dự phòng (Contingency / Fallback) | Rủi ro còn lại (Residual Risk) | Người phụ trách | Trạng thái | Ngày rà soát |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| R-01 | Bất đồng bộ tồn kho | Nhiều đơn đặt cùng lúc lúc đêm | 4 | 4 | 16 | Cao | Giảm thiểu: Áp dụng PostgreSQL Row Locking, giao dịch ACID | Xuất hiện tồn kho âm hoặc lệch số liệu giữa 2 đơn cùng SKU | Khóa tạm SKU bị lệch, kiểm tra `inventory_logs` và điều chỉnh tồn thủ công | Độ trễ xử lý tăng nhẹ khi nhiều đơn khóa cùng 1 dòng dữ liệu | Trương Thành Đạt | Đang theo dõi | 02/12/2026 |
| R-02 | Nhà hàng ngại dùng Web | Quen thói quen Zalo ngắn gọn | 4 | 4 | 16 | Cao | Giảm thiểu: Tối ưu giao diện di động, tính năng 1-Click Re-order | Thời gian đặt thử > 3 phút hoặc đối tác bỏ dở thao tác | Hỗ trợ nhập đơn trực tiếp trong 2 ngày đầu Pilot và rút gọn thao tác | Một số người dùng mới vẫn cần hướng dẫn qua điện thoại | Lý Minh Đạt | Đang kiểm soát | 02/12/2026 |
| R-03 | Trượt tiến độ đường găng | Khối lượng code lớn, hạn 7 tuần | 3 | 5 | 15 | Cao | Giảm thiểu: Kiểm soát Jira chặt chẽ, áp dụng Crashing cuối tuần | `SPI < 0,90` hoặc công việc găng trễ quá 1 ngày | Cắt hạng mục Could-have (xuất Excel doanh thu), giữ nguyên nhóm Must-have | Áp lực khối lượng kiểm thử dồn vào cuối tuần | Phạm Tuấn Đạt | Đang theo dõi | 02/12/2026 |
| R-04 | Rò rỉ đơn giá sỉ đối tác | Cấu hình phân quyền URL lỏng lẻo | 3 | 4 | 12 | TB | Giảm thiểu: Thiết lập PostgreSQL RLS, mã hóa JWT nghiêm ngặt | Truy vấn API trả về dữ liệu của nhà hàng khác phiên đăng nhập | Khóa endpoint phát sinh lỗi, thu hồi phiên và cập nhật lại policy RLS | Rủi ro sót policy khi bổ sung bảng dữ liệu mới | Trương Thành Đạt | Đang kiểm soát | 02/12/2026 |
| R-05 | Sai lệch tải trọng xe | Thuật toán cộng dồn kg bị lỗi | 3 | 3 | 9 | TB | Giảm thiểu: Kiểm thử kỹ lưỡng hàm tính kg với 15 dữ liệu mẫu | Tổng kg hệ thống lệch so với tính tay trên đơn kiểm thử | Cho phép thủ kho chỉnh lại khối lượng trên phiếu xuất kho | Sai số làm tròn nhỏ khi mở rộng quy đổi đơn vị bó/khay | Nguyễn Thành Đạt | Đã giảm thiểu | 02/12/2026 |
| R-06 | Hủy đơn làm lệch tồn | Quy trình hủy đơn không hoàn kho | 3 | 3 | 9 | TB | Giảm thiểu: Lập trình hàm hoàn tồn kho tự động khi hủy đơn | Tồn kho không tăng tương ứng sau khi hủy đơn hoặc hủy lặp | Đối chiếu `inventory_logs` và cộng bù tồn kho trên trang quản trị | Nguy cơ thao tác nhầm nếu hủy đơn đã giao (đã chặn theo trạng thái) | Trương Thành Đạt | Đã giảm thiểu | 02/12/2026 |
| R-07 | Nghẽn mạng cloud hosting | Gói miễn phí bị giới hạn lưu lượng | 2 | 4 | 8 | TB | Giảm thiểu: Tối ưu cache Next.js, chuẩn bị sẵn tài khoản dự phòng | Hệ thống trả lỗi 5xx hoặc vượt giới hạn băng thông gói miễn phí | Chuyển sang tài khoản cloud dự phòng hoặc dùng bản chạy ngoại tuyến khi trình diễn | Gói miễn phí không có cam kết bồi thường SLA | Trương Thành Đạt | Đang theo dõi | 02/12/2026 |
| R-08 | Nhập sai địa chỉ & giờ | Giao diện chọn giờ khó thao tác | 2 | 3 | 6 | Thấp | Giảm thiểu: Khóa chọn khung giờ cố định (05h00 - 07h00) | Đơn thiếu địa chỉ giao hoặc chọn khung giờ ngoài ca | Thủ kho gọi xác nhận qua số điện thoại nhà hàng trước 03h00 | Nhà hàng đổi địa chỉ đột xuất nhưng chưa cập nhật hồ sơ | Nguyễn Thành Đạt | Đã giảm thiểu | 02/12/2026 |
| R-09 | Sai lệch công nợ tích lũy | Không ghi nhận đơn COD thành công | 2 | 3 | 6 | Thấp | Giảm thiểu: Xác thực hai chiều giữa tài xế và nhà hàng | Tổng nợ không khớp biên nhận giao hàng cuối chu kỳ 7 ngày | Admin xác nhận đã thu thủ công từng đơn và xuất CSV đối soát | Chậm cập nhật trạng thái nếu quên bấm xác nhận thu tiền | Trịnh Minh Đạt | Đang kiểm soát | 02/12/2026 |
| R-10 | Thành viên nhóm bị ốm | Áp lực làm việc ngoài giờ học | 2 | 3 | 6 | Thấp | Chấp nhận chủ động: Chia sẻ tài liệu chuẩn hóa, chéo kỹ năng (cross-skill) | Thành viên nghỉ quá 1 ngày làm việc hoặc không kịp bàn giao tác vụ | PM điều phối lại tác vụ từ quỹ giờ đệm, trích Contingency Reserve 12M nếu phát sinh giờ hỗ trợ | Tốc độ xử lý của người thay thế chậm hơn do cần thời gian đọc mã | Phạm Tuấn Đạt | Đang theo dõi | 02/12/2026 |

Bên cạnh 10 rủi ro tiêu cực, nhóm ghi nhận thêm 2 cơ hội tích cực (Positive Risks) để chủ động khai thác trong quá trình thực hiện:

**Bảng 43b. Danh mục cơ hội tích cực (Positive Risks)**

| Mã cơ hội | Mô tả cơ hội | Chiến lược | P | I | Kế hoạch khai thác | Người phụ trách |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| O-01 | Tái sử dụng các thành phần giao diện mã nguồn mở giúp rút ngắn thời gian lập trình Frontend | Khai thác (Exploit) | 4 | 4 | Chuẩn hóa sớm bộ thành phần dùng chung giữa B2B Portal và Admin NCC, dành quỹ thời gian dư cho kiểm thử biên | Lý Minh Đạt |
| O-02 | Nhà hàng đối tác thử nghiệm chủ động góp ý các trường hợp thực tế của bếp ăn | Tăng cường (Enhance) | 3 | 3 | Ghi nhận phản hồi sau từng phiên Pilot để hoàn thiện tài liệu hướng dẫn và bổ sung kịch bản kiểm thử | Phạm Tuấn Đạt |
