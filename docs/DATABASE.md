# DATABASE — Thiết kế PostgreSQL cho ứng dụng đặt sân cầu lông

## Push Android — revision `0016_notification_push`

`push_devices` gắn một token FCM duy nhất với một phiên đăng nhập. `push_deliveries` lưu từng cặp phiên và thông báo đang chờ gửi, số lần thử và thời điểm thử tiếp. Khi đổi tài khoản trên cùng thiết bị hoặc tắt nhận tin, xóa đăng ký cũ sẽ xóa cả lượt gửi đang chờ. Worker chỉ gửi sau commit và kiểm tra lại chủ hộp thư, hạn phiên, trạng thái thu hồi, đọc và xóa trước khi gửi. Xem [cấu hình Firebase](PUSH.md).

## Thanh toán tập trung và tương thích revision `0015_owner_checkout`

Giữ nguyên lịch sử migration từ `0014_merge_owner_applications` qua `0015_owner_checkout`, dữ liệu `owner_payment_qrs` và các giao dịch cũ. Khi giữ sân, `payment_attempts` lưu tài khoản MB hệ thống, tên người nhận, `bank_code=MB`, số tiền và mã riêng. `recipient_owner_id` và `reported_at` để NULL. Đơn cũ có `recipient_owner_id` thuộc luồng nhận tiền cá nhân, bị loại khỏi webhook và báo cáo thu hộ. Không đổi tài khoản nhận hồi tố.

Webhook khóa sân, chống trùng theo `payment_events.sepay_id`, ghi `paid_at` theo thời gian giao dịch và `confirmed_at` theo giờ server. Hai thông báo được ghi cùng transaction. Báo cáo tính một lần cho mỗi đơn CONFIRMED có thanh toán PAID của nền tảng, theo ngày Việt Nam của `paid_at`. Không cộng trực tiếp bảng sự kiện. Không cần bảng doanh thu riêng.

## Lịch đặt cá nhân và đánh giá — revision `0010_booking_reviews`

Migration kế thừa `0009_chat_deletion`. Lịch cá nhân dùng lại users, courts và venues. Khóa định danh dùng UUID, thời điểm dùng timestamptz.

| Bảng | Cột | Ràng buộc chính |
|---|---|---|
| `bookings` | id, booking_code, customer_id, court_id, start_at, end_at, status, cancelled_at, created_at, updated_at | Mã đơn duy nhất, kết thúc sau bắt đầu. Trạng thái PENDING_PAYMENT, CONFIRMED hoặc CANCELLED. Chỉ đơn đã hủy có thời điểm hủy. Index theo khách, giờ bắt đầu và ID. |
| `reviews` | id, booking_id, author_id, rating, comment, is_anonymous, created_at | Một đánh giá mỗi đơn, tác giả khớp khách đứng tên đơn, 1–5 sao, nhận xét tùy chọn tối đa 500 ký tự. |
| `review_tags` | id, label, sort_order, is_active | Danh mục thẻ có thứ tự, nhãn duy nhất. |
| `review_tag_links` | review_id, tag_id | Khóa chính ghép, mỗi đánh giá chọn được nhiều thẻ. |
| `review_media` | review_id, media_id, sort_order | Tham chiếu media_assets. Vị trí 1–5 duy nhất trong mỗi đánh giá, mỗi tệp xuất hiện tối đa một lần trong cùng đánh giá. |

Bảng `media_assets` lưu metadata ảnh JPEG/PNG/WebP đến 5 MiB và video MP4 đến 30 MiB. Revision `0011_review_tags` bổ sung sáu thẻ nhận xét theo màn đánh giá. API tải tệp và đánh giá được mô tả trong [API_SPEC.md](API_SPEC.md).

Các tab được tính khi đọc lịch. Đơn đã hủy luôn vào Đã hủy. Các đơn còn lại vào Đã qua khi đến giờ kết thúc, giữ nguyên trạng thái thanh toán. Service đánh giá cần kiểm tra đơn đã xác nhận, thời điểm kết thúc và quyền sử dụng tệp khi xử lý yêu cầu. Tạo đơn, chiếm sân, thu tiền và hủy đơn thuộc luồng riêng.

## Identity hiện hành — revision 0005

Migration `0005_password_auth` tiếp nối revision merge `0004_merge_otp_notifications`, giữ nguyên tài khoản, phiên và thông báo hiện có. `users.password_hash varchar(256) NULL` lưu hash scrypt; `NULL` nhận diện tài khoản từ luồng OTP cũ cần đặt mật khẩu qua quên mật khẩu. `otp_challenges.pending_password_hash varchar(256) NULL` chỉ giữ hash chờ xác minh đăng ký; `reset_token_hash bytea UNIQUE NULL` và `reset_expires_at timestamptz NULL` giữ quyền đặt lại mật khẩu sau khi OTP hợp lệ. Không lưu mật khẩu, OTP hay reset token rõ trong DB. Có bảng `notifications` từ nhánh migration `0003_notifications`; `0004` merge với `0003_otp_sessions`.

Migration chưa được tự động áp dụng vào database local hoặc test của mỗi thành viên. Kiểm tra đúng database trước khi chạy `alembic upgrade head`; giữ nguyên dữ liệu cũ. Phần mô tả `0002` bên dưới chỉ phản ánh revision ban đầu, không phải toàn bộ schema hiện hành.

## Schema Identity ban đầu — revision 0002

Phần này mô tả năm bảng Identity tại revision `0002`; các nội dung sau mục **Phụ lục lịch sử** vẫn là thiết kế cũ, không dùng làm schema nghiệp vụ mới. Revision `0002_identity_foundation` kế thừa `0001_foundation`. Không có bảng Media, Booking hay Notifications trong revision này.

| Bảng | Cột, kiểu và ràng buộc thực tế |
|---|---|
| `users` | `id uuid` PK; `email varchar(254)` NOT NULL UNIQUE, CHECK lower/trim/không rỗng; `full_name varchar(100)` NULL, nếu có không toàn khoảng trắng; `phone varchar(20)` NULL; `created_at`, `updated_at timestamptz` NOT NULL DEFAULT `now()`. |
| `roles` | `code varchar(32)` PK; migration seed `CUSTOMER`, `OWNER`, `ADMIN`. Không seed tài khoản. |
| `user_roles` | `user_id uuid` FK `users.id`, `role_code varchar(32)` FK `roles.code`, PK ghép; `granted_at timestamptz` NOT NULL DEFAULT `now()`; hai FK `ON DELETE RESTRICT`; index `(role_code,user_id)`. |
| `auth_sessions` | `id uuid` PK; `user_id uuid` NOT NULL FK users RESTRICT; `refresh_token_hash bytea` NOT NULL UNIQUE; `created_at timestamptz` NOT NULL DEFAULT `now()`; `expires_at timestamptz` NOT NULL, sau `created_at`; `revoked_at timestamptz` NULL, nếu có không trước `created_at`; index `(user_id)`. |
| `otp_challenges` | `id uuid` PK; `user_id uuid` NULL FK users RESTRICT; `target_email varchar(254)` NOT NULL CHECK chuẩn hóa/không rỗng; `purpose varchar(32)` NOT NULL; `verifier bytea` NOT NULL; `created_at timestamptz` NOT NULL DEFAULT `now()`; `expires_at timestamptz` NOT NULL, sau `created_at`; `consumed_at timestamptz` NULL, nếu có không trước `created_at`; `attempt_count integer` NOT NULL DEFAULT 0 CHECK không âm. Index `(target_email,purpose,created_at DESC)` và `(user_id)`. |

UUIDv4 do SQLAlchemy model sinh ở backend, không có default UUID ở database; raw SQL phải tự cung cấp ID. `updated_at` do service tương lai cập nhật, DB không tự đổi. PostgreSQL lưu `timestamptz` theo thời điểm; ứng dụng cần dùng thời gian UTC. Một user có nhiều role và phiên nhờ các bảng liên kết, không có giới hạn số thiết bị trong schema.

Tại revision `0002`, schema cho phép challenge chưa gắn user (`user_id NULL`) nhưng chưa có logic xác minh. Source hiện hành đã có logic đăng ký, đăng nhập, khôi phục và phiên, mô tả ở đầu file; kiểm tra role cho nghiệp vụ khác vẫn chưa triển khai. Verifier được bảo vệ bằng HMAC, refresh token chỉ lưu hash. Chính sách retention vẫn cần thống nhất.

Đã kiểm tra migration trên PostgreSQL test tách biệt và áp dụng vào local tại thời điểm triển khai; không có nghĩa tất cả máy thành viên đã chạy migration. Alembic quản lý schema; không dùng `create_all`, không sửa revision đã chia sẻ, không reset database để đồng bộ.

### Cấu hình và kiểm tra revision trên máy thành viên

Backend và Alembic đọc `.env` ở gốc; Compose phải được gọi với `--env-file .env -f infra/compose.yml` từ gốc. Port team mẫu là `55432`; mỗi máy có thể chọn port trống khác trong `.env`. `POSTGRES_HOST`/port là địa chỉ từ host; pgAdmin cùng Compose dùng `postgres:5432`. Không commit `.env` thật và không giả định cùng tên DB là cùng cluster.

Trong `backend/`, kiểm tra `uv run alembic heads` và `uv run alembic current`. Sau khi xác nhận đúng DB đích, chạy `uv run alembic upgrade head` rồi `uv run alembic check`. Head hiện tại là `0006_notification_deletion` sau `0005_password_auth`.

Thay `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` trong `.env` không thay tài khoản/database trong volume đã khởi tạo. Backup và xác minh trước, dùng quyền quản trị hiện có để đổi cấu hình PostgreSQL phù hợp, rồi cập nhật `.env`; không reset volume. Xem [backend/README.md](../backend/README.md) cho lệnh và giới hạn mật khẩu đặc biệt.


## Schema Notifications trong app — revision 0003

Revision `0003_notifications` kế thừa `0002_identity_foundation`, tạo một bảng thuộc module Notifications. Mỗi dòng là một thông báo cho một người nhận. Migration chỉ thêm bảng và index, không cần backfill. Downgrade bị chặn để bảo toàn hộp thư.

| Bảng.cột | Kiểu | NULL / default | Ràng buộc hoặc ý nghĩa |
|---|---|---|---|
| notifications.id | uuid | NN, backend sinh UUIDv4 | PK |
| notifications.recipient_id | uuid | NN | FK users(id) `ON DELETE RESTRICT`; quan hệ nhiều thông báo tới một user |
| notifications.type | varchar(64) | NN | Danh mục type/phiên bản payload phải được chốt |
| notifications.title | varchar(200) | NN | CHECK có ít nhất một ký tự ngoài khoảng trắng |
| notifications.body | text | NN | CHECK có ít nhất một ký tự ngoài khoảng trắng |
| notifications.target_kind | varchar(64) | NULL | Cùng NULL hoặc cùng có giá trị với target_id |
| notifications.target_id | uuid | NULL | Tham chiếu đa hình không có FK; không tiết lộ tài nguyên khác quyền |
| notifications.read_at | timestamptz | NULL | NULL = chưa đọc; CHECK `read_at IS NULL OR read_at >= created_at` |
| notifications.deleted_at | timestamptz | NULL | Xóa mềm khỏi hộp thư; giữ bản ghi và khóa sự kiện để không tạo lại khi retry |
| notifications.created_at | timestamptz | NN, default `now()` | |
| notifications.source_event_key | varchar(200) | NULL | Key ổn định, không chứa PII/secret; namespace nguồn do các module thống nhất |

- Index `(recipient_id, created_at DESC, id DESC)` phục vụ danh sách mới nhất trước. Index cùng cột với `WHERE read_at IS NULL` phục vụ danh sách và số lượng chưa đọc.
- Unique index `(recipient_id, source_event_key) WHERE source_event_key IS NOT NULL` chặn trùng khi nguồn phát dùng lại cùng key cho một người nhận. Các thông báo thiếu key hoặc dành cho người nhận khác có thể cùng tồn tại.
- Service lọc theo người nhận và chỉ ghi `read_at` khi còn NULL. Trạng thái tích hợp Identity xem [API_SPEC.md](API_SPEC.md). Module đích cần kiểm tra quyền khi mở tài nguyên. Danh mục loại thông báo, đích điều hướng, namespace của key, retention và push vẫn chờ thống nhất.

## Phạm vi và trạng thái

Năm bảng Identity và bảng `notifications` đã có model và migration. Các bảng còn lại là ứng viên. Dữ liệu trên pen.dev là minh họa; tham khảo [PRD](PRD.md), [DESIGN](DESIGN.md) và [API_SPEC](API_SPEC.md).

## Kiến trúc và ownership

Một PostgreSQL/schema ứng dụng với modular monolith FastAPI. Module là ranh giới trách nhiệm, không phải cơ sở dữ liệu riêng. Backend sử dụng session/transaction thống nhất; cross-module đọc/ghi qua service công khai, không tự sửa repository của module khác. FK cross-module bảo vệ toàn vẹn nhưng **không thay thế** xác thực, quyền sở hữu hay hợp đồng service.

| Owner module đề xuất | Bảng thuộc trách nhiệm | Reviewer/phụ thuộc |
|---|---|---|
| identity | `users`, `roles`, `user_roles`, `auth_sessions`, `otp_challenges`, `user_preferences` | security, tất cả module dùng user |
| media | `media_assets` | identity; quyền riêng tư tài liệu, avatar, ảnh/video |
| ownerapplication | `owner_applications`, `application_submissions`, `application_reviews`, `application_documents` | identity, venue, media; Admin là quyền/luồng, không tạo bảng admin mặc định |
| venue | `venues`, `courts`, `venue_hours`, `price_rules`, `amenities`, `venue_amenities`, `court_amenities`, `venue_media`, `court_media` | identity, media, booking; pricing thuộc venue cho đến khi nhóm giao owner khác |
| booking | `bookings`, `booking_price_lines`, `court_occupancies`, `maintenance_blocks`, `booking_requests` | venue, identity; occupancy chỉ chung bảo trì nếu được duyệt |
| promotions | `promotions`, `promotion_courts`, `promotion_redemptions` | venue, booking, payment |
| payment | `payment_accounts`, `payment_attempts`, `payment_events`, `refunds` | booking, security/provider |
| reviews | `reviews`, `review_tags`, `review_tag_links`, `review_media` | booking, identity, media |
| favorites | `favorite_venues` | identity, venue; có thể thuộc venue nếu nhóm muốn đơn giản hơn |
| chat | `conversations`, `conversation_members`, `messages` | identity, venue, hỗ trợ |
| notifications | `notifications`, `device_tokens`, `notification_deliveries` | identity và module phát sự kiện; push có điều kiện |

