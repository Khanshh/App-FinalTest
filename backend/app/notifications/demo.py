"""Queue one test notification on the local development database."""

import argparse

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_engine
from app.identity.models import User
from app.notifications.models import PushDelivery
from app.notifications.push import configured
from app.notifications.service import create_notification


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email", help="Email đăng nhập của bạn trên máy thử")
    args = parser.parse_args()
    settings = get_settings()
    local_hosts = ("localhost", "127.0.0.1", "::1")
    if settings.app_env != "local" or settings.postgres_host not in local_hosts:
        raise SystemExit("Lệnh thử chỉ chạy với APP_ENV=local và PostgreSQL trên máy này.")
    if not configured():
        raise SystemExit("Kiểm tra FCM_CREDENTIALS_FILE trước khi gửi thử.")
    with Session(get_engine()) as db, db.begin():
        user_id = db.scalar(select(User.id).where(User.email == args.email.strip().lower()))
        if not user_id:
            raise SystemExit("Không tìm thấy tài khoản local.")
        item = create_notification(
            db,
            user_id,
            notification_type="system",
            title="Sân Cầu · Thông báo thử",
            body="Máy đã nhận được thông báo. Chạm để mở hộp thư.",
        )
        count = db.scalar(
            select(func.count())
            .select_from(PushDelivery)
            .where(PushDelivery.notification_id == item.id)
        )
        if not count:
            raise SystemExit("Chưa có máy đăng ký. Mở app, đăng nhập và bật thông báo trước.")
    print(f"Đã xếp hàng cho {count} thiết bị. Giữ backend chạy để gửi qua Firebase.")


if __name__ == "__main__":
    main()
