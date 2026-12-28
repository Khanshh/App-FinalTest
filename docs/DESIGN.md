# DESIGN — Thiết kế SHUTTLE theo pen.dev

- **Nguồn chính:** [pendev/untitled.pen](../pendev/untitled.pen); font đi kèm trong `pendev/fonts/`.
- **Trạng thái:** Cập nhật theo yêu cầu chuyển nghiệp vụ sang thiết kế pen.dev. File thiết kế là nguồn tham chiếu về màn hình và nội dung; những quy tắc chưa thể xác định được ghi rõ bên dưới.
- **Phạm vi:** Khách chưa đăng nhập, khách hàng, chủ sân và Admin. Mọi chức năng hiển thị trong thiết kế đều thuộc phạm vi sản phẩm định hướng mới; thứ tự triển khai và tiêu chí nghiệm thu chi tiết chưa được chốt.
- **Điều chỉnh Identity sau thiết kế:** Màn đăng nhập dùng Gmail và mật khẩu; thêm màn đăng ký Gmail/mật khẩu và OTP 6 số gửi đến hộp thư Gmail. Quên mật khẩu xác minh OTP rồi mới cho nhập mật khẩu mới. Các màn đăng nhập OTP trong file pen chỉ còn là tham khảo hình ảnh, không phải luồng hiện hành.

## 1. Định hướng chung

SHUTTLE là ứng dụng đặt sân cầu lông. Giao diện sử dụng nền sáng, chữ đậm, điểm nhấn xanh, thẻ sân và điều hướng dưới. Có các thành phần dùng chung như nút, thanh điều hướng, thẻ và dòng menu. Nội dung ví dụ, tên cơ sở, địa chỉ, số liệu, tài khoản ngân hàng, ảnh và giá trong thiết kế là dữ liệu minh họa, không mặc định là dữ liệu thật.

Ứng dụng có các trạng thái: khách chưa đăng nhập, người dùng đã đăng nhập, chủ sân đã được duyệt và Admin. Chủ sân vẫn có thể dùng chức năng khách hàng. Phân quyền và quyền sở hữu phải được kiểm tra phía server.

## 2. Khách chưa đăng nhập và xác thực

- Khách xem trang chủ, tìm cơ sở, xem chi tiết, giá và lịch trống; có thể chọn lịch trước khi đăng nhập.
- Khi hoàn tất đặt sân, yêu cầu đăng nhập; thiết kế thể hiện lựa chọn trước đó được giữ lại khi chuyển sang đăng nhập. Lịch chỉ được coi là đặt thành công khi backend xác nhận.
- Người dùng đăng ký bằng Gmail và mật khẩu tối thiểu 8 ký tự; nhận OTP 6 số qua email để xác minh Gmail. Sau xác minh mới tạo tài khoản. Đăng nhập chỉ dùng Gmail và mật khẩu, không dùng Google OAuth.
- Quên mật khẩu: nhập Gmail, nhận OTP, xác minh mã rồi mới được nhập mật khẩu mới. Tài khoản tạo theo luồng OTP cũ dùng cách này để đặt mật khẩu lần đầu.
- OTP hiệu lực 5 phút, gửi lại sau 60 giây và khóa hộp thư 15 phút sau 5 lần nhập sai; giao diện hiển thị lỗi và thời gian chờ.
- Thiết kế có hồ sơ cá nhân, đổi ảnh, tên, điện thoại, email, ngày sinh, địa chỉ, giới tính; đổi email/điện thoại yêu cầu xác thực lại. Tài khoản được tạo sau xác minh OTP đăng ký. Giao diện hồ sơ và xác minh khi đổi thông tin vẫn cần đặc tả thêm.

## 3. Khách tìm và đặt sân

Luồng tham chiếu: **Trang chủ → Tìm sân → Chi tiết cơ sở → Chọn sân/ngày/giờ → Xác nhận → Thanh toán → Kết quả → Lịch đặt**.

