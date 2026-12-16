from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.core.database import get_db
from app.identity.models import User
from app.identity.sessions import utc_now
from app.main import create_app
from app.venue.models import Court, Venue


@pytest.mark.integration
def test_public_half_hour_availability_uses_venue_hours_and_bookings(test_database_url):
    engine = create_engine(test_database_url)
    now = datetime(2026, 12, 15, 17, tzinfo=UTC)  # Midnight on December 16 in Vietnam.
    try:
        with engine.connect() as connection, connection.begin(), Session(connection) as db:
            user = User(email=f"{uuid4()}@gmail.com")
            db.add(user)
            db.flush()
            venue = Venue(
                name="Test arena",
                owner_id=user.id,
                address="Test address",
                contact_phone="0000000000",
                opening_hour=0,
                closing_hour=24,
            )
            db.add(venue)
            db.flush()
            first, second, inactive = (
                Court(venue_id=venue.id, name=name, hourly_price_vnd=120000, is_active=active)
                for name, active in (("Court 1", True), ("Court 2", True), ("Inactive", False))
            )
            db.add_all([first, second, inactive])
            db.flush()
            for start, end, status in (
                (60, 90, "CANCELLED"),
                (90, 150, "CONFIRMED"),
                (210, 240, "PENDING_PAYMENT"),
            ):
                db.add(
                    Booking(
                        booking_code=uuid4().hex,
                        customer_id=user.id,
                        court_id=first.id,
                        start_at=now + timedelta(minutes=start),
                        end_at=now + timedelta(minutes=end),
                        status=status,
                        cancelled_at=now if status == "CANCELLED" else None,
                    )
                )
            db.flush()

            app = create_app()
            app.dependency_overrides[get_db] = lambda: db
            app.dependency_overrides[utc_now] = lambda: now
            with TestClient(app) as client:
                path = f"/api/v1/courts/{first.id}/availability"
                response = client.get(path, params={"date": "2026-12-16"})
                assert response.status_code == 200
                assert response.headers["Cache-Control"] == "no-store"
                body = response.json()
                assert body["courtId"] == str(first.id)
                slots = body["slots"]
                assert len(slots) == 48
                assert slots[0] == {
                    "startAt": "2026-12-15T17:00:00Z",
                    "endAt": "2026-12-15T17:30:00Z",
                    "available": False,
                }
                assert [slot["available"] for slot in slots[1:9]] == [
                    True,
                    True,
                    False,
                    False,
                    True,
                    True,
                    False,
                    True,
                ]
                assert slots[-1]["endAt"] == "2026-12-16T17:00:00Z"
                next_day = client.get(path, params={"date": "2026-12-17"}).json()
                assert all(slot["available"] for slot in next_day["slots"])
                other = client.get(
                    f"/api/v1/courts/{second.id}/availability", params={"date": "2026-12-16"}
                ).json()
                assert all(slot["available"] for slot in other["slots"][1:])
                assert (
                    client.get(
                        f"/api/v1/courts/{inactive.id}/availability", params={"date": "2026-12-16"}
                    ).status_code
                    == 404
                )
                past = client.get(path, params={"date": "2026-12-15"})
                assert past.status_code == 422
                assert past.json()["code"] == "BOOKING_DATE_IN_PAST"
                assert client.get(path, params={"date": "not-a-date"}).status_code == 422
                detail = client.get(f"/api/v1/venues/{venue.id}").json()
                assert detail["openingTime"] == "00:00"
            connection.rollback()
    finally:
        engine.dispose()
