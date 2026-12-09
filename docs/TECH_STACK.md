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

Đăng ký và quên mật khẩu dùng OTP gửi đến Gmail qua SMTP Gmail hiện có; đăng nhập dùng mật khẩu hash bằng scrypt. Thanh toán QR, push, chat và các tích hợp khác cần chọn theo yêu cầu được duyệt. Android JDK/SDK và Node theo Expo, không phụ thuộc phiên bản Python backend.

## Phiên bản và công cụ đang có trong source

| Thành phần | Nguồn kiểm tra | Trạng thái |
|---|---|---|
| Python | `backend/pyproject.toml`, `backend/uv.lock` | 3.12; `uv sync --locked` cài dependency theo lockfile. |
| FastAPI, SQLAlchemy, Alembic, psycopg | `backend/pyproject.toml`, `backend/uv.lock` | Có Identity, phiên, OTP đăng ký/khôi phục, Notifications và migration đến `0005`; các API đặt sân chưa có. |
| PostgreSQL, pgAdmin | `infra/compose.yml` | Image PostgreSQL 17.6; pgAdmin là profile `tools`, DB test là profile `test`. Volume riêng; không reset để đồng bộ. |
| Node/npm | `mobile/.nvmrc`, `mobile/package.json`, `mobile/package-lock.json` | README dùng Node 22.22.1; `npm ci` theo lockfile. |
| Expo, React Native, Router, Paper | `mobile/package.json`, lockfile | Expo SDK 58, React Native 0.88.1 theo source; không nâng riêng từng gói khỏi bộ Expo. |
| HTTP/cache mobile | `mobile/src/lib/`, `mobile/src/features/auth/` | Axios, TanStack Query và SessionProvider khôi phục phiên; chưa có API nghiệp vụ đặt sân. |

Các thư viện hoặc phiên bản nêu trong phần lịch sử phía dưới chỉ là lựa chọn/đề xuất cũ; **không mặc định đã cài**, đặc biệt bcrypt, thư viện JWT, email, QR hoặc push. Xem lockfile và code trước khi dùng; bổ sung dependency chỉ khi được review.

## Lệnh kiểm tra thường dùng

Từ gốc repository, sau khi tạo `.env` từ `.env.example` nếu chưa có:

```sh
docker compose --env-file .env -f infra/compose.yml up -d --wait postgres
docker compose --env-file .env -f infra/compose.yml ps
```

Tại `backend/`: `uv sync --locked`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest -q`; integration test dùng DB riêng và opt-in theo README. Tại `mobile/`: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`. Xem README tương ứng trước khi chạy Android hay migration; không xóa volume bằng `down -v` để sửa lỗi kết nối.

---

## Nội dung đầy đủ được khôi phục

Nội dung chi tiết dưới đây được khôi phục nguyên văn từ bản trước khi bị rút gọn để giữ lại thông tin và bối cảnh. Đây là **tài liệu lịch sử/tham khảo**, không phải hợp đồng nghiệp vụ, schema, API, tiến độ hay cấu hình hiện hành. Phần cập nhật ở đầu file và các quyết định mới được xác nhận được ưu tiên khi có mâu thuẫn; đặc biệt không áp dụng xác thực mật khẩu, hạn hủy 24 giờ hoặc DATABASE_URL cũ. Cần rà soát và thống nhất trước khi tái sử dụng từng nội dung.

# TECH STACK — Ứng dụng Android đặt sân cầu lông

**Quyết định mới:** Xác thực dựa trên Gmail và OTP gửi qua email; các lựa chọn băm mật khẩu bên dưới thuộc thiết kế cũ và không mặc định dùng cho luồng đăng nhập mới. Chưa chọn nhà cung cấp gửi email hay cơ chế OTP.

**Lưu ý chuyển đổi nghiệp vụ:** Stack FastAPI/PostgreSQL vẫn là định hướng, nhưng phạm vi pen.dev mới tại [DESIGN.md](DESIGN.md) có thanh toán, chat, đánh giá, ưu đãi và thông báo. Các tuyên bố giới hạn phạm vi cũ bên dưới cần được rà soát; công cụ/tích hợp bổ sung chưa được chọn.

- **Phiên bản tài liệu:** 1.0
- **Ngày cập nhật:** 02/11/2026
- **Trạng thái:** Bộ công nghệ đã được người dùng thống nhất và yêu cầu lưu tài liệu.
- **Tài liệu nghiệp vụ:** [PRD.md](PRD.md).
- **Phạm vi:** Công nghệ cho MVP M01–M15; ba vai trò Khách hàng, Chủ sân, Admin; một chủ quản lý nhiều cơ sở.

