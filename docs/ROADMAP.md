# ROADMAP — SHUTTLE

**Trạng thái:** Kế hoạch cũ theo 14 bảng/48 endpoint và ước lượng cũ không áp dụng tự động cho phạm vi pen.dev. Không coi task DONE chỉ vì có file hoặc UI fixture; cần review, kiểm thử và tích hợp thật.

## Hiện trạng workspace

- Mobile có Expo base và home mẫu. Backend có FastAPI base, health/readiness và Alembic.
- Revision `0002_identity_foundation` và model năm bảng Identity đã được tạo trong workspace; chưa có API/logic OTP, booking hoặc notifications. Tình trạng chia sẻ/merge phụ thuộc Git; không mặc định đã có trên máy thành viên khác.
- Database test và local tách biệt. Chi tiết schema hiện hành và dự kiến: [DATABASE.md](DATABASE.md).

## Thứ tự đề xuất

1. Review và tích hợp Identity foundation; chốt OTP/phiên và hợp đồng API Identity. Kiểm tra quyền, thu hồi và bảo mật.
2. BA và nhóm chốt từng luồng/schema/API theo [PRD](PRD.md) và [DESIGN](DESIGN.md); ưu tiên hồ sơ chủ, cơ sở/sân, lịch/booking. Không chờ toàn bộ tính năng được chốt để làm module độc lập đã được duyệt.
3. Mỗi feature cập nhật model, migration, schema, API và kiểm thử liên quan; notifications có thể làm sau khi xác nhận Identity và hợp đồng feature. Phối hợp revision/owner trước khi merge.
4. Tích hợp mobile với API thật theo từng luồng; kiểm tra race, quyền, retry, thay tài khoản, test PostgreSQL riêng và Android development build.
5. Đánh giá phạm vi còn lại, dữ liệu demo, APK và nghiệm thu trên máy khác; không coi kế hoạch cũ là cam kết thời gian cho phạm vi mới.

Các điểm còn mở: OTP/phiên; khung thời gian/giữ chỗ/hủy; thanh toán/hoàn tiền; ưu đãi, chat, đánh giá và thông báo/push. Quy trình migration: [DATABASE.md](DATABASE.md); Git: [GIT.md](GIT.md).
