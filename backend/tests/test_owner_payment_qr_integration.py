from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, delete, select, update
from sqlalchemy.orm import Session

from app.account.models import OwnerPromotion
from app.core.config import get_settings
from app.core.database import get_db
from app.identity.models import AuthSession, User, UserRole
from app.main import create_app

pytestmark = pytest.mark.integration


@pytest.fixture
def platform_api(test_database_url):
    engine = create_engine(test_database_url)
    identities = []
    now = datetime.now(UTC)
    with Session(engine) as db, db.begin():
        for role in ("OWNER", "OWNER", "CUSTOMER", "ADMIN"):
            user_id = uuid4()
            token = token_urlsafe(32)
            identities.append((user_id, {"Authorization": f"Bearer {token}"}))
            db.add(User(id=user_id, email=f"{user_id}@gmail.com"))
            db.flush()
            db.add(UserRole(user_id=user_id, role_code=role))
            db.add(
                AuthSession(
                    user_id=user_id,
                    access_token_hash=sha256(token.encode()).digest(),
                    refresh_token_hash=sha256(token_urlsafe(32).encode()).digest(),
                    access_expires_at=now + timedelta(hours=1),
                    created_at=now,
                    expires_at=now + timedelta(hours=2),
                )
            )

    def test_db():
        with Session(engine, expire_on_commit=False) as db:
            yield db

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: get_settings().model_copy(
        update={
            "payment_mb_account_number": "123456789",
            "payment_mb_recipient_name": "TEST PLATFORM",
            "sepay_webhook_secret": SecretStr("test-secret"),
        }
    )
    app.dependency_overrides[get_db] = test_db
    try:
        with TestClient(app) as client:
            yield client, engine, identities
    finally:
        ids = [user_id for user_id, _ in identities]
        with Session(engine) as db, db.begin():
            db.execute(delete(OwnerPromotion).where(OwnerPromotion.owner_id.in_(ids)))
            db.execute(delete(AuthSession).where(AuthSession.user_id.in_(ids)))
            db.execute(delete(UserRole).where(UserRole.user_id.in_(ids)))
            db.execute(delete(User).where(User.id.in_(ids)))
        engine.dispose()


def test_customer_catalog_hides_drafts_and_owner_statistics(platform_api):
    client, _, ((_, owner), _, (_, customer), _) = platform_api
    url = "/api/v1/promotions"
    assert client.get(url).status_code == 401
    assert client.get("/api/v1/owner/promotions", headers=customer).status_code == 403
    ids = {}
    for status in ("DRAFT", "ACTIVE", "UPCOMING", "ENDED"):
        res = client.post(
            "/api/v1/owner/promotions",
            headers=owner,
            json={
                "title": status,
                "discountType": "PERCENT",
                "discountValue": "10",
                "venueName": "Test",
                "courtScope": "1",
                "timeWindow": "10:00-11:00",
                "totalQuantity": 10,
                "status": status,
                "startDate": "2026-01-01",
                "endDate": "2026-12-31",
            },
        )
        assert res.status_code == 201, res.text
        ids[status] = res.json()["id"]
    catalog = {item["id"]: item for item in client.get(url, headers=customer).json()}
    assert ids["DRAFT"] not in catalog
    for status in ("ACTIVE", "UPCOMING", "ENDED"):
        item = catalog[ids[status]]
        assert item["remaining"] == 10
        assert not {"updatedAt", "ownerId", "usedCount", "totalQuantity"} & item.keys()


@pytest.fixture
def owner_checkout(platform_api):
    from app.booking.models import Booking, BookingSlot, PaymentAttempt
    from app.notifications.models import Notification
    from app.venue.models import Court, Venue

    client, engine, identities = platform_api
    court_ids = [uuid4(), uuid4()]
    venue_ids = [uuid4(), uuid4()]
    with Session(engine) as db, db.begin():
        for i, (owner_id, _) in enumerate(identities[:2]):
            db.add(
                Venue(
                    id=venue_ids[i],
                    owner_id=owner_id,
                    name=f"Venue {i}",
                    address="Test",
                    contact_phone="0900000000",
                    opening_hour=6,
                    closing_hour=22,
                )
            )
            db.flush()
            db.add(
                Court(
                    id=court_ids[i],
                    venue_id=venue_ids[i],
                    name="Court",
                    hourly_price_vnd=120000,
                    opening_hour=6,
                    closing_hour=22,
                )
            )
    start = (datetime.now(UTC) + timedelta(days=1)).replace(
        hour=3, minute=0, second=0, microsecond=0
    )
    body = {
        "courtId": str(court_ids[0]),
        "startsAt": start.isoformat(),
        "endsAt": (start + timedelta(hours=1)).isoformat(),
        "playerCount": 2,
        "expectedTotalVnd": "120000",
    }
    try:
        yield client, engine, identities, body, court_ids, venue_ids
    finally:
        with Session(engine) as db, db.begin():
            ids = select(Booking.id).where(Booking.court_id.in_(court_ids))
            db.execute(delete(Notification).where(Notification.target_id.in_(ids)))
            db.execute(delete(PaymentAttempt).where(PaymentAttempt.booking_id.in_(ids)))
            db.execute(delete(BookingSlot).where(BookingSlot.booking_id.in_(ids)))
            db.execute(delete(Booking).where(Booking.court_id.in_(court_ids)))
            db.execute(delete(Court).where(Court.id.in_(court_ids)))
            db.execute(delete(Venue).where(Venue.id.in_(venue_ids)))


