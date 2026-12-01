# PRD — SHUTTLE

**Trạng thái:** Phạm vi sản phẩm chuyển theo [thiết kế pen.dev](DESIGN.md); chi tiết nghiệp vụ và tiêu chí nghiệm thu các luồng mới chưa đầy đủ. Đây là nguồn phạm vi nghiệp vụ, không coi ví dụ trong hình là quyết định đã duyệt.

## Người dùng và mục tiêu

Khách chưa đăng nhập xem thông tin và lịch; khách hàng đặt và quản lý lịch; chủ sân vừa dùng như khách vừa quản lý nhiều cơ sở thuộc sở hữu; Admin xét duyệt chủ sân và tra cứu theo quyền. Backend phải kiểm tra vai trò và quyền sở hữu; Admin không mặc định vận hành sân của người khác.

Luồng định hướng: khách tìm cơ sở/sân, xem lịch, xác nhận đặt, quản lý lịch; chủ gửi hồ sơ, Admin xét duyệt; chủ quản lý cơ sở, sân, giá và lịch. Pen.dev còn thể hiện QR/thanh toán, ưu đãi, đánh giá, yêu thích, thông báo và chat. Nội dung màn hình, số liệu và SLA chỉ minh họa; mô tả UI và điểm chưa rõ tại [DESIGN.md](DESIGN.md).

## Quyết định đã xác nhận

- Đăng nhập Gmail bằng OTP gửi email, không mặc định là Google OAuth; cần xác định chỉ Gmail hay mọi email. Tạo tài khoản sau khi xác minh OTP; dùng access token và refresh token, hỗ trợ nhiều thiết bị, chỉ lưu hash refresh token.
- Một tài khoản có thể có nhiều vai trò; danh mục `CUSTOMER`, `OWNER`, `ADMIN`. Một chủ có thể quản lý nhiều cơ sở.
- Duyệt chủ cấp quyền và tạo/gán cơ sở ban đầu trong cùng transaction; lỗi không để lại kết quả một phần.
- Khách có thể hủy bất cứ lúc nào, không áp mốc 4 hoặc 24 giờ. Trạng thái đơn có thể hủy, hoàn tiền và cách xử lý sau khi trận kết thúc chưa chốt.

## Chưa chốt

Độ dài khung, giữ chỗ/hết hạn, thời điểm xác nhận, giá theo giờ, QR/thanh toán/đối soát/hoàn tiền, ưu đãi, push, chat, đánh giá, retention và chính sách OTP/phiên chi tiết cần BA và các chủ module thống nhất. Đặt trực tiếp và bảo trì cần xác nhận lại. Không tự bổ sung hoặc loại bỏ các chức năng chỉ dựa vào hình hoặc tài liệu cũ.

## Nghiệm thu

Từng feature chỉ được coi hoàn thành khi quy tắc, API và schema đã thống nhất; test quyền sở hữu, lỗi/mạng, transaction và đồng thời khi liên quan; frontend tích hợp backend thật. Không thông báo đặt/thanh toán thành công khi chưa có xác nhận đáng tin cậy. Database: [DATABASE.md](DATABASE.md); trạng thái hợp đồng API: [API_SPEC.md](API_SPEC.md).