Tài liệu này chốt các lựa chọn công nghệ và nguyên tắc sử dụng. Các phiên bản dependency cụ thể sẽ được kiểm tra tương thích khi thiết lập dự án rồi khóa lại. Chưa có môi trường cài đặt hoặc bản build được xác minh chỉ từ việc tạo tài liệu này.

## Stack theo phạm vi mới

Giữ React Native/Expo, Python/FastAPI, SQLAlchemy, Alembic và PostgreSQL làm định hướng. Đăng nhập dùng Gmail/OTP qua email; chưa chọn nhà cung cấp gửi email, cơ chế OTP hay tích hợp thanh toán QR. Chat, thông báo, đánh giá và ưu đãi cần thiết kế và lựa chọn dependency phù hợp sau khi chốt yêu cầu, không mặc định dùng hay loại trừ công nghệ cụ thể. Các giới hạn và mô tả xác thực cũ bên dưới chỉ mang tính lịch sử.

---

# Phụ lục lịch sử — stack theo phạm vi cũ

## 1. Nguyên tắc lựa chọn

- Phù hợp sinh viên, dễ học, dễ debug, có tài liệu chính thức.
- Tận dụng kinh nghiệm backend/FastAPI đã có.
- Một backend monolith, một PostgreSQL; chia module theo nghiệp vụ.
- Chỉ thêm thư viện khi có nhu cầu rõ trong MVP.
- Kiểm tra quyền sở hữu và tính đúng đắn của lịch đặt ở backend/database.
- Công nghệ không làm thay đổi quy tắc hoặc bổ sung chức năng ngoài PRD.
- Ưu tiên bộ phiên bản đã thử chạy cùng nhau, không chọn mọi thành phần chỉ vì mới nhất.

## 2. Bộ công nghệ đã chọn

| Thành phần | Lựa chọn | Vai trò |
|---|---|---|
| Mobile | React Native + TypeScript | Giao diện và logic tương tác Android |
| Framework mobile | Expo | Công cụ phát triển, native modules và build |
| Navigation | Expo Router | Stack, Tabs và tổ chức màn hình theo nhóm |
| Dữ liệu server | TanStack Query | Tải, cache và cập nhật dữ liệu API |
| State giao diện | React hooks + Context | State cục bộ và phiên đăng nhập dùng chung |
| UI | React Native Paper + StyleSheet | Component chung và bố cục riêng |
| Biểu mẫu | React Hook Form | Giá trị, lỗi và trạng thái gửi form |
| HTTP client | Axios | REST API, header, timeout, xử lý lỗi dùng chung |
| Lưu xác thực | Expo SecureStore | Lưu thông tin xác thực cần lưu bền trên thiết bị |
| Chọn ảnh | Expo ImagePicker | Chọn ảnh cơ sở/sân từ thiết bị |
| Backend | Python + FastAPI | API, phân quyền và nghiệp vụ |
| Build backend | môi trường ảo Python + pyproject.toml | Tải dependency, build và test |
| Persistence | SQLAlchemy + psycopg | Repository, ORM và transaction |
| Database | PostgreSQL | Dữ liệu quan hệ và ràng buộc toàn vẹn |
| Migration | Alembic | Quản lý phiên bản cấu trúc database |
| Xác thực | FastAPI security + JWT | Xác thực request và kiểm soát quyền |
| Tài liệu API | FastAPI OpenAPI + Swagger UI | Sinh OpenAPI và thử API trên trình duyệt |
| Môi trường database | Docker Compose | Chạy PostgreSQL local nhất quán |
| Kiểm thử backend | pytest + HTTPX, kiểm thử tích hợp PostgreSQL | Nghiệp vụ, phân quyền, transaction và đồng thời |
| Xem database | DBeaver, tùy chọn | Xem bảng, dữ liệu và chạy SQL |
| Công cụ làm việc | VS Code, Android Studio Emulator, Git | Viết code, chạy Android và quản lý phiên bản |

Zustand và Redux chưa được sử dụng. pgAdmin là phương án thay DBeaver. Cài PostgreSQL trực tiếp là phương án thay Docker khi máy hạn chế tài nguyên.

## 3. Kiến trúc tổng thể

```mermaid
flowchart LR
    A[Ứng dụng Android React Native] -->|REST API / JSON| B[FastAPI]
    A -->|Upload ảnh multipart| B
    B -->|SQLAlchemy / SQL| C[(PostgreSQL)]
    B --> D[Thư mục lưu ảnh ngoài source code]
    E[Trình duyệt của nhóm phát triển] -->|Swagger UI| B
```