## Danh mục 43 bảng: thực tế và ứng viên

Các nhóm dưới đây là **đề xuất kỹ thuật theo dependency**, không phải xác định tính năng đã được phê duyệt. Bảng feature/optional không bị loại khỏi sản phẩm chỉ vì không nằm trong migration đầu. Cột “hướng xử lý” phải được reviewer xác nhận trước khi tạo model.

| Bảng | Phân loại | Hướng xử lý và lý do |
|---|---|---|
| `users` | Đã triển khai | Định danh chung; xem schema Identity ở đầu tài liệu. |
| `roles` | Đã triển khai | Seed CUSTOMER, OWNER, ADMIN. |
| `user_roles` | Đã triển khai | Liên kết user với nhiều role. |
| `auth_sessions` | Đã triển khai | Lưu hash refresh token; lifecycle service chưa triển khai. |
| `otp_challenges` | Đã triển khai | Cấu trúc OTP; xác minh, rate limit và retention chờ service. |
| `user_preferences` | Feature-specific | Trì hoãn: language/theme/push có thể gộp user nếu nhóm duyệt; tránh tạo bảng sớm. |
| `media_assets` | Shared Foundation | Giữ ứng viên dùng chung; chi tiết lưu file, privacy, avatar FK cần duyệt. |
| `owner_applications` | Core Business | Giữ khi duyệt hồ sơ chủ; sở hữu bởi ownerapplication. |
| `application_submissions` | Core Business | Giữ đề xuất snapshot lịch sử theo lần gửi; có thể gộp nếu BA bỏ yêu cầu lịch sử. |
| `application_reviews` | Core Business | Giữ đề xuất lịch sử quyết định Admin; không trùng bảng review sân. |
| `application_documents` | Feature-specific | Trì hoãn nếu giấy tờ chưa thống nhất; bảo vệ metadata riêng tư và lần nộp. |
| `venues` | Core Business | Giữ khi duyệt model cơ sở và chủ sở hữu. |
| `courts` | Core Business | Giữ khi duyệt model sân thuộc cơ sở. |
| `venue_hours` | Core Business | Giữ đề xuất khi quy tắc lịch hoạt động được duyệt; có thể gộp vào venues nếu chỉ một lịch cố định. |
| `price_rules` | Feature-specific | Trì hoãn giá cao điểm/phạm vi thời gian cho đến khi chốt. |
| `amenities` | Feature-specific | Trì hoãn danh mục chuẩn hóa nếu chỉ cần mô tả; quyết định lọc trước. |
| `venue_amenities` | Feature-specific | Chỉ giữ cùng `amenities` nếu cần liên kết cơ sở. |
| `court_amenities` | Feature-specific | Chỉ giữ cùng `amenities` nếu cần liên kết sân. |
| `venue_media` | Feature-specific | Giữ nếu duyệt nhiều ảnh cơ sở; nếu một ảnh có thể gộp FK, không tạo cả hai cách. |
| `court_media` | Feature-specific | Giữ nếu duyệt nhiều ảnh sân; phụ thuộc media. |
| `favorite_venues` | Feature-specific | Trì hoãn đến khi duyệt yêu thích và quyền riêng tư. |
| `bookings` | Core Business | Giữ khi chốt vòng đời, khoảng đặt, tiền và trạng thái. |
| `booking_price_lines` | Core Business | Giữ có điều kiện nếu giá thay đổi theo đoạn; có thể gộp snapshot giá đơn giản nếu BA chọn một mức. |
| `court_occupancies` | Core Business | Giữ đề xuất để bảo vệ đặt trùng/giữ chỗ; cần xác định các nguồn chiếm hợp lệ. |
| `maintenance_blocks` | Optional | Trì hoãn cho đến khi BA xác nhận bảo trì còn thuộc phạm vi. |
| `booking_requests` | Core Business | Giữ đề xuất cho idempotency nếu tạo booking hỗ trợ retry; có thể gộp vào booking nếu hợp đồng một key/đơn là đủ. |
| `promotions` | Feature-specific | Trì hoãn đến khi duyệt mã, thời gian, phạm vi và giới hạn. |
| `promotion_courts` | Feature-specific | Chỉ tạo khi ưu đãi chọn từng sân được duyệt. |
| `promotion_redemptions` | Feature-specific | Lưu từng lần áp dụng khi quy tắc sử dụng/hủy đã chốt. |
| `payment_accounts` | Feature-specific | Chỉ tạo khi chọn luồng QR tới tài khoản chủ và bảo mật được duyệt. |
| `payment_attempts` | Feature-specific | Chỉ tạo khi thanh toán được chốt; tách khỏi booking để lưu retry. |
| `payment_events` | Optional | Chỉ khi provider/webhook và đối soát đòi hỏi; không thêm event log tổng quát chưa cần. |
| `refunds` | Optional | Trì hoãn đến khi BA duyệt quy tắc hoàn tiền. |
| `reviews` | Feature-specific | Giữ ứng viên sau khi duyệt điều kiện đánh giá và quyền riêng tư. |
| `review_tags` | Optional | Chỉ cần nếu có danh mục tag được quản lý; có thể gộp đơn giản khi không cần. |
| `review_tag_links` | Optional | Chỉ tạo nếu giữ `review_tags`. |
| `review_media` | Feature-specific | Chỉ tạo khi duyệt ảnh/video đánh giá. |
| `conversations` | Feature-specific | Giữ ứng viên chat sau khi chốt loại và quyền thành viên. |
| `conversation_members` | Feature-specific | Giữ nếu mô hình nhiều thành viên/đọc cần thiết. |
| `messages` | Feature-specific | Giữ theo hợp đồng chat và retention. |
| `notifications` | Đã triển khai | Revision `0003_notifications` tạo hộp thư trong app. |
| `device_tokens` | Feature-specific | Chỉ khi duyệt push; không đánh đồng lưu thông báo trong app với push. |
| `notification_deliveries` | Optional | Chỉ khi cần theo dõi từng lần gửi push; có thể trì hoãn. |

Trong danh mục 43 bảng, sáu bảng đã có migration. `media_assets` vẫn chờ duyệt.

## Từ điển dữ liệu ứng viên — chưa duyệt

### Hồ sơ chủ sân và tệp riêng tư

| Bảng | Cột chính dự kiến | Ràng buộc/trách nhiệm |
|---|---|---|
| `owner_applications` | `id` PK, `applicant_id` FK users, `status`, `created_at`, `updated_at` | Quan hệ số hồ sơ/người và trạng thái có thể sửa cần BA chốt. Không tự cấp OWNER lúc gửi. |
| `application_submissions` | `id` PK, `application_id` FK, `submission_no`, `contact_name`, `contact_phone`, `venue_name`, `venue_address`, `description?`, `submitted_at` | `UNIQUE(application_id, submission_no)`; lưu snapshot mỗi lần gửi. Có cần giá ban đầu/đính kèm theo lần gửi phải xác nhận. |
| `application_reviews` | `id` PK, `submission_id` FK, `reviewer_id` FK users, `decision`, `reason?`, `reviewed_at` | Từ chối cần lý do; một quyết định cho một lần nộp là đề xuất cần review; chống duyệt song song. |
| `media_assets` | `id` PK, `uploaded_by` FK users, `storage_key`, `mime_type`, `size_bytes`, `created_at` | Key do server tạo, duy nhất; file lưu ngoài DB. Kiểm tra nội dung/quyền; metadata không tự làm file công khai. |
| `application_documents` | `submission_id` FK, `media_id` FK, `document_kind` | Khóa/unique để tránh gắn trùng; giấy tờ CCCD/kinh doanh chỉ người có quyền được xem, bảo vệ storage, không expose URL công khai. Xác nhận chính sách lưu/xóa và đối chiếu. |

Duyệt chấp thuận: khóa hồ sơ/lần nộp, kiểm tra quyền Admin, ghi review, cập nhật trạng thái, cấp role và tạo/gán cơ sở ban đầu **trong cùng transaction**. Chống thao tác lặp bằng constraint và test đồng thời. Không lưu ảnh giấy tờ trong trường text hoặc log.

### Cơ sở, sân và giá

| Bảng | Cột chính dự kiến | Ràng buộc/trách nhiệm |
|---|---|---|
| `venues` | `id` PK, `owner_id` FK users, `source_application_id?` FK, `name`, `address`, `contact_phone?`, `description?`, `latitude?`, `longitude?`, `created_at`, `updated_at` | Một chủ nhiều cơ sở; cơ sở ban đầu có `source_application_id` duy nhất nếu có. Tọa độ chỉ cần nếu nhóm duyệt chức năng gần tôi; cặp tọa độ cùng NULL/cùng hợp lệ. |
| `courts` | `id` PK, `venue_id` FK, `name`, `description?`, `surface?`, `is_active`, `base_hourly_price_vnd`, `created_at`, `updated_at` | Tên chuẩn hóa duy nhất theo cơ sở; giá cơ bản > 0. Không thêm “sân 7 người” như phân loại cầu lông nếu chưa xác nhận. |
| `venue_hours` | `id` PK, `venue_id` FK, `day_of_week?`, `opens_at`, `closes_at` | Thiết kế theo ngày hay cố định, qua đêm và ngoại lệ chưa chốt; CHECK/thời gian đóng 24:00 cần chọn biểu diễn khi lập migration. |
| `price_rules` | `id` PK, `court_id` FK, `start_local_time`, `end_local_time`, `hourly_price_vnd`, `effective_from?`, `effective_to?`, `day_of_week?` | Chỉ là phương án giá thường/cao điểm; quy tắc chồng lấn, độ ưu tiên, hiệu lực và làm tròn cần BA chốt. Giá của đơn là snapshot, không phụ thuộc giá hiện tại. |
| `amenities`, `venue_amenities`, `court_amenities` | Danh mục `id`, `name`; các bảng liên kết `venue_id`/`court_id`, `amenity_id` | Tùy chọn chuẩn hóa để hiển thị/lọc tiện ích; PK ghép và FK. Nếu không cần lọc có thể chọn cách đơn giản hơn. |
| `venue_media`, `court_media` | ID cơ sở/sân FK, `media_id` FK, `position` | Nhiều ảnh theo mẫu, vị trí/ảnh đại diện và giới hạn cần xác nhận; ảnh hiển thị công khai khác giấy tờ riêng tư. |
| `favorite_venues` | `user_id` FK, `venue_id` FK, `created_at` | PK ghép ngăn lưu trùng; chức năng sân yêu thích cần BA xác nhận đầy đủ. |

Số lượng sân, đánh giá trung bình, lượt đặt, tỷ lệ lấp đầy và doanh thu nên tính từ dữ liệu nguồn, hoặc cache có cơ chế đồng bộ sau khi định nghĩa công thức. Không coi con số trên hình là dữ liệu thật.

### Đặt sân, giữ chỗ và chiếm dụng

| Bảng | Cột chính dự kiến | Ràng buộc/trách nhiệm |
|---|---|---|
| `bookings` | `id` PK, `booking_code` unique, `customer_id?` FK users, `created_by` FK users, `court_id` FK, `start_at`, `end_at`, `status`, `guest_count?`, `customer_note?`, `customer_name_snapshot?`, `customer_phone_snapshot?`, `subtotal_vnd`, `discount_vnd`, `fee_vnd`, `total_vnd`, `created_at`, `updated_at`, `cancelled_at?`, `cancelled_by?` FK, `cancel_reason?` | `start_at < end_at`; tiền không âm, `total = subtotal - discount + fee` nếu BA duyệt công thức. Snapshot giá và thông tin liên hệ; trạng thái và chính sách hủy cần chốt. `customer_id` nullable chỉ nếu luồng đặt trực tiếp được duyệt. |
| `booking_price_lines` | `id` PK, `booking_id` FK, `start_at`, `end_at`, `hourly_rate_vnd`, `amount_vnd` | Snapshot các đoạn áp giá; mỗi đoạn trong đơn, không chồng nhau; tính tiền/làm tròn khi chốt đơn. Không tự suy ra tổng từ giá hiện tại. |
| `court_occupancies` | `id` PK, `court_id` FK, `starts_at`, `ends_at`, `booking_id?` FK, `maintenance_id?` FK, `state`, `expires_at?` | Chiếm dụng chung nếu cả giữ chỗ/đơn/bảo trì được duyệt. Mỗi dòng chỉ có một nguồn, khoảng `[start,end)` hợp lệ, FK ghép hoặc kiểm tra tương đương bảo đảm nguồn cùng sân/khoảng. |
| `maintenance_blocks` | `id` PK, `court_id` FK, `start_at`, `end_at`, `reason`, `created_by` FK, `released_at?` | **Chưa chốt có giữ tính năng**; nếu giữ phải dùng cùng cơ chế chiếm dụng, giữ lịch sử. |
| `booking_requests` | `actor_id` FK, `idempotency_key`, `request_hash`, `booking_id` FK, `created_at` | Đề xuất `UNIQUE(actor_id, idempotency_key)`; cùng key/cùng nội dung không tạo thêm đơn; khác nội dung trả conflict. Cùng transaction tạo đơn, không log token. |

**Chống trùng:** đề xuất PostgreSQL exclusion constraint cho mỗi sân và khoảng `[starts_at, ends_at)` của các chiếm dụng đang có hiệu lực, kết hợp transaction/khóa cần thiết; kiểm tra `btree_gist` và migration quyền tạo extension. Không dùng `now()` trong điều kiện index/constraint: giữ chỗ hết hạn chỉ được giải phóng qua chuyển trạng thái/xử lý có khóa trong transaction, trước khi tái sử dụng. Khi hai request cùng giữ/đặt/bảo trì, chỉ một request chiếm khoảng giao nhau thành công. Hủy/giải phóng cập nhật chiếm dụng và lịch sử nguyên tử. Cơ chế này là đề xuất cần thử trên PostgreSQL, không thay thế quyết định nghiệp vụ giữ chỗ.

