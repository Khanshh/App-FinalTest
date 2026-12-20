"""Read-only cutover check. Run before enabling centralized checkout."""

from datetime import datetime

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.booking.models import Booking, PaymentAttempt
from app.core.config import get_settings
from app.core.database import get_engine
from app.identity.sessions import utc_now


def active_owner_holds(db: Session, now: datetime) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(PaymentAttempt)
            .join(Booking)
            .where(
                PaymentAttempt.recipient_owner_id.is_not(None),
                PaymentAttempt.status == "PENDING",
                Booking.status == "HELD",
                Booking.hold_expires_at > now,
            )
        )
        or 0
    )


def main() -> None:
    settings = get_settings()
    with Session(get_engine()) as db:
        db.execute(text("SET TRANSACTION READ ONLY"))
        versions = db.scalars(text("SELECT version_num FROM alembic_version")).all()
        print("Alembic:", ", ".join(versions))
        if versions != ["0016_notification_push"]:
            raise SystemExit("Kiểm tra phiên bản schema trước khi chuyển thanh toán.")
        active = active_owner_holds(db, utc_now())
        if active:
            raise SystemExit(
                f"Còn {active} đơn giữ chỗ chuyển cho chủ sân. Hoàn tất đối soát trước."
            )
    if not all(
        (
            settings.payment_mb_account_number,
            settings.payment_mb_recipient_name.strip(),
            settings.sepay_webhook_secret.get_secret_value().strip(),
        )
    ):
        raise SystemExit("Thiếu cấu hình thanh toán MB hoặc webhook SePay.")
    print("Không còn đơn thủ công đang giữ chỗ. Đã có cấu hình MB và secret SePay.")


if __name__ == "__main__":
    main()
