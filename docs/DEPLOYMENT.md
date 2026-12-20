# SHUTTLE v4 · Server dùng chung cho nhóm

## 1. Server đang chạy nhánh deploy

Dùng Bash trên máy Docker, tại gốc repo. Cần Docker Compose v2 có `--wait`, Git,
curl, flock và tar. Dev tiếp tục lấy code từ `v4`. Khi phát hành, tích hợp
`v4` vào `deploy` qua nhánh review, giữ cấu hình server và thử migration trên
PostgreSQL riêng. Không đổi nhánh server sang `v4`.

**Lần đầu nhận bộ script** sau khi bản tích hợp đã có trên `origin/deploy`,
kiểm tra đang ở `deploy` và cây làm việc sạch. Giữ nguyên `.env.server`.

```bash
git status --short --branch
git pull --ff-only origin deploy
bash scripts/check-server.sh
```

Nếu backend cũ chưa có lệnh `status`, script in revision và báo `Legacy backend`.
Đối chiếu số tài khoản, chế độ và webhook trong SePay Dashboard trước khi sửa
`.env.server`. Server không thể suy ra Test Mode từ secret. Không chia sẻ đầu ra
`docker compose config`, khóa Firebase Admin hoặc file môi trường server.

- Giữ nguyên PostgreSQL, OTP, mã thanh toán và secret đang hoạt động. Khi bật
  thanh toán, cần đủ `PAYMENT_MB_ACCOUNT_NUMBER`, `PAYMENT_MB_RECIPIENT_NAME`,
  `SEPAY_WEBHOOK_SECRET`. Điền `SEPAY_MODE=test` hoặc `SEPAY_MODE=live` sau khi
  xác minh. Khai báo này chỉ ghi nhận chế độ. Đổi nó không chuyển webhook sang test.
- Nếu đang nhận tiền thật, giữ webhook Live nguyên trạng. Thử giao dịch mô phỏng
  trên máy test riêng với DB, URL, tài khoản MB, secret và webhook Test Mode riêng.
  Khi chưa dùng thanh toán, bỏ trống cả ba biến. API vẫn chạy, thanh toán QR bị tắt.
- Để bật push, làm theo [hướng dẫn Firebase](PUSH.md). Trên máy Docker, thêm
  `FCM_CREDENTIALS_FILE=/etc/shuttle/firebase-admin.json` vào `.env.server`.
  Đặt file ngoài repo, chỉ cấp quyền đọc cho người vận hành và UID 10001 trong
  container. Script tự nạp `infra/compose.fcm.yml` và gắn file chỉ đọc.
  Bỏ hẳn dòng này để chỉ dùng hộp thư. Nạp lại `scripts/server-common.sh` trong
  shell đang mở sau mỗi lần bật hoặc tắt Firebase.

**Mỗi lần cập nhật**, thông báo cho nhóm ngừng thao tác ghi, đợi các giao dịch
đang xử lý kết thúc và đảm bảo còn dung lượng cho backup. Có thể gặp 502 trong
thời gian sao lưu và đổi container.

```bash
bash scripts/update-server.sh
bash scripts/check-server.sh
```

Script khóa cập nhật đồng thời, chỉ fast-forward nhánh `deploy` sạch. Script kiểm
tra các container, URL, build và cấu hình mới trước khi dừng backend. Nó chấp
nhận DB hiện tại ở `0014_merge_owner_applications`, `0015_owner_checkout` hoặc
head `0016_notification_push`. Đơn thủ công còn giữ sân phải được đối soát trước.
Script lưu DB và media cùng thời điểm, chạy migration rồi chỉ thay backend.
PostgreSQL và cloudflared tiếp tục chạy. Kiểm tra sau triển khai cần đúng head và
readiness công khai thành công. Các trạng thái SMTP, SePay và Firebase chỉ cho
biết cấu hình, cần thử gửi thật theo mục 3.

## 2. Cài mới trên máy riêng

Chỉ dùng cho máy chưa có server. Từ checkout `deploy` ở gốc repo, chạy

```bash
umask 077
cp -n .env.server.example .env.server
```

Tạo riêng từng giá trị `POSTGRES_PASSWORD` và `OTP_HMAC_KEY` bằng
`openssl rand -hex 32`. Biến khởi tạo PostgreSQL chỉ áp dụng cho volume trống.
Cấu hình Gmail `OTP_SMTP_USER`, mật khẩu ứng dụng `OTP_SMTP_PASSWORD` và cho
phép SMTP SSL đi ra smtp.gmail.com cổng 465. Cấu hình thanh toán và Firebase
như mục 1. Lệnh `source` sau khai báo hàm `srv` dùng trong tài liệu. Chạy lại
lệnh đó trong mỗi phiên Bash mới sau khi đã có `.env.server`.

```bash
source scripts/server-common.sh
srv config -q && srv up -d --build --wait backend
srv exec -T backend python server.py status
```

Compose dùng `APP_ENV=prod`, tắt Swagger và OpenAPI công khai. PostgreSQL chỉ
ở mạng nội bộ. Volume DB và media độc lập với local. Không chạy `down -v`.
Khi sẵn sàng công khai API test mới mở Quick Tunnel. URL ngẫu nhiên không
kiểm soát quyền truy cập.

```bash
srv up -d --wait cloudflared
bash scripts/check-server.sh
```

## 3. Kết nối và nghiệm thu trên hai thiết bị

Gửi hai dòng URL từ script kiểm tra cho dev. Không đưa đường dẫn Firebase Admin,
mật khẩu hay token vào client. Nếu tunnel khởi động lại, kiểm tra URL rồi cập nhật
cả hai client và webhook `<URL>/api/v1/payments/webhooks/sepay`. Webhook nhận
tiền vào của đúng tài khoản qua POST JSON, HMAC-SHA256, bật gửi lại.