### Ưu đãi và thanh toán

| Bảng | Cột chính dự kiến | Ràng buộc/trách nhiệm |
|---|---|---|
| `promotions` | `id` PK, `venue_id` FK, `name`, `code?`, `discount_kind`, `discount_value`, `minimum_amount_vnd`, `starts_at`, `ends_at`, `quantity_limit?`, `per_user_limit?`, `status`, `created_at` | Giảm phần trăm hoặc số tiền theo mẫu; CHECK dương và khoảng hợp lệ. Cách nhận mã/công khai, phạm vi áp dụng và giá trị tối đa cần chốt. |
| `promotion_courts` | `promotion_id` FK, `court_id` FK | PK ghép; sân phải thuộc cơ sở của ưu đãi, bảo vệ bằng FK ghép hoặc transaction. Cách biểu diễn “tất cả sân” cần chốt. |
| `promotion_redemptions` | `id` PK, `promotion_id` FK, `booking_id` FK, `user_id` FK, `discount_vnd`, `status`, `created_at` | Lưu snapshot giảm; số lượt, hoàn/hủy và giữ lượt phải xử lý dưới khóa/constraint thích hợp. Một đơn một mã hay nhiều mã chưa chốt. |
| `payment_accounts` | `id` PK, `owner_id` FK users, `bank_code`, `account_holder`, `account_number` hoặc tham chiếu mã hóa, `is_default`, `created_at` | QR nhận tiền trong mẫu. Phạm vi một tài khoản/chủ hay/cơ sở, bảo mật/mã hóa số tài khoản, quyền xem và khả năng hiển thị cần chốt. Không lưu thông tin ví dụ như dữ liệu thật. |
| `payment_attempts` | `id` PK, `booking_id` FK, `amount_vnd`, `method`, `status`, `provider?`, `provider_reference?`, `expires_at?`, `created_at`, `confirmed_at?` | Trạng thái thanh toán tách đơn; `provider_reference` unique theo provider khi có. Đối soát, mã QR và xử lý đến muộn phụ thuộc nhà cung cấp/chính sách. |
| `payment_events` | `id` PK, `payment_attempt_id` FK, `provider_event_id?`, `event_type`, `received_at` | Tùy chọn cho đối soát/webhook sau khi chọn provider; chống replay bằng unique theo provider/sự kiện; xác minh chữ ký và lưu nội dung tối thiểu, không log secret. |
| `refunds` | `id` PK, `payment_attempt_id` FK, `amount_vnd`, `status`, `provider_reference?`, `created_at` | Ứng viên vì thiết kế hỗ trợ có nhắc hoàn tiền; không khẳng định hoàn tiền tự động. Cần chốt điều kiện, người xác nhận, tổng hoàn không vượt đã thanh toán và bảo vệ giao dịch đồng thời. |

Không xác nhận thanh toán bằng ảnh QR hoặc nội dung client tự gửi. QR tự động yêu cầu nguồn xác nhận đáng tin cậy; thanh toán thủ công có quy trình và audit riêng nếu được chọn.

### Đánh giá, chat và hỗ trợ

| Bảng | Cột chính dự kiến | Ràng buộc/trách nhiệm |
|---|---|---|
| `reviews` | `id` PK, `booking_id` FK, `author_id` FK users, `rating`, `comment?`, `is_anonymous`, `created_at`, `updated_at` | CHECK điểm trong thang đã chốt; duy nhất theo đơn/tác giả nếu BA duyệt; backend xác nhận quyền đánh giá và trạng thái lượt chơi. Ẩn danh với người xem, vẫn lưu tác giả có quyền truy cập hạn chế. |
| `review_tags`, `review_tag_links`, `review_media` | Danh mục tag và các FK nối review/tag hoặc review/media | Tránh trùng tag; giới hạn ảnh/video, kiểm duyệt và quyền đọc chưa chốt. |
| `conversations` | `id` PK, `kind`, `venue_id?` FK, `created_at` | Hội thoại sân/hỗ trợ; quy tắc tạo và quyền truy cập theo thành viên cần chốt. |
| `conversation_members` | `conversation_id` FK, `user_id` FK, `last_read_at?`, `joined_at` | PK ghép; cột đọc theo thời gian chỉ dự kiến, cần xác định thứ tự đồng thời/đọc lại. Kiểm tra quyền ở backend. |
| `messages` | `id` PK, `conversation_id` FK, `sender_id` FK users, `body`, `created_at` | Sender phải là thành viên; FK ghép hoặc service kiểm tra. Chính sách sửa/xóa, file và lưu trữ cần chốt. Index theo hội thoại/thời gian/id. |

### Thông báo

| Bảng | Cột chính dự kiến | Ràng buộc/trách nhiệm |
|---|---|---|
| `device_tokens` | `id` PK, `user_id` FK users, `provider`, `token_ciphertext`, `token_fingerprint`, `platform`, `created_at`, `revoked_at?` | **Chỉ nếu triển khai push.** Mã hóa token để gửi được, dùng fingerprint có khóa cho tra cứu/chống trùng; quản lý quyền thiết bị, gắn/ngắt tài khoản và không log token. Mô hình nhiều tài khoản/thiết bị và nhà cung cấp cần chốt. |
| `notification_deliveries` | `id` PK, `notification_id` FK, `device_token_id` FK, `status`, `attempt_count`, `next_attempt_at?`, `provider_message_id?`, `last_error_code?` | **Chỉ nếu dùng push và cần theo dõi gửi.** `UNIQUE(notification_id, device_token_id)`; retry có giới hạn, không lưu lỗi chứa token hoặc dữ liệu nhạy cảm. Cần chốt semantics của provider, xử lý at-least-once và thu hồi token. |

Nguồn phát cần dùng key ổn định khi retry và tránh đưa secret vào nội dung. Nếu cần đồng bộ việc gửi với sự kiện nguồn, có thể ghi outbox trong cùng transaction và giao cho worker gửi sau commit. Lịch nhắc và cơ chế chống gửi trùng cần đặc tả riêng.

## Rà soát FK, vòng phụ thuộc và ranh giới

1. **Vòng `users.avatar_media_id → media_assets.id → media_assets.uploaded_by → users.id`:** đề xuất tạo `users` trước **chưa có FK avatar**, sau đó tạo `media_assets` với uploader FK users, cuối cùng thêm cột/FK avatar nullable bằng revision tiếp theo. Khi ghi: tạo user không avatar → upload asset → gắn avatar. Không hoãn kiểm tra FK bằng thủ thuật để hợp thức dữ liệu sai; quyền dùng ảnh vẫn kiểm tra service. Thay thế vòng bằng bảng avatar riêng chỉ khi nhóm duyệt thay đổi danh mục 43.
2. `owner_applications.applicant_id → users`; `application_submissions.application_id → owner_applications`; `application_reviews.submission_id → submissions`, `reviewer_id → users`; `application_documents → submissions + media_assets`; `venues.owner_id → users`, `source_application_id? → owner_applications`. Duyệt qua service chung transaction; không để venue trỏ hồ sơ của chủ khác: FK ghép hoặc kiểm tra dưới khóa; unique `source_application_id` khi khác NULL chỉ ngăn hai cơ sở ban đầu cho cùng hồ sơ.
3. `courts → venues`, `venue_hours → venues`, `price_rules → courts`; bảng media/amenity nối đúng hai phía; unique vị trí ảnh nếu yêu cầu thứ tự không trùng. FK đơn thuần không đảm bảo ảnh do chủ được phép dùng.
4. `bookings.court_id → courts`, `customer_id?`, `created_by`, `cancelled_by? → users`. `booking_price_lines → bookings`; `booking_requests → actor users + bookings`. Với `court_occupancies`, FK đơn tới booking và court **không đủ** đảm bảo cùng sân/khoảng: đề xuất unique `(id,court_id)` ở booking và FK ghép `(booking_id,court_id)`; maintenance tương tự nếu được duyệt. Khoảng chiếm phải khớp/thuộc khoảng nguồn bằng service/trigger có kiểm thử, FK không so sánh khoảng.
5. `promotion_courts` phải cùng venue của promotion và court: thêm `venue_id` và FK ghép qua unique phù hợp, hoặc service kiểm tra với khóa; `promotion_redemptions` cũng kiểm tra venue của booking, người dùng, hiệu lực và hạn mức trong transaction. Không tự quyết một/multiple mã mỗi đơn.
6. `payment_events` hiện thiếu `provider` dù đề xuất unique theo provider: thêm `provider` được xác minh/chuẩn hóa và unique `(provider, provider_event_id)` khi ID có; hoặc dùng bảng provider liên kết. Cần xử lý sự kiện đến trước khi tìm thấy payment attempt (quarantine riêng sau khi chốt); không ép `payment_attempt_id` nullable mà không có quy trình đối soát.
7. `reviews.booking_id` và `author_id` không tự đảm bảo author là người có quyền đánh giá: kiểm tra service trong transaction; FK ghép chỉ khả thi khi quan hệ booking–author được xác nhận. `review_tag_links`, `review_media` ràng buộc cả hai đầu.
8. `conversation_members → conversations, users`. `messages` nên FK ghép `(conversation_id,sender_id) → conversation_members(conversation_id,user_id)` nếu mọi sender đều là member, gồm hỗ trợ; đề xuất cần BA duyệt. Không xóa cứng member khi đã có message. `last_read_at` không đảm bảo thứ tự khi cùng timestamp; cân nhắc `last_read_message_id` với FK ghép cùng hội thoại và khóa/monotonic update sau khi chốt.
9. `notifications.recipient_id → users`; liên kết đa hình `target_kind/target_id` **không phải FK**, kiểm tra loại/ID đi cùng, allowlist và quyền khi truy cập tài nguyên. `notification_deliveries → notifications + device_tokens`: FK riêng không đảm bảo token thuộc đúng người nhận; đề xuất `recipient_id` trên delivery với FK ghép tới notification `(id,recipient_id)` và token `(id,user_id)` cùng unique hỗ trợ, cộng kiểm tra token còn hiệu lực tại lúc gửi. Chính sách chuyển tài khoản/thiết bị phải được duyệt; chống race thu hồi không thể chỉ dựa vào FK.
10. Service module chỉ dùng API/service công khai của module khác; không tùy tiện ghi repository chéo. Đọc cross-module phải tuân quyền/transaction; transaction xét duyệt và booking cần cùng SQLAlchemy session. Không thiết lập FK vòng booking ↔ payment hay notification ↔ nguồn: payment trỏ booking; notification target tham chiếu mềm hoặc dùng quan hệ cụ thể khi được duyệt.

**ON DELETE tổng quát đề xuất:** `RESTRICT`/`NO ACTION` cho dữ liệu người dùng, lịch sử đặt, thanh toán, xét duyệt, tin nhắn và thông báo; không xóa dây chuyền lịch sử. Những bảng liên kết thuần có thể `CASCADE` nếu nhóm duyệt xóa cha và xác nhận không xóa audit. `SET NULL` chỉ dùng khi nullable và sau khi thống nhất retention; xóa tài khoản/thông tin cá nhân phải theo quy trình pháp lý riêng, không được suy ra từ các giá trị trên.

### Đề xuất chi tiết Media

| Bảng.cột | Kiểu | NULL / default | Constraint/FK |
|---|---|---|---|
| media_assets.id | uuid | NN, backend sinh | PK |
| media_assets.uploaded_by | uuid | NN | FK users(id) `ON DELETE RESTRICT`; index `(uploaded_by)` |
| media_assets.storage_key | varchar(255) | NN | UNIQUE, server sinh; không xuất ra client tùy tiện |
| media_assets.mime_type | varchar(100) | NN | Xác minh nội dung; danh mục/giới hạn riêng ảnh, video, giấy tờ cần duyệt |
| media_assets.size_bytes | bigint | NN | CHECK `size_bytes > 0`; giới hạn tối đa theo chính sách từng loại |
| media_assets.created_at | timestamptz | NN, default `now()` | |

### Phác thảo push — chưa thuộc bảng nền bắt buộc

Đề xuất `device_tokens`: `id uuid PK`, `user_id uuid NN FK users RESTRICT`, `provider varchar(32) NN`, `platform varchar(16) NN`, `token_ciphertext bytea NN`, `token_fingerprint bytea NN`, `created_at timestamptz NN DEFAULT now()`, `revoked_at timestamptz NULL`; unique fingerprint theo provider và quản lý chuyển tài khoản cần BA/security duyệt. Mã hóa có quản lý key/rotation; fingerprint là HMAC riêng, không tiết lộ token; phải định nghĩa xử lý đăng xuất và nhiều thiết bị.

Đề xuất `notification_deliveries`: `id uuid PK`, `notification_id`, `recipient_id`, `device_token_id` là uuid NN; `status varchar(32) NN`, `attempt_count integer NN DEFAULT 0 CHECK >= 0`, `next_attempt_at timestamptz NULL`, `provider_message_id varchar(255) NULL`, `last_error_code varchar(64) NULL`. Unique `(notification_id,device_token_id)`, FK ghép cùng người nhận như phần rà soát FK, `ON DELETE RESTRICT`; index `(status,next_attempt_at)` cần đối chiếu worker thực tế. Trạng thái, expiry, retry và dữ liệu log cần duyệt. Không đảm bảo exactly-once với push provider: có thể nhận lặp sau crash/mất phản hồi; xử lý theo khả năng provider và idempotency client.

## State machine đề xuất — chưa duyệt

`→` là chuyển trạng thái cần kiểm tra trong transaction; trạng thái/điều kiện bên dưới **chỉ ví dụ thiết kế**, không tạo enum/CHECK trước khi duyệt. Không coi state là quyền truy cập; quyền luôn kiểm tra riêng.

