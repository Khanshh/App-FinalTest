# SHUTTLE v4 · Server dev/test dùng chung

## 1. Triển khai lần đầu

Dùng Docker Compose v2 trở lên và Bash tại gốc repo trên nhánh v4. Giữ nguyên
`.env` và `infra/compose.yml` của local. Mỗi phiên shell khai báo lại hàm
`srv`. Xóa các biến shell trùng tên vì chúng ưu tiên hơn file.

```bash
srv() { docker compose -p shuttle-server --env-file .env.server -f infra/compose.server.yml "$@"; }
umask 077
cp -n .env.server.example .env.server
```

Điền file riêng, không commit hoặc chia sẻ đầu ra `config` chứa secret.

- Tạo riêng từng giá trị POSTGRES_PASSWORD và OTP_HMAC_KEY bằng `openssl rand -hex 32`. Giữ khóa ổn định. Biến khởi tạo Postgres chỉ áp dụng cho volume trống.
- OTP_SMTP_USER là Gmail gửi thư, OTP_SMTP_PASSWORD là mật khẩu ứng dụng 16 ký tự viết liền. Cho phép SMTP SSL đi ra smtp.gmail.com cổng 465.
- Để trống cả ba trường MB và SePay nếu chưa dùng. Nếu bật, điền đủ số tài khoản, tên người nhận và secret ký HMAC-SHA256. Giữ prefix SHT nếu chưa có cấu hình khác.

```bash
srv config -q && srv up -d --build --wait backend
srv ps
```

Compose cố định APP_ENV=prod, tắt Swagger và OpenAPI. Hồ sơ chờ Admin duyệt.
Postgres chỉ ở mạng data nội bộ. Backend dùng thêm mạng edge cho SMTP và
tunnel. Không publish cổng host. Volume database và media độc lập với local.
Không chạy `down -v`.

## 2. Mở và lấy URL Quick Tunnel

Chỉ chạy khi sẵn sàng công khai API test. Quick Tunnel miễn phí, không cần
domain hay token. URL ngẫu nhiên không phải cơ chế kiểm soát truy cập.

```bash
srv up -d --wait cloudflared
srv logs --no-color cloudflared | grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1
```

Gọi URL vừa lấy kèm `/api/v1/health/ready`, kiểm tra HTTP 200.
Nếu bật SePay, đặt webhook tại `<URL>/api/v1/payments/webhooks/sepay`.

## 3. Mobile và Admin

- Trong `mobile/.env` đặt `EXPO_PUBLIC_API_URL=<URL>/api/v1`, chạy lại `npx expo start -c` từ mobile.
- Trong `admin-web/.env.local` đặt `API_PROXY_TARGET=<URL>` không kèm đường dẫn, khởi động lại `npm run dev` từ admin-web. Vite proxy giữ request cùng origin. Không cần mở CORS cho mọi nguồn. Admin build tĩnh cần reverse proxy cùng origin cho `/api`.

## 4. Cập nhật riêng backend

Backup trước khi nâng cấp. Có thể gặp 502 ngắn trong lúc đổi container.

```bash
git pull --ff-only
srv up -d --build --no-deps --wait backend
srv ps backend
```

Chỉ thay backend khi Postgres đang healthy. Tunnel tiếp tục chạy.

## 5. Migration và nhập sân

Mỗi lần khởi động, backend kiểm tra cấu hình và quyền ghi media, rồi chạy
`alembic upgrade head`. Chỉ khi thành công Uvicorn mới chạy. Để kiểm tra và
nhập thủ công từ san.json trong image, bỏ qua sân đã nhập theo ID:

```bash
srv exec backend alembic current
srv exec backend python server.py import-venues
```

Nếu cần chạy migration riêng khi DB healthy, dừng backend bằng `srv stop backend`,
chạy `srv run --rm --no-deps backend alembic upgrade head`, xem lỗi nếu có,
rồi `srv up -d --no-deps --wait backend`. Không sửa revision đã áp dụng.

## 6. Backup và restore

