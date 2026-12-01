# PRD — SHUTTLE

<<<<<<< HEAD
**Quyết định mới đã xác nhận:** Đăng nhập bằng Gmail và OTP gửi qua email; khách được hủy lịch bất cứ lúc nào, không áp dụng mốc 24 giờ. Các mục cũ quy định mật khẩu hoặc hạn hủy không còn là quyết định hiện hành. Trạng thái đơn được hủy, hoàn tiền và thời lượng khung còn cần làm rõ.

**Lưu ý chuyển đổi nghiệp vụ:** Người dùng đã chọn hướng theo thiết kế [pen.dev](../pendev/untitled.pen). Phạm vi mới và các điểm chưa chốt được tổng hợp tại [DESIGN.md](DESIGN.md). Nội dung PRD 1.0 bên dưới là phương án cũ, không còn là nguồn chốt khi mâu thuẫn với thiết kế; cần cập nhật lại sau khi xác nhận các điểm chưa rõ.

- **Phiên bản:** 1.0
- **Ngày cập nhật:** 02/11/2026
- **Trạng thái:** Đã được người dùng phê duyệt để lưu tài liệu.
- **Tên đề tài:** Xây dựng ứng dụng Android đặt sân và quản lý lịch sân cầu lông.
- **Mục tiêu thời gian:** 6–8 tuần; cần đối chiếu nguồn lực thực tế khi lập kế hoạch triển khai.
- **Phạm vi được duyệt:** Nhiều cơ sở, nhiều chủ sân; ba vai trò; chủ sân đăng ký để Admin xét duyệt; một chủ quản lý nhiều cơ sở.
=======
**Trạng thái:** Phạm vi sản phẩm chuyển theo [thiết kế pen.dev](DESIGN.md); chi tiết nghiệp vụ và tiêu chí nghiệm thu các luồng mới chưa đầy đủ. Đây là nguồn phạm vi nghiệp vụ, không coi ví dụ trong hình là quyết định đã duyệt.
>>>>>>> origin/develop

## Người dùng và mục tiêu

<<<<<<< HEAD
## Phạm vi sản phẩm mới theo pen.dev

**Nguồn hiện hành:** [DESIGN.md](DESIGN.md) và [thiết kế pen.dev](../pendev/untitled.pen). Phần PRD 1.0 từ mục 1 bên dưới được giữ để tham khảo lịch sử, không phải đặc tả hiện hành cho các điểm mâu thuẫn.

Sản phẩm gồm khách chưa đăng nhập, khách hàng, chủ sân và Admin. Các nhóm chức năng theo thiết kế gồm xem/tìm/chia sẻ cơ sở và lịch; đăng nhập Gmail bằng OTP qua email; đặt, thanh toán QR, xem và hủy lịch; đánh giá; ưu đãi; thông báo; tin nhắn; hồ sơ và cài đặt; đăng ký chủ sân, quản lý cơ sở/sân/lịch; Admin duyệt hồ sơ và tra cứu. Chi tiết và trạng thái chưa xác nhận xem DESIGN.md.

**Các quyết định đã xác nhận:** khách được hủy bất cứ lúc nào, không áp dụng giới hạn 4 hoặc 24 giờ; xác thực dùng Gmail và OTP qua email. Thiết kế mô tả thanh toán QR nhưng phương thức xác nhận giao dịch chưa chốt. Thời lượng khung, phạm vi hủy theo trạng thái đơn, hoàn tiền và các quyết định mở khác chưa chốt; không suy diễn từ phần lịch sử bên dưới.

---

# Phụ lục lịch sử — PRD 1.0 (không phải đặc tả mới)

## 1. Bối cảnh và mục tiêu
=======
Khách chưa đăng nhập xem thông tin và lịch; khách hàng đặt và quản lý lịch; chủ sân vừa dùng như khách vừa quản lý nhiều cơ sở thuộc sở hữu; Admin xét duyệt chủ sân và tra cứu theo quyền. Backend phải kiểm tra vai trò và quyền sở hữu; Admin không mặc định vận hành sân của người khác.
>>>>>>> origin/develop

Luồng định hướng: khách tìm cơ sở/sân, xem lịch, xác nhận đặt, quản lý lịch; chủ gửi hồ sơ, Admin xét duyệt; chủ quản lý cơ sở, sân, giá và lịch. Pen.dev còn thể hiện QR/thanh toán, ưu đãi, đánh giá, yêu thích, thông báo và chat. Nội dung màn hình, số liệu và SLA chỉ minh họa; mô tả UI và điểm chưa rõ tại [DESIGN.md](DESIGN.md).

## Quyết định đã xác nhận

- Đăng nhập Gmail bằng OTP gửi email, không mặc định là Google OAuth; cần xác định chỉ Gmail hay mọi email. Tạo tài khoản sau khi xác minh OTP; dùng access token và refresh token, hỗ trợ nhiều thiết bị, chỉ lưu hash refresh token.
- Một tài khoản có thể có nhiều vai trò; danh mục `CUSTOMER`, `OWNER`, `ADMIN`. Một chủ có thể quản lý nhiều cơ sở.
- Duyệt chủ cấp quyền và tạo/gán cơ sở ban đầu trong cùng transaction; lỗi không để lại kết quả một phần.
- Khách có thể hủy bất cứ lúc nào, không áp mốc 4 hoặc 24 giờ. Trạng thái đơn có thể hủy, hoàn tiền và cách xử lý sau khi trận kết thúc chưa chốt.

## Chưa chốt

Độ dài khung, giữ chỗ/hết hạn, thời điểm xác nhận, giá theo giờ, QR/thanh toán/đối soát/hoàn tiền, ưu đãi, push, chat, đánh giá, retention và chính sách OTP/phiên chi tiết cần BA và các chủ module thống nhất. Đặt trực tiếp và bảo trì cần xác nhận lại. Không tự bổ sung hoặc loại bỏ các chức năng chỉ dựa vào hình hoặc tài liệu cũ.

<<<<<<< HEAD
| Thành phần | Công nghệ |
|---|---|
| Frontend Android | React Native, TypeScript, Expo |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| Công cụ phát triển | Android Studio Emulator, VS Code, Codex CLI |
=======
## Nghiệm thu
>>>>>>> origin/develop

Từng feature chỉ được coi hoàn thành khi quy tắc, API và schema đã thống nhất; test quyền sở hữu, lỗi/mạng, transaction và đồng thời khi liên quan; frontend tích hợp backend thật. Không thông báo đặt/thanh toán thành công khi chưa có xác nhận đáng tin cậy. Database: [DATABASE.md](DATABASE.md); trạng thái hợp đồng API: [API_SPEC.md](API_SPEC.md).
