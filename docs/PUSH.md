# Nhận thông báo Sân Cầu khi đóng app Android

Khi app đã đóng, app không thể tự hỏi máy chủ xem có đơn mới hay chưa. Backend gửi thông báo qua dịch vụ Firebase Cloud Messaging (FCM) của Google để Android hiển thị trên điện thoại. Tài khoản, sân và lịch đặt vẫn lưu trong PostgreSQL.

App dùng FCM trực tiếp. Nhóm dùng chung một Firebase project. Máy chạy API giữ khóa máy chủ. Người cài APK chỉ cần đăng nhập và cho phép thông báo. Expo Go trên Android không hỗ trợ push của app này.

## 1. Chuẩn bị Firebase một lần

1. Mở [Firebase Console](https://console.firebase.google.com/), chọn hoặc tạo project. Thêm app Android với package chính xác `com.example.badminton.mobile`. Tải `google-services.json` và đặt tại `mobile/google-services.json` trước khi build.
2. Kiểm tra Firebase Cloud Messaging API (HTTP v1) đã bật trong Project settings → Cloud Messaging. Trong Service accounts, chuẩn bị khóa JSON cho tài khoản dịch vụ có quyền gửi tin nhắn FCM của cùng project. Lưu bên ngoài Git, ví dụ `~/.config/shuttle/firebase-service-account.json`. Không đưa khóa riêng vào app, biến `EXPO_PUBLIC_*` hoặc chat.
3. Trong `.env` ở gốc repo thêm dòng dưới với **đường dẫn tuyệt đối trên máy chạy Python**. Nếu chạy trong WSL, dùng đường dẫn Linux. Bỏ dòng này nếu chỉ muốn dùng hộp thư.

```dotenv
FCM_CREDENTIALS_FILE=/home/ten-ban/.config/shuttle/firebase-service-account.json
```

## 2. Khởi động backend local

Kiểm tra `APP_ENV=local`, DB local và cổng trước khi chạy migration. Nếu API đang chạy, khởi động lại sau khi thêm cấu hình. Ví dụ dưới dùng cổng 18080.

```bash
cd backend
uv sync --locked
uv run alembic current
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 18080
```

Worker khởi động cùng API, gửi qua HTTPS sau khi DB commit. Máy chạy API cần Internet. Không cần mở tunnel cho push. Riêng webhook SePay vẫn cần địa chỉ công khai để báo giao dịch thật. Khi thiếu khóa, API vẫn phục vụ hộp thư. Không có lượt gửi bù cho tin tạo trước khi đăng ký.

## 3. Cài bản Android có Firebase

Dùng điện thoại hoặc AVD có Google Play Services. Mở terminal khác từ gốc repo. Đặt `EXPO_PUBLIC_API_URL=http://127.0.0.1:18080/api/v1` trong `mobile/.env` khi dùng adb reverse như dưới. Nếu máy đã dùng cổng khác, sửa cả URL và lệnh reverse.

```bash
adb reverse tcp:18080 tcp:18080
cd mobile
npm ci
npm run android:push -- --port 18081
```

Lệnh `android:push` kiểm tra file Firebase và package Android, cập nhật cấu hình native rồi build và cài lại. Nếu giữ file ngoài dự án, đặt biến môi trường `GOOGLE_SERVICES_JSON` trong terminal chạy lệnh, dùng đường dẫn tuyệt đối tới file Android. Lệnh `android:build` vẫn cho phép build không có Firebase và sẽ cảnh báo khi thiếu file.

Dừng Metro cũ ở cổng 18081 nếu đang chạy. Cần build lại khi thêm native module hoặc thay cấu hình Firebase. Để Metro chạy khi kiểm tra thao tác mở app từ bản debug. Vào **Tài khoản → Cài đặt → Thông báo**. Cho phép thông báo trong Android và chờ dòng **Đã đăng ký nhận thông báo trên máy này**. Trạng thái này xác nhận API đã lưu token. Kiểm tra gửi thật ở bước sau.

Nếu chưa đăng ký được, chạm vào cảnh báo trong hộp thư để mở Cài đặt.

- **Bản Android thiếu Firebase** — kiểm tra cấu hình của app Android và cài lại bằng `npm run android:push`.
- **Máy chủ chưa bật gửi thông báo** — kiểm tra `FCM_CREDENTIALS_FILE` trên máy chạy API thực tế, khởi động lại API và mở lại app. Với Docker, xem [hướng dẫn triển khai](DEPLOYMENT.md).
- **Hãy cho phép thông báo** — mở cài đặt Android và kiểm tra cả quyền ứng dụng lẫn kênh SHUTTLE.

## 4. Thử khi app đã đóng, không cần chuyển tiền

Vuốt app khỏi màn hình đa nhiệm hoặc khóa màn hình. Không dùng **Buộc dừng** trong cài đặt Android. Nếu dùng server chung, dùng tài khoản khác gửi tin nhắn mới vào cuộc trò chuyện với tài khoản trên máy thử. Chạm thông báo để kiểm tra mở đúng cuộc trò chuyện.

Nếu dùng API local, mở terminal trong `backend/`, thay email bằng đúng tài khoản local của bạn rồi chạy một lần.

```bash
uv run python -m app.notifications.demo email-cua-ban@gmail.com
```

Lệnh chỉ tạo một thông báo thử cho tài khoản đã chọn trên DB local, gửi đến các máy đã đăng ký của tài khoản đó. Không tạo đơn hoặc cập nhật thanh toán. Chạm vào thông báo thử để mở hộp thư. Nếu không có thông báo, kiểm tra log API, quyền Android và kênh Sân Cầu, mạng, project của hai file JSON và quyền gửi FCM. Lệnh báo đã xếp hàng chưa xác nhận điện thoại đã nhận.

Khi SePay xác nhận thanh toán hợp lệ, khách và chủ sân nhận thông báo riêng. Chạm vào thông báo sẽ mở đơn của tài khoản đang đăng nhập. Đăng xuất hoặc tắt thông báo để dừng nhận tin mới. Các tin đã chuyển sang FCM trước đó vẫn có thể tới. Hộp thư trong app luôn hoạt động.

Tham khảo [cài Firebase trên Android](https://firebase.google.com/docs/android/setup), [ủy quyền FCM cho server](https://firebase.google.com/docs/cloud-messaging/auth-server), [FCM qua Expo](https://docs.expo.dev/push-notifications/sending-notifications-custom/) và [nhận tin khi app ở nền](https://firebase.google.com/docs/cloud-messaging/android/receive).