| Đối tượng | Luồng ứng viên / điều kiện cần chốt |
|---|---|
| OTP | `ISSUED → CONSUMED` khi xác minh thành công một lần; `ISSUED → EXPIRED/REVOKED` theo hạn/thu hồi; thử sai tăng đếm, khóa và reset chưa chốt. Có thể suy ra hết hạn từ timestamp thay vì lưu trạng thái. |
| Phiên | `ACTIVE → REVOKED` hoặc `ACTIVE → EXPIRED`; expiry tính từ thời gian, không CHECK theo `now()`; refresh/xoay token chưa chốt. |
| Hồ sơ chủ | `DRAFT? → PENDING → APPROVED` hoặc `PENDING → REJECTED → PENDING` qua lần nộp mới; có DRAFT/sửa khi pending hay không cần BA. Approve tạo venue + cấp role nguyên tử, không duyệt lại cùng submission. |
| Lần nộp/review | Submission bất biến sau gửi theo đề xuất; review là kết quả `APPROVED`/`REJECTED`, không tùy tiện chuyển quyết định; unique theo submission chỉ khi duyệt. |
| Booking | Ứng viên `PENDING_PAYMENT? / HELD? → CONFIRMED → COMPLETED?`, `→ CANCELLED`; `HELD? → EXPIRED?`. Không áp ngưỡng 4/24 giờ; trạng thái nào cho phép hủy, xử lý completed và thanh toán tới muộn chưa chốt. |
| Occupancy | `HELD? → CONFIRMED? → RELEASED` hoặc `HELD → EXPIRED`; chỉ state đang chiếm nằm trong exclusion constraint; transaction cập nhật đồng bộ với booking, expiry worker/retry cần kiểm thử. |
| Maintenance | Nếu được duyệt: `ACTIVE → RELEASED`; không phục hồi đơn, cạnh tranh với booking qua occupancy. |
| Promotion | `DRAFT → ACTIVE → PAUSED/ENDED`, `PAUSED → ACTIVE` nếu được duyệt; tự kết thúc theo thời gian hay trạng thái lưu, ưu đãi đã dùng và giới hạn chưa chốt. |
| Redemption | `RESERVED? → APPLIED → RELEASED?/REVERSED?`; thời điểm chiếm/trả số lượng, hoàn tiền/hủy chưa chốt; cập nhật hạn mức atomic. |
| Payment attempt | `CREATED/PENDING → SUCCEEDED/FAILED/EXPIRED`; xác nhận và chuyển sau expiry cần chính sách đối soát, không coi callback chưa kiểm chứng là thành công. |
| Refund | `REQUESTED → PROCESSING → SUCCEEDED/FAILED`; quyết định cho phép hoàn, retry và xác nhận thủ công/tự động chưa chốt. |
| Review | Hiện chưa có status trong bản nháp; nếu kiểm duyệt được duyệt mới xét `PENDING → PUBLISHED/REJECTED`, quy tắc sửa/ẩn cần BA. Không tự tạo workflow kiểm duyệt. |
| Thông báo trong app | `UNREAD → READ`, biểu diễn bằng `read_at` NULL/non-NULL; mark lặp giữ timestamp. Xóa/khôi phục và đọc khi mở cần chốt. |
| Device token | `ACTIVE → REVOKED/INVALID`; hiệu lực dựa trên `revoked_at` hoặc status, không lưu hai nguồn mâu thuẫn; đăng xuất và chuyển tài khoản cần chốt. |
| Delivery | `PENDING → PROCESSING → SENT/RETRY/FAILED`, `RETRY → PROCESSING`; `SENT` chỉ xác nhận provider chấp nhận, không đồng nghĩa thiết bị hiển thị/đã đọc. Claim worker atomic, lease timeout và retry cần thiết kế. |
| Chat | Conversation/message chưa có status được chốt; read cursor ở member không tương đương trạng thái toàn hội thoại; sửa/xóa/lưu trữ chờ BA. |

## ERD đầy đủ theo bảng ứng viên

Sơ đồ biểu diễn toàn bộ **43 bảng** và các FK dự kiến trong từ điển và phần rà soát FK, kể cả FK đa vai trò; ký hiệu `o|` là nullable, `||` là bắt buộc, `o{` là nhiều. Bảng/quan hệ conditional thể hiện khả năng, không tuyên bố chức năng đã duyệt. FK target đa hình của notification không được vẽ vì không được PostgreSQL bảo vệ; FK ghép/constraint thời gian được giải thích ở phần rà soát FK. `application_documents` được giả định hai FK bắt buộc để thảo luận.

```mermaid
erDiagram
 USERS ||--o{ USER_ROLES : has
 ROLES ||--o{ USER_ROLES : assigns
 USERS ||--o{ AUTH_SESSIONS : opens
 USERS o|--o{ OTP_CHALLENGES : receives
 USERS ||--o| USER_PREFERENCES : has
 USERS ||--o{ MEDIA_ASSETS : uploads
 MEDIA_ASSETS o|--o{ USERS : avatar
 USERS ||--o{ OWNER_APPLICATIONS : submits
 OWNER_APPLICATIONS ||--o{ APPLICATION_SUBMISSIONS : contains
 APPLICATION_SUBMISSIONS ||--o{ APPLICATION_REVIEWS : receives
 USERS ||--o{ APPLICATION_REVIEWS : reviews
 APPLICATION_SUBMISSIONS ||--o{ APPLICATION_DOCUMENTS : includes
 MEDIA_ASSETS ||--o{ APPLICATION_DOCUMENTS : document
 USERS ||--o{ VENUES : owns
 OWNER_APPLICATIONS o|--o| VENUES : initial_venue
 VENUES ||--o{ COURTS : contains
 VENUES ||--o{ VENUE_HOURS : opens
 COURTS ||--o{ PRICE_RULES : priced
 VENUES ||--o{ VENUE_AMENITIES : has
 AMENITIES ||--o{ VENUE_AMENITIES : describes
 COURTS ||--o{ COURT_AMENITIES : has
 AMENITIES ||--o{ COURT_AMENITIES : describes
 VENUES ||--o{ VENUE_MEDIA : has
 MEDIA_ASSETS ||--o{ VENUE_MEDIA : image
 COURTS ||--o{ COURT_MEDIA : has
 MEDIA_ASSETS ||--o{ COURT_MEDIA : image
 USERS ||--o{ FAVORITE_VENUES : saves
 VENUES ||--o{ FAVORITE_VENUES : favorited
 COURTS ||--o{ BOOKINGS : booked
 USERS o|--o{ BOOKINGS : customer
 USERS ||--o{ BOOKINGS : creates
 USERS o|--o{ BOOKINGS : cancels
 BOOKINGS ||--o{ BOOKING_PRICE_LINES : contains
 COURTS ||--o{ MAINTENANCE_BLOCKS : maintained
 USERS ||--o{ MAINTENANCE_BLOCKS : creates
 COURTS ||--o{ COURT_OCCUPANCIES : occupied
 BOOKINGS o|--o{ COURT_OCCUPANCIES : reserves
 MAINTENANCE_BLOCKS o|--o{ COURT_OCCUPANCIES : blocks
 USERS ||--o{ BOOKING_REQUESTS : requests
 BOOKINGS ||--o{ BOOKING_REQUESTS : result
 VENUES ||--o{ PROMOTIONS : offers
 PROMOTIONS ||--o{ PROMOTION_COURTS : applies
 COURTS ||--o{ PROMOTION_COURTS : participates
 PROMOTIONS ||--o{ PROMOTION_REDEMPTIONS : redeemed
 BOOKINGS ||--o{ PROMOTION_REDEMPTIONS : uses
 USERS ||--o{ PROMOTION_REDEMPTIONS : redeems
 USERS ||--o{ PAYMENT_ACCOUNTS : owns
 BOOKINGS ||--o{ PAYMENT_ATTEMPTS : pays
 PAYMENT_ATTEMPTS ||--o{ PAYMENT_EVENTS : receives
 PAYMENT_ATTEMPTS ||--o{ REFUNDS : refunded
 BOOKINGS ||--o{ REVIEWS : reviewed
 USERS ||--o{ REVIEWS : authors
 REVIEWS ||--o{ REVIEW_TAG_LINKS : has
 REVIEW_TAGS ||--o{ REVIEW_TAG_LINKS : classifies
 REVIEWS ||--o{ REVIEW_MEDIA : has
 MEDIA_ASSETS ||--o{ REVIEW_MEDIA : attachment
 VENUES o|--o{ CONVERSATIONS : context
 CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : includes
 USERS ||--o{ CONVERSATION_MEMBERS : joins
 CONVERSATIONS ||--o{ MESSAGES : contains
 USERS ||--o{ MESSAGES : sends
 USERS ||--o{ NOTIFICATIONS : receives
 USERS ||--o{ DEVICE_TOKENS : registers
 NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : delivers
 DEVICE_TOKENS ||--o{ NOTIFICATION_DELIVERIES : destination
```

Ràng buộc recipient ghép cho delivery là bổ sung ở phần rà soát FK, chưa có trong từ điển cũ.

## ERD theo module

Các hình sau là góc nhìn của ERD tổng thể, có lặp các bảng biên để dễ đọc; không phải bảng mới. Các quan hệ tác nhân khác nhau như `created_by`, `cancelled_by` và `reviewer_id` xem thêm ERD tổng thể.

### Identity và media

```mermaid
erDiagram
 USERS ||--o{ USER_ROLES : has
 ROLES ||--o{ USER_ROLES : grants
 USERS ||--o{ AUTH_SESSIONS : owns
 USERS o|--o{ OTP_CHALLENGES : target
 USERS ||--o| USER_PREFERENCES : has
 USERS ||--o{ MEDIA_ASSETS : uploads
 MEDIA_ASSETS o|--o{ USERS : avatar
```

### Hồ sơ chủ và xét duyệt

```mermaid
erDiagram
 USERS ||--o{ OWNER_APPLICATIONS : submits
 OWNER_APPLICATIONS ||--o{ APPLICATION_SUBMISSIONS : versions
 APPLICATION_SUBMISSIONS ||--o{ APPLICATION_REVIEWS : decision
 USERS ||--o{ APPLICATION_REVIEWS : reviewer
 APPLICATION_SUBMISSIONS ||--o{ APPLICATION_DOCUMENTS : documents
 MEDIA_ASSETS ||--o{ APPLICATION_DOCUMENTS : file
 OWNER_APPLICATIONS o|--o| VENUES : initial
 USERS ||--o{ VENUES : owns
```

### Cơ sở, sân và tài nguyên

```mermaid
erDiagram
 USERS ||--o{ VENUES : owns
 VENUES ||--o{ COURTS : contains
 VENUES ||--o{ VENUE_HOURS : opens
 COURTS ||--o{ PRICE_RULES : prices
 VENUES ||--o{ VENUE_AMENITIES : has
 AMENITIES ||--o{ VENUE_AMENITIES : describes
 COURTS ||--o{ COURT_AMENITIES : has
 AMENITIES ||--o{ COURT_AMENITIES : describes
 VENUES ||--o{ VENUE_MEDIA : has
 COURTS ||--o{ COURT_MEDIA : has
 MEDIA_ASSETS ||--o{ VENUE_MEDIA : file
 MEDIA_ASSETS ||--o{ COURT_MEDIA : file
 USERS ||--o{ FAVORITE_VENUES : saves
 VENUES ||--o{ FAVORITE_VENUES : saved
```

### Booking và chiếm dụng

```mermaid
erDiagram
 COURTS ||--o{ BOOKINGS : booked
 USERS o|--o{ BOOKINGS : customer
 USERS ||--o{ BOOKINGS : creates
 USERS o|--o{ BOOKINGS : cancels
 BOOKINGS ||--o{ BOOKING_PRICE_LINES : snapshot
 USERS ||--o{ BOOKING_REQUESTS : actor
 BOOKINGS ||--o{ BOOKING_REQUESTS : result
 COURTS ||--o{ MAINTENANCE_BLOCKS : maintained
 USERS ||--o{ MAINTENANCE_BLOCKS : creates
 COURTS ||--o{ COURT_OCCUPANCIES : occupied
 BOOKINGS o|--o{ COURT_OCCUPANCIES : booking
 MAINTENANCE_BLOCKS o|--o{ COURT_OCCUPANCIES : maintenance
```

### Ưu đãi và thanh toán

```mermaid
erDiagram
 VENUES ||--o{ PROMOTIONS : offers
 PROMOTIONS ||--o{ PROMOTION_COURTS : applies
 COURTS ||--o{ PROMOTION_COURTS : included
 PROMOTIONS ||--o{ PROMOTION_REDEMPTIONS : used
 BOOKINGS ||--o{ PROMOTION_REDEMPTIONS : applies
 USERS ||--o{ PROMOTION_REDEMPTIONS : redeems
 USERS ||--o{ PAYMENT_ACCOUNTS : owns
 BOOKINGS ||--o{ PAYMENT_ATTEMPTS : payment
 PAYMENT_ATTEMPTS ||--o{ PAYMENT_EVENTS : event
 PAYMENT_ATTEMPTS ||--o{ REFUNDS : refund
```

### Đánh giá và chat

```mermaid
erDiagram
 BOOKINGS ||--o{ REVIEWS : receives
 USERS ||--o{ REVIEWS : authors
 REVIEWS ||--o{ REVIEW_TAG_LINKS : has
 REVIEW_TAGS ||--o{ REVIEW_TAG_LINKS : tag
 REVIEWS ||--o{ REVIEW_MEDIA : has
 MEDIA_ASSETS ||--o{ REVIEW_MEDIA : attachment
 VENUES o|--o{ CONVERSATIONS : context
 CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : has
 USERS ||--o{ CONVERSATION_MEMBERS : joins
 CONVERSATIONS ||--o{ MESSAGES : has
 USERS ||--o{ MESSAGES : sends
```

### Notifications

```mermaid
erDiagram
 USERS ||--o{ NOTIFICATIONS : recipient
 USERS ||--o{ DEVICE_TOKENS : registers
 NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : sends
 DEVICE_TOKENS ||--o{ NOTIFICATION_DELIVERIES : destination
```

## Database standards — đề xuất cho team