- App gọi backend; không kết nối trực tiếp database.
- Cả ba vai trò dùng cùng ứng dụng Android, hiển thị chức năng theo quyền.
- Backend tổ chức theo các nhóm tài khoản/xác thực, hồ sơ chủ sân, cơ sở/sân, đặt sân/bảo trì và ảnh.
- Trong mỗi nhóm tách trách nhiệm API, xử lý nghiệp vụ và truy cập dữ liệu.
- Quan hệ sở hữu: người dùng → các cơ sở thuộc sở hữu → sân → lịch đặt/bảo trì.
- Admin chỉ có quyền nghiệp vụ được PRD quy định; không mặc định được sửa mọi đơn đặt hoặc giá sân.

**Lý do:** Quy mô MVP phù hợp một ứng dụng backend, thuận tiện phát triển và thực hiện transaction.

**Ưu điểm:** Ít dịch vụ cần vận hành, dễ theo dõi lỗi, dễ chia việc theo module.

**Nhược điểm:** Cần giữ ranh giới module để tránh trộn nghiệp vụ hoặc tạo service quá lớn.

**Độ khó:** Trung bình. **Thay thế:** Microservices chỉ xem xét nếu có nhu cầu triển khai và mở rộng độc lập trong tương lai; không thuộc MVP.

## 4. Frontend Android

### 4.1. React Native, TypeScript và Expo

React Native dùng để xây ứng dụng Android; TypeScript là ngôn ngữ viết frontend. Expo cung cấp framework, công cụ chạy dự án, native modules và quy trình build trên nền React Native.

| Lựa chọn | Lý do và ưu điểm | Nhược điểm/lưu ý | Độ khó | Thay thế |
|---|---|---|---|---|
| React Native + TypeScript | Đúng công nghệ bắt buộc; có type checking, component dùng lại được | Cần học React, lifecycle và đặc điểm mobile; type không thay thế validation runtime | Trung bình | Android native thay đổi hướng frontend đã duyệt |
| Expo | Giảm cấu hình native; phù hợp form, ảnh, lịch và API trong PRD | Phải tuân bộ phiên bản SDK; thay đổi native dependency có thể cần build lại | Thấp–trung bình | React Native Community CLI, nhiều cấu hình hơn |

Quy trình sử dụng Expo:

1. Có thể dùng Expo Go để thử nhanh nếu SDK và các thư viện cần dùng được hỗ trợ.
2. Chuyển sớm sang development build để kiểm tra ứng dụng với đúng native dependency.
3. Bản nghiệm thu là APK chạy độc lập, kiểm tra khi Metro đã tắt.

Expo Go là ứng dụng chạy thử. Development build là bản phát triển riêng của dự án. APK nghiệm thu được đóng gói để người dùng cài và chạy, vẫn cần Internet tới backend theo PRD.

Người dùng cuối không cài Node.js, Python backend hoặc từng npm package. Những công cụ đó phục vụ máy phát triển và máy chạy backend.

### 4.2. Điều hướng: Expo Router

Tổ chức các nhóm màn hình công khai, đăng nhập/đăng ký, khách hàng, chủ sân và Admin. Dùng Stack/Tabs theo trải nghiệm đã thiết kế; chuyển nhóm màn hình theo phiên và quyền hiện tại.

- **Lý do/ưu điểm:** Phù hợp Expo; route theo cấu trúc file, dễ tìm và tổ chức màn hình.
- **Nhược điểm:** Cần hiểu layout, route group, tham số và trạng thái khôi phục phiên.
- **Độ khó:** Trung bình.
- **Thay thế:** React Navigation trực tiếp nếu thay đổi lựa chọn navigation sau này; không dựng song song hai kiến trúc navigation độc lập.

Chặn route ở frontend hỗ trợ trải nghiệm; backend vẫn phải từ chối request không đủ quyền.

### 4.3. Dữ liệu và state

State là thông tin ứng dụng đang ghi nhớ, ví dụ ngày được chọn, hộp thoại đang mở hoặc thông tin phiên đăng nhập. Không phải mọi state đều nằm trong PostgreSQL.

| Loại | Ví dụ trong ứng dụng | Công cụ |
|---|---|---|
| Dữ liệu từ backend | Cơ sở, sân, lịch trống, đơn đặt, hồ sơ xét duyệt | TanStack Query |
| State cục bộ | Ngày đang chọn, khung đang chọn, hộp thoại | useState / useReducer |
| State phiên dùng chung | Đang khôi phục phiên, đã đăng nhập hay chưa | Context; tải thông tin người dùng hiện tại từ backend |
| State form | Nội dung và lỗi form đăng ký/cơ sở/sân | React Hook Form |

**TanStack Query** quản lý tải, cache trong bộ nhớ, lỗi và cập nhật dữ liệu server; không trực tiếp gọi PostgreSQL. Axios thực hiện HTTP request mà query/mutation sử dụng.

