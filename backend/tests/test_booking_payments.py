import hmac
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, delete, func, select
from sqlalchemy.orm import Session

from app.account.models import OwnerPaymentQr
from app.account.service import ResourceNotFoundError
from app.booking import sepay, service
from app.booking.checkout import VIETNAM_TIME, get_checkout, hold
from app.booking.models import Booking, BookingSlot, PaymentAttempt, PaymentEvent
from app.booking.owner_service import (
    get_owner_booking_detail,
    get_owner_venue_schedule,
    owner_booking_customer,
)
from app.booking.revenue import platform_revenue
from app.booking.schemas import HoldRequest, SepayTransfer
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.problems import ApiProblem
from app.identity.dependencies import get_current_user
from app.identity.models import User, UserRole
from app.main import create_app
from app.notifications.models import Notification
from app.venue.models import Court, Venue


@pytest.fixture
def payment_settings(monkeypatch):
    monkeypatch.delenv("PAYMENT_REFERENCE_PREFIX", raising=False)

    def create(**overrides):
        return Settings(
            _env_file=None,
            postgres_host="127.0.0.1",
            postgres_port=5432,
            postgres_db="unit_test",
            postgres_user="unit_test",
            postgres_password="test-password",
            payment_mb_account_number="123456789",
            payment_mb_recipient_name="TEST RECIPIENT",
            sepay_webhook_secret="test-secret",
            **overrides,
        )

    return create


@pytest.mark.parametrize(("prefix", "expected"), [(None, "SHT"), ("AB", "AB"), ("ABCDE", "ABCDE")])
def test_payment_reference_prefix_from_environment(monkeypatch, payment_settings, prefix, expected):
    if prefix is not None:
        monkeypatch.setenv("PAYMENT_REFERENCE_PREFIX", prefix)
    assert payment_settings().payment_reference_prefix == expected