1. **Tên:** bảng/cột `snake_case`, bảng số nhiều nhất quán; constraint/index đặt tên ổn định `pk_<table>`, `fk_<table>_<columns>_<target>`, `uq_<table>_<columns>`, `ck_<table>_<rule>`, `ix_<table>_<columns>`. Rút ngắn có chủ đích để không vượt giới hạn định danh PostgreSQL; không đặt trùng trong cùng schema.
2. **Khóa:** PK `uuid` do backend sinh theo một chiến lược thống nhất (UUIDv4 đề xuất); FK cùng kiểu, có index khi truy vấn/kiểm tra xóa cần thiết. PK ghép cho bảng liên kết khi phù hợp; unique bổ sung làm đích FK ghép nếu cần. Tránh tạo index trùng với PK/UNIQUE.
3. **Kiểu/thời gian:** `timestamptz` cho thời điểm, lưu UTC; lịch kinh doanh diễn giải `Asia/Ho_Chi_Minh`; chọn kiểu `date`/local time riêng nếu nghiệp vụ cần. Dùng khoảng `[start,end)` khi đã duyệt; không suy ra giờ tròn hay qua đêm từ schema cũ.
4. **Tiền:** `bigint` VND nguyên đồng, không float; API string theo quy ước hiện tại. Phần trăm/thuế/rounding cần chốt; snapshot đơn giá, phí, giảm và tổng tại thời điểm giao dịch. CHECK không âm và kiểm tra tràn theo công thức đã được duyệt.
5. **NULL/default:** mặc định `NOT NULL` khi có quy tắc rõ; NULL có nghĩa xác định, không dùng giá trị giả. Default chỉ khi đã chốt; `updated_at` ứng dụng cập nhật, không giả định PostgreSQL tự cập nhật. Trạng thái và thời hạn chờ BA không tự gắn default.
6. **Constraint và index:** FK, PK, UNIQUE, CHECK cho điều kiện ổn định cùng dòng; không dùng `now()` trong CHECK/partial index để xác định còn hạn. Index theo truy vấn thật: cột chọn lọc/điều kiện/sắp xếp, cân nhắc thứ tự composite và partial index; xác minh bằng `EXPLAIN (ANALYZE, BUFFERS)` với dữ liệu test đại diện, không index mọi cột tùy tiện. Concurrent index cho bảng lớn cần migration có transaction phù hợp.
7. **Xóa và bảo mật:** mặc định đề xuất `ON DELETE RESTRICT`/`NO ACTION` với lịch sử; `CASCADE`/`SET NULL` chỉ khi retention được duyệt. Không log OTP/token/giấy tờ; khóa mã hóa/secret ngoài DB và Git, quyền truy cập tối thiểu. Ẩn danh hiển thị không tương đương xóa danh tính nội bộ. Phân quyền server-side, backup/restore và retention chờ chính sách nhóm.
8. **Thiết kế dữ liệu:** ưu tiên 3NF; snapshot tên/giá/tổng giao dịch, review hồ sơ và trạng thái gửi là ngoại lệ có lý do lịch sử. Không lưu đồng thời hai bản dữ liệu có thể suy ra nếu không có cơ chế đồng bộ. Lưu tệp ngoài DB, metadata có kiểm soát quyền; đồng bộ DB/filesystem bằng cơ chế bù trừ.
9. **Giao dịch:** service chịu commit/rollback; cùng nghiệp vụ dùng cùng session, không gọi dịch vụ mạng khi giữ DB lock. Idempotency key được scope theo actor/event, fingerprint nội dung, unique và ghi cùng transaction; các module phối hợp lock order nhất quán để tránh deadlock.

## Integrity: PostgreSQL đảm bảo gì, service đảm bảo gì?

| Tình huống | PostgreSQL đề xuất | Service/integration phải xử lý |
|---|---|---|
| Hai khách đặt trùng / bảo trì | Exclusion constraint với range `[start,end)` và sân cho các occupancy đang chiếm; FK ghép bảo vệ cùng sân; `btree_gist` nếu cần và có quyền cài. | Khóa và kiểm tra đúng lịch/giá/quyền; conflict/rollback, test hai transaction thật. |
| Hết hạn giữ chỗ | Constraint theo state ổn định, không dùng `now()` trong predicate. | Worker/request chuyển trạng thái dưới lock; race expiry với payment/confirm; DB không tự hết hạn theo đồng hồ. |
| OTP dùng lặp | Khóa row hoặc `UPDATE ... WHERE consumed_at IS NULL ...` atomic. | Kiểm tra HMAC, hạn, giới hạn thử; commit số lần sai; không log mã, chống enumeration. |
| Thanh toán trùng/webhook replay | Unique theo provider/event và idempotency key có scope, khi provider có event ID ổn định. | Xác minh nguồn, số tiền, dedupe, thứ tự sự kiện và xử lý tới muộn; không tin client hoặc QR. |
| Hoàn quá tiền | CHECK dương từng dòng không đủ kiểm soát tổng nhiều dòng. | Khóa payment gốc, tính tổng và ghi refund trong cùng transaction; test song song; chính sách hoàn chưa duyệt. |
| Ưu đãi vượt hạn | Constraint phù hợp và index hỗ trợ, FK đúng venue. | Khóa/conditional update hạn mức, kiểm tra per-user/đơn, rollback và khôi phục theo chính sách. |
| Thông báo trùng | Unique partial `(recipient_id, source_event_key)` nếu key có và đã thống nhất scope. | Nguồn phát key ổn định; xử lý retry; outbox chỉ thêm khi thực sự cần, cùng commit với sự kiện nguồn. |
| Truy cập của người khác | FK bảo vệ quan hệ, không phân quyền request. | Lấy identity từ phiên, kiểm tra recipient/owner và quyền trên mọi API; isolation cache mobile. |
| Circular FK/race | Tạo `users` trước, `media_assets` sau rồi bổ sung FK avatar; constraint bảo vệ dữ liệu. | Sắp thứ tự tạo dữ liệu và phối hợp revision; review concurrent requests/lock order. |

## Dependency graph và thứ tự Alembic đề xuất

Mũi tên `A → B` nghĩa là A phải có trước khi B có FK hoặc được tích hợp; đây là **đồ thị revision có chủ sở hữu điều phối**, không phải tên/version migration đã được tạo. `0001_foundation` là revision rỗng; `0002_identity_foundation` đã tạo năm bảng Identity. Migration test phải chạy trên PostgreSQL test riêng; không thay đổi DB hiện tại trong bước review.

```mermaid
flowchart TD
 F[0001_foundation] --> I[0002_identity_foundation: users, roles, user_roles, sessions, OTP]
 I --> M[Media: media_assets]
 M --> AV[Thêm FK avatar vào users]
 I --> N[0003_notifications: notifications]
 I --> A[Owner applications, submissions, reviews]
 M --> AD[Application documents]
 A --> AD
 A --> V[Venues, courts, hours]
 I --> V
 V --> VM[Venue/court media]
 M --> VM
 V --> VA[Tiện ích, favorites, price rules nếu duyệt]
 V --> B[Bookings, price lines, idempotency]
 B --> O[Occupancy và maintenance nếu duyệt]
 B --> P[Payments nếu duyệt]
 V --> P
 B --> PR[Promotions và redemption nếu duyệt]
 V --> PR
 B --> R[Reviews nếu duyệt]
 M --> R
 V --> C[Conversations, members, messages nếu duyệt]
 I --> C
 N --> PUSH[Device tokens và delivery nếu duyệt push]
 I --> PUSH
```

Thứ tự ví dụ để phân chia PR sau khi duyệt:

| Giai đoạn | Revision/bảng dự kiến | Điều kiện và lưu ý |
|---|---|---|
| 0 | `0001_foundation` | Đã tồn tại; không sửa hay đánh số lại. |
| 1 | `0002_identity_foundation`: `users`, `roles`, `user_roles`, `auth_sessions`, `otp_challenges` | Đã có migration và model; `user_preferences` chưa triển khai. |
| 2 | `0003_notifications` | Đã có model và migration; chỉ phụ thuộc `users`. |
| 3 | `media_assets`, sau đó thêm `users.avatar_media_id` FK | Tránh circular dependency; dùng revision tách nếu cần. |
| 4 | Hồ sơ, submissions, reviews, documents; venues/courts/hours/media | Tách revision theo phụ thuộc; duyệt transaction và media privacy. |
| 5 | Booking, price lines, requests; occupancy; maintenance nếu duyệt | Nếu không có maintenance, không tạo FK đến bảng chưa tồn tại: tách FK/CHECK conditional và sửa bằng revision bổ sung nếu được duyệt sau. Kiểm thử exclusion/extension. |
| 6 | Price rules/amenities/favorites; promotions/payment/refunds | Phụ thuộc chính sách và provider. Tạo bảng cha trước bảng liên kết. |
| 7 | Reviews, chat; device tokens/deliveries | Theo điều kiện từng tính năng và phụ thuộc danh sách trên. |

Đồ thị đơn giản hóa thứ tự giữa các cụm: ví dụ `application_documents` cần **cả** media và submission; `reviews` cần booking/users/media; `promotions` cần venue/court/booking/users. Không tạo FK đến bảng chưa có hoặc chạy nhiều head mà không cố ý hợp nhất.

## Team workflow: thay đổi schema song song

1. Thống nhất owner bảng, PR phụ thuộc và hợp đồng trước khi code. Cập nhật model trong module sở hữu; tạo revision Alembic mới và tài liệu schema tương ứng cùng PR; bổ sung test PostgreSQL.
2. Mỗi người lấy `develop` mới khi worktree sạch, làm feature branch; không thay đổi/xóa revision đã chia sẻ hoặc áp dụng. Phối hợp migration chạm cùng bảng và thứ tự merge.
3. Revision Alembic có ID duy nhất; hai nhánh độc lập cùng head có thể tạo hai head. Nếu cả hai đã chia sẻ, tạo **merge revision** sau khi reviewer xác nhận cả hai nhánh độc lập và logic/DDL tương thích. Nếu B cần bảng A, B phụ thuộc revision A thật; merge revision không tự tạo dependency logic. Không sửa nội dung hay `down_revision` của revision đã áp dụng để ép graph thẳng.
4. Review SQL sinh ra, `alembic heads/history`, FK, indexes, dữ liệu hiện có, lock, backfill, compatibility và bảo mật; không tin autogenerate. Không tạo seed có secret. PR ghi rõ revision cha, phụ thuộc, các bước nâng cấp và rollback.
5. Test upgrade từ `0001_foundation` và từ database test đại diện đã có dữ liệu; một database test rỗng riêng xác nhận bootstrap. Downgrade/upgrade chỉ trên DB test dùng một lần và sau khi đánh giá mất dữ liệu; tuyệt đối không reset database local có dữ liệu để giải quyết lệch phiên bản.
6. Sau khi PR merge, thành viên kiểm tra trạng thái Git và cập nhật branch theo quy trình nhóm, chạy `uv sync --locked` và `uv run alembic upgrade head` với đúng cấu hình PostgreSQL trong `.env` gốc; đọc migration/backup trước thay đổi rủi ro. Không chạy `create_all`, `stamp`, drop hoặc reset để che lỗi; báo người phụ trách nếu có nhiều head/lệch lịch sử.
7. Trước bàn giao: `alembic heads` chỉ một head sau merge theo quyết định nhóm, integration test PostgreSQL thật và review. Migration destructive trên dữ liệu đang dùng cần chiến lược expand/backfill/contract, backup và kế hoạch phục hồi riêng.

## Ma trận kiểm chứng cần có

| Nhóm | Kiểm tra tối thiểu |
|---|---|
| Identity | OTP hết hạn/đã dùng/nhập sai, giới hạn thử; phiên thu hồi; không lộ secret. |
| Phân quyền | Chủ A không truy cập dữ liệu B; notification/chat/media/documents chỉ người có quyền; Admin không là operational superuser. |
| Lịch | Hai request trùng khoảng; khoảng kề nhau; giữ chỗ hết hạn đồng thời xác nhận; đặt và bảo trì nếu được duyệt; rollback khi một bước lỗi. |
| Giá/ưu đãi | Snapshot giá; giá đổi; giới hạn lượt hai request đồng thời; hủy/hoàn lượt theo chính sách được chốt. |
| Thanh toán | Webhook replay, thanh toán đến muộn, sai số tiền, xác minh nguồn, retry và hoàn tiền theo chính sách đã duyệt. |
| Hồ sơ | Duyệt song song; rollback cấp quyền/tạo cơ sở; giữ từng lần nộp và bảo vệ giấy tờ. |
| Notifications | Người khác không xem/sửa; đánh dấu lặp; số chưa đọc; sự kiện lặp; hủy lịch nhắc; push lỗi/token hết hạn theo thiết kế thực tế. |
| Toàn vẹn | FK/CHECK/UNIQUE, migration trên PostgreSQL thật, backup/restore và không lộ bí mật/log. |

## Quyết định đã có và điểm còn mở

**Đã ghi nhận:** đăng nhập Gmail bằng OTP gửi email (không tự coi là Google OAuth); khách có thể hủy bất cứ lúc nào, không đặt ngưỡng 4/24 giờ; một chủ có thể quản lý nhiều cơ sở; duyệt hồ sơ cấp quyền và tạo cơ sở ban đầu nguyên tử.

**Chưa chốt — ảnh hưởng schema:**

1. Chỉ cho Gmail hay mọi email; OTP hết hạn, giới hạn gửi/thử, khôi phục tài khoản và vòng đời phiên.
2. Độ dài khung 30 hay 60 phút; chọn giờ tự do hay theo nấc; đặt qua đêm; khoảng ngày cho phép. Pen.dev có mốc 30 phút và ví dụ “2 khung · 1g30” không khớp, không đủ làm quyết định.
3. Thời điểm giữ chỗ và hết hạn; QR 10 phút là hạn mã hay hạn giữ chỗ; xử lý thanh toán tới muộn, đối soát và khả năng giữ chỗ từ chat.
4. QR tự động qua đơn vị nào hay chủ xác nhận thủ công; đơn vị nhận tiền, phí, giao dịch, hoàn tiền và điều kiện hủy đơn đã hoàn thành.
5. Loại/điều kiện ưu đãi, mã áp dụng, thời điểm giữ/hoàn lượt ưu đãi và sự đồng thời.
6. Giới hạn đánh giá/media, sửa/xóa; thông báo/push, lịch nhắc, dữ liệu riêng tư, chính sách chat và xóa dữ liệu.
7. Đặt trực tiếp, bảo trì, nhiều sân trong một đơn, cơ chế hỗ trợ/ví/điểm thưởng có còn trong phạm vi chính thức không.

