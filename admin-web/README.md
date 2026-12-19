# SHUTTLE Admin Web

Ứng dụng React, TypeScript và Vite cho giao diện quản trị SHUTTLE. Admin xét duyệt hồ sơ, tra cứu người dùng, chủ sân và xem **Doanh thu** tại `/admin/revenue`. Tổng tiền thu hộ và số đơn phản ánh bộ lọc cơ sở và ngày nhận tiền theo giờ Việt Nam. Các thẻ hôm nay và tháng này chỉ áp dụng bộ lọc cơ sở. Báo cáo không tính hoa hồng, lợi nhuận hay chi trả cho chủ sân.

## Yêu cầu

- Windows và PowerShell.
- Node.js `>=22.13.0 <23`, cùng major version đã dùng bởi Mobile.
- Backend Shuttle khởi động được tại `http://localhost:8080`.

## Cài đặt và chạy

Mở PowerShell tại thư mục `admin-web`:

```powershell
npm ci
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
npm.cmd run dev
```

Mở URL Vite trong terminal, thường là `http://localhost:5173`. Request `/api` được Vite chuyển tiếp tới FastAPI. Trình duyệt gọi API cùng origin qua `/api`.

## Cấu hình môi trường

Proxy mặc định là `http://localhost:8080`. Nếu backend chạy ở cổng khác, tạo `.env.local` trong `admin-web`:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Đặt `API_PROXY_TARGET=http://localhost:<port>` rồi khởi động lại Vite. Biến này chỉ dùng phía Vite dev server. `.env.local` được Git bỏ qua.

Để dùng chung backend Cloudflare với mobile, đặt `API_PROXY_TARGET=https://<tên-miền-tunnel>` trong `.env.local`, bỏ đuôi `/api/v1` vì client tự thêm. Khởi động lại Vite sau khi đổi tên miền.

## Tạo tài khoản Admin dev

Đăng nhập cần một tài khoản có mật khẩu và role `ADMIN`. Role đã có trong migration Identity. Không cần thay schema hoặc tạo endpoint cấp quyền.

Khởi tạo database development theo quy trình backend của nhóm, tạo tài khoản qua luồng ứng dụng, rồi chạy SQL dưới đây trên database development:

```sql
BEGIN;

WITH target_user AS (
    SELECT id FROM users WHERE email = lower(btrim(:'admin_email'))
),
granted AS (
    INSERT INTO user_roles (user_id, role_code)
    SELECT id, 'ADMIN' FROM target_user
    ON CONFLICT (user_id, role_code) DO NOTHING
    RETURNING user_id
)
SELECT
    u.id AS user_id,
    u.email,
    array_agg(ur.role_code ORDER BY ur.role_code) AS roles,
    EXISTS (SELECT 1 FROM granted) AS admin_role_added
FROM target_user AS u
JOIN user_roles AS ur ON ur.user_id = u.id
GROUP BY u.id, u.email;

COMMIT;
```

Thay `:'admin_email'` bằng Gmail đã đăng ký, hoặc dùng `psql -v admin_email=...`. Kiểm tra hàng kết quả xác nhận người dùng và role. Không dùng đoạn SQL này trên production.

## Cấu trúc mã nguồn

- `src/app`: router và route được bảo vệ.
- `src/components/layout`: AdminLayout, sidebar, header và menu.
- `src/features/auth`: API xác thực, session trong memory, trang đăng nhập và test.
- `src/features/dashboard`: tổng quan hiển thị dữ liệu tài khoản.
- `src/lib`: Axios client, kiểu Problem Details và QueryClient.
- `src/providers`: provider dùng chung.
- `src/theme`: màu SHUTTLE và CSS chung.

## Thêm feature, route và menu

1. Tạo thư mục `src/features/<feature>` và đặt component cùng kiểu dữ liệu riêng tại đó.
2. Đăng ký route con bên trong `/admin` ở `src/app/router.tsx`. Route này nằm trong `ProtectedRoute` và `AdminLayout`.
3. Chỉ thêm menu khi route đã hoạt động. Trong `src/components/layout/menu.ts`, khai báo `path`, `label` và `end: true` nếu cần khớp chính xác.
4. Dùng Ant Design và token trong `src/theme/theme.ts`.
5. Bổ sung test cho feature, rồi chạy `npm.cmd test` và `npm.cmd run build`.

## Gọi API

```ts
import { http } from '../../lib/http';

const { data } = await http.get<MyResponse>('/admin/example');
```

Client tự thêm prefix `/api/v1`, chuẩn hóa lỗi thành `ApiError` và giữ `ProblemDetails`. Client không retry tự động. API private gửi `Authorization: Bearer <token>` lấy qua `useSession().getAccessToken()`. TanStack Query quản lý hồ sơ Admin qua `adminMeOptions()`.

## Bảo vệ API Admin

Ở router FastAPI mới, khai báo `dependencies=[Depends(require_admin)]` cấp router. Dependency gọi `current_user()` và đọc role hiện tại bằng `get_user_roles()`. Nó raise `AdminAccessError`; handler tại `app/main.py` trả Problem Details và chặn endpoint. Kiểm tra `ADMIN` không tự cấp quyền `OWNER`.

## Giới hạn hiện tại

- Access token và refresh token chỉ ở memory. Tải lại trang cần đăng nhập lại.
- Dashboard chỉ hiển thị dữ liệu từ `/api/v1/admin/me`.
- Chưa có nghiệp vụ quản trị, quên mật khẩu, lưu phiên lâu dài hoặc deployment production.
- Backend integration test cần một PostgreSQL test database riêng theo `backend/tests/conftest.py`. Không dùng database người dùng làm DB test.
