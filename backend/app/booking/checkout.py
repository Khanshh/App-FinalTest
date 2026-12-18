from datetime import UTC, datetime, timedelta, timezone
from hashlib import sha256
from urllib.parse import urlencode
from uuid import UUID, uuid4

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.booking.models import Booking, BookingSlot, PaymentAttempt
from app.booking.schemas import (
    BookingCheckout,
    BookingQuote,
    CourtSummary,
    HoldRequest,
    PaymentInfo,
    QuoteRequest,
    VenueSummary,
)
from app.core.config import Settings
from app.core.problems import ApiProblem
from app.identity.models import User
from app.venue.models import Court, Venue

VIETNAM_TIME = timezone(timedelta(hours=7))
HOLD_DURATION = timedelta(minutes=10)


def _quote(
    court: Court,
    venue: Venue,
    starts: datetime,
    ends: datetime,
    hourly_price_vnd: int,
    total_vnd: int,
) -> BookingQuote:
    return BookingQuote(
        courtId=court.id,
        court=CourtSummary(id=court.id, name=court.name, description=court.description),
        venue=VenueSummary(id=venue.id, name=venue.name, address=venue.address),
        startsAt=starts.astimezone(UTC),
        endsAt=ends.astimezone(UTC),
        durationMinutes=(ends - starts) // timedelta(minutes=1),
        hourlyPriceVnd=str(hourly_price_vnd),
        totalVnd=str(total_vnd),
    )


def _get_court(db: Session, court_id: UUID, *, lock: bool = False) -> tuple[Court, Venue]:
    query = (
        select(Court, Venue)
        .join(Venue, Venue.id == Court.venue_id)
        .where(
            Court.id == court_id,
            Court.is_active.is_(True),
            Venue.opening_hour.is_not(None),
            Venue.closing_hour.is_not(None),
            Venue.address.is_not(None),
            Venue.contact_phone.is_not(None),
        )
    )
    row = db.execute(query.with_for_update(of=[Court, Venue]) if lock else query).one_or_none()
    if row is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy sân đang nhận đặt.")
    return row[0], row[1]


def _calculate_quote(body: QuoteRequest, court: Court, venue: Venue, now: datetime) -> BookingQuote:
    start = body.startsAt.astimezone(VIETNAM_TIME)
    end = body.endsAt.astimezone(VIETNAM_TIME)
    assert venue.opening_hour is not None and venue.closing_hour is not None
    midnight = start.replace(hour=0, minute=0, second=0, microsecond=0)
    opening = midnight + timedelta(hours=venue.opening_hour)
    closing = midnight + timedelta(hours=venue.closing_hour)
    if (
        not now < start < end
        or start < opening
        or end > closing
        or any(value.second or value.microsecond for value in (start, end))
    ):
        raise ApiProblem(
            422, "BOOKING_TIME_INVALID", "Chọn giờ bắt đầu và kết thúc trong giờ mở cửa."
        )

    minutes = (end - start) // timedelta(minutes=1)
    total = (court.hourly_price_vnd * minutes + 30) // 60
    if not 0 < total <= 2**63 - 1:
        raise ApiProblem(
            422, "BOOKING_PRICE_INVALID", "Không thể thanh toán số tiền của khung giờ này."
        )
    return _quote(court, venue, start, end, court.hourly_price_vnd, total)


def occupying_period(court_id: UUID, start: datetime, end: datetime, now: datetime):
    return (
        Booking.court_id == court_id,
        Booking.start_at < end,
        Booking.end_at > start,
        or_(
            Booking.status.in_(("CONFIRMED", "PENDING_PAYMENT")),
            (Booking.status == "HELD") & (Booking.hold_expires_at > now),
        ),
    )


def occupied_bookings(court_id: UUID, start: datetime, end: datetime, now: datetime):
    return select(Booking.start_at, Booking.end_at).where(
        *occupying_period(court_id, start, end, now)
    )


def _check_availability(db: Session, body: QuoteRequest, now: datetime) -> None:
    occupied = db.scalar(occupied_bookings(body.courtId, body.startsAt, body.endsAt, now).limit(1))
    if occupied is not None:
        raise ApiProblem(409, "BOOKING_SLOT_UNAVAILABLE", "Khung giờ này đã có người giữ hoặc đặt.")


def get_quote(db: Session, body: QuoteRequest) -> BookingQuote:
    court, venue = _get_court(db, body.courtId)
    now = datetime.now(UTC)
    quote = _calculate_quote(body, court, venue, now)
    _check_availability(db, body, now)
    return quote


def expire_hold(
    booking: Booking, slot: BookingSlot, payment: PaymentAttempt, now: datetime
) -> None:
    booking.status = "EXPIRED"
    slot.released_at = now
    payment.status = "EXPIRED"


def _release_overlapping_expired(db: Session, body: QuoteRequest, now: datetime) -> None:
    rows = db.execute(
        select(Booking, BookingSlot, PaymentAttempt)
        .join(BookingSlot, Booking.id == BookingSlot.booking_id)
        .join(PaymentAttempt, Booking.id == PaymentAttempt.booking_id)
        .where(
            BookingSlot.court_id == body.courtId,
            BookingSlot.released_at.is_(None),
            BookingSlot.starts_at < body.endsAt,
            BookingSlot.ends_at > body.startsAt,
            Booking.status == "HELD",
            Booking.hold_expires_at <= now,
            PaymentAttempt.status == "PENDING",
        )
    )
    for booking, slot, payment in rows:
        expire_hold(booking, slot, payment, now)
    db.flush()


