# API SPEC — Trạng thái hợp đồng

**Chưa có đặc tả nghiệp vụ mới được duyệt** cho luồng pen.dev. Các API mật khẩu, mốc hủy 24 giờ và khung giờ tròn trong đặc tả cũ không còn là hợp đồng hiện hành. Mỗi feature phải thống nhất request/response, quyền và lỗi với frontend/backend trước khi triển khai; không tự suy ra từ giao diện.

## Quy ước chung của dự án

- Prefix `/api/v1`, JSON UTF-8, tên trường camelCase; thành công trả DTO rõ ràng, không trả ORM model.
- ID UUID; timestamp ISO 8601 UTC; tiền VND nguyên đồng biểu diễn bằng chuỗi. Ngày và giờ lịch cùng múi giờ/quy tắc cụ thể sẽ được chốt theo nghiệp vụ.
- Lỗi dự kiến theo RFC 9457 `application/problem+json`, gồm `type`, `title`, `status`, `detail`, `instance`, `code`, `requestId`, `fieldErrors`, `context` khi phù hợp; không lộ token, SQL hay dữ liệu riêng tư. Contract chi tiết và xử lý lỗi hiện chưa triển khai đầy đủ.
- Danh sách phân trang theo hợp đồng feature; định hướng `items`, `page`, `size`, `totalElements`. Validation và giới hạn cụ thể cần thống nhất.
- Backend phải xác thực, kiểm tra vai trò và quyền sở hữu; Admin không mặc định có quyền vận hành. Không nhận owner/role/tổng tiền tùy ý từ client.
- Tạo booking cần idempotency theo ý định và kiểm tra lại lịch/giá trong transaction; chi tiết path, trạng thái và lỗi cần duyệt. Không dùng OTP/password hay hủy 24 giờ từ API cũ.

## Đã triển khai

Chỉ có `GET /api/v1/health` kiểm tra tiến trình và `GET /api/v1/health/ready` kiểm tra kết nối database; readiness trả 503 khi DB không khả dụng. Đây là endpoint hạ tầng, không có API đăng nhập, booking hoặc notifications. Xem `backend/README.md`.

## Cần đặc tả

Identity/OTP và vòng đời phiên; hồ sơ/xét duyệt; cơ sở/sân/lịch; booking/hủy/giữ chỗ; thanh toán/ưu đãi; ảnh và giấy tờ; chat, đánh giá, thông báo/push. Mỗi hợp đồng cần xác định status, auth/ownership, validation, privacy, retry, idempotency và dữ liệu lỗi. Theo [PRD](PRD.md), [DESIGN](DESIGN.md) và [DATABASE](DATABASE.md).
