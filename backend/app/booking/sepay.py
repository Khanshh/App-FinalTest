import hmac
import re
from datetime import UTC, datetime, timedelta

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.booking.checkout import VIETNAM_TIME, expire_hold
from app.booking.models import Booking, BookingSlot, PaymentAttempt, PaymentEvent
from app.booking.schemas import SepayTransfer
from app.core.problems import ApiProblem
from app.notifications.service import create_notification
from app.venue.models import Court, Venue

REFERENCE = re.compile(r"(?<![A-Z0-9])[A-Z]{2,5}[0-9A-F]{16}(?![A-Z0-9])", re.ASCII)


def parse_transfer(
    raw: bytes, timestamp: str, signature: str, secret: str, now: datetime
) -> tuple[SepayTransfer, datetime]:
    if not secret.strip():
        raise ApiProblem(503, "PAYMENT_UNAVAILABLE", "Webhook SePay chưa được cấu hình.")
    if not re.fullmatch(r"[0-9]{1,12}", timestamp) or not re.fullmatch(
        r"sha256=[a-f0-9]{64}", signature
    ):
        raise ApiProblem(401, "WEBHOOK_INVALID_SIGNATURE", "Chữ ký webhook không hợp lệ.")
    expected = (
        "sha256=" + hmac.digest(secret.encode(), timestamp.encode() + b"." + raw, "sha256").hex()
    )
    if abs(now.timestamp() - int(timestamp)) > 300 or not hmac.compare_digest(expected, signature):
        raise ApiProblem(401, "WEBHOOK_INVALID_SIGNATURE", "Chữ ký webhook không hợp lệ.")
    try:
        transfer = SepayTransfer.model_validate_json(raw)
        occurred = datetime.fromisoformat(transfer.transactionDate).replace(tzinfo=VIETNAM_TIME)
        return transfer, occurred.astimezone(UTC)
    except (ValueError, ValidationError):
        raise ApiProblem(
            422, "WEBHOOK_INVALID_PAYLOAD", "Dữ liệu giao dịch không hợp lệ."
        ) from None


def reconcile(
    db: Session, transfer: SepayTransfer, occurred: datetime, *, reference_prefix: str
) -> None:
    if transfer.transferType != "in":
        return
    # Include other prefixes when checking for ambiguous payment references.
    references = set(REFERENCE.findall(transfer.content.upper()))
    if transfer.code and REFERENCE.fullmatch(transfer.code.upper()):
        references.add(transfer.code.upper())
    if len(references) != 1:
        return
    reference = references.pop()
    if reference[:-16] != reference_prefix:
        return
    court_id = db.scalar(
        select(BookingSlot.court_id)
        .join(PaymentAttempt, PaymentAttempt.booking_id == BookingSlot.booking_id)
        .where(PaymentAttempt.reference == reference)
    )
    row = None
    if court_id is not None:
        # Use the same court lock as checkout so expiry and confirmation are serialized.
        db.execute(select(Court.id).where(Court.id == court_id).with_for_update())
        row = db.execute(
            select(PaymentAttempt, Booking, BookingSlot)
            .join(Booking, Booking.id == PaymentAttempt.booking_id)
            .join(BookingSlot, BookingSlot.booking_id == Booking.id)
            .where(PaymentAttempt.reference == reference)
        ).one()
    now = datetime.now(UTC)
    result = "UNMATCHED"
    if row is not None:
        attempt, booking, slot = row
        if attempt.recipient_owner_id is not None:
            # The platform webhook cannot attest to a transfer to an owner's account.
            return
        if transfer.accountNumber != attempt.account_number:
            result = "ACCOUNT_MISMATCH"
        elif transfer.transferAmount != attempt.amount_vnd:
            result = "AMOUNT_MISMATCH"
        elif booking.status == "CONFIRMED":
            result = "ALREADY_PAID"
        elif (
            attempt.status != "PENDING"
            or slot.released_at is not None
            or booking.status != "HELD"
            or now >= min(booking.hold_expires_at, attempt.expires_at)
            or not booking.created_at.replace(microsecond=0) <= occurred < attempt.expires_at
            or occurred > now + timedelta(seconds=60)
        ):
            result = "OUTSIDE_HOLD"
        else:
            result = "CONFIRMED"

    event_id = db.scalar(
        insert(PaymentEvent)
        .values(
            sepay_id=transfer.id,
            payment_attempt_id=row[0].id if row is not None else None,
            payment_reference=reference,
            bank_reference=transfer.referenceCode or "",
            amount_vnd=transfer.transferAmount,
            transferred_at=occurred,
            received_at=now,
            result=result,
        )
        .on_conflict_do_nothing(index_elements=[PaymentEvent.sepay_id])
        .returning(PaymentEvent.sepay_id)
    )
    if event_id is not None and row is not None:
        if result == "CONFIRMED":
            attempt.status = "PAID"
            attempt.paid_at = occurred
            booking.status = "CONFIRMED"
            booking.confirmed_at = now
            owner_id = db.scalar(
                select(Venue.owner_id).join(Court).where(Court.id == booking.court_id)
            )
            create_notification(
                db,
                booking.customer_id,
                notification_type="payment",
                title="Đã xác nhận thanh toán",
                body=f"Bạn đã đặt sân thành công cho đơn {booking.booking_code}.",
                target_kind="checkout",
                target_id=booking.id,
                source_event_key=f"checkout-paid:{booking.id}",
            )
            create_notification(
                db,
                owner_id,
                notification_type="payment",
                title="Có lượt đặt sân mới",
                body=f"Đơn {booking.booking_code} đã thanh toán qua SHUTTLE.",
                target_kind="owner_booking",
                target_id=booking.id,
                source_event_key=f"owner-booking-paid:{booking.id}",
            )
        elif booking.status == "HELD" and now >= booking.hold_expires_at:
            expire_hold(booking, slot, attempt, now)
    db.commit()