def test_platform_checkout_and_admin_revenue(owner_checkout, monkeypatch):
    from app.booking.manual_payment import active_owner_holds
    from app.booking.models import Booking, PaymentAttempt

    client, engine, identities, body, courts, venues = owner_checkout
    (owner_id, owner), (_, other_owner), (_, customer), (_, admin) = identities
    url = "/api/v1/admin/revenue"
    for headers in (owner, other_owner, customer):
        assert client.get(url, headers=headers).status_code == 403
    assert (
        client.get(
            url, headers=admin, params={"fromDate": "2027-02-01", "toDate": "2027-01-01"}
        ).status_code
        == 422
    )
    assert client.get(url, headers=admin, params={"page": -1}).status_code == 422
    checkouts = []
    for i, court in enumerate(courts):
        result = client.post(
            "/api/v1/bookings",
            json={**body, "courtId": str(court)},
            headers={**customer, "Idempotency-Key": f"platform-{i}"},
        )
        assert result.status_code == 201, result.text
        payment = result.json()["payment"]
        assert payment["accountNumber"] == "123456789"
        assert payment["confirmationMode"] == "SEPAY"
        assert payment["amountVnd"] == "120000"
        checkouts.append(result.json())
    assert checkouts[0]["payment"]["reference"] != checkouts[1]["payment"]["reference"]
    assert checkouts[0]["payment"]["qrImageUrl"] != checkouts[1]["payment"]["qrImageUrl"]
    # Two reporting fixtures straddle midnight and month-end in Vietnam.
    now = datetime(2026, 8, 1, 1, tzinfo=UTC)
    monkeypatch.setattr("app.api.routes.admin.utc_now", lambda: now)
    params = {"venueId": str(venues[0])}
    assert client.get(url, headers=admin, params=params).json()["totalVnd"] == "0"
    with Session(engine) as db, db.begin():
        for i, order in enumerate(checkouts):
            booking = db.get(Booking, UUID(order["id"]))
            attempt = db.scalar(
                select(PaymentAttempt).where(PaymentAttempt.booking_id == booking.id)
            )
            if i == 0:
                attempt.recipient_owner_id = owner_id
                db.flush()
                assert active_owner_holds(db, datetime.now(UTC)) == 1
                from app.booking.checkout import get_checkout
                from app.core.problems import ApiProblem

                with pytest.raises(ApiProblem) as error:
                    get_checkout(db, booking.id, booking.customer_id)
                assert error.value.code == "LEGACY_CHECKOUT"
            booking.status = "CONFIRMED"
            attempt.status = "PAID"
            attempt.paid_at = datetime(2026, 7, 31, 17, tzinfo=UTC) - timedelta(seconds=i)
            booking.confirmed_at = attempt.paid_at
    # Historical owner revenue must not appear as platform collections.
    assert client.get(url, headers=admin, params=params).json()["totalVnd"] == "0"
    with Session(engine) as db, db.begin():
        db.execute(
            update(PaymentAttempt)
            .where(PaymentAttempt.booking_id == UUID(checkouts[0]["id"]))
            .values(recipient_owner_id=None)
        )
    report = client.get(url, headers=admin, params=params)
    assert report.status_code == 200, report.text
    assert report.headers["cache-control"] == "no-store"
    data = report.json()
    assert data["totalVnd"] == data["todayVnd"] == data["monthVnd"] == "120000"
    assert data["daily"] == [{"day": "2026-08-01", "amountVnd": "120000"}]
    assert data["totalElements"] == 1
    assert data["items"][0]["bookingCode"] == checkouts[0]["bookingCode"]
    assert "accountNumber" not in data["items"][0]
    past = client.get(
        url,
        headers=admin,
        params={"venueId": str(venues[1]), "fromDate": "2026-07-31", "toDate": "2026-07-31"},
    ).json()
    assert past["totalVnd"] == "120000"
    assert past["todayVnd"] == past["monthVnd"] == "0"
    assert (
        client.get(url, headers=admin, params={**params, "toDate": "2026-07-31"}).json()[
            "totalElements"
        ]
        == 0
    )
    page = client.get(url, headers=admin, params={**params, "size": 1, "page": 1}).json()
    assert page["items"] == [] and page["totalElements"] == 1