@pytest.mark.parametrize("prefix", ["", "A", "ABCDEF", "shb", "SH1", "SH-B", "ÄB", " SHB", "SHB\n"])
def test_invalid_payment_reference_prefix(monkeypatch, payment_settings, prefix):
    monkeypatch.setenv("PAYMENT_REFERENCE_PREFIX", prefix)
    with pytest.raises(ValidationError) as error:
        payment_settings()
    assert error.value.errors(include_input=False)[0]["loc"] == ("payment_reference_prefix",)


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
@pytest.mark.parametrize(("prefix", "reference_field"), [("SHT", "content"), ("SHB", "code")])
def test_booking_checkout_concurrency_retry_and_reconciliation(
    test_database_url, payment_settings, prefix, reference_field
):
    engine = create_engine(test_database_url)
    first, second, venue_id, court_id = (uuid4() for _ in range(4))
    settings = payment_settings(**({"payment_reference_prefix": prefix} if prefix == "SHB" else {}))
    foreign_prefix = "SHB" if prefix == "SHT" else "SHT"
    foreign_settings = payment_settings(payment_reference_prefix=foreign_prefix)
    server_settings = settings
    with Session(engine) as db, db.begin():
        db.add_all([User(id=uid, email=f"{uid}@gmail.com") for uid in (first, second)])
        db.flush()
        db.add_all([UserRole(user_id=uid, role_code="OWNER") for uid in (first, second)])
        db.add(
            OwnerPaymentQr(
                owner_id=first,
                bank_name="MB Bank",
                account_number="987654321",
                account_holder="TEST RECIPIENT",
                is_default=True,
            )
        )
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
        db.add(
            Court(
                id=court_id,
                venue_id=venue_id,
                name="Court 1",
                hourly_price_vnd=160000,
                opening_hour=9,
                closing_hour=18,
            )
        )

    day = datetime.now(VIETNAM_TIME) + timedelta(days=1)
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
    excess_event_id = event_id + 3
    unmatched_event_id = event_id + 4
    wrong_account_id = event_id + 5
    unknown_reference = f"{prefix}{uuid4().hex[:16].upper()}"
    foreign_reference = f"{foreign_prefix}{uuid4().hex[:16].upper()}"

    def test_session():
        with Session(engine) as db:
            yield db

    app = create_app()
    app.dependency_overrides[get_db] = test_session
    app.dependency_overrides[get_settings] = lambda: server_settings

    def deliver(client, transfer, *, secret="test-secret"):
        raw = transfer.model_dump_json().encode()
        timestamp = str(int(datetime.now(UTC).timestamp()))
        signature = hmac.digest(secret.encode(), timestamp.encode() + b"." + raw, "sha256").hex()
        return client.post(
            "/api/v1/payments/webhooks/sepay",
            content=raw,
            headers={
                "Content-Type": "application/json",
                "X-SePay-Timestamp": timestamp,
                "X-SePay-Signature": f"sha256={signature}",
            },
        )

    def try_hold(user_id):
        with Session(engine) as db:
            try:
                checkout, created = hold(db, user_id, "hold", body, settings)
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
        assert checkout.bookingCode == f"SHT-{checkout.id.hex[:16].upper()}"
        reference = checkout.payment.reference
        assert reference[:-16] == prefix and len(reference[-16:]) == 16
        assert all(digit in "0123456789ABCDEF" for digit in reference[-16:])
        qr = parse_qs(urlsplit(checkout.payment.qrImageUrl).query)
        assert qr["des"] == [reference]
        assert qr["acc"] == [settings.payment_mb_account_number]
        assert checkout.payment.confirmationMode == "SEPAY"
        assert qr["amount"] == ["240000"]

        with Session(engine) as db, TestClient(app) as client:
            history = service.list_customer_bookings(
                db,
                winner,
                now=datetime.now(UTC),
                tab="upcoming",
                pending_only=False,
                page=0,
                size=20,
            )
            [held_item] = history.items
            assert held_item.status == "PENDING_PAYMENT" and held_item.can_resume_payment
            held_detail = service.customer_booking_detail(
                db, winner, held_item.id, datetime.now(UTC)
            )
            assert held_detail.can_resume_payment and held_detail.payment_status == "PENDING"
            assert held_detail.total_vnd == "240000"

            availability = client.get(
                f"/api/v1/courts/{court_id}/availability",
                params={"date": starts.date().isoformat()},
            )
            assert availability.status_code == 200
            held_start = starts.astimezone(UTC).isoformat().replace("+00:00", "Z")
            assert (
                next(
                    slot for slot in availability.json()["slots"] if slot["startAt"] == held_start
                )["available"]
                is False
            )
            original = body.model_dump(mode="json", exclude={"playerCount", "expectedTotalVnd"})
            early_start = starts - timedelta(minutes=30)
            early_quote = client.post(
                "/api/v1/bookings/quote",
                json={
                    **original,
                    "startsAt": early_start.isoformat(),
                    "endsAt": starts.isoformat(),
                },
            )
            assert early_quote.status_code == 422
            assert early_quote.json()["code"] == "BOOKING_TIME_INVALID"
            with pytest.raises(ApiProblem) as error:
                hold(
                    db,
                    winner,
                    "early",
                    body.model_copy(update={"startsAt": early_start, "endsAt": starts}),
                    settings,
                )
            assert error.value.code == "BOOKING_TIME_INVALID"
            db.rollback()
            occupied = client.post("/api/v1/bookings/quote", json=original)
            assert occupied.status_code == 409
            assert occupied.json()["code"] == "BOOKING_SLOT_UNAVAILABLE"
            invalid = client.post(
                "/api/v1/bookings/quote", json={**original, "endsAt": original["startsAt"]}
            )
            assert invalid.status_code == 422
            assert invalid.json()["code"] == "BOOKING_TIME_INVALID"
            replayed, created = hold(db, winner, "hold", body, foreign_settings)
            assert not created and replayed.payment == checkout.payment
            assert replayed.holdExpiresAt == checkout.holdExpiresAt
            with pytest.raises(ApiProblem) as error:
                get_checkout(db, checkout.id, other)
            assert error.value.status == 404

            now = datetime.now(VIETNAM_TIME)
            transfer = SepayTransfer(
                id=event_id,
                transactionDate=now.strftime("%Y-%m-%d %H:%M:%S"),
                accountNumber=checkout.payment.accountNumber,
                content=f"Thanh toan {reference.lower()}" if reference_field == "content" else "",
                code=reference.lower() if reference_field == "code" else None,
                transferType="in",
                transferAmount=240000,
            )
            rejected = deliver(client, transfer, secret="incorrect-secret")
            assert rejected.status_code == 401
            assert db.get(PaymentEvent, event_id) is None
            server_settings = foreign_settings
            assert deliver(client, transfer).json() == {"success": True}
            assert db.get(PaymentEvent, event_id) is None
            assert get_checkout(db, checkout.id, winner).status == "HELD"
            server_settings = settings
            for code, content in [(foreign_reference, reference), (reference, foreign_reference)]:
                mixed = transfer.model_copy(update={"code": code, "content": content})
                assert deliver(client, mixed).json() == {"success": True}
                assert db.get(PaymentEvent, event_id) is None
                assert get_checkout(db, checkout.id, winner).status == "HELD"
            wrong_account = transfer.model_copy(
                update={"id": wrong_account_id, "accountNumber": "999999999"}
            )
            assert deliver(client, wrong_account).json() == {"success": True}
            assert db.get(PaymentEvent, wrong_account_id).result == "ACCOUNT_MISMATCH"
            for wrong_id, wrong_amount in ((mismatch_event_id, 239000), (excess_event_id, 241000)):
                wrong = transfer.model_copy(update={"id": wrong_id, "transferAmount": wrong_amount})
                assert deliver(client, wrong).json() == {"success": True}
                assert db.get(PaymentEvent, wrong_id).result == "AMOUNT_MISMATCH"
            unmatched = transfer.model_copy(
                update={
                    "id": unmatched_event_id,
                    "content": f"Test {unknown_reference}",
                    "code": None,
                }
            )
            assert deliver(client, unmatched).json() == {"success": True}
            assert db.get(PaymentEvent, unmatched_event_id).result == "UNMATCHED"
            assert db.get(PaymentEvent, unmatched_event_id).payment_attempt_id is None
            assert get_checkout(db, checkout.id, winner).status == "HELD"
            # A failure writing the second notice rolls back payment, booking and first notice.
            original_notify = sepay.create_notification

            def fail_owner_notice(*args, **kwargs):
                if kwargs["target_kind"] == "owner_booking":
                    raise RuntimeError("notification failed")
                return original_notify(*args, **kwargs)

            with (
                patch.object(sepay, "create_notification", side_effect=fail_owner_notice),
                pytest.raises(RuntimeError, match="notification failed"),
            ):
                deliver(client, transfer)
            db.expire_all()
            assert get_checkout(db, checkout.id, winner).status == "HELD"
            assert db.get(PaymentEvent, event_id) is None
            assert (
                db.scalar(select(Notification).where(Notification.target_id == checkout.id)) is None
            )
            assert deliver(client, transfer).json() == {"success": True}
            assert deliver(client, transfer).json() == {"success": True}
            report = platform_revenue(
                db, now=now, venue_id=venue_id, start=None, end=None, page=0, size=20
            )
            assert report.totalElements == 1 and report.totalVnd == "240000"
            assert report.items[0].reference == reference
            db.expire_all()
            paid = get_checkout(db, checkout.id, winner)
            assert paid.status == "CONFIRMED" and paid.payment is None
            notices = db.scalars(
                select(Notification).where(Notification.target_id == checkout.id)
            ).all()
            assert len(notices) == 2
            assert {(n.recipient_id, n.target_kind) for n in notices} == {
                (first, "owner_booking"),
                (winner, "checkout"),
            }
            owner = db.get(User, first)
            owner_booking = get_owner_booking_detail(db, owner, checkout.id)
            assert owner_booking.paymentStatus == "PAID"
            assert owner_booking.totalPriceVnd == "240000"
            owner_schedule = get_owner_venue_schedule(
                db, owner, venue_id, starts.date().isoformat(), court_id
            )
            owner_slot = next(slot for slot in owner_schedule.slots if slot.time == "09:00")
            assert owner_slot.status == "BOOKED" and owner_slot.bookingId == checkout.id
            assert owner_schedule.slots[0].time == "09:00"
            assert owner_schedule.slots[-1].endTime == "18:00"
            with pytest.raises(ResourceNotFoundError):
                get_owner_booking_detail(db, db.get(User, second), checkout.id)
            history = service.list_customer_bookings(
                db,
                winner,
                now=datetime.now(UTC),
                tab="upcoming",
                pending_only=False,
                page=0,
                size=20,
            )
            assert [(item.id, item.status) for item in history.items] == [
                (checkout.id, "CONFIRMED")
            ]
            paid_detail = service.customer_booking_detail(
                db, winner, checkout.id, datetime.now(UTC)
            )
            assert paid_detail.can_cancel and not paid_detail.can_resume_payment
            assert paid_detail.payment_status == "PAID" and paid_detail.total_vnd == "240000"
            app.dependency_overrides[get_current_user] = lambda: User(id=other)
            cancel_path = f"/api/v1/me/bookings/{checkout.id}/cancel"
            assert client.post(cancel_path).status_code == 404
            app.dependency_overrides[get_current_user] = lambda: User(id=winner)
            cancelled = client.post(cancel_path)
            assert cancelled.status_code == 200
            assert cancelled.json()["status"] == "CANCELLED"
            assert cancelled.json()["canCancel"] is False
            assert cancelled.json()["paymentStatus"] == "PAID"
            assert client.post(cancel_path).json()["code"] == "BOOKING_ALREADY_CANCELLED"
            db.expire_all()
            cancelled_at = db.get(Booking, checkout.id).cancelled_at
            assert cancelled_at is not None
            assert db.get(BookingSlot, checkout.id).released_at == cancelled_at
            assert client.get("/api/v1/me/bookings").json()["items"] == []
            cancelled_history = client.get("/api/v1/me/bookings", params={"tab": "cancelled"})
            assert [item["id"] for item in cancelled_history.json()["items"]] == [str(checkout.id)]
            assert cancelled_history.json()["items"][0]["cancelledAt"] is not None
            availability = client.get(
                f"/api/v1/courts/{court_id}/availability",
                params={"date": starts.date().isoformat()},
            )
            assert (
                next(
                    slot for slot in availability.json()["slots"] if slot["startAt"] == held_start
                )["available"]
                is True
            )
            owner_cancelled = get_owner_booking_detail(db, owner, checkout.id)
            assert owner_cancelled.status == "CANCELLED" and owner_cancelled.paymentStatus == "PAID"
            assert owner_cancelled.timeline[-1].key == "CANCELLED"
            assert owner_booking_customer(db, first, checkout.id, venue_id) == winner
            assert owner_booking_customer(db, second, checkout.id, venue_id) is None
            db.rollback()
            owner_schedule = get_owner_venue_schedule(
                db, owner, venue_id, starts.date().isoformat(), court_id
            )
            assert (
                next(slot for slot in owner_schedule.slots if slot.time == "09:00").status
                == "AVAILABLE"
            )
            report = platform_revenue(
                db, now=now, venue_id=venue_id, start=None, end=None, page=0, size=20
            )
            assert report.totalElements == 1 and report.totalVnd == "240000"
            replay, created = hold(db, winner, "hold", body, settings)
            assert not created and replay.status == "CANCELLED"
            assert deliver(client, transfer).json() == {"success": True}
            db.expire_all()
            assert db.get(Booking, checkout.id).status == "CANCELLED"
            assert db.get(Booking, checkout.id).cancelled_at == cancelled_at
            rebooked, created = hold(db, other, "rebook-cancelled", body, settings)
            assert created and rebooked.status == "HELD"
            assert db.get(PaymentEvent, event_id).result == "CONFIRMED"
            assert (
                db.scalar(
                    select(func.count())
                    .select_from(PaymentEvent)
                    .where(PaymentEvent.sepay_id == event_id)
                )
                == 1
            )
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
            app.dependency_overrides[get_current_user] = lambda: User(id=winner)
            headers = {"Idempotency-Key": "expired"}
            server_settings = settings.model_copy(update={"payment_mb_account_number": ""})
            unavailable = client.post(
                "/api/v1/bookings", json=later.model_dump(mode="json"), headers=headers
            )
            assert unavailable.status_code == 503
            assert unavailable.json()["code"] == "PAYMENT_UNAVAILABLE"
            server_settings = settings
            created_hold = client.post(
                "/api/v1/bookings", json=later.model_dump(mode="json"), headers=headers
            )
            assert created_hold.status_code == 201
            assert created_hold.json()["status"] == "HELD"
            expired = get_checkout(db, UUID(created_hold.json()["id"]), winner)
            db.get(Booking, expired.id).hold_expires_at = datetime.now(UTC) - timedelta(seconds=1)
            db.commit()
            assert get_checkout(db, expired.id, winner).status == "EXPIRED"
            replacement, created = hold(db, other, "replacement", later, settings)
            assert created and replacement.status == "HELD"
            assert db.get(BookingSlot, expired.id).released_at is not None
            assert expired.payment is not None
            late = transfer.model_copy(
                update={
                    "id": late_event_id,
                    "content": expired.payment.reference,
                    "code": None,
                    "transactionDate": datetime.now(VIETNAM_TIME).strftime("%Y-%m-%d %H:%M:%S"),
                },
            )
            assert deliver(client, late).json() == {"success": True}
            assert db.get(PaymentEvent, late_event_id).result == "OUTSIDE_HOLD"
            assert get_checkout(db, replacement.id, other).status == "HELD"
    finally:
        ids = select(Booking.id).where(Booking.customer_id.in_([first, second]))
        with Session(engine) as db, db.begin():
            db.execute(
                delete(PaymentEvent).where(
                    PaymentEvent.sepay_id.in_(
                        [
                            event_id,
                            mismatch_event_id,
                            late_event_id,
                            excess_event_id,
                            unmatched_event_id,
                            wrong_account_id,
                        ]
                    )
                )
            )
            db.execute(delete(Notification).where(Notification.target_id.in_(ids)))
            db.execute(delete(PaymentAttempt).where(PaymentAttempt.booking_id.in_(ids)))
            db.execute(delete(BookingSlot).where(BookingSlot.booking_id.in_(ids)))
            db.execute(delete(Booking).where(Booking.customer_id.in_([first, second])))
            db.execute(delete(Court).where(Court.id == court_id))
            db.execute(delete(Venue).where(Venue.id == venue_id))
            db.execute(delete(OwnerPaymentQr).where(OwnerPaymentQr.owner_id == first))
            db.execute(delete(UserRole).where(UserRole.user_id.in_([first, second])))
            db.execute(delete(User).where(User.id.in_([first, second])))
        engine.dispose()
