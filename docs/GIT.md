# GIT — Quy trình nhóm SHUTTLE

`develop` tích hợp thay đổi của nhóm; `main` dành cho mốc ổn định. Đề xuất một nhánh task `feat/*`, `fix/*` hoặc `docs/*` từ `develop` mới nhất, một PR về `develop`, review và kiểm thử trước khi merge. Nhóm quyết định chính sách bảo vệ/merge thực tế; không tự force push hoặc ghi đè thay đổi người khác.

## Trước khi làm việc

1. Kiểm tra `git status`, nhánh, các thay đổi đã stage/chưa stage và phụ thuộc task. Không reset, clean, stash hoặc xóa công việc người khác để xử lý nhánh bẩn.
2. Chốt owner/reviewer, các file dùng chung, hợp đồng và revision phụ thuộc. Tạo nhánh task khi trạng thái cho phép; không tự mang nội dung chưa review từ nhánh khác.
3. Commit từng phạm vi rõ ràng, ví dụ `feat:`, `fix:`, `test:`, `docs:`. Stage đường dẫn cụ thể và xem `git diff --cached`; không commit `.env`, secret, cache, `.venv` hoặc dữ liệu local.

## Đồng bộ và PR

Sau khi lưu công việc và đảm bảo chuyển nhánh an toàn, cập nhật `develop` bằng `git pull --ff-only`, quay lại nhánh task và `git merge develop`. Đọc cả hai phía khi conflict, trao đổi owner khi chưa rõ; không chọn một phía hàng loạt. Nếu lịch sử diverge hoặc không rõ trạng thái, dừng để phối hợp; không force push.

PR ghi phạm vi, task, phụ thuộc, migration/API ảnh hưởng, kết quả test thật và phần chưa kiểm tra. Review trước merge. Sau merge, thành viên khác cập nhật nhánh của mình và chạy lại test. Không khẳng định feature DONE chỉ vì PR merge hoặc có mock.

## Migration và hợp đồng

[DATABASE.md](DATABASE.md) là nguồn schema và quy trình migration; cùng model, revision mới, tài liệu và test PostgreSQL trong PR. Không sửa revision đã chia sẻ/áp dụng, không reset database để đồng bộ; phối hợp Alembic heads và review dữ liệu hiện có. API/nghiệp vụ chưa chốt cần cập nhật [PRD](PRD.md), [API_SPEC](API_SPEC.md) và tài liệu liên quan sau khi thống nhất. OTP email là hướng hiện tại; không lấy hướng mật khẩu cũ làm mặc định.

Nếu lộ secret: thu hồi/thay ngay và báo nhóm; xóa file ở commit mới không xóa secret khỏi Git history.