- Trang chủ hiển thị tìm kiếm, lịch sắp tới, sân gần và ưu đãi.
- Tìm sân có sắp xếp theo độ phù hợp, giá, đánh giá, khoảng cách và lựa chọn trong nhà/ngoài trời.
- Chi tiết cơ sở gồm địa chỉ, ảnh, số sân, loại sân, giờ hoạt động, tiện ích, bảng giá, đánh giá và chia sẻ liên kết.
- Mục 4.2 cho chọn và xem lại các khung 30 phút còn trống, liền nhau trên cùng sân và cùng ngày. Người dùng thấy giá theo giờ của sân; bước xem lại chưa tạo đơn hay giữ chỗ. Nút Chỉ đường ở chi tiết cơ sở mở Google Maps bên ngoài app.
- Khi xác nhận đặt sân, backend giữ chỗ 10 phút. Mỗi đơn có QR riêng với số tiền và nội dung chuyển vào tài khoản MB của SHUTTLE. SePay thông báo giao dịch cho backend. Chỉ hiện thành công sau khi backend xác nhận. Nếu đã chuyển mà hết hạn, liên hệ hỗ trợ để đối soát.
- Kết quả thành công có mã đặt sân; mẫu còn thể hiện mã QR cho lễ tân. Cần xác định mã này có phải tính năng check-in hay chỉ hiển thị thông tin đơn.

## 4. Lịch đặt, hủy và đánh giá

- Lịch cá nhân chia Sắp tới, Đã qua và Đã hủy; có chi tiết đơn, trạng thái, liên hệ cơ sở và bước xác nhận hủy toàn bộ.
- Theo quyết định mới của người dùng, không áp dụng mốc 4 hoặc 24 giờ trong các màn mẫu. Khách được hủy đơn đã xác nhận, gồm đơn đã thanh toán qua ứng dụng, và **không được hoàn tiền**. Giữ màn chi tiết hiện tại và nút Hủy lịch ở cuối màn; mở màn xác nhận theo thiết kế, sau đó hộp thoại giữa màn “Xác nhận hủy” với Có/Không. Phải hiển thị chính sách không hoàn tiền trước khi xác nhận. Hủy giải phóng khung, giữ lịch sử và khoản thanh toán; quay về tab Sắp tới, chuyển đơn sang Đã hủy. Hỗ trợ sáng/tối, Việt/Anh. Giữ nguyên điều kiện trạng thái/thời gian hiện có ngoài thay đổi này; quy tắc riêng cho hủy sau trận và đổi lịch vẫn cần chốt.
- Sau trận, khách có thể đánh giá bằng sao, chọn nhận xét nhanh, viết cảm nhận, thêm ảnh/video và ẩn danh. Cần xác định điều kiện được đánh giá, giới hạn nội dung/tệp, sửa hoặc xóa đánh giá và kiểm duyệt.

## 5. Ưu đãi, thông báo và tin nhắn

- Khách xem ưu đãi có thể dùng/đã dùng/hết hạn, nhập và áp dụng mã.
- Chủ sân xem, tạo, chỉnh sửa, phát hành hoặc tạm dừng ưu đãi; mẫu có giảm phần trăm/số tiền, đơn tối thiểu, cơ sở, sân, giờ, số lượng, giới hạn khách và thời gian áp dụng.
- Thông báo thể hiện nhắc lịch, thanh toán, ưu đãi, sân yêu thích và đánh giá; cần xác định thông báo trong ứng dụng, push, sự đồng ý và cơ chế gửi.
- Tin nhắn gồm hội thoại khách–cơ sở và hỗ trợ; giao diện chủ sân có lọc, gửi bảng giá/lịch trống và gợi ý giữ chỗ. Cần làm rõ lưu trữ, quyền xem, hỗ trợ và quy tắc giữ chỗ trước khi triển khai.

## 6. Chủ sân