def get_checkout(db: Session, booking_id: UUID, user_id: UUID) -> BookingCheckout:
    row = db.execute(
        select(Booking, BookingSlot, Court, Venue, PaymentAttempt)
        .join(BookingSlot, Booking.id == BookingSlot.booking_id)
        .join(Court, Court.id == BookingSlot.court_id)
        .join(Venue, Venue.id == Court.venue_id)
        .join(PaymentAttempt, Booking.id == PaymentAttempt.booking_id)
        .where(Booking.id == booking_id, Booking.customer_id == user_id)
        .order_by(PaymentAttempt.expires_at.desc(), PaymentAttempt.id.desc())
        .limit(1)
    ).one_or_none()
    if row is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy đơn đặt sân.")
    booking, slot, court, venue, attempt = row
    now = datetime.now(UTC)
    status = booking.status
    payment = None
    if status == "HELD":
        if now >= booking.hold_expires_at:
            status = "EXPIRED"
        else:
            params = urlencode(
                {
                    "acc": attempt.account_number,
                    "bank": "MB",
                    "amount": attempt.amount_vnd,
                    "des": attempt.reference,
                }
            )
            payment = PaymentInfo(
                reference=attempt.reference,
                amountVnd=str(attempt.amount_vnd),
                bankName="MB Bank",
                recipientName=attempt.recipient_name,
                accountNumber=attempt.account_number,
                qrImageUrl=f"https://vietqr.app/img?{params}",
                expiresAt=attempt.expires_at.astimezone(UTC),
            )
    return BookingCheckout(
        id=booking.id,
        bookingCode=booking.booking_code,
        status=status,
        quote=_quote(
            court, venue, slot.starts_at, slot.ends_at, slot.hourly_price_vnd, booking.total_vnd
        ),
        playerCount=booking.player_count,
        holdExpiresAt=booking.hold_expires_at.astimezone(UTC),
        confirmedAt=booking.confirmed_at.astimezone(UTC) if booking.confirmed_at else None,
        serverTime=now,
        payment=payment,
    )


def hold(
    db: Session, user_id: UUID, key: str, body: HoldRequest, settings: Settings
) -> tuple[BookingCheckout, bool]:
    body = body.model_copy(
        update={
            "startsAt": body.startsAt.astimezone(UTC),
            "endsAt": body.endsAt.astimezone(UTC),
        }
    )
    fingerprint = sha256(body.model_dump_json().encode()).hexdigest()
    # Serialize retries, including requests using the same key with a different court.
    db.execute(select(User.id).where(User.id == user_id).with_for_update())
    previous = db.scalar(
        select(Booking).where(Booking.customer_id == user_id, Booking.idempotency_key == key)
    )
    if previous is not None:
        if previous.request_hash != fingerprint:
            raise ApiProblem(
                409, "IDEMPOTENCY_KEY_REUSED", "Yêu cầu này đã có thông tin đặt sân khác."
            )
        booking_id = previous.id
        db.commit()
        return get_checkout(db, booking_id, user_id), False

    recipient = settings.payment_mb_recipient_name.strip()
    if (
        not settings.payment_mb_account_number
        or not recipient
        or not settings.sepay_webhook_secret.get_secret_value()
    ):
        raise ApiProblem(503, "PAYMENT_UNAVAILABLE", "Thanh toán QR chưa được cấu hình.")

    court, venue = _get_court(db, body.courtId, lock=True)
    now = datetime.now(UTC)
    quote = _calculate_quote(body, court, venue, now)
    if quote.totalVnd != body.expectedTotalVnd:
        raise ApiProblem(
            409,
            "BOOKING_PRICE_CHANGED",
            "Giá sân đã thay đổi. Vui lòng xác nhận giá mới.",
            context={"quote": quote.model_dump(mode="json")},
        )
    _check_availability(db, body, now)
    _release_overlapping_expired(db, body, now)

    booking_id = uuid4()
    expires = now + HOLD_DURATION
    booking = Booking(
        id=booking_id,
        customer_id=user_id,
        court_id=court.id,
        start_at=body.startsAt,
        end_at=body.endsAt,
        booking_code=f"SHT-{booking_id.hex[:16].upper()}",
        idempotency_key=key,
        request_hash=fingerprint,
        status="HELD",
        player_count=body.playerCount,
        total_vnd=int(quote.totalVnd),
        created_at=now,
        hold_expires_at=expires,
    )
    db.add(booking)
    db.flush()
    payment_id = uuid4()
    db.add_all(
        [
            BookingSlot(
                booking_id=booking_id,
                court_id=court.id,
                starts_at=body.startsAt,
                ends_at=body.endsAt,
                hourly_price_vnd=court.hourly_price_vnd,
            ),
            PaymentAttempt(
                id=payment_id,
                booking_id=booking_id,
                reference=f"{settings.payment_reference_prefix}{payment_id.hex[:16].upper()}",
                account_number=settings.payment_mb_account_number,
                recipient_name=recipient,
                amount_vnd=booking.total_vnd,
                status="PENDING",
                expires_at=expires,
            ),
        ]
    )
    db.commit()
    return get_checkout(db, booking_id, user_id), True
