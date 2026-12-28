from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, delete
from sqlalchemy.orm import Session

from app.booking import service
from app.booking.models import Booking, BookingSlot, PaymentAttempt
from app.core.problems import ApiProblem
from app.identity.models import User
from app.venue.models import Court, Venue


@pytest.mark.parametrize("status", ["PENDING_PAYMENT", "HELD", "EXPIRED"])
def test_unconfirmed_booking_cannot_be_cancelled(status):
    db = MagicMock()
    db.scalar.return_value = SimpleNamespace(status=status)
    with pytest.raises(ApiProblem) as error:
        service.cancel_customer_booking(db, uuid4(), uuid4(), datetime.now(UTC))
    assert error.value.code == "BOOKING_NOT_CANCELLABLE"
    db.commit.assert_not_called()
    db.execute.assert_not_called()


@pytest.mark.integration
def test_paid_cancellation_rolls_back_and_serializes_competing_requests(test_database_url):
    engine = create_engine(test_database_url)
    user_id, venue_id, court_id, booking_id, payment_id = (uuid4() for _ in range(5))
    now = datetime.now(UTC)
    starts = now + timedelta(hours=1)
    ends = starts + timedelta(hours=1)
    with Session(engine) as db, db.begin():
        db.add(User(id=user_id, email=f"{user_id}@gmail.com"))
        db.flush()
        db.add(Venue(id=venue_id, owner_id=user_id, name="Cancellation test"))
        db.flush()
        db.add(Court(id=court_id, venue_id=venue_id, name="Court", hourly_price_vnd=100000))
        db.flush()
        db.add(
            Booking(
                id=booking_id,
                customer_id=user_id,
                court_id=court_id,
                booking_code=uuid4().hex,
                start_at=starts,
                end_at=ends,
                status="CONFIRMED",
                idempotency_key=uuid4().hex,
                request_hash="test",
                player_count=2,
                total_vnd=100000,
                hold_expires_at=now + timedelta(minutes=10),
                confirmed_at=now,
            )
        )
        db.flush()
        db.add_all(
            [
                BookingSlot(
                    booking_id=booking_id,
                    court_id=court_id,
                    starts_at=starts,
                    ends_at=ends,
                    hourly_price_vnd=100000,
                ),
                PaymentAttempt(
                    id=payment_id,
                    booking_id=booking_id,
                    reference=uuid4().hex[:24],
                    account_number="test",
                    bank_code="MB",
                    recipient_name="Test recipient",
                    amount_vnd=100000,
                    status="PAID",
                    paid_at=now,
                    expires_at=now + timedelta(minutes=10),
                ),
            ]
        )
    try:
        with Session(engine) as db:
            with (
                patch.object(
                    service, "customer_booking_detail", side_effect=RuntimeError("failed")
                ),
                pytest.raises(RuntimeError, match="failed"),
            ):
                service.cancel_customer_booking(db, user_id, booking_id, now)
            db.rollback()
            assert db.get(Booking, booking_id).status == "CONFIRMED"
            assert db.get(Booking, booking_id).cancelled_at is None
            assert db.get(BookingSlot, booking_id).released_at is None
            assert db.get(PaymentAttempt, payment_id).status == "PAID"

        barrier = Barrier(2)

        def cancel(_):
            with Session(engine) as db:
                barrier.wait(timeout=10)
                try:
                    return service.cancel_customer_booking(db, user_id, booking_id, now).status
                except ApiProblem as error:
                    db.rollback()
                    return error.code

        with ThreadPoolExecutor(max_workers=2) as executor:
            assert sorted(executor.map(cancel, range(2))) == [
                "BOOKING_ALREADY_CANCELLED",
                "CANCELLED",
            ]
        with Session(engine) as db:
            assert db.get(Booking, booking_id).cancelled_at == now
            assert db.get(BookingSlot, booking_id).released_at == now
            assert db.get(PaymentAttempt, payment_id).status == "PAID"
            assert db.get(PaymentAttempt, payment_id).paid_at == now
    finally:
        with Session(engine) as db, db.begin():
            db.execute(delete(PaymentAttempt).where(PaymentAttempt.id == payment_id))
            db.execute(delete(BookingSlot).where(BookingSlot.booking_id == booking_id))
            db.execute(delete(Booking).where(Booking.id == booking_id))
            db.execute(delete(Court).where(Court.id == court_id))
            db.execute(delete(Venue).where(Venue.id == venue_id))
            db.execute(delete(User).where(User.id == user_id))
        engine.dispose()