- Người dùng đăng ký làm chủ sân với thông tin người đăng ký, cơ sở ban đầu, giá, địa chỉ, ảnh và giấy tờ xác minh. Có màn theo dõi hồ sơ chờ duyệt và sửa hồ sơ; điều kiện sửa theo trạng thái cần xác nhận.
- Sau khi duyệt, chủ sân xem lịch cơ sở, chi tiết lượt đặt và thông tin khách; quản lý danh sách nhiều cơ sở, thêm sân, giá, giờ hoạt động, trạng thái và ảnh.
- Giao diện có thống kê lượt đặt, doanh thu, giá trung bình và tỷ lệ lấp đầy; cần định nghĩa kỳ tính và nguồn dữ liệu.
- Chủ sân quản lý ưu đãi và xem doanh thu sân thuộc quyền. Bỏ thiết lập QR cá nhân và thao tác xác nhận chuyển khoản.
- Thiết kế gợi ý đổi giá theo khung giờ và giá thường/cao điểm; quy tắc áp dụng, xung đột và lịch sử giá cần xác nhận.

## 7. Admin

- Trang Doanh thu hiển thị tổng tiền thu hộ, số đơn, biểu đồ theo ngày và lịch sử giao dịch. Cho phép lọc theo cơ sở và ngày nhận tiền.
- Xem danh sách và chi tiết hồ sơ, giấy tờ, chấp thuận hoặc từ chối kèm lý do. Người đăng ký thấy lý do và có thể sửa, gửi lại; giữ lịch sử xét duyệt.
- Khi duyệt, cấp quyền chủ sân và tạo/gán cơ sở ban đầu cùng một thao tác; nếu thất bại không cấp quyền một phần. Cơ sở chỉ hiển thị công khai khi đủ thông tin, giờ hoạt động và ít nhất một sân nhận đặt có giá hợp lệ theo nội dung thiết kế.
- Tra cứu chủ sân, các cơ sở trực thuộc, danh sách người dùng và chi tiết/lịch sử đặt như các màn hình Admin thể hiện. Cần xác nhận phạm vi dữ liệu cá nhân được phép hiển thị và bảo vệ giấy tờ.
- Admin không tự động có quyền vận hành đơn, giá hoặc bảo trì của chủ sân. Mẫu ghi chưa có khóa tài khoản hoặc đổi vai trò.

## 8. Cài đặt và hỗ trợ

Thiết kế có thông tin cá nhân, ngôn ngữ, giao diện, thông báo đẩy, quyền vị trí, điều khoản/chính sách, hỗ trợ chat/hotline/FAQ và báo lỗi. Ngôn ngữ mẫu gồm tiếng Việt, Anh, Nhật và Hàn; cần xác nhận phạm vi bản dịch và nội dung pháp lý trước khi công bố.

## 9. Điểm cần quyết định trước khi triển khai hợp đồng

1. Các phần Identity còn mở ngoài đăng ký Gmail/mật khẩu, OTP email, đăng nhập và quên mật khẩu đã xác nhận, như đổi địa chỉ Gmail hoặc hồ sơ cá nhân.
2. Thời lượng tối thiểu/tối đa cho đơn thật, tính giá và giá theo thời gian. Mục 4.2 dùng khung hiển thị 30 phút để chọn và xem lại.
3. Hướng xử lý giao dịch đến sau khi hết 10 phút giữ chỗ hoặc khi khung đã được đặt lại.
4. Đối soát khoản không khớp, hoàn tiền cho giao dịch lỗi/chuyển trễ, hoa hồng và chi trả cho chủ sân. Khách tự hủy lịch không được hoàn tiền.
5. Quy tắc riêng cho hủy sau khi trận kết thúc và đổi lịch; luồng hiện tại hủy đơn CONFIRMED, kể cả đã thanh toán, không áp dụng hạn 24 giờ.
6. Quyền riêng tư, giấy tờ xác minh, chat, đánh giá, thông báo và tích hợp bên ngoài.
7. Xác nhận phần chức năng cũ không xuất hiện rõ trong thiết kế, như đặt trực tiếp, bảo trì và hoàn thành đơn: giữ hay bỏ.

Các chức năng thể hiện bằng hình hoặc nội dung mẫu không tự xác định đầy đủ trạng thái, validation, quyền, API hay schema. Không suy đoán các hợp đồng chưa rõ. Tài liệu PRD/API/database/architecture/roadmap cũ cần được rà soát lại trước khi triển khai nghiệp vụ mới.