Lưu ngoài repo, bảo vệ và sao chép ra máy khác. Dump DB không chứa file media.
Nếu cần bản đồng bộ, tạm dừng ghi và sao lưu cả volume media tại /var/lib/shuttle/media.

```bash
umask 077
dump="$HOME/shuttle-$(date +%Y%m%d-%H%M%S).dump"
srv exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$dump" &&
  srv exec -T postgres pg_restore -l < "$dump" >/dev/null
```

Khôi phục vào DB mới, giữ nguyên DB cũ để quay lại. Đặt `dump` trỏ tới bản
đã kiểm tra. Chỉ tiếp tục khi từng lệnh thành công.

```bash
srv stop backend
srv exec -T postgres sh -c 'createdb -U "$POSTGRES_USER" shuttle_restored'
srv exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" --exit-on-error --no-owner -d shuttle_restored' < "$dump"
```

Đổi POSTGRES_DB trong .env.server thành shuttle_restored, khôi phục media
tương ứng nếu cần rồi chạy `srv up -d --wait backend`. Kiểm tra readiness và dữ liệu.
Muốn quay lại, đặt lại tên DB cũ và chạy lại lệnh trên.

## 7. Mất mạng

Kiểm tra `srv ps` và `srv logs --tail 80 cloudflared postgres`.
Sau khi mạng và DNS phục hồi, chờ tunnel kết nối lại. Kiểm tra HTTPS và
kết nối đi ra Cloudflare cổng 7844 TCP/UDP. Nếu backend healthy nhưng
tunnel vẫn lỗi, chạy `srv restart cloudflared`. Trạng thái unhealthy
không tự kích hoạt restart. Nếu log đã xoay mất URL, khởi động lại tunnel
để lấy URL mới. Sau mỗi lần đổi URL, cập nhật Mobile, Admin và webhook
theo mục 2–3 rồi kiểm tra lại readiness. Dùng `srv stop cloudflared` để ngừng công khai.

## 8. pgAdmin trên máy server

Điền PGADMIN_EMAIL và PGADMIN_PASSWORD riêng trong .env.server trước lần
khởi tạo đầu tiên. Khi Postgres healthy, chạy `srv up -d --no-deps pgadmin`.
Mở http://127.0.0.1:5052 trên máy server và đăng nhập bằng hai giá trị
trên. Chọn Servers → SHUTTLE → Databases → tên DB → Schemas → public → Tables.
Cổng 5051 đã có dịch vụ khác. Không chuyển tiếp pgAdmin qua tunnel.

Volume pgadmin_data giữ tài khoản và danh sách kết nối. Đổi mật khẩu đăng
nhập trong giao diện sau khi khởi tạo. Nếu đổi DB sau restore, cập nhật
Maintenance database trong Properties của SHUTTLE. Kết nối dùng quyền
POSTGRES_USER của server, có thể sửa và xóa dữ liệu. Dừng bằng
`srv stop pgadmin`. Dùng `srv --profile tools ps` để xem các dịch vụ đang chạy.

## 9. Theo dõi request

Chạy `docker attach --no-stdin --sig-proxy=false shuttle-server-backend-1`. Ctrl+C chỉ dừng xem log.
Docker không lưu stdout hay stderr của backend (logging driver none). Chỉ xem được khi đang kết nối. Server dùng server_asgi để ghi phương thức, mẫu đường dẫn và mã HTTP.
Giữ `--no-access-log` để Uvicorn không ghi thêm URL gốc kèm query.
Request không khớp route hiện là `<unmatched>`. Bỏ qua readiness 200.

## 10. Swagger chỉ trên máy server

Mở http://127.0.0.1:8081/docs. Swagger dùng schema tạo lúc build, không
nhận secret của server. Sau khi cập nhật API, chạy lại
`srv up -d --build --no-deps --wait swagger` để cập nhật schema.
Try it out gọi backend dùng chung qua proxy nội bộ, mọi thay đổi dữ liệu
đều có hiệu lực thật. Dừng bằng `srv stop swagger`. Không đưa cổng 8081
vào Tunnel. Docker không lưu log của service này.
