# Frontend Sân Cầu

## Dùng server chung của nhóm

Lấy code nhánh `v4`, cài Node 22.22.1 và mở terminal trong `mobile/`.
Đặt dòng `EXPO_PUBLIC_API_URL=https://<tên-miền-server>/api/v1` do người vận hành
cung cấp vào `mobile/.env`. Dùng URL HTTPS hiện tại của nhóm cho cả máy ảo và
điện thoại thật. Không cần chạy Docker, FastAPI hoặc PostgreSQL trên máy dev.

```sh
npm ci
npm start -- --go
```

Nếu điện thoại không kết nối trực tiếp được với Metro trong WSL, chạy
`npm run start:tunnel` rồi quét mã QR bằng Expo Go. Lệnh này ưu tiên IPv4
và cho Node tối đa 5 giây để thử một địa chỉ trước khi chuyển sang địa chỉ
tiếp theo. Cách này có thể giúp khi gặp `AggregateError [ETIMEDOUT]` trên
mạng chậm. Tunnel chỉ chuyển tiếp Metro. Điện thoại vẫn cần truy cập được
`EXPO_PUBLIC_API_URL`.

Expo Go tương thích SDK 58 dùng được hộp thư. Để thử push khi đóng ứng dụng,
nhận `google-services.json` của app Android từ nhóm, đặt trong `mobile/` và
cài JDK 17, Android SDK cùng thiết bị có Google Play Services. Sau `npm ci`
chạy lệnh sau, kể cả khi đã từng build trước khi cấu hình Firebase.

```sh
npm run android:push
```

Những lần sau chạy `npx expo start --dev-client`. Khi link tunnel thay đổi,
cập nhật `mobile/.env` và khởi động lại Metro với `--clear`. Chỉ người quản lý
server cần khóa Firebase Admin, OTP và SePay. Xem [kiểm tra hai thiết bị](../docs/DEPLOYMENT.md).

Ứng dụng Android trên `v4` đã kết nối backend cho Identity, danh mục sân, khung giờ, giữ chỗ, checkout QR, lịch đặt, đánh giá, tin nhắn, thông báo và các màn chủ sân. Lịch cá nhân có thể mở lại mã QR của đơn đang được giữ chỗ. Tìm sân và các màn tài khoản dùng API ở cả bản phát triển. Dữ liệu giả chỉ nằm trong kiểm thử. Thanh toán dùng QR riêng cho từng đơn, cùng tài khoản MB của nền tảng. Khách giữ nguyên số tiền và nội dung chuyển khoản. Màn QR tự kiểm tra trạng thái mỗi 3 giây khi đang mở và khi quay lại từ ứng dụng ngân hàng. Kết quả thành công do backend xác nhận qua SePay. Nếu đơn hết hạn sau khi chuyển, giữ mã giao dịch và liên hệ hỗ trợ SHUTTLE. Chủ sân nhận thông báo khi đơn đã thanh toán và xem lịch tại cơ sở của mình.

## Lọc theo khoảng cách

Sau khi cập nhật, chạy `npm ci` và build lại Android để có `expo-location`. Chọn **Gần nhất** hoặc **Bộ lọc → Khoảng cách → Áp dụng** để dùng vị trí hiện tại. Ứng dụng chỉ yêu cầu quyền khi đang sử dụng. Vị trí điện thoại không được gửi tới API SHUTTLE.

Ứng dụng tra từng địa chỉ công khai bằng dịch vụ định vị của hệ điều hành rồi tính khoảng cách đường chim bay. Kết quả xuất hiện dần. Độ chính xác phụ thuộc vào địa chỉ và quyền vị trí. Khi lọc bán kính, các cơ sở chưa tra được sẽ được đếm riêng. Khi sắp xếp, các cơ sở này nằm cuối danh sách. Có thể thử lại hoặc đặt lại bộ lọc.

## Thông báo Android khi đã thoát app

Làm theo [hướng dẫn Firebase](../docs/PUSH.md) để tạo bản Android có push và gửi thử mà không cần chuyển khoản. Expo Go và bản thiếu cấu hình Firebase vẫn dùng được hộp thư trong app.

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

## Chạy lại trên WSL khi Windows bận cổng 8080 và 8081

Mở Pixel 6, xác nhận `adb devices` thấy máy ảo và dùng Expo Go SDK 58. Các lệnh dưới đây giả định đã cài dependencies trong WSL và đã cấu hình DB local theo `backend/README.md`. Mở ba terminal WSL tại thư mục gốc dự án. Chỉ khởi động các dịch vụ đang tắt.

1. Chạy PostgreSQL và FastAPI trong WSL sau khi xác nhận `.env` trỏ tới DB local.

   ```bash
   docker compose --env-file .env -f infra/compose.yml up -d --wait postgres
   cd backend
   uv run --locked alembic current --check-heads && uv run --locked uvicorn app.main:app --host 127.0.0.1 --port 8080
   ```

2. Chạy Admin Web tại [trang doanh thu](http://127.0.0.1:5173/admin/revenue). Giữ Vite chạy để chuyển tiếp các yêu cầu `/api` từ máy ảo tới FastAPI.

   ```bash
   cd admin-web
   API_PROXY_TARGET=http://127.0.0.1:8080 npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
   ```

3. Nối hai cổng qua ADB và mở Expo Go. URL API chỉ áp dụng cho lần chạy này.

   ```bash
   cd mobile
   adb -e reverse tcp:5173 tcp:5173
   adb -e reverse tcp:18081 tcp:18081
   EXPO_PUBLIC_API_URL=http://127.0.0.1:5173/api/v1 npx expo start --go --localhost --port 18081 --android
   ```

Nếu chỉ khởi động lại máy ảo, chạy lại hai lệnh `adb -e reverse` rồi mở `exp://127.0.0.1:18081` trong Expo Go. Kiểm tra [kết nối DB qua Vite](http://127.0.0.1:5173/api/v1/health/ready) trên Windows. Các cổng này chỉ phục vụ thử nghiệm local. SePay cần một URL webhook HTTPS truy cập được từ bên ngoài để tự xác nhận giao dịch thật.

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