- **Ưu điểm:** Giảm code lặp quản lý tải/lỗi và đồng bộ dữ liệu sau thao tác.
- **Nhược điểm:** Cần thiết kế query key, invalidation và hành vi tải lại đúng; cache có thể cũ.
- **Độ khó:** Trung bình.
- **Thay thế:** Hooks gọi API thủ công; Redux Toolkit + RTK Query nếu nhu cầu quản lý state thay đổi đáng kể.

Quy tắc sử dụng:

- Query key phân biệt cơ sở, sân, ngày và bộ lọc liên quan; không lẫn dữ liệu giữa các cơ sở.
- Sau đặt/hủy/bảo trì, tải lại lịch và các danh sách đơn liên quan.
- Khi trở lại màn hình lịch hoặc ứng dụng hoạt động lại, có chiến lược tải mới phù hợp; tích hợp lifecycle mobile thay vì giả định hành vi trình duyệt.
- Đăng xuất/đổi tài khoản xóa cache riêng tư.
- Backend luôn kiểm tra lại lịch, giá và quyền khi thực hiện mutation.
- Không đưa toàn bộ dữ liệu API vào Context hoặc một store khác để tạo hai nguồn dữ liệu trùng nhau.

**React hooks và Context:** Có sẵn trong React, đủ cho state cục bộ và phiên dùng chung. Nhược điểm là Context dùng quá rộng có thể gây render không cần thiết. Độ khó thấp–trung bình. Zustand là phương án store dùng chung gọn; Redux Toolkit có quy trình cập nhật rõ nhưng nhiều khái niệm hơn. Chưa có nhu cầu thêm hai thư viện này trong MVP.

### 4.4. UI và form

| Lựa chọn | Lý do/ưu điểm | Nhược điểm | Độ khó | Thay thế |
|---|---|---|---|---|
| React Native Paper | Component Material, theme, Input/Button/Card/Dialog/Snackbar; thuận tiện form và quản lý | Giao diện mặc định dễ đại trà; không cung cấp sẵn bảng lịch nghiệp vụ của dự án | Thấp–trung bình | Component React Native thuần |
| StyleSheet | Tạo layout, thẻ cơ sở, bảng lịch và style riêng bằng API có sẵn | Cần quy ước style để tránh lặp | Thấp–trung bình | NativeWind nếu nhóm đổi sang cách viết utility class |
| React Hook Form | Quản lý form, lỗi và trạng thái gửi ở nhiều màn hình | Cần tích hợp đúng với input Paper và thống nhất validation | Thấp–trung bình | State và validation thủ công |

Chốt theme màu, typography, khoảng cách và các trạng thái tải/rỗng/lỗi khi thiết kế UI. Lịch đặt có nhãn trạng thái, không chỉ phân biệt bằng màu; luôn làm rõ cơ sở đang chọn.

### 4.5. Lưu xác thực và chọn ảnh

| Lựa chọn | Lý do/ưu điểm | Nhược điểm/lưu ý | Độ khó | Thay thế |
|---|---|---|---|---|
| Expo SecureStore | Lưu giá trị nhạy cảm có mã hóa bằng cơ chế nền tảng | Không dùng làm database lớn; cần xử lý lỗi đọc/ghi, token hết hạn và đăng xuất | Thấp–trung bình | Thư viện native keychain/keystore, cần cấu hình tương ứng |
| Expo ImagePicker | Chọn ảnh cơ sở/sân, phù hợp Expo | Cần xử lý hủy chọn, giới hạn upload và quyền khi cần | Thấp | Trình chọn ảnh native khác sau khi kiểm tra tương thích |

Không lưu mật khẩu trên thiết bị. AsyncStorage, nếu sau này cần cho tùy chọn không nhạy cảm, không thay thế SecureStore cho thông tin xác thực.

## 5. Backend Python và FastAPI

Backend dùng Python + FastAPI theo yêu cầu mới; frontend vẫn dùng TypeScript. Cần xác nhận Python được phép theo quy định môn học. Các phiên bản cụ thể sẽ được kiểm tra và khóa tại T01.01, chưa coi là đã kiểm chứng.

- FastAPI, Uvicorn, Pydantic: REST, validation, response schema và OpenAPI.
- SQLAlchemy và psycopg: ORM, driver PostgreSQL và transaction; ban đầu dùng mô hình đồng bộ nhất quán.
- Alembic: migration có phiên bản; review migration tự sinh và dùng SQL thủ công cho constraint PostgreSQL khi cần.
- PyJWT và bcrypt: JWT và băm mật khẩu; kiểm tra tương thích khi khóa dependency.
- pytest và HTTPX: unit/API test; kiểm thử transaction và đồng thời dùng PostgreSQL riêng.
- Dùng môi trường ảo và `pyproject.toml`; khóa dependency sau khi xác minh setup.

