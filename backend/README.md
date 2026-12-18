# Shuttle backend

Nhánh `v3` tích hợp Identity, tìm sân, lịch đặt, checkout QR, đánh giá, thông báo, chat và API chủ sân. Checkout QR cần cấu hình riêng để thử thanh toán; tự duyệt chủ sân chỉ dành cho local. Tài khoản cũ chưa có mật khẩu dùng luồng quên mật khẩu để đặt mật khẩu lần đầu.

## Yêu cầu

- Python 3.12 (đã kiểm tra trên Linux với 3.12.13); [uv](https://docs.astral.sh/uv/getting-started/installation/).
- Docker Engine/Desktop với Docker Compose. PostgreSQL `17.6` được khóa trong `../infra/compose.yml`.
- Để chạy giao diện, cài Node.js **22.22.1**, JDK 17 và Android Studio với Android SDK, Platform-Tools và một máy ảo (AVD). Đặt `ANDROID_HOME` theo vị trí SDK trên máy và thêm thư mục `platform-tools` vào `PATH`. Trên Windows, chạy backend và Expo trong PowerShell để máy ảo truy cập đúng host.
- Dependency Python được khóa trong `uv.lock`; dùng `uv sync --locked` để không vô tình thay đổi lockfile. Ruff là formatter/linter (`uv run ruff check .`, `uv run ruff format --check .`).

Các lệnh dưới đây chạy từ thư mục repository, trừ khi ghi rõ chuyển vào `backend/`. Các mật khẩu trong Compose và `.env.example` chỉ là ví dụ **local**, không dùng cho production. PostgreSQL chỉ bind localhost; không đặt secret thật trong Git. Volume local và test độc lập, không tự xóa volume khi dừng container.

## 1. Cấu hình dùng chung

Toàn bộ cấu hình local nằm tại **`.env` ở thư mục gốc repository**. Compose, FastAPI và Alembic đọc cùng các biến `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`. Không khai báo `DATABASE_URL` trong `.env`: backend tự tạo URL SQLAlchemy từ các biến này và xử lý an toàn ký tự đặc biệt trong mật khẩu.

Chỉ dùng `.env.example` ở gốc cho backend/Compose. `mobile/.env.example` là mẫu riêng cho URL công khai của ứng dụng Expo, không chứa cấu hình database.

Tại thư mục gốc, nếu **chưa có `.env`**:

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

```sh
# macOS / Linux / WSL
cp .env.example .env
```

Để gửi OTP thật, điền ba biến sau vào `.env` **ở gốc**, thêm dòng nếu mẫu đang thiếu. Giữ file này trên máy.

| Biến | Giá trị |
|---|---|
| `OTP_SMTP_USER` | Địa chỉ Gmail dùng để gửi thư. |
| `OTP_SMTP_PASSWORD` | Mật khẩu ứng dụng 16 ký tự do Google cấp cho Gmail gửi thư sau khi bật xác minh 2 bước. Dán liền, bỏ khoảng trắng. |
| `OTP_HMAC_KEY` | Khóa riêng cho backend. Chạy `uv run --no-project --python 3.12 python -c "import secrets; print(secrets.token_urlsafe(32))"` một lần, rồi dán kết quả vào biến này. |

Mặc định `POSTGRES_PORT=55432`; máy bị chiếm cổng có thể đặt `55434` trong `.env` và dùng cùng giá trị cho backend lẫn Compose. `POSTGRES_HOST` là địa chỉ backend dùng từ host, thường `127.0.0.1`; Compose chỉ publish PostgreSQL trên localhost. Database, user, mật khẩu, cổng test và tài khoản/cổng pgAdmin đều cấu hình trong `.env`. Mật khẩu ví dụ dễ nhớ **chỉ cho local**, không dùng cho production; không commit `.env`. Đặt giá trị có `$`, `#`, khoảng trắng hoặc ký tự đặc biệt trong dấu nháy đơn theo cú pháp dotenv; dùng `\'` cho dấu nháy đơn bên trong. Ví dụ: `POSTGRES_PASSWORD='local$pass#1'`. Không tự thêm URL encoding vào mật khẩu.

Lưu ý: parser Compose và Python dotenv không hoàn toàn giống nhau. Tránh chuỗi `${...}` trong giá trị và tránh dùng đồng thời dấu nháy đơn và dấu gạch chéo ngược trong cùng mật khẩu; các trường hợp này chưa được hỗ trợ thống nhất. Nếu cần, chọn mật khẩu local khác và kiểm tra kết nối sau khi đổi.

Các biến shell cùng tên ưu tiên hơn `.env` trong cả Compose và Pydantic: xóa override cũ nếu muốn dùng cấu hình file. `DATABASE_URL`, `backend/.env` và `infra/.env` cũ không còn là nguồn cấu hình; giữ lại nếu có thông tin cần bảo toàn, nhưng không tiếp tục sửa/dùng chúng. Vì Compose file ở `infra/`, **luôn** chạy lệnh Compose từ thư mục gốc với `--env-file .env`; không dùng lệnh cũ thiếu tham số vì Compose có thể đọc nhầm `infra/.env` cũ.

## 2. Chạy PostgreSQL và backend

### Chạy chung với Expo Go trên Android Emulator từ WSL

Mở máy ảo Android, kiểm tra `adb devices` đã nhận máy và cài dependencies bằng `npm ci` trong `mobile/` nếu chưa cài. Từ thư mục gốc, chạy:

```bash
bash backend/scripts/dev_android.sh --migrate
```

Dùng `--migrate` khi DB local chưa lên revision hiện tại. Những lần sau có thể dùng `bash backend/scripts/dev_android.sh`. Script bật PostgreSQL trên Docker engine hiện tại, kiểm tra Alembic, chạy backend ở `8080`, rồi mở Expo Go qua Metro ở `8081`. URL API cho lần chạy này được đặt thành `http://10.0.2.2:8080/api/v1`. Script báo số cơ sở công khai để phân biệt DB trống với lỗi kết nối và ẩn nút nổi Expo Go để không che thao tác trên app.

Nếu đã tự mở Uvicorn hoặc Metro, dừng chúng trước khi chạy script. `Ctrl+C` dừng Metro và backend do script mở; PostgreSQL tiếp tục chạy để lần sau dùng lại. Giữ cùng một Docker engine giữa các lần chạy để dùng đúng volume dữ liệu.

### Chạy từng dịch vụ

Từ thư mục gốc:

```sh
docker compose --env-file .env -f infra/compose.yml up -d --wait postgres
```

Kiểm tra `docker compose --env-file .env -f infra/compose.yml ps`. Nếu port đã được dùng, đổi `POSTGRES_PORT` trong `.env` rồi chạy lại lệnh trên; không cần đổi cấu hình backend riêng. Container có thể được tạo lại nhưng volume được giữ.

Tiếp tục trong cùng terminal và giữ backend chạy khi thử trên Android:

```sh
cd backend
uv sync --locked
uv run alembic heads
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8080
```

Nếu Python 3.12 chưa có, dùng `uv python install 3.12`. Trước `upgrade`, kiểm tra host, port và tên DB trong `.env` trỏ tới database bạn muốn nâng cấp. API health: http://127.0.0.1:8080/api/v1/health/ready; Swagger local: http://127.0.0.1:8080/docs. Windows/WSL có thể có hai Docker daemon/volume khác nhau; cùng tên database không chứng minh cùng dữ liệu. Không tự chuyển dữ liệu hay xóa volume cũ.

Head của `v3` là `0013_merge_owner_bookings`. Nếu DB preview báo revision `0012_merge_booking_previews` hoặc một revision khác không tồn tại trong checkout, dừng trước khi migrate: dùng một DB local riêng để kiểm chứng `v3`, và giữ DB preview để đối chiếu lịch sử nếu cần chuyển dữ liệu. `/health/ready` chỉ xác nhận kết nối, không xác nhận DB đã lên đúng revision.

### Chạy giao diện đăng nhập trên Android

1. Mở máy ảo trong Android Studio → **Device Manager**. Chờ đến màn hình chính và kiểm tra `adb devices` hiển thị trạng thái `device`. Nếu thấy `offline`, chọn **Cold Boot** cho AVD rồi kiểm tra lại.
2. Mở terminal thứ hai ở thư mục gốc, chạy `cd mobile`. Nếu chưa có `.env`, dùng `Copy-Item .env.example .env` (PowerShell) hoặc `cp .env.example .env` (macOS/Linux). Giữ `EXPO_PUBLIC_API_URL=http://10.0.2.2:8080/api/v1` để máy ảo gọi backend trên máy tính.
3. Lần đầu trên mỗi máy, chạy hai lệnh sau trong `mobile/` để cài dependencies, build và mở app:

```sh
npm ci
npx expo run:android --port 8082
```

Các lần sau, khi development build đã cài trên máy ảo, chạy `npx expo start --dev-client --localhost --android --port 8082`. Khi thay đổi thư viện native, chạy lại lệnh build.

**Kiểm tra nhanh:** chọn **Tạo tài khoản**, nhập Gmail và mật khẩu tối thiểu 8 ký tự, nhận OTP 6 số rồi xác minh. Đăng xuất và đăng nhập lại bằng Gmail/mật khẩu. Chọn **Quên mật khẩu?** để nhận OTP, xác minh rồi đặt mật khẩu mới; tài khoản từ luồng cũ cũng đi qua bước này. Cần chạy migration `0005` trước khi thử.

### Thay tên hoặc mật khẩu PostgreSQL an toàn

`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` trong image PostgreSQL chỉ khởi tạo khi **volume dữ liệu còn trống**. Đổi `.env` sau khi DB đã tạo **không** đổi user/password/database bên trong, có thể khiến backend mất kết nối. Trước khi thay: xác định container/volume, backup và xác minh backup; dùng tài khoản quản trị hiện có để đổi mật khẩu hoặc tạo role/database và cấp quyền theo chính sách nhóm, rồi cập nhật `.env` và kiểm tra kết nối/migration. Không paste mật khẩu thật vào lệnh có thể lưu trong shell history. Nếu không còn quyền quản trị, nhờ người phụ trách; không xóa volume hay reset dữ liệu để sửa cấu hình. Tương tự, `PGADMIN_EMAIL`/`PGADMIN_PASSWORD` chỉ khởi tạo tài khoản pgAdmin trên volume mới; đổi về sau cần dùng giao diện hoặc quy trình quản trị pgAdmin, không xóa volume.

## 3. Xem database bằng pgAdmin

Từ thư mục gốc:

```sh
docker compose --env-file .env -f infra/compose.yml --profile tools up -d pgadmin
```

Mở `http://127.0.0.1:<PGADMIN_PORT>` và đăng nhập bằng `PGADMIN_EMAIL`/`PGADMIN_PASSWORD` trong `.env`. Thêm server: **Host `postgres`**, **Port `5432`**, Maintenance database `POSTGRES_DB`, Username `POSTGRES_USER`, Password `POSTGRES_PASSWORD` từ cùng `.env`. `postgres:5432` là mạng nội bộ Docker, không phải port publish trên host. Nếu server đã lưu trỏ port khác, sửa trong Properties. Xem `Databases → <database> → Schemas → public → Tables`. pgAdmin có quyền sửa/xóa; không expose công khai. Thông tin đăng nhập pgAdmin và PostgreSQL là hai tài khoản khác nhau.

## 4. Test

Từ `backend/`, unit/API test không cần database; integration bị skip nếu chưa bật:

```sh
uv run pytest -q
```

Từ thư mục gốc, khởi động DB test riêng:

```sh
docker compose --env-file .env -f infra/compose.yml --profile test up -d --wait postgres-test
```

Từ `backend/` chạy test bằng cấu hình `POSTGRES_TEST_*` trong cùng `.env`:

```powershell
# Windows PowerShell
$env:RUN_POSTGRES_TESTS = '1'
uv run pytest -q
Remove-Item Env:RUN_POSTGRES_TESTS
```

```sh
# macOS / Linux / WSL
RUN_POSTGRES_TESTS=1 uv run pytest -q
```

Test yêu cầu database tên `shuttle_test` hoặc tiền tố `shuttle_test_`, khác database ứng dụng, chạy migration và dùng transaction rollback. Chỉ trỏ tới database test chuyên dụng; không dùng dữ liệu cần giữ. `0002_identity_foundation` tạo năm bảng Identity và seed role, không seed tài khoản hay secret.

## 5. Phát triển module và migration

- Đặt module nghiệp vụ sau này trong `app/identity/`, `app/venue/`, `app/booking/`, `app/ownerapplication/`, `app/media/` khi bắt đầu công việc; không dựng API/model giả. Mỗi module quản lý router, service, repository, schema và model của mình khi cần. Module khác dùng service công khai, không truy cập chéo repository.
- Đăng ký router thật trong `app/api/router.py`. Chia sẻ `app.core.database.Base`, import model của các module vào `alembic/env.py` trước khi dùng autogenerate, và review migration thủ công. Không dùng `create_all` hoặc tự động migrate khi app khởi động.
- Identity model nằm trong `app/identity/models.py`; `alembic/env.py` đăng ký vào metadata. UUID sinh ở Python, timestamps UTC dùng `timestamptz`; service tự cập nhật `updated_at`. ORM model và migration không triển khai xác thực hoặc phân quyền.
- `get_db()` cấp session theo request, đóng sau request; service điều phối transaction và commit/rollback rõ ràng. Những service tham gia cùng nghiệp vụ phải dùng cùng session. Không commit tự động ở dependency.
- Tạo revision sau khi schema được thống nhất: `uv run alembic revision -m "describe change"`; review và chạy `uv run alembic upgrade head` trên database phù hợp. Không sửa revision đã được áp dụng/chia sẻ; thêm revision mới và phối hợp thứ tự giữa các nhánh.
- Thêm bảng hoặc sửa cột: cập nhật model thuộc module, đăng ký metadata, tạo revision mới (có thể dùng `--autogenerate` nhưng phải review SQL/constraint/index), cập nhật `docs/DATABASE.md` và test PostgreSQL riêng. PR ghi revision cha, phụ thuộc, xử lý dữ liệu hiện có và kết quả test; trao đổi người phụ trách nếu `uv run alembic heads` có nhiều head. Schema drift có thể kiểm tra bằng `uv run alembic check` trên database test đã upgrade, không thay thế test constraint.
- Khi cập nhật code, `uv sync --locked`, kiểm tra cấu hình PostgreSQL trong `.env` trỏ local đúng, xem `uv run alembic heads`, sau đó `uv run alembic upgrade head`. Không reset, `stamp`, `create_all` hay sửa migration cũ để xử lý lỗi. Revision Identity không hỗ trợ downgrade vì xóa bảng có thể mất dữ liệu; phục hồi bằng backup hoặc migration tiến đã review.

## 6. Dừng local

Từ thư mục repository:

```sh
docker compose --env-file .env -f infra/compose.yml --profile test --profile tools stop
```

Lệnh này giữ container và volume. Không dùng `down -v` nếu chưa xác nhận dữ liệu có thể xóa. Cấu hình local này không phải hệ thống triển khai production.