- **Mobile** dùng Node 22.22.1, chạy `npm ci` trong `mobile`, đặt
  `EXPO_PUBLIC_API_URL=<URL>/api/v1` trong `mobile/.env`. Chạy
  `npm start -- --go` để thử nhanh. Để test push cần bản Android native theo
  [hướng dẫn mobile](../mobile/README.md). Không chạy backend local.
- **Admin** đặt `API_PROXY_TARGET=<URL>` không kèm đường dẫn trong
  `admin-web/.env.local`. Chạy `npm ci`, `npm run dev` trong `admin-web`.
  Dùng tài khoản Admin thử nghiệm đã được cấp quyền. Vite chuyển tiếp `/api`.
- **Tài khoản** thử đăng ký Gmail, OTP, đăng nhập, quên mật khẩu, đăng xuất và
  đổi tài khoản. Kiểm tra cache, hồ sơ chủ sân, duyệt hồ sơ, quyền xem giấy tờ,
  avatar, ảnh sân, nhắn tin và đánh giá sau khi đủ điều kiện.
- **Đặt sân** để hai khách đặt cùng giờ trên cùng sân. Chỉ một yêu cầu được giữ
  chỗ. Thử lại cùng yêu cầu không tạo đơn thứ hai. Thử sai tiền, sai mã và quá
  hạn trên các đơn riêng trong [SePay Test Mode](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-giao-dich).
- **Push và thanh toán** dùng sân của tài khoản chủ sân thật trong nhóm.
  Khách và chủ sân bật thông báo trên hai thiết bị có Google Play Services và
  thấy trạng thái đã đăng ký. Đóng app, giữ Metro chạy. Mô phỏng đúng nội dung,
  số tiền và tài khoản khi đơn còn hạn. Hai bên nhận push và mở đúng đơn.
  Phát lại webhook, kiểm tra doanh thu và thông báo không bị nhân đôi. Lệnh
  `app.notifications.demo` chỉ dùng local.
- **Vận hành** theo dõi `docker stats` và thời gian phản hồi khi nhiều máy cùng
  truy cập. Sau khi restart riêng backend, kiểm tra lại URL, lịch đặt và ảnh.
  Chỉ bàn giao sau khi các luồng này chạy qua API chung.

## 4. Khôi phục sau lỗi cập nhật

Script in đường dẫn `$HOME/shuttle-backups/<mốc>`. Chỉ dùng bản có file
`complete`. Bảo vệ bản sao DB và media, lưu thêm ở máy riêng. Giữ bản cấu hình
cũ trong kho bí mật. Nếu sao lưu thất bại trước migration, script thử bật lại
container cũ. Sau khi migration bắt đầu, dừng ghi, kiểm tra revision và đối soát
mọi giao dịch phát sinh trước khi quyết định khôi phục. Không downgrade hoặc
ghi đè dữ liệu đang có.

Nếu cần quay lại bản trước, chọn đúng thư mục backup, phục hồi DB vào tên mới
theo mục 6 và dùng volume media mới. Giữ volume hiện tại để đối chiếu. Ví dụ
trong Bash sau `source scripts/server-common.sh`, đặt `backup` tới thư mục đã chọn
và chỉ tiếp tục khi từng bước thành công.

```bash
test -f "$backup/complete"
dump="$backup/database.dump"
previous="shuttle-backup:$(basename "$backup")"
docker image inspect "$previous" --format '{{.Id}}'
cat "$backup/previous-image"
```

Hai ID phải giống nhau. Sau khi phục hồi DB theo mục 6, đặt `POSTGRES_DB` về
DB vừa khôi phục trong cấu hình cũ. Tạo file Compose riêng ngoài repo tại
`$backup/restore.yml` để chạy image cũ với volume media riêng.

```bash
cat > "$backup/restore.yml" <<EOF_RESTORE
services:
  backend:
    image: "$previous"
    volumes:
      - restored_media:/var/lib/shuttle/media
volumes:
  restored_media:
    name: "shuttle_restore_$(basename "$backup")"
EOF_RESTORE
source scripts/server-common.sh
compose_args+=(-f "$backup/restore.yml")
srv run --rm -T --no-deps --entrypoint tar backend -C /var/lib/shuttle/media -xzf - < "$backup/media.tar.gz"
srv up -d --no-build --no-deps --wait backend
srv exec -T backend alembic current
check_public_api "$(tunnel_origin)"
```

Kiểm tra dữ liệu và ảnh trước khi cho ghi trở lại. Giữ override khi vận hành
bản phục hồi, đồng bộ lại cấu hình volume chính trước khi chạy lần cập nhật tiếp.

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

Đổi POSTGRES_DB trong .env.server thành shuttle_restored rồi tiếp tục mục 4.
Giữ DB và volume cũ để có thể đối chiếu.

## 7. Mất mạng

Kiểm tra `srv ps` và `srv logs --tail 80 cloudflared postgres`.
Sau khi mạng và DNS phục hồi, chờ tunnel kết nối lại. Kiểm tra HTTPS và
kết nối đi ra Cloudflare cổng 7844 TCP/UDP. Nếu backend healthy nhưng
tunnel vẫn lỗi, chạy `srv restart cloudflared`. Trạng thái unhealthy
không tự kích hoạt restart. Nếu log đã xoay mất URL, khởi động lại tunnel
để lấy URL mới. Sau mỗi lần đổi URL, cập nhật Mobile, Admin và webhook
theo mục 3 rồi kiểm tra lại readiness. Dùng `srv stop cloudflared` để ngừng công khai.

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