Bearer JWT phải được xác minh chữ ký, issuer, audience, hạn và trạng thái phiên; quyền hiện tại và sở hữu lấy từ database. Không tin ownerId client gửi. Refresh token lưu hash, phiên có thể thu hồi. Trả Pydantic schema thay vì ORM model. Xử lý tập trung lỗi theo RFC 9457 và API_SPEC, bao gồm validation mặc định của FastAPI. Swagger tại `/docs`, OpenAPI tại `/openapi.json` trong local/test; production mặc định tắt tài liệu. Swagger không bỏ qua quyền API.

## 6. PostgreSQL và quản lý cấu trúc dữ liệu

### 6.1. Thiết kế dữ liệu ở mức định hướng

Sử dụng một PostgreSQL, một schema ứng dụng dùng chung. Phân tách dữ liệu theo quan hệ chủ → cơ sở → sân và kiểm soát quyền tại backend. Không tạo database riêng cho mỗi chủ sân.

Nhóm dữ liệu: tài khoản/quyền/phiên, hồ sơ và lịch sử xét duyệt, cơ sở, sân, đơn và chi tiết đặt, khả dụng/bảo trì, metadata ảnh. Tên bảng và schema chi tiết được thiết kế ở bước database.

Nguyên tắc:

- Khóa ngoại và ràng buộc hợp lệ bảo vệ dữ liệu.
- Tên sân duy nhất trong một cơ sở; không bắt buộc duy nhất toàn nền tảng.
- Tiền VND nguyên đồng dùng kiểu số nguyên đủ lớn, không dùng float/double; lưu giá đã chốt trong đơn.
- Dùng datetime và zoneinfo của Python; lịch kinh doanh diễn giải theo Asia/Ho_Chi_Minh. Thời điểm sự kiện lưu nhất quán, tách với ngày/giờ kinh doanh tại địa phương khi thiết kế schema.
- Có chỉ mục cho các truy vấn thực tế: chủ/cơ sở/sân, ngày và trạng thái.
- Không xóa mất lịch sử đơn, sân và xét duyệt mà PRD yêu cầu giữ lại.

**Ưu điểm PostgreSQL:** Quan hệ, transaction và constraint phù hợp nghiệp vụ. **Nhược điểm:** Cần học migration, index và concurrency. **Độ khó:** Trung bình. Database khác không nằm trong phương án hiện tại vì PostgreSQL là công nghệ bắt buộc.

### 6.2. Transaction và chống đặt trùng

- Không chỉ kiểm tra trống rồi lưu trong backend: hai request có thể cùng thấy trống.
- Với khung cố định 60 phút, định hướng dùng dữ liệu chiếm khung đang hiệu lực với ràng buộc duy nhất theo sân, ngày và khung; cả đặt sân lẫn bảo trì phải được bảo vệ bằng cùng cơ chế chống xung đột.
- Đặt nhiều khung thực hiện trong một transaction; một khung xung đột khiến toàn yêu cầu thất bại.
- Hủy giải phóng khả dụng nhưng vẫn giữ lịch sử và chi tiết đơn.
- Duyệt hồ sơ, cấp quyền và tạo/gán cơ sở là một transaction; chống duyệt lặp.
- Yêu cầu tạo đơn có cơ chế nhận diện gửi lại, để retry không tạo đơn mới ngoài ý muốn.

Schema và chiến lược khóa chi tiết được chốt ở bước thiết kế database/API. Đây là yêu cầu kỹ thuật để đáp ứng PRD, không phải tính năng giữ chỗ tạm hoặc hàng đợi đặt sân.

### 6.3. Alembic

Alembic quản lý migration schema. Review revision tự sinh, nhất là constraint, index và cột generated; dùng SQL thủ công khi cần. Không sửa migration đã áp dụng chung; tạo revision mới. Không dùng `create_all` để tự sửa schema khi khởi động. Kiểm tra mapping và schema bằng integration test PostgreSQL; dữ liệu demo/test tách khỏi dữ liệu vận hành.

### 6.4. Công cụ xem database

Đề xuất DBeaver để xem bảng, chạy SQL và kiểm tra dữ liệu. Ưu điểm là giao diện thuận tiện; nhược điểm là thao tác sửa trực tiếp có thể khiến dữ liệu lệch quy tắc. Độ khó thấp; pgAdmin là phương án thay thế. Công cụ này tùy chọn cho lập trình viên, không phải dependency của ứng dụng.

## 7. Frontend giao tiếp backend