Chỉ thay các lựa chọn dự thảo bằng quyết định chính thức sau review. Nếu luồng hoặc hợp đồng thay đổi, cập nhật PRD, API và kiến trúc cùng lúc.

---

## Nội dung đầy đủ được khôi phục

Nội dung chi tiết dưới đây được khôi phục nguyên văn từ bản trước khi bị rút gọn để giữ lại thông tin và bối cảnh. Đây là **tài liệu lịch sử/tham khảo**, không phải hợp đồng nghiệp vụ, schema, API, tiến độ hay cấu hình hiện hành. Phần cập nhật ở đầu file và các quyết định mới được xác nhận được ưu tiên khi có mâu thuẫn; đặc biệt không áp dụng xác thực mật khẩu, hạn hủy 24 giờ hoặc DATABASE_URL cũ. Cần rà soát và thống nhất trước khi tái sử dụng từng nội dung.

# DATABASE — Thiết kế PostgreSQL cho ứng dụng đặt sân cầu lông

**Thay đổi schema đang chờ thiết kế:** Xác thực Gmail + OTP thay cho mật khẩu theo quyết định mới. Cần thiết kế lưu trữ/xác minh OTP, phiên và trạng thái hủy phù hợp sau khi chốt vòng đời và bảo mật; schema cũ chưa thể dùng làm migration cuối.

**Lưu ý chuyển đổi nghiệp vụ:** Schema bên dưới là thiết kế cũ, chưa bao phủ đầy đủ phạm vi pen.dev trong [DESIGN.md](DESIGN.md). Cần thiết kế lại và xác nhận các quy tắc chưa rõ trước khi tạo migration cho nghiệp vụ mới.

- **Phiên bản:** 1.0
- **Ngày cập nhật:** 02/11/2026
- **Trạng thái:** Thiết kế đã được người dùng phê duyệt và yêu cầu lưu tài liệu.
- **Tài liệu liên quan:** [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md), [TECH_STACK.md](TECH_STACK.md).
- **Phạm vi:** MVP M01–M15; Khách hàng, Chủ sân và Admin; một chủ quản lý nhiều cơ sở.
- **Quyết định bổ sung đã chốt:** Khung thuê 60 phút bắt đầu tại giờ tròn; giờ mở/đóng cửa cũng theo giờ tròn.

Đây là tài liệu thiết kế để làm cơ sở cho migration và API sau này. Việc lưu tài liệu không tạo database thực tế, không viết migration SQL hoặc ORM model Python, không thay đổi PRD và ARCHITECTURE.

## Trạng thái schema mới

Schema bên dưới là **thiết kế lịch sử**, chưa được phê duyệt cho phạm vi [DESIGN.md](DESIGN.md). Cần thiết kế lưu trữ OTP, thanh toán, tin nhắn, đánh giá, ưu đãi và thông báo, cùng vòng đời và quyền truy cập. Không coi schema mật khẩu cũ hay số lượng bảng cũ là thiết kế cuối; không tạo migration cho các chức năng chưa chốt quy tắc.

---

# Phụ lục lịch sử — schema theo phạm vi cũ

## 1. Nguyên tắc và danh sách entity

Thiết kế gồm **14 bảng**. Số bảng bao gồm tài khoản, quyền, phiên và lịch sử; không tương ứng với 14 tính năng độc lập.

| STT | Bảng | Trách nhiệm |
|---|---|---|
| 1 | users | Tài khoản và thông tin người dùng |
| 2 | roles | Danh mục ba quyền cố định |
| 3 | user_roles | Liên kết tài khoản với quyền |
| 4 | auth_sessions | Phiên đăng nhập và hash refresh token |
| 5 | owner_applications | Hồ sơ đăng ký chủ sân hiện tại |
| 6 | owner_application_reviews | Lịch sử từng lần xét duyệt và nội dung hồ sơ lúc duyệt |
| 7 | media_assets | Metadata ảnh lưu ngoài database |
| 8 | venues | Cơ sở và người sở hữu |
| 9 | courts | Sân vật lý trong cơ sở |
| 10 | bookings | Đơn đặt sân và dữ liệu giao dịch đã chốt |
| 11 | booking_slots | Chi tiết các khung giờ thuộc đơn |
| 12 | maintenance_blocks | Lịch bảo trì và thông tin gỡ khóa |
| 13 | maintenance_slots | Chi tiết các khung giờ bảo trì |
| 14 | slot_occupancies | Khung đang bị chiếm, dùng chung cho đơn và bảo trì |

Nguyên tắc chính:

- Một chủ sở hữu nhiều cơ sở; mỗi cơ sở có nhiều sân.
- Một đơn chỉ thuộc một sân, một ngày và các khung liên tiếp.
- Khách đặt trực tiếp không bắt buộc có tài khoản.
- Chi tiết lịch sử tách khỏi các khung đang bị chiếm; hủy/gỡ khóa không làm mất dữ liệu cũ.
- Đặt sân và bảo trì dùng chung cơ chế chống xung đột ở database.
- Dùng một database/schema chung theo ARCHITECTURE; quyền truy cập được backend kiểm tra theo tài khoản và quan hệ sở hữu.
- Không có bảng thanh toán, đánh giá, mã giảm giá hoặc tính năng ngoài MVP.

## 2. Quy ước dữ liệu

| Nội dung | Quy ước |
|---|---|
| Tên bảng/cột | snake_case |
| ID độc lập | uuid, backend sinh trước khi ghi |
| Khóa bảng liên kết/chi tiết | Khóa chính ghép khi phù hợp |
| Tiền | bigint, VND nguyên đồng, không dùng số thực |
| Ngày chơi | date, diễn giải theo Asia/Ho_Chi_Minh |
| Giờ bắt đầu | smallint, giá trị 0–23 |
| Giờ kết thúc | smallint, giá trị 1–24 |
| Thời điểm sự kiện | timestamptz |
| Trạng thái | varchar kèm CHECK; không dùng PostgreSQL enum |
| Giá trị bắt buộc | NOT NULL, trừ trường có cột NULL là Có |

Ví dụ: start_hour = 18 và end_hour = 20 tương ứng hai khung 18–19 và 19–20. Giá trị kết thúc 24 là cuối ngày được chọn; không cho phép đơn kéo dài sang các khung của ngày tiếp theo. Khi chuyển thành thời điểm để tính hạn hủy hoặc hoàn thành, backend kết hợp ngày, số giờ và timezone; không ép giá trị 24 vào datetime.time của Python.

Các bảng users, owner_applications, venues, courts, bookings có thêm hai trường bắt buộc:

- created_at timestamptz: mặc định thời điểm tạo.
- updated_at timestamptz: backend cập nhật khi dữ liệu thay đổi.

Không giả định PostgreSQL tự cập nhật updated_at. Các bảng còn lại có thời điểm riêng được liệt kê trong từ điển dữ liệu.

timestamptz biểu diễn một thời điểm thực tế; ngày/giờ chơi được lưu riêng để thể hiện lịch kinh doanh địa phương. Cấu hình ứng dụng xử lý timestamp nhất quán với quy ước UTC cho sự kiện và Asia/Ho_Chi_Minh cho lịch.

## 3. Từ điển dữ liệu, primary key và foreign key

### 3.1. users — Tài khoản

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| email | varchar(254) | Không | UNIQUE; trim và lowercase trước khi lưu |
| password_hash | varchar(255) | Không | Mật khẩu đã băm BCrypt |
| full_name | varchar(100) | Không | Không rỗng |
| phone | varchar(20) | Không | Không rỗng |
| created_at | timestamptz | Không | Thời điểm tạo |
| updated_at | timestamptz | Không | Thời điểm cập nhật |

Email có CHECK bảo đảm dữ liệu đã được chuẩn hóa và không rỗng, kết hợp UNIQUE để không có hai email chỉ khác chữ hoa/thường. Validation định dạng email thuộc backend.

Số điện thoại không bắt buộc duy nhất và không được dùng để tự liên kết đơn trực tiếp với tài khoản. Không tạo bảng owners chứa lại tên/email/điện thoại: chủ sân là tài khoản có quyền OWNER.

### 3.2. roles — Vai trò

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| code | varchar(16) | Không | PK; CUSTOMER, OWNER hoặc ADMIN |
| name | varchar(50) | Không | Tên hiển thị |

Danh mục ba quyền được tạo bằng migration. Không có giao diện quản lý quyền động trong MVP.

### 3.3. user_roles — Quyền của tài khoản

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| user_id | uuid | Không | PK ghép; FK → users(id) |
| role_code | varchar(16) | Không | PK ghép; FK → roles(code) |
| granted_at | timestamptz | Không | Thời điểm cấp quyền |

PK: **(user_id, role_code)**.

Đây là quan hệ N–N giữa tài khoản và vai trò. Sau khi được duyệt, người dùng giữ CUSTOMER và được thêm OWNER. Client không tự quyết định quyền khi đăng ký hoặc gửi hồ sơ.

### 3.4. auth_sessions — Phiên đăng nhập

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK; định danh phiên trong JWT |
| user_id | uuid | Không | FK → users(id) |
| refresh_token_hash | bytea | Không | UNIQUE; SHA-256 dài 32 byte |
| created_at | timestamptz | Không | Thời điểm đăng nhập |
| expires_at | timestamptz | Không | Hạn phiên |
| revoked_at | timestamptz | Có | Thời điểm thu hồi |

Ràng buộc:

- expires_at > created_at và không vượt quá 168 giờ kể từ created_at.
- revoked_at, nếu có, không trước created_at.
- Kiểm tra độ dài hash là 32 byte.
- Chỉ lưu hash refresh token; không lưu refresh token nguyên bản hoặc JWT access token.
- Phiên hợp lệ khi chưa thu hồi và chưa hết hạn; backend kiểm tra theo thời điểm request. Không dùng CHECK dựa trên thời gian hiện tại để coi phiên luôn còn hạn.

### 3.5. owner_applications — Hồ sơ đăng ký chủ sân

Mỗi tài khoản có tối đa một hồ sơ; hồ sơ bị từ chối được sửa và gửi lại.

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| applicant_id | uuid | Không | UNIQUE; FK → users(id) |
| contact_name | varchar(100) | Không | Người liên hệ |
| contact_phone | varchar(20) | Không | Điện thoại liên hệ |
| venue_name | varchar(150) | Không | Cơ sở ban đầu |
| venue_address | text | Không | Địa chỉ cơ sở |
| venue_description | text | Không | Mô tả đăng ký |
| status | varchar(16) | Không | PENDING, APPROVED hoặc REJECTED |
| submission_no | integer | Không | Lần gửi, bắt đầu từ 1 |
| submitted_at | timestamptz | Không | Thời điểm gửi gần nhất |
| created_at | timestamptz | Không | Thời điểm tạo |
| updated_at | timestamptz | Không | Thời điểm cập nhật |

UNIQUE(applicant_id) mạnh hơn yêu cầu một hồ sơ đang chờ: tài khoản sử dụng lại cùng hồ sơ xuyên suốt đăng ký. submission_no phải lớn hơn 0 và tăng khi gửi lại. Các trường nội dung bắt buộc không được toàn khoảng trắng.

Email hiện tại lấy từ users, không nhập lại thành một nguồn dữ liệu độc lập. Snapshot ở lịch sử xét duyệt giữ email của lần đó khi cần tra cứu.

### 3.6. owner_application_reviews — Lịch sử xét duyệt

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| application_id | uuid | Không | FK → owner_applications(id) |
| submission_no | integer | Không | Lần gửi được xét duyệt |
| reviewer_id | uuid | Không | FK → users(id); backend kiểm tra Admin |
| decision | varchar(16) | Không | APPROVED hoặc REJECTED |
| rejection_reason | text | Có | Bắt buộc khi từ chối |
| submission_snapshot | jsonb | Không | Nội dung hồ sơ tại lần xét duyệt |
| reviewed_at | timestamptz | Không | Thời điểm xét duyệt |

Ràng buộc:

- UNIQUE(application_id, submission_no).
- submission_no > 0.
- REJECTED bắt buộc lý do không rỗng; APPROVED không có lý do từ chối.
- submission_snapshot phải là JSON object. Backend lấy nội dung từ hồ sơ, không nhận snapshot tùy ý do client cung cấp.
- Backend bảo đảm số lần gửi và nội dung snapshot đúng với hồ sơ đang xét duyệt.

Snapshot gồm tên, điện thoại, email liên hệ và tên, địa chỉ, mô tả cơ sở của lần gửi đó. Khi người dùng sửa hồ sơ sau từ chối, nội dung cũ vẫn xem được cùng kết quả xét duyệt. JSONB chỉ dùng cho lịch sử; dữ liệu nghiệp vụ hiện tại vẫn nằm trong các cột rõ ràng.

### 3.7. media_assets — Metadata ảnh

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| uploaded_by | uuid | Không | FK → users(id) |
| storage_key | varchar(255) | Không | UNIQUE; tên/khóa file do server sinh |
| mime_type | varchar(32) | Không | image/jpeg, image/png hoặc image/webp |
| size_bytes | bigint | Không | Lớn hơn 0, tối đa 5 MB |
| created_at | timestamptz | Không | Thời điểm lưu |

Giới hạn dung lượng được hiểu thống nhất là 5 × 1024 × 1024 byte. Backend kiểm tra nội dung file thật, không chỉ tin mime_type từ client.

File nằm ngoài database. URL được tạo từ storage_key và cấu hình backend, không lưu URL chứa IP local cố định. Storage key không được nhận như đường dẫn filesystem tùy ý từ client.

