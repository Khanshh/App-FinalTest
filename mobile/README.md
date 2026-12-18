# Frontend Sân Cầu

Ứng dụng Android trên `v4` đã kết nối backend cho Identity, danh mục sân, khung giờ, giữ chỗ, checkout QR, lịch đặt, đánh giá, tin nhắn, thông báo và các màn chủ sân. Lịch cá nhân có thể mở lại mã QR của đơn đang được giữ chỗ. Tìm sân và các màn tài khoản dùng API ở cả bản phát triển. Dữ liệu giả chỉ nằm trong kiểm thử. Checkout cần backend đã cấu hình thanh toán và chưa được nghiệm thu giao dịch thật.

## Cài đặt

Dùng Node **22.22.1** (xem `.nvmrc`), npm và Android Studio. Dependencies được khóa trong `package-lock.json`; không nâng riêng React/React Native khỏi bộ Expo SDK 58.

Khuyến nghị chạy Node, Android SDK và Emulator cùng phía **Windows**. Trong PowerShell tại thư mục dự án:

```powershell
cd mobile
npm ci
Copy-Item .env.example .env
```

Chỉ copy `.env` khi chưa có file cấu hình riêng. Bash dùng `cp .env.example .env`. Không dùng chung `node_modules` giữa Windows và WSL: nếu chuyển môi trường, chạy lại `npm ci` ở phía sẽ chạy Metro. Workspace hiện nằm trong OneDrive; nếu watcher bị chậm/khóa file, có thể tự chọn một checkout ngoài thư mục đồng bộ.

## Chạy Android Emulator

1. Android Studio → Device Manager → mở AVD (ví dụ Pixel_6).
2. Kiểm tra `adb devices` hiển thị máy ảo ở trạng thái `device`.
3. Thử nhanh với Expo Go hỗ trợ SDK 58:

```powershell
npx expo start --go --android
```

Nếu Expo Go trên thiết bị không hỗ trợ SDK này, dùng development build. Cài Android SDK/toolchain theo [hướng dẫn Expo](https://docs.expo.dev/workflow/android-studio-emulator/), đặt `ANDROID_HOME` và thêm `platform-tools` vào PATH, sau đó:

```powershell
npm run android:build
```

Lệnh này sinh `android/`, build/cài bản debug và mở Metro. Sau lần build đầu, dùng `npm run android`. Màn chào mở được khi chưa bật backend; danh sách sân trên Home cần kết nối API. `android/` và `ios/` được ignore vì sinh từ Expo config; chỉnh cấu hình ở `app.config.js`, không sửa native file sinh tự động. Thay native dependency/plugin thì build lại.

Development build cần Metro; `npm run export:android` chỉ kiểm tra bundle JavaScript, **không tạo APK**. APK độc lập chưa thuộc kết quả đã nghiệm thu của bước này.

## Cấu hình môi trường và HTTP

`.env.example` cung cấp:

```dotenv
EXPO_PUBLIC_API_URL=http://10.0.2.2:8080/api/v1
```

- `10.0.2.2` dành cho Android Emulator truy cập máy host; `localhost` bên Emulator là thiết bị ảo.
- Điện thoại thật dùng IP LAN của máy backend. Backend trong WSL/container cần kiểm tra forwarding/firewall.
- URL phải có `/api/v1`, không chứa credentials/query/fragment; thiếu/sai cấu hình sẽ báo lỗi sớm.
- `EXPO_PUBLIC_*` được đóng gói vào app, không chứa secret. Khi đổi URL, khởi động lại Metro (`npx expo start --clear`).
- HTTP được cho phép trong native build khi URL cấu hình bắt đầu bằng `http://`; khi triển khai dùng HTTPS và build lại.
- Axios mặc định timeout 15 giây, phân biệt network/timeout/HTTP, giữ Problem Details. SessionProvider quản lý refresh; các API riêng tư như lịch cá nhân, hộp thông báo và nhắn tin dùng Bearer của tài khoản hiện tại.

## Cấu trúc

```text
src/
  app/                 Expo Router: root Stack, Home công khai, not-found
  features/home/       Màn hình Home và component test
  components/          Screen, trạng thái tải/rỗng/lỗi dùng chung
  providers/           SafeArea, Paper, Query và lifecycle foreground
  config/              Đọc/kiểm tra biến môi trường
  lib/                 Axios, lỗi API, kiểu phân trang, QueryClient
  theme/               Màu Material 3 và spacing
```

Các nhóm nghiệp vụ nằm trong `src/features/`; route nằm trong `src/app/`. Hồ sơ chủ sân do Admin Web xét duyệt. Mobile kiểm tra trạng thái hồ sơ đang chờ mỗi 15 giây và chỉ mở quyền chủ sân khi API xác nhận. Không còn đăng nhập bằng phiên mẫu hoặc tự duyệt hồ sơ.

## Kiểm tra và quy ước

```powershell
npm run typecheck
npm run lint
npm test
npx expo install --check
npx expo-doctor
npm run export:android
```

- TypeScript strict, indentation 2 dấu cách, component PascalCase.
- ESLint dùng `eslint-config-expo`; chưa thêm formatter riêng.
- Jest/jest-expo + React Native Testing Library; test đặt cạnh source (`*.test.ts(x)`).
- Test HTTP dùng Axios adapter giả trong test, không thay thế kiểm chứng backend thật.
- Query không retry mặc định; mutation không retry. SessionProvider xóa cache riêng tư khi đổi tài khoản hoặc đăng xuất; cần xác minh thêm trên Android thật.
- `app.config.js` dùng JSDoc để chạy cả bản Node Linux không tích hợp TypeScript stripping; source ứng dụng vẫn là TypeScript.

## Smoke test trên máy nhóm

- Mở app từ cài mới, thấy màn chào; thử đăng ký, đăng nhập, quên mật khẩu và đăng xuất với backend đã chạy migration `0005`.
- Kiểm tra cuộn trên màn hình nhỏ, font lớn, safe area/status bar.
- Thử deep link `sancau://missing`, thấy màn hình không tìm thấy và quay về Home.
- Đóng/mở app, kiểm tra reload. Sau khi có backend mới kiểm tra HTTP từ Emulator.
- Chưa đánh dấu MS01 hoàn thành: còn backend/database, kiểm tra máy thứ hai và APK độc lập theo roadmap.

## Tài liệu tham khảo

- [Bộ phiên bản Expo SDK](https://docs.expo.dev/versions/latest/).
- [Cài Expo Router](https://docs.expo.dev/router/installation/).
- [Kiến trúc đã duyệt](../docs/ARCHITECTURE.md), [roadmap](../docs/ROADMAP.md).