REST API trao đổi JSON; upload ảnh dùng multipart. HTTPS cho môi trường triển khai; HTTP local chỉ dùng trong môi trường phát triển được cấu hình phù hợp.

**Axios:** Client dùng chung quản lý base URL, timeout, header xác thực và chuyển đổi lỗi. Ưu điểm là cấu hình nhất quán; nhược điểm là interceptor có thể phức tạp nếu xử lý vòng lặp retry thiếu kiểm soát. Độ khó thấp–trung bình. Fetch là phương án thay thế có sẵn.

Nguyên tắc:

- API dùng DTO, không trả trực tiếp ORM model.
- Chuẩn hóa lỗi validation, chưa đăng nhập, thiếu quyền, xung đột lịch và thay đổi giá.
- Chỉ hiển thị đặt thành công sau xác nhận từ backend.
- Mất kết nối lúc gửi đơn cần kiểm tra lại kết quả hoặc gửi lại cùng định danh yêu cầu; không mù quáng tạo yêu cầu mới.
- Không tự động retry mutation đặt sân theo cách tạo đơn trùng.
- Backend tính lại giá, kiểm tra ngày/giờ, trạng thái và quyền; không tin tổng tiền từ client.
- Không chứa mật khẩu database hoặc khóa ký token trong app; cấu hình public như API URL không được xem là bí mật.
- Không cần WebSocket, GraphQL hoặc đồng bộ offline cho MVP.

Không định nghĩa toàn bộ endpoint/schema request-response trong tài liệu stack; các giao diện đó được chốt ở bước thiết kế API.

## 8. Lưu trữ ảnh

- Chọn ảnh bằng Expo ImagePicker; upload qua FastAPI.
- Backend kiểm tra quyền, loại file và dung lượng; đặt định danh lưu trữ do server quản lý.
- File lưu ở thư mục ngoài source code; database lưu đường dẫn/metadata.
- URL ảnh phải truy cập được từ Emulator/thiết bị, không dùng đường dẫn file nội bộ của máy backend.
- Khi triển khai cần ổ lưu bền và phương án backup; không phụ thuộc filesystem tạm của container.

**Lý do/ưu điểm:** Đủ cho demo một backend, ít dịch vụ bổ sung. **Nhược điểm:** Cần quản lý lưu bền và backup; không tự chia sẻ ảnh giữa nhiều instance. **Độ khó:** Thấp–trung bình. **Thay thế:** Object storage khi có nhu cầu triển khai phù hợp, chưa bắt buộc trong MVP.

## 9. Docker và môi trường phát triển

### 9.1. Mặc định: Docker chỉ chạy PostgreSQL

- Docker Compose khai báo PostgreSQL và volume lưu dữ liệu.
- Backend chạy trực tiếp để debug Python; Expo/Metro chạy trực tiếp; Emulator chạy trên máy.
- Không dùng image tag latest làm cách giữ phiên bản; ghi rõ phiên bản đã kiểm tra.
- Xóa/tạo lại container không được đồng nghĩa tự xóa volume dữ liệu.
- Database local và database test dùng dữ liệu riêng.

**Ưu điểm:** Nhất quán cấu hình/phiên bản database, dễ dựng lại. **Nhược điểm:** Docker Desktop và Emulator cùng tốn RAM; cần hiểu port/volume. **Độ khó:** Thấp–trung bình. **Thay thế:** Cài PostgreSQL trực tiếp với cùng major version; giữ nguyên backend và migration.

Docker không phải điều kiện để người dùng cài app. Chưa cần container hóa toàn bộ hệ thống ở giai đoạn phát triển ban đầu.

### 9.2. Hướng chạy trên Windows

Ưu tiên Node/npm, Android SDK/ADB, Emulator và backend cùng phía Windows để giảm cấu hình mạng và toolchain. Docker Desktop có thể dùng WSL2 làm nền.

Nếu dùng WSL cho công cụ phát triển, phải ghi rõ từng tiến trình chạy ở đâu, cách truy cập ADB và expose cổng. Không luân phiên dùng Windows/Linux với cùng thư mục node_modules. Việc lựa chọn môi trường được xác minh khi setup trên máy nhóm.

Nên đặt bản làm việc ngoài thư mục OneDrive để giảm vấn đề đồng bộ và file watcher. Đây là lưu ý môi trường; tài liệu này không di chuyển workspace hiện tại.

## 10. Chạy Android Studio Emulator và build

### 10.1. Quy trình dự kiến

1. Cài Node LTS tương thích, Python backend và JDK Android, Android Studio và Android SDK theo Expo SDK đã chọn.
2. Tạo AVD có Android API level được hỗ trợ, chọn system image phù hợp CPU và bật tăng tốc phần cứng.
3. Khởi động PostgreSQL rồi backend FastAPI.
4. Khởi động Emulator và Metro; mở Expo Go để thử nếu tương thích hoặc cài development build.
5. Kiểm tra app gọi được backend, tải ảnh và thực hiện các luồng nghiệp vụ.
6. Build APK nghiệm thu độc lập, cài và thử khi Metro đã tắt.