### 3.8. venues — Cơ sở cầu lông

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| owner_id | uuid | Không | FK → users(id) |
| source_application_id | uuid | Có | UNIQUE; FK → owner_applications(id) |
| name | varchar(150) | Không | Tên cơ sở |
| address | text | Không | Địa chỉ |
| contact_phone | varchar(20) | Không | Số liên hệ |
| description | text | Có | Mô tả |
| amenities | text | Có | Mô tả tiện ích |
| photo_id | uuid | Có | FK → media_assets(id) |
| opening_hour | smallint | Có | Giờ mở cửa |
| closing_hour | smallint | Có | Giờ đóng cửa |
| created_at | timestamptz | Không | Thời điểm tạo |
| updated_at | timestamptz | Không | Thời điểm cập nhật |

Ràng buộc giờ:

- opening_hour và closing_hour cùng NULL hoặc cùng có giá trị.
- Khi có giá trị: 0 ≤ opening_hour < closing_hour ≤ 24.

Cơ sở ban đầu được tạo từ hồ sơ duyệt có thể chưa có giờ hoạt động. Khi đó chưa đủ điều kiện hiển thị cho khách.

source_application_id có giá trị với cơ sở ban đầu; NULL với cơ sở chủ tự tạo thêm. UNIQUE bảo vệ việc một hồ sơ không tạo hai cơ sở ban đầu. Nhiều cơ sở bổ sung được phép có source_application_id NULL.

Không lưu thêm is_published trùng với trạng thái tính được. Điều kiện hiển thị dựa vào thông tin hợp lệ, giờ hoạt động và ít nhất một sân đang nhận đặt có giá hợp lệ. Backend kiểm tra chủ sở hữu có OWNER và hồ sơ nguồn được duyệt, thuộc đúng người đăng ký.

### 3.9. courts — Sân vật lý

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| venue_id | uuid | Không | FK → venues(id) |
| name | varchar(100) | Không | Tên sân trong cơ sở |
| description | text | Có | Mô tả |
| amenities | text | Có | Tiện ích riêng |
| photo_id | uuid | Có | FK → media_assets(id) |
| hourly_price_vnd | bigint | Không | Giá một giờ, lớn hơn 0 |
| is_active | boolean | Không | Đang nhận đặt, mặc định true |
| created_at | timestamptz | Không | Thời điểm tạo |
| updated_at | timestamptz | Không | Thời điểm cập nhật |

Tên sân không được rỗng và duy nhất theo venue_id + lower(trim(name)), thực thi bằng unique index theo biểu thức. Hai cơ sở được cùng có Sân số 1.

Tiện ích là mô tả văn bản trong MVP. Chưa có lọc theo danh mục tiện ích nên không tạo các bảng danh mục/liên kết riêng.

### 3.10. bookings — Đơn đặt sân

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| booking_code | varchar(32) | Không | UNIQUE; mã hiển thị |
| court_id | uuid | Không | FK → courts(id) |
| booking_date | date | Không | Ngày chơi |
| start_hour | smallint | Không | Giờ bắt đầu |
| end_hour | smallint | Không | Giờ kết thúc |
| customer_user_id | uuid | Có | FK → users(id); NULL với DIRECT |
| customer_name | varchar(100) | Không | Tên khách tại lúc đặt |
| customer_phone | varchar(20) | Không | Điện thoại tại lúc đặt |
| source | varchar(16) | Không | APP hoặc DIRECT |
| created_by | uuid | Không | FK → users(id); người thực hiện |
| unit_price_vnd | bigint | Không | Giá một giờ đã chốt, lớn hơn 0 |
| total_amount_vnd | bigint | Không | Generated stored: (end_hour − start_hour) × unit_price_vnd |
| status | varchar(16) | Không | CONFIRMED, CANCELLED hoặc COMPLETED |
| idempotency_key | uuid | Không | Định danh ý định tạo đơn |
| request_hash | bytea | Không | SHA-256 của nội dung đặt, dài 32 byte |
| cancelled_by | uuid | Có | FK → users(id) |
| cancelled_at | timestamptz | Có | Thời điểm hủy |
| cancellation_reason | text | Có | Lý do hủy |
| completed_at | timestamptz | Có | Thời điểm xác nhận hoàn thành |
| created_at | timestamptz | Không | Thời điểm tạo |
| updated_at | timestamptz | Không | Thời điểm cập nhật |

Ràng buộc:

- 0 ≤ start_hour < end_hour ≤ 24.
- UNIQUE(created_by, idempotency_key).
- APP: customer_user_id bắt buộc, created_by = customer_user_id.
- DIRECT: customer_user_id phải NULL; backend kiểm tra người tạo sở hữu cơ sở.
- CANCELLED: bắt buộc cancelled_by và cancelled_at; không có completed_at.
- COMPLETED: bắt buộc completed_at; không có thông tin hủy.
- CONFIRMED: chưa có thông tin hủy/hoàn thành.
- Khi người hủy không phải khách sở hữu đơn, bắt buộc lý do không rỗng. Với DIRECT không có tài khoản khách nên chủ hủy luôn phải ghi lý do.
- Giá và tổng tiền nằm trong phạm vi bigint; backend kiểm tra phép tính trước khi ghi.
- customer_name, customer_phone và booking_code không được rỗng.

Tên, điện thoại và giá là snapshot giao dịch. Đổi thông tin tài khoản hoặc giá sân không sửa dữ liệu đã chốt. total_amount_vnd do database tính từ các cột cùng dòng, không nhận từ client. Không lưu thêm venue_id, owner_id hoặc số giờ vì đã suy ra được.

Bổ sung UNIQUE(id, court_id, booking_date) làm đích FK ghép của slot_occupancies. Đây là khóa hỗ trợ toàn vẹn tham chiếu, không thay thế PK id.

### 3.11. booking_slots — Chi tiết các khung của đơn

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| booking_id | uuid | Không | PK ghép; FK → bookings(id) |
| slot_hour | smallint | Không | PK ghép; 0–23 |

PK: **(booking_id, slot_hour)**.

Đơn 18–20 có hai dòng giờ 18 và 19. Không lặp ngày hoặc sân, lấy từ bookings. Giữ các dòng khi hủy/hoàn thành. Backend bảo đảm tập khung đúng bằng khoảng từ start_hour đến trước end_hour, không thiếu hoặc đứt đoạn.

### 3.12. maintenance_blocks — Lịch bảo trì

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| id | uuid | Không | PK |
| court_id | uuid | Không | FK → courts(id) |
| maintenance_date | date | Không | Ngày bảo trì |
| start_hour | smallint | Không | Bắt đầu |
| end_hour | smallint | Không | Kết thúc |
| reason | text | Không | Lý do không rỗng |
| created_by | uuid | Không | FK → users(id) |
| created_at | timestamptz | Không | Thời điểm tạo |
| released_by | uuid | Có | FK → users(id) |
| released_at | timestamptz | Có | Thời điểm gỡ khóa |

Ràng buộc:

- 0 ≤ start_hour < end_hour ≤ 24.
- released_by và released_at cùng NULL hoặc cùng có giá trị.
- released_at, nếu có, không trước created_at.
- UNIQUE(id, court_id, maintenance_date) làm đích FK ghép của slot_occupancies.

Không lưu thêm boolean is_active; trạng thái đã gỡ xác định bằng released_at. Backend kiểm tra người tạo/gỡ sở hữu cơ sở tương ứng.

### 3.13. maintenance_slots — Chi tiết khung bảo trì

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| maintenance_id | uuid | Không | PK ghép; FK → maintenance_blocks(id) |
| slot_hour | smallint | Không | PK ghép; 0–23 |

PK: **(maintenance_id, slot_hour)**.

Giữ chi tiết sau khi gỡ bảo trì. Backend bảo đảm các khung khớp toàn bộ khoảng giờ của maintenance_blocks.

### 3.14. slot_occupancies — Khung đang bị chiếm

Đây là bảng chống xung đột dùng chung cho đặt sân và bảo trì.

| Thuộc tính | Kiểu | NULL | Ý nghĩa/ràng buộc |
|---|---|---|---|
| court_id | uuid | Không | PK ghép; FK → courts(id) |
| slot_date | date | Không | PK ghép |
| slot_hour | smallint | Không | PK ghép; 0–23 |
| booking_id | uuid | Có | Nguồn chiếm khung là đơn |
| maintenance_id | uuid | Có | Nguồn chiếm khung là bảo trì |

PK: **(court_id, slot_date, slot_hour)**.

CHECK bắt buộc đúng một trong booking_id và maintenance_id có giá trị; không cả hai và không cả hai NULL.

Các FK ghép:

| FK từ slot_occupancies | Đích tham chiếu | Bảo đảm |
|---|---|---|
| (booking_id, slot_hour) | booking_slots(booking_id, slot_hour) | Khung có trong chi tiết đơn |
| (booking_id, court_id, slot_date) | bookings(id, court_id, booking_date) | Đơn thuộc đúng sân và ngày |
| (maintenance_id, slot_hour) | maintenance_slots(maintenance_id, slot_hour) | Khung có trong chi tiết bảo trì |
| (maintenance_id, court_id, slot_date) | maintenance_blocks(id, court_id, maintenance_date) | Bảo trì thuộc đúng sân và ngày |

Hai UNIQUE hỗ trợ ở bookings và maintenance_blocks là đích tham chiếu cho FK ghép. Dùng cơ chế FK mặc định MATCH SIMPLE: nhánh có ID nguồn NULL được bỏ qua; CHECK đúng một nguồn bảo đảm luôn có một nhánh phải hợp lệ.

Nếu đơn và bảo trì chỉ dùng hai unique constraint ở hai bảng riêng, chúng vẫn có thể chiếm cùng giờ. PK chung của slot_occupancies ngăn tình huống đó. Sân/ngày ở occupancy không do client tự quyết định; backend lấy từ nguồn và FK ghép bảo vệ lại.

## 4. Quan hệ 1–1, 1–N và N–N

| Quan hệ | Loại |
|---|---|
| users ↔ roles qua user_roles | N–N |
| users → auth_sessions | 1–N |
| users → owner_applications | 1–0..1 |
| owner_applications → owner_application_reviews | 1–N |
| users → owner_application_reviews với vai trò người duyệt | 1–N |
| owner_applications → cơ sở ban đầu | 1–0..1 |
| users → venues theo owner_id | 1–N |
| venues → courts | 1–N |
| users → bookings với vai trò khách/người tạo/người hủy | 1–N, từng FK có tính bắt buộc riêng |
| courts → bookings | 1–N |
| bookings → booking_slots | 1–N |
| courts → maintenance_blocks | 1–N |
| maintenance_blocks → maintenance_slots | 1–N |
| Một khung chi tiết → occupancy hiện tại | 1–0..1 |
| media_assets → tham chiếu ảnh cơ sở/sân | 1–N; mỗi cơ sở/sân có tối đa một ảnh đại diện |

Một–không hoặc một là quan hệ tùy chọn, ví dụ người dùng chưa gửi hồ sơ hoặc khung lịch sử đã được giải phóng. UNIQUE và FK bảo vệ tối đa một; các yêu cầu tối thiểu như đơn phải có ít nhất một khung được backend tạo trong cùng transaction.

## 5. ERD bằng Mermaid

