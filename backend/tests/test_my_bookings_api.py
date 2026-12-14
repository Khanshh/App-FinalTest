import hashlib
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.core.database import get_db
from app.identity.models import AuthSession, User
from app.identity.sessions import utc_now
from app.main import create_app
from app.reviews.models import Review
from app.venue.models import Court, Venue


@pytest.mark.integration
def test_my_bookings_tabs_counts_and_ownership(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with Session(engine) as db:

            def add(model, **values):
                obj = model(**values)
                db.add(obj)
                db.flush()
                return obj.id

            customer = add(User, email=f"{uuid4()}@gmail.com")
            other = add(User, email=f"{uuid4()}@gmail.com")
            token = uuid4().hex
            expires = datetime.now(UTC) + timedelta(hours=1)
            add(
                AuthSession,
                user_id=customer,
                refresh_token_hash=uuid4().bytes,
                access_token_hash=hashlib.sha256(token.encode()).digest(),
                access_expires_at=expires,
                expires_at=expires,
            )
            venue = add(Venue, owner_id=other, name="Test arena")
            court = add(Court, venue_id=venue, name="Court 2", hourly_price_vnd=100000)
            now = datetime(2025, 5, 5, 12, tzinfo=UTC)

            def book(status, end_offset, user=customer):
                end = now + timedelta(seconds=end_offset)
                return add(
                    Booking,
                    booking_code=uuid4().hex,
                    customer_id=user,
                    court_id=court,
                    start_at=end - timedelta(hours=1),
                    end_at=end,
                    status=status,
                    cancelled_at=now if status == "CANCELLED" else None,
                )

            ongoing = book("CONFIRMED", 1)
            eligible = book("CONFIRMED", 0)
            unpaid = book("PENDING_PAYMENT", -1)
            reviewed = book("CONFIRMED", -2)
            review = add(Review, booking_id=reviewed, author_id=customer, rating=4, comment="Good")
            cancelled = book("CANCELLED", 3600)
            book("CONFIRMED", -5, other)
            app = create_app()
            app.dependency_overrides[get_db] = lambda: db
            app.dependency_overrides[utc_now] = lambda: now
            with TestClient(app) as client:
                path = "/api/v1/me/bookings"
                assert client.get(path).status_code == 401
                client.headers["Authorization"] = f"Bearer {token}"

                def fetch(**params):
                    result = client.get(path, params=params)
                    assert result.status_code == 200
                    assert result.headers["Cache-Control"] == "no-store"
                    return result.json()

                upcoming = fetch()
                assert [r["id"] for r in upcoming["items"]] == [str(ongoing)]
                assert upcoming["pendingReviewCount"] == 1
                past = fetch(tab="past")
                assert past["totalElements"] == 3
                assert [r["id"] for r in past["items"]] == list(
                    map(str, [eligible, unpaid, reviewed])
                )
                assert [r["canReview"] for r in past["items"]] == [True, False, False]
                assert past["items"][1]["status"] == "PENDING_PAYMENT"
                assert past["items"][2]["review"] == {
                    "id": str(review),
                    "rating": 4,
                    "comment": "Good",
                }
                pending = fetch(tab="past", reviewStatus="pending")
                assert pending["totalElements"] == 1
                assert pending["items"][0]["venueName"] == "Test arena"
                assert pending["items"][0]["courtName"] == "Court 2"
                assert fetch(tab="past", page=1, size=1)["items"] == [past["items"][1]]
                empty = fetch(tab="past", page=3, size=1)
                assert (
                    empty["items"] == []
                    and empty["totalElements"] == 3
                    and empty["pendingReviewCount"] == 1
                )
                assert [r["id"] for r in fetch(tab="cancelled")["items"]] == [str(cancelled)]
                for params in [{"reviewStatus": "pending"}, {"tab": "invalid"}, {"size": 0}]:
                    invalid = client.get(path, params=params)
                    assert invalid.status_code == 422
                    assert invalid.headers["content-type"] == "application/problem+json"
    finally:
        engine.dispose()