Local Android build là hướng mặc định khi máy đã có toolchain. EAS Build là phương án thay thế nếu cần build qua dịch vụ; có phụ thuộc tài khoản, mạng và chính sách dịch vụ, không bắt buộc cho MVP.

### 10.2. Địa chỉ kết nối

| Nơi truy cập | Backend local ví dụ |
|---|---|
| Trình duyệt trên máy chạy backend | http://localhost:8080 |
| Android Emulator, backend trên Windows host | http://10.0.2.2:8080 |
| Điện thoại thật | Địa chỉ LAN của máy hoặc URL server truy cập được |

localhost trong Emulator là thiết bị ảo; 10.0.2.2 là alias tới loopback máy host. Backend chạy trong WSL/container cần xác minh expose/forward cổng, không mặc định dùng được với mọi cấu hình. Base URL cấu hình theo môi trường, không rải cứng trong màn hình.

Khi triển khai, app kết nối backend qua URL HTTPS; database chỉ do backend truy cập.

## 11. Chính sách phiên bản và phòng lỗi cài đặt

### 11.1. Trạng thái phiên bản

- **Python/FastAPI/SQLAlchemy/Alembic:** Chọn và khóa bộ tương thích sau kiểm tra setup.
- **Expo/React Native/React:** Chọn nguyên bộ được Expo SDK stable hỗ trợ. Không nâng từng thành phần độc lập; kiểm tra khả năng dùng Expo Go khi cần.
- **Node:** Chọn một dòng LTS đáp ứng yêu cầu SDK, thống nhất cho nhóm.
- **PostgreSQL:** Dòng 18 đã được xem xét; chốt minor/patch sau kiểm tra driver PostgreSQL và Alembic tương ứng.
- **Android JDK/Gradle/SDK:** Theo yêu cầu template Expo/native build; Python backend không tự quyết định JDK build Android.

Các dòng được xem xét không phải tuyên bố đã cài hoặc build thành công. Sau smoke test môi trường, cập nhật bảng phiên bản chính xác vào tài liệu và khóa trong cấu hình dự án.

### 11.2. Cách giữ môi trường nhất quán

- Dùng npm làm package manager frontend; commit package-lock.json và dùng npm ci khi dựng lại đúng bộ dependency.
- Cài native module bằng npx expo install khi phù hợp; kiểm tra bằng Expo Doctor.
- Dùng môi trường ảo, pyproject.toml và khóa dependency backend sau khi kiểm chứng.
- Không dùng ép cài dependency xung đột làm cách xử lý mặc định.
- Chỉ thêm thư viện phục vụ chức năng cụ thể; không cài Redux/Zustand hay nhiều bộ UI/navigation song song.
- Kiểm tra cài sạch trên máy thành viên khác từ sớm.
- Ghi hướng dẫn biến môi trường và giá trị mẫu; không commit bí mật hoặc mật khẩu thật.
- Đo RAM và dung lượng thực tế khi chạy Emulator/Docker; PostgreSQL trực tiếp là phương án nhẹ hơn khi cần.

### 11.3. Rủi ro và xử lý

| Rủi ro | Hướng xử lý |
|---|---|
| Mạng/registry làm tải package thất bại | Kiểm tra mạng, proxy, registry và lỗi thực tế; không đổi phiên bản tùy tiện để thử |
| Expo, React, React Native lệch | Giữ bộ SDK, lockfile và chạy kiểm tra tương thích |
| Native dependency không hỗ trợ phiên bản hiện tại | Thử sớm trên development build; chỉ giữ thư viện đã xác minh |
| Node/JDK/Gradle khác nhau giữa máy | Ghi và thống nhất phiên bản theo từng toolchain |
| Dependency Python không tương thích | Kiểm tra phiên bản Python và lockfile trên môi trường sạch |
| Alembic không nhận PostgreSQL | Kiểm tra module PostgreSQL và bộ version, không tắt migration để bỏ qua lỗi |
| HTTP bị Android chặn | Cấu hình phát triển phù hợp; môi trường triển khai dùng HTTPS |
| Nhầm lỗi CORS với lỗi mạng native | Native không áp dụng CORS như trình duyệt; kiểm tra URL, firewall, port và HTTP policy trước |
| Windows–WSL hoặc OneDrive | Thống nhất nơi chạy tiến trình, cấu trúc thư mục và file watcher |
| Emulator/Docker quá nặng | Giảm tài nguyên/số AVD hoặc dùng PostgreSQL trực tiếp |
| APK không hỗ trợ máy người dùng | Chọn min Android/ABI theo SDK và kiểm tra thiết bị mục tiêu khi setup |

