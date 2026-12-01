# ARCHITECTURE — SHUTTLE

**Trạng thái:** Kiến trúc nền modular monolith; chi tiết nghiệp vụ mới đang chờ thống nhất. Không coi khả năng trên giao diện là feature đã hoàn thành.

## Tổng thể

Expo/React Native → REST FastAPI `/api/v1` → PostgreSQL; file lưu ngoài DB khi Media được thiết kế. Mobile không kết nối trực tiếp PostgreSQL. Model Identity và revision 0002 đã có trong workspace; chưa có API/logic OTP hay nghiệp vụ khác. Local setup ở [backend/README.md](../backend/README.md), mobile ở [mobile/README.md](../mobile/README.md).

## Ranh giới module

| Module | Trách nhiệm định hướng |
|---|---|
| identity | user, role, phiên, OTP sau khi quy tắc được duyệt |
| ownerapplication | hồ sơ, lịch sử xét duyệt; API Admin nằm tại module nghiệp vụ |
| venue | cơ sở, sân, giá, quyền sở hữu |
| booking | đặt sân, lịch và chiếm dụng; bảo trì nếu được duyệt |
| media | file, metadata và quyền đọc |
| notifications, payment, promotions, reviews, chat | chỉ tạo module và hợp đồng khi feature tương ứng được thống nhất |
| common | cấu hình, lỗi, kỹ thuật dùng chung; không chứa nghiệp vụ |

Router nhận/validate và gọi service; service kiểm tra quyền, sở hữu, quy tắc và điều phối transaction; repository truy cập dữ liệu module. Module khác dùng service công khai, không sửa repository chéo. Transaction ngắn, các service liên quan dùng cùng session; không chờ user hoặc gọi mạng dưới DB lock.

Xét duyệt hồ sơ phải ghi quyết định, cấp quyền và tạo/gán cơ sở ban đầu nguyên tử. Đặt/giữ/bảo trì nếu được duyệt phải có cơ chế chống chồng lịch tại PostgreSQL và transaction; retry giữ cùng idempotency key. Không xác nhận thanh toán dựa trên dữ liệu client. Cơ chế chi tiết chờ BA và schema feature; xem [DATABASE.md](DATABASE.md).

## Mobile và phiên

Expo Router route mỏng → screen → hook/query → Axios → API; TanStack Query giữ server data, Context chỉ giữ trạng thái phiên chung. Xóa cache riêng tư khi đăng xuất/đổi tài khoản. Lối guest chỉ xem nội dung công khai; backend quyết định quyền thực sự. OTP/email, refresh và vòng đời phiên chưa có implementation; không log OTP/token hoặc thông tin nhạy cảm.

## Vận hành và kiểm chứng

PostgreSQL local/test tách volume; Alembic quản lý schema, không `create_all`. Swagger local/test, production mặc định tắt; HTTPS cho triển khai. Quyền file riêng tư, retention, push và tích hợp QR cần thiết kế trước. Test PostgreSQL thật cho constraint, rollback, concurrency; test session, ownership, account-switch và mobile theo [DATABASE.md](DATABASE.md) và roadmap hiện hành.
