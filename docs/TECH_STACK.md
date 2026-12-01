# TECH STACK — SHUTTLE

Bộ công nghệ và hướng dẫn môi trường; phiên bản thực tế lấy từ lockfile và cấu hình, không tự nâng độc lập.

| Thành phần | Lựa chọn |
|---|---|
| Mobile | Expo/React Native/TypeScript, Expo Router, React Native Paper |
| State/API | TanStack Query, React hooks/Context, Axios; không sao chép server data vào Context |
| Backend | Python 3.12, FastAPI, Pydantic Settings, SQLAlchemy 2 đồng bộ, psycopg |
| Database | PostgreSQL 17.6 local qua Docker Compose; Alembic migration |
| Dependencies/test | uv + `backend/uv.lock`, pytest, HTTPX, Ruff; npm lockfile, Jest/jest-expo và React Native Testing Library |

Lệnh cài đặt, môi trường Windows/Linux và test: [backend/README.md](../backend/README.md), [mobile/README.md](../mobile/README.md). Cấu trúc và schema xem [DATABASE.md](DATABASE.md). Cấu hình `.env.example` chỉ dùng local, không commit `.env`/token; database local và test tách biệt.

Email OTP là hướng nghiệp vụ đã xác nhận; chưa chọn nhà cung cấp gửi email hoặc toàn bộ lifecycle. Thanh toán QR, push, chat và các tích hợp cần chọn theo yêu cầu được duyệt; không giả định có dịch vụ hay thư viện đã triển khai. Android JDK/SDK và Node theo Expo, không phụ thuộc phiên bản Python backend.