Không thể cam kết mọi máy đều tải/build được. Bộ phiên bản có thể dựng lại, tài liệu cài đặt và kiểm tra sớm trên máy khác giúp giảm rủi ro. Người dùng cuối cài APK, không tự tải từng dependency phát triển.

## 12. Kiểm thử và kiểm chứng stack khi bắt đầu triển khai

### 12.1. Smoke test môi trường

- Dựng database rỗng, chạy Alembic, khởi động backend và mở Swagger UI.
- Dựng frontend từ lockfile, mở trên Emulator và gọi được một API.
- Kiểm tra Paper, navigation, nhập form, chọn/upload/hiển thị ảnh và SecureStore.
- Build development build, sau đó kiểm tra APK độc lập.
- Dựng lại trên máy thành viên khác; ghi lại phiên bản đã chạy thành công.

### 12.2. Kiểm thử nghiệp vụ theo PRD

- pytest/unittest.mock cho tính giá, quy tắc ngày/giờ và mốc hủy; không chỉ kiểm tra code CRUD đơn giản.
- Kiểm thử API/Security cho khách, chủ A, chủ B và Admin, gồm gửi trực tiếp mã tài nguyên ngoài quyền sở hữu.
- Kiểm thử tích hợp với PostgreSQL cho constraint, transaction và các yêu cầu đặt/bảo trì đồng thời.
- Kiểm thử đơn nhiều khung thành công toàn bộ hoặc thất bại toàn bộ, gửi lại không tạo trùng.
- Kiểm thử xét duyệt đồng thời, rollback khi cấp quyền/tạo cơ sở thất bại và cập nhật quyền sau duyệt.
- Kiểm tra UI chuyển cơ sở không lẫn dữ liệu, đăng xuất không lộ cache riêng tư, tải/lỗi/rỗng và mất mạng lúc đặt.

**Ưu điểm:** Tập trung kiểm chứng rủi ro quan trọng. **Nhược điểm:** Integration test cần môi trường PostgreSQL riêng. **Độ khó:** Trung bình. Mock phù hợp unit test nhưng không thay thế database thật cho kiểm thử concurrency/SQL.

## 13. Giới hạn và bước tiếp theo

- Chưa dùng Redux/Zustand, Redis, Kafka, microservices, GraphQL hoặc WebSocket.
- Chưa tích hợp thanh toán, bản đồ, QR, push notification hoặc các tính năng ngoài MVP đã nêu trong PRD.
- Công nghệ thay thế trong tài liệu là thông tin so sánh, không phải yêu cầu cài tất cả.
- Tạo tài liệu này không khởi tạo source frontend/backend, không cài package, không chạy migration và không thay đổi PRD.
- Các bước thiết kế tiếp theo sẽ cụ thể hóa cấu trúc dự án, schema, API, vòng đời phiên và kế hoạch triển khai dựa trên stack này.

## 14. Tài liệu chính thức tham khảo

- [Expo: tạo dự án](https://docs.expo.dev/get-started/create-a-project/).
- [Expo: bảng tương thích SDK](https://docs.expo.dev/versions/latest/).
- [Expo: development builds](https://docs.expo.dev/develop/development-builds/introduction/).
- [Expo Router](https://docs.expo.dev/router/introduction/).
- [TanStack Query cho React Native](https://tanstack.com/query/latest/docs/framework/react/react-native).
- [React Native Paper](https://github.com/callstack/react-native-paper).
- [React Hook Form](https://react-hook-form.com/).
- [Axios](https://axios-http.com/docs/intro).
- [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).
- [Expo ImagePicker](https://docs.expo.dev/versions/latest/sdk/imagepicker/).
- [FastAPI](https://fastapi.tiangolo.com/).
- [SQLAlchemy](https://docs.sqlalchemy.org/).
- [Alembic](https://alembic.sqlalchemy.org/).
- [PostgreSQL: constraints](https://www.postgresql.org/docs/current/ddl-constraints.html).
- [Docker Compose](https://docs.docker.com/compose/intro/features-uses/).
- [Expo: Android Studio Emulator](https://docs.expo.dev/workflow/android-studio-emulator/).
- [Android Emulator: địa chỉ mạng](https://developer.android.com/studio/run/emulator-networking-address).

Các trang latest có thể thay đổi theo thời gian. Khi chốt version, đối chiếu tài liệu đúng phiên bản và ghi kết quả kiểm tra môi trường; không nâng stack chỉ vì trang latest đã đổi.
