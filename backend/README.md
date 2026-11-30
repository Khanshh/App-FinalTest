# Shuttle backend foundation

Khung FastAPI modular monolith. Hiện chỉ có health check và hạ tầng database/Alembic; **chưa có** đăng nhập OTP, thanh toán hay API/bảng nghiệp vụ. Các quy tắc sản phẩm đang được thống nhất lại trong `../docs/`.

## Yêu cầu

- Python 3.12 (đã kiểm tra trên Linux với 3.12.13); [uv](https://docs.astral.sh/uv/getting-started/installation/).
- Docker Engine/Desktop với Docker Compose. PostgreSQL `17.6` được khóa trong `../infra/compose.yml`.
- Windows: PowerShell; Linux: shell. Chọn một môi trường Windows **hoặc** WSL cho backend, không chia sẻ `.venv` giữa chúng. Windows chưa được kiểm chứng trong lần thiết lập này.
- Dependency Python được khóa trong `uv.lock`; dùng `uv sync --locked` để không vô tình thay đổi lockfile. Ruff là formatter/linter (`uv run ruff check .`, `uv run ruff format --check .`).

Các lệnh dưới đây chạy từ thư mục repository, trừ khi ghi rõ chuyển vào `backend/`. Các mật khẩu trong Compose và `.env.example` chỉ là ví dụ **local**, không dùng cho production. PostgreSQL chỉ bind localhost; không đặt secret thật trong Git. Volume local và test độc lập, không tự xóa volume khi dừng container.

## 1. Khởi động PostgreSQL local

```sh
docker compose -f infra/compose.yml up -d --wait postgres
```

Local: `127.0.0.1:55432`, database `shuttle`. Nếu cổng đã được dùng, thỏa thuận đổi port trong cấu hình local và `DATABASE_URL`. Kiểm tra bằng `docker compose -f infra/compose.yml ps`.

## 2. Cài backend và cấu hình

**Linux:**

```sh
cd backend
cp .env.example .env
uv sync --locked
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8080
```

**Windows PowerShell:**

```powershell
Set-Location backend
Copy-Item .env.example .env
uv sync --locked
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8080
```

Không ghi đè `.env` nếu bạn đã có cấu hình riêng. `uv` dùng `.python-version` để chọn Python; nếu chưa có, cài bằng `uv python install 3.12`. Ứng dụng yêu cầu `DATABASE_URL` có dạng `postgresql+psycopg://user:password@host:port/database`. Biến môi trường hệ điều hành ưu tiên hơn `backend/.env`; encode ký tự đặc biệt trong URL. Đừng commit `.env`. `APP_ENV` nhận `local`, `test`, `prod`; production mặc định tắt `/docs` và `/openapi.json`, cần cung cấp database/credentials thực tế an toàn. Cấu hình Compose không dùng cho production.

Mở `http://127.0.0.1:8080/docs`. `GET /api/v1/health` chỉ kiểm tra tiến trình; `GET /api/v1/health/ready` chạy `SELECT 1` trên database và trả 503 nếu không kết nối được. Readiness không kiểm tra migration hay nghiệp vụ. Khi app Android Emulator truy cập backend trên Windows host, dùng `10.0.2.2:8080`; nếu backend chạy trong WSL, cần kiểm tra forwarding và firewall. Chỉ bind `0.0.0.0` khi thực sự cần thiết và hiểu rủi ro mạng.

## 3. Test

Từ `backend/`, unit/API test chạy không cần PostgreSQL:

```sh
uv run pytest -q
```

Test PostgreSQL cần database test riêng. Khởi động nó từ thư mục repository:

```sh
docker compose -f infra/compose.yml --profile test up -d --wait postgres-test
```

Sau đó từ `backend/`:

**Linux:**

```sh
TEST_DATABASE_URL='postgresql+psycopg://shuttle_test:test_only_change_me@127.0.0.1:55433/shuttle_test' uv run pytest -q
```

**Windows PowerShell:**

```powershell
$env:TEST_DATABASE_URL = 'postgresql+psycopg://shuttle_test:test_only_change_me@127.0.0.1:55433/shuttle_test'
uv run pytest -q
Remove-Item Env:TEST_DATABASE_URL
```

Không có `TEST_DATABASE_URL`, integration test được **skip**, không phải pass. Test yêu cầu tên database `shuttle_test`, không dùng URL ứng dụng, chạy migration trên database đó và không xóa dữ liệu. Chỉ trỏ tới database test chuyên dụng của bạn. Không dùng database có dữ liệu cần giữ để thử. Migration revision nền hiện không tạo bảng nghiệp vụ; Alembic tạo bảng quản lý phiên bản.

## 4. Phát triển module và migration

- Đặt module nghiệp vụ sau này trong `app/identity/`, `app/venue/`, `app/booking/`, `app/ownerapplication/`, `app/media/` khi bắt đầu công việc; không dựng API/model giả. Mỗi module quản lý router, service, repository, schema và model của mình khi cần. Module khác dùng service công khai, không truy cập chéo repository.
- Đăng ký router thật trong `app/api/router.py`. Chia sẻ `app.core.database.Base`, import model của các module vào `alembic/env.py` trước khi dùng autogenerate, và review migration thủ công. Không dùng `create_all` hoặc tự động migrate khi app khởi động.
- `get_db()` cấp session theo request, đóng sau request; service điều phối transaction và commit/rollback rõ ràng. Những service tham gia cùng nghiệp vụ phải dùng cùng session. Không commit tự động ở dependency.
- Tạo revision sau khi schema được thống nhất: `uv run alembic revision -m "describe change"`; review và chạy `uv run alembic upgrade head` trên database phù hợp. Không sửa revision đã được áp dụng/chia sẻ; thêm revision mới và phối hợp thứ tự giữa các nhánh.

## 5. Dừng local

Từ thư mục repository:

```sh
docker compose -f infra/compose.yml --profile test stop
```

Lệnh này giữ container và volume. Không dùng `down -v` nếu chưa xác nhận dữ liệu có thể xóa. Cấu hình local này không phải hệ thống triển khai production.