Sơ đồ thể hiện các khóa và quan hệ chính. Từ điển dữ liệu ở mục 3 là danh sách thuộc tính đầy đủ. Các constraint/FK ghép được mô tả riêng, không chỉ dựa vào đường nối trên ERD.

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar phone
    }
    ROLES {
        varchar code PK
        varchar name
    }
    USER_ROLES {
        uuid user_id PK, FK
        varchar role_code PK, FK
        timestamptz granted_at
    }
    AUTH_SESSIONS {
        uuid id PK
        uuid user_id FK
        bytea refresh_token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
    }
    OWNER_APPLICATIONS {
        uuid id PK
        uuid applicant_id FK, UK
        varchar status
        integer submission_no
        varchar venue_name
        text venue_address
    }
    OWNER_APPLICATION_REVIEWS {
        uuid id PK
        uuid application_id FK
        uuid reviewer_id FK
        integer submission_no
        varchar decision
        jsonb submission_snapshot
    }
    MEDIA_ASSETS {
        uuid id PK
        uuid uploaded_by FK
        varchar storage_key UK
        varchar mime_type
        bigint size_bytes
    }
    VENUES {
        uuid id PK
        uuid owner_id FK
        uuid source_application_id FK, UK
        uuid photo_id FK
        varchar name
        text address
        smallint opening_hour
        smallint closing_hour
    }
    COURTS {
        uuid id PK
        uuid venue_id FK
        uuid photo_id FK
        varchar name
        bigint hourly_price_vnd
        boolean is_active
    }
    BOOKINGS {
        uuid id PK
        varchar booking_code UK
        uuid court_id FK
        uuid customer_user_id FK
        uuid created_by FK
        uuid cancelled_by FK
        date booking_date
        smallint start_hour
        smallint end_hour
        varchar source
        varchar status
        bigint unit_price_vnd
        bigint total_amount_vnd
        uuid idempotency_key
    }
    BOOKING_SLOTS {
        uuid booking_id PK, FK
        smallint slot_hour PK
    }
    MAINTENANCE_BLOCKS {
        uuid id PK
        uuid court_id FK
        uuid created_by FK
        uuid released_by FK
        date maintenance_date
        smallint start_hour
        smallint end_hour
        timestamptz released_at
    }
    MAINTENANCE_SLOTS {
        uuid maintenance_id PK, FK
        smallint slot_hour PK
    }
    SLOT_OCCUPANCIES {
        uuid court_id PK, FK
        date slot_date PK
        smallint slot_hour PK
        uuid booking_id FK
        uuid maintenance_id FK
    }

    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    USERS ||--o{ AUTH_SESSIONS : opens
    USERS ||--o| OWNER_APPLICATIONS : submits
    OWNER_APPLICATIONS ||--o{ OWNER_APPLICATION_REVIEWS : reviewed
    USERS ||--o{ OWNER_APPLICATION_REVIEWS : reviews
    OWNER_APPLICATIONS o|--o| VENUES : creates_initial
    USERS ||--o{ VENUES : owns
    USERS ||--o{ MEDIA_ASSETS : uploads
    MEDIA_ASSETS o|--o{ VENUES : venue_photo
    MEDIA_ASSETS o|--o{ COURTS : court_photo
    VENUES ||--o{ COURTS : contains
    COURTS ||--o{ BOOKINGS : receives
    USERS o|--o{ BOOKINGS : customer
    USERS ||--o{ BOOKINGS : creates
    USERS o|--o{ BOOKINGS : cancels
    BOOKINGS ||--|{ BOOKING_SLOTS : contains
    COURTS ||--o{ MAINTENANCE_BLOCKS : maintained
    USERS ||--o{ MAINTENANCE_BLOCKS : creates
    USERS o|--o{ MAINTENANCE_BLOCKS : releases
    MAINTENANCE_BLOCKS ||--|{ MAINTENANCE_SLOTS : contains
    COURTS ||--o{ SLOT_OCCUPANCIES : occupied
    BOOKING_SLOTS o|--o| SLOT_OCCUPANCIES : booking_claim
    MAINTENANCE_SLOTS o|--o| SLOT_OCCUPANCIES : maintenance_claim
```

Hai nguồn occupancy loại trừ nhau bằng CHECK; Mermaid không thể diễn đạt đầy đủ điều kiện này. Quan hệ 1–N giữa đơn/lịch bảo trì với chi tiết là yêu cầu nghiệp vụ khi commit, không phải điều FK đơn thuần tự bảo đảm.

## 6. Constraints và giới hạn trách nhiệm

### 6.1. Database bảo vệ

- PK, FK, UNIQUE theo từ điển dữ liệu.
- Email chuẩn hóa và duy nhất; các trường bắt buộc không toàn khoảng trắng.
- Giờ hợp lệ, giá dương, hash đúng độ dài và trạng thái trong danh sách cho phép.
- Metadata hủy/hoàn thành/gỡ bảo trì nhất quán với trạng thái.
- Một hồ sơ cho mỗi người; một kết quả duyệt cho mỗi lần gửi.
- Một cơ sở ban đầu cho mỗi hồ sơ.
- Một đơn cho mỗi idempotency key của người thực hiện.
- Đúng một nguồn chiếm khung và tối đa một occupancy cho sân/ngày/giờ.
- Occupancy tham chiếu đúng sân/ngày và khung chi tiết của nguồn.

### 6.2. Backend kiểm tra trong transaction

Các quy tắc phụ thuộc bảng khác, nhiều dòng hoặc thời điểm thực hiện được xử lý ở service:

- Người quản lý có OWNER và sở hữu cơ sở; người xét duyệt có ADMIN.
- Giờ đặt ở tương lai, trong bảy ngày cho phép và trong giờ hoạt động hiện tại.
- Các khung chi tiết liên tiếp, khớp toàn bộ khoảng của đơn/bảo trì.
- Đơn CONFIRMED có đủ occupancy; đơn đã hủy không còn occupancy.
- Không chuyển trạng thái kết thúc về CONFIRMED.
- Khách hủy đúng hạn 24 giờ; chủ hủy trước giờ bắt đầu; hoàn thành sau giờ kết thúc.
- Không sửa giá và thời gian đơn đã xác nhận; đổi giờ hoạt động không vô hiệu hóa lịch đã có.
- Không sửa hồ sơ đang chờ/đã duyệt; gửi lại tăng submission_no, giữ lịch sử cũ.
- Xét duyệt cập nhật hồ sơ, lịch sử, quyền và cơ sở đồng thời.
- source_application_id thuộc hồ sơ được duyệt của đúng chủ.
- Ảnh được tham chiếu thuộc quyền sử dụng của người quản lý.

Không dùng CHECK để truy vấn bảng khác hoặc bảo vệ quy tắc thời gian biến động. Những quy tắc trên được kiểm chứng bằng integration test, không tuyên bố chỉ cần constraint là đủ. Chưa thêm trigger để thay thế service nghiệp vụ.

### 6.3. Null trong CHECK

Khi viết migration, các điều kiện nullable phải xử lý rõ IS NULL/IS NOT NULL hoặc IS DISTINCT FROM khi thích hợp. Không dựa vào so sánh có thể trả UNKNOWN để bảo vệ điều kiện bắt buộc. NOT NULL kết hợp CHECK cho các cột cần giá trị.

## 7. Indexes đề xuất

PK và UNIQUE đã có index hỗ trợ, không tạo lại cùng chức năng. PostgreSQL không tự tạo index cho mọi cột FK.

| Bảng | Index bổ sung | Mục đích |
|---|---|---|
| user_roles | (role_code, user_id) | Tra cứu chủ sân theo quyền |
| auth_sessions | (user_id) | Tra cứu phiên của tài khoản |
| owner_applications | (submitted_at, id) WHERE status = PENDING | Danh sách hồ sơ chờ duyệt |
| venues | (owner_id, created_at, id) | Danh sách cơ sở của chủ |
| courts | (venue_id, is_active) | Sân trong cơ sở và sân nhận đặt |
| bookings | (customer_user_id, booking_date DESC, start_hour DESC, id) WHERE customer_user_id IS NOT NULL | Lịch cá nhân |
| bookings | (court_id, booking_date, start_hour, id) | Lịch quản lý theo sân/ngày |
| maintenance_blocks | (court_id, maintenance_date, start_hour) | Tra cứu bảo trì |

Unique index courts theo venue_id + lower(trim(name)) phục vụ kiểm tra tên sân. UNIQUE trên email, booking_code, refresh_token_hash, applicant_id, lần xét duyệt, nguồn cơ sở và idempotency đã hỗ trợ tra cứu tương ứng.

PK slot_occupancies có thứ tự court_id, slot_date, slot_hour phục vụ lịch một sân trong một ngày. Không cần thêm index riêng trùng chức năng. PK của booking_slots và maintenance_slots hỗ trợ lấy chi tiết theo nguồn.

Partial index chỉ dùng điều kiện ổn định như trạng thái, không dùng điều kiện thay đổi theo hiện tại kiểu còn hạn lúc này. Không tạo GIN cho snapshot JSONB vì MVP không truy vấn nội dung lịch sử theo trường JSON. Chỉ mở rộng index sau khi xem truy vấn thực tế và kế hoạch thực thi.

## 8. Kiểm tra chuẩn hóa

Mục tiêu là 3NF cho dữ liệu nghiệp vụ hiện tại, với một số bản lưu có chủ đích:

- Quyền tách khỏi users qua user_roles, không lưu chuỗi CUSTOMER,OWNER trong một cột.
- Không lặp thông tin chủ trong từng sân hoặc đơn; suy ra qua venues.
- bookings không lưu venue_id hoặc owner_id vì có court_id.
- Danh sách giờ là các dòng chi tiết, không là chuỗi hoặc JSON.
- Không lưu số giờ riêng, vì tính được từ start_hour/end_hour.
- Không tạo sẵn mọi khung trống cho mọi ngày; sinh lịch từ giờ hoạt động rồi trừ occupancy.

| Ngoại lệ có chủ đích | Lý do |
|---|---|
| Tên/điện thoại khách và đơn giá trong đơn | Snapshot giao dịch, độc lập thông tin hiện tại |
| submission_snapshot JSONB | Giữ nội dung của từng lần xét duyệt khi hồ sơ hiện tại bị sửa |
| total_amount_vnd generated stored | Dữ liệu dẫn xuất do database tự tính nhất quán |
| Sân/ngày trong slot_occupancies | Cần khóa chống trùng chung cho hai nguồn; FK ghép bảo vệ nhất quán |

Các snapshot không được đồng bộ ngược khi thông tin hiện tại thay đổi. Tiện ích dạng text là mô tả hiển thị, không phải danh mục có thể truy vấn từng phần. Nếu sau này bổ sung lọc theo tiện ích, cần xem xét danh mục và bảng liên kết N–N riêng.

## 9. Transaction và cập nhật khả dụng

### 9.1. Đặt sân

1. Bắt đầu transaction và khóa hàng cơ sở liên quan theo ARCHITECTURE.
2. Kiểm tra quyền, ngày/giờ, giá, idempotency và khả dụng.
3. Tạo bookings, toàn bộ booking_slots và slot_occupancies.
4. Commit; lỗi một khung phải rollback toàn bộ.

Idempotency key duy nhất theo created_by. request_hash được backend tính từ nội dung nghiệp vụ đã chuẩn hóa; không gồm access token hoặc dữ liệu thay đổi chỉ vì retry. Cùng key/cùng nội dung trả cùng mã đơn; khác nội dung trả xung đột. Ý định mới hoặc xác nhận báo giá mới dùng key mới.

### 9.2. Hủy đơn

1. Khóa cơ sở, kiểm tra người yêu cầu và chính sách hủy.
2. Đổi status, ghi người/thời điểm/lý do hủy phù hợp.
3. Xóa occupancy của đơn; giữ bookings và booking_slots.
4. Commit đồng thời.

### 9.3. Hoàn thành

Sau giờ kết thúc, cập nhật COMPLETED và completed_at, giải phóng occupancy còn lại; giữ lịch sử. Đơn CONFIRMED đã qua giờ chưa được chủ xác nhận không tự chuyển trạng thái. Occupancy cũ không ảnh hưởng khả dụng của ngày khác.

### 9.4. Bảo trì

Tạo maintenance_blocks, maintenance_slots và occupancy trong cùng transaction sau khi khóa cơ sở và kiểm tra xung đột. Gỡ bảo trì ghi released_by/released_at, xóa occupancy, giữ chi tiết. Gỡ khóa không khôi phục đơn đã hủy.

### 9.5. Xét duyệt chủ sân

Khóa hồ sơ, kiểm tra trạng thái/lần gửi, ghi review và snapshot, cập nhật trạng thái hồ sơ, cấp OWNER và tạo cơ sở nguồn trong cùng transaction. Lỗi một bước phải rollback toàn bộ. Khóa hồ sơ kết hợp UNIQUE của review và source_application_id bảo vệ duyệt lặp.

Khóa cơ sở giữ các thao tác ghi trong cùng cơ sở nhất quán; PK occupancy là lớp chống trùng cuối cùng. Các cơ sở khác nhau vẫn xử lý độc lập. Không giữ transaction khi chờ tương tác người dùng hoặc upload mạng.

## 10. Chính sách xóa và lưu lịch sử

- FK mặc định NO ACTION; không cascade xóa tài khoản, cơ sở, sân, đơn hoặc lịch sử.
- Ngừng nhận đặt bằng courts.is_active, không xóa sân đã có đơn.
- Hủy/gỡ khóa là đổi trạng thái và giải phóng occupancy, không xóa lịch sử.
- Không có chức năng xóa tài khoản/cơ sở trong MVP.
- Không xóa media_assets còn được tham chiếu.
- Không dùng deleted_at chung cho mọi bảng khi chưa có nghiệp vụ cần thiết.
- Dữ liệu test/demo phải tách môi trường vận hành; thao tác dựng lại dữ liệu chỉ dành cho môi trường tương ứng.

## 11. Kịch bản kiểm chứng khi triển khai

1. Một chủ có hai cơ sở, cả hai có Sân số 1 mà không vi phạm UNIQUE.
2. Hai yêu cầu cùng sân/ngày/giờ chỉ một thành công.
3. Đặt và bảo trì đồng thời chỉ một nghiệp vụ chiếm được khung.
4. Một khung xung đột khiến cả đơn nhiều giờ rollback, không còn dữ liệu tạo một phần.
5. Hủy/gỡ bảo trì giải phóng chỗ, lịch sử vẫn còn.
6. Occupancy sai sân/ngày hoặc không có khung chi tiết bị FK từ chối.
7. Occupancy có cả hai nguồn hoặc không có nguồn bị CHECK từ chối.
8. Đơn DIRECT có tên/điện thoại nhưng không cần tài khoản khách và không tự liên kết bằng số điện thoại.
9. Cùng idempotency key không tạo thêm đơn; nội dung khác bị từ chối.
10. Đổi giá sân không đổi giá và tổng tiền đơn cũ.
11. Hồ sơ bị từ chối rồi sửa/gửi lại vẫn giữ nội dung và kết quả cũ.
12. Duyệt lặp hoặc lỗi giữa chừng không tạo hai cơ sở hoặc cấp quyền một phần.
13. Refresh token chỉ lưu hash; phiên bị thu hồi hoặc quá bảy ngày không hợp lệ.
14. Chủ A không truy cập dữ liệu quản lý của chủ B qua API.
15. Kiểm tra biên giờ, gồm 23–24, ngày cuối được đặt và mốc hủy đúng 24 giờ.

Các kịch bản này là yêu cầu kiểm chứng cho giai đoạn triển khai, chưa phải kết quả test database thực tế. Kiểm tra constraint/transaction/concurrency phải chạy trên PostgreSQL riêng cho test.

## 12. Phạm vi đã chốt và tài liệu tham khảo

Thiết kế chốt 14 bảng, thuộc tính, khóa, quan hệ, quy tắc giờ tròn, cơ chế occupancy dùng chung, lịch sử, indexes và ranh giới giữa constraint với service validation. Không thêm bảng cho tính năng ngoài MVP.

Migration sẽ do Alembic quản lý theo TECH_STACK. ORM model Python và đặc tả API được xây dựng từ thiết kế này ở các bước tiếp theo; không được tự bỏ các FK ghép hoặc ràng buộc nghiệp vụ khi mapping ORM.

Tham khảo chính thức:

- [PostgreSQL: constraints, foreign key và giới hạn CHECK](https://www.postgresql.org/docs/current/ddl-constraints.html).
- [PostgreSQL: partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html).
- [PostgreSQL: kiểu ngày giờ](https://www.postgresql.org/docs/current/datatype-datetime.html).
- [PostgreSQL: row locking](https://www.postgresql.org/docs/current/explicit-locking.html).
- [PostgreSQL: generated columns](https://www.postgresql.org/docs/current/ddl-generated-columns.html).

Các trang current có thể thay đổi; đối chiếu phiên bản PostgreSQL được khóa khi triển khai.
