import hmac
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import Session

from app.booking import sepay, service
from app.booking.models import Booking, BookingSlot, PaymentAttempt, PaymentEvent
from app.booking.schemas import HoldRequest, SepayTransfer
from app.core.config import Settings
from app.core.problems import ApiProblem
from app.identity.models import User
from app.venue.models import Court, Venue


def test_sepay_verifies_signature_over_exact_bytes():
    now = datetime.now(UTC)
    timestamp = str(int(now.timestamp()))
    raw = (
        b'{"id":1,"transactionDate":"2026-12-01 12:00:00","accountNumber":"123456789",'
        b'"content":"SHT1234567890ABCDEF","transferType":"in","transferAmount":240000}'
    )
    signature = (
        "sha256=" + hmac.digest(b"test-secret", timestamp.encode() + b"." + raw, "sha256").hex()
    )
    transfer, occurred = sepay.parse_transfer(raw, timestamp, signature, "test-secret", now)
    assert transfer.transferAmount == 240000
    assert occurred == datetime(2026, 12, 1, 5, tzinfo=UTC)
    with pytest.raises(ApiProblem) as error:
        sepay.parse_transfer(raw + b" ", timestamp, signature, "test-secret", now)
    assert error.value.status == 401


@pytest.mark.integration
def test_booking_checkout_concurrency_retry_and_reconciliation(test_database_url):
    engine = create_engine(test_database_url)
    first, second, venue_id, court_id = (uuid4() for _ in range(4))
    settings = Settings(
        payment_mb_account_number="123456789",
        payment_mb_recipient_name="TEST RECIPIENT",
        sepay_webhook_secret="test-secret",
    )
    with Session(engine) as db, db.begin():
        db.add_all([User(id=uid, email=f"{uid}@gmail.com") for uid in (first, second)])
        db.flush()
        db.add(
            Venue(
                id=venue_id,
                name="Booking test",
                address="Test address",
                contact_phone="0900000000",
                owner_id=first,
                opening_hour=6,
                closing_hour=23,
            )
        )
        db.flush()
        db.add(Court(id=court_id, venue_id=venue_id, name="Court 1", hourly_price_vnd=160000))

    day = datetime.now(service.VIETNAM_TIME) + timedelta(days=1)
    starts = day.replace(hour=9, minute=0, second=0, microsecond=0)
    body = HoldRequest(
        courtId=court_id,
        startsAt=starts,
        endsAt=starts + timedelta(minutes=90),
        playerCount=4,
        expectedTotalVnd="240000",
    )
    event_id = uuid4().int % (2**62) + 1
    mismatch_event_id = event_id + 1
    late_event_id = event_id + 2

    def try_hold(user_id):
        with Session(engine) as db:
            try:
                checkout, created = service.hold(db, user_id, "hold", body, settings)
                assert created
                return user_id, checkout
            except ApiProblem as exc:
                assert exc.code == "BOOKING_SLOT_UNAVAILABLE"
                return None

    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            outcomes = list(executor.map(try_hold, [first, second]))
        [(winner, checkout)] = [result for result in outcomes if result is not None]
        other = second if winner == first else first
        assert checkout.payment is not None
        assert checkout.payment.amountVnd == "240000"

        with Session(engine) as db:
            replayed, created = service.hold(db, winner, "hold", body, settings)
            assert not created and replayed.payment == checkout.payment
            assert replayed.holdExpiresAt == checkout.holdExpiresAt
            with pytest.raises(ApiProblem) as error:
                service.get_checkout(db, checkout.id, other)
            assert error.value.status == 404

            now = datetime.now(service.VIETNAM_TIME)
            transfer = SepayTransfer(
                id=event_id,
                transactionDate=now.strftime("%Y-%m-%d %H:%M:%S"),
                accountNumber=settings.payment_mb_account_number,
                content=checkout.payment.reference,
                transferType="in",
                transferAmount=240000,
            )
            sepay.reconcile(
                db,
                transfer.model_copy(update={"id": mismatch_event_id, "transferAmount": 239000}),
                now.replace(microsecond=0).astimezone(UTC),
            )
            assert service.get_checkout(db, checkout.id, winner).status == "HELD"
            assert db.get(PaymentEvent, mismatch_event_id).result == "AMOUNT_MISMATCH"
            sepay.reconcile(db, transfer, now.replace(microsecond=0).astimezone(UTC))
            sepay.reconcile(db, transfer, now.replace(microsecond=0).astimezone(UTC))
            paid = service.get_checkout(db, checkout.id, winner)
            assert paid.status == "CONFIRMED" and paid.payment is None
            assert db.get(PaymentEvent, event_id).result == "CONFIRMED"
            assert (
                db.scalar(
                    select(PaymentAttempt.status).where(
                        PaymentAttempt.booking_id == checkout.id,
                    )
                )
                == "PAID"
            )

            later = body.model_copy(
                update={
                    "startsAt": body.endsAt,
                    "endsAt": body.endsAt + timedelta(minutes=90),
                }
            )
            expired, _ = service.hold(db, winner, "expired", later, settings)
            db.get(Booking, expired.id).hold_expires_at = datetime.now(UTC) - timedelta(seconds=1)
            db.commit()
            assert service.get_checkout(db, expired.id, winner).status == "EXPIRED"
            replacement, created = service.hold(db, other, "replacement", later, settings)
            assert created and replacement.status == "HELD"
            assert db.get(BookingSlot, expired.id).released_at is not None
            assert expired.payment is not None
            sepay.reconcile(
                db,
                transfer.model_copy(
                    update={"id": late_event_id, "content": expired.payment.reference}
                ),
                now.astimezone(UTC),
            )
            assert db.get(PaymentEvent, late_event_id).result == "OUTSIDE_HOLD"
            assert service.get_checkout(db, replacement.id, other).status == "HELD"
    finally:
        ids = select(Booking.id).where(Booking.user_id.in_([first, second]))
        with Session(engine) as db, db.begin():
            db.execute(
                delete(PaymentEvent).where(
                    PaymentEvent.sepay_id.in_(
                        [
                            event_id,
                            mismatch_event_id,
                            late_event_id,
                        ]
                    )
                )
            )
            db.execute(delete(PaymentAttempt).where(PaymentAttempt.booking_id.in_(ids)))
            db.execute(delete(BookingSlot).where(BookingSlot.booking_id.in_(ids)))
            db.execute(delete(Booking).where(Booking.user_id.in_([first, second])))
            db.execute(delete(Court).where(Court.id == court_id))
            db.execute(delete(Venue).where(Venue.id == venue_id))
            db.execute(delete(User).where(User.id.in_([first, second])))
        engine.dispose()
