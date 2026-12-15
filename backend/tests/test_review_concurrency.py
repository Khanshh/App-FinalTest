from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.core.database import get_db
from app.identity.dependencies import get_current_user
from app.identity.models import User
from app.main import create_app
from app.reviews.models import Review
from app.venue.models import Court, Venue


@pytest.mark.integration
def test_parallel_review_submissions(test_database_url):
    engine = create_engine(test_database_url)
    user_id, venue_id, court_id, booking_id = (uuid4() for _ in range(4))
    now = datetime.now(UTC)
    try:
        with Session(engine) as db, db.begin():
            db.add(User(id=user_id, email=f"{user_id.hex}@gmail.com"))
            db.flush()
            db.add(Venue(id=venue_id, owner_id=user_id, name="Concurrency test"))
            db.flush()
            db.add(Court(id=court_id, venue_id=venue_id, name="Court", hourly_price_vnd=100000))
            db.flush()
            db.add(
                Booking(
                    id=booking_id,
                    booking_code=booking_id.hex,
                    customer_id=user_id,
                    court_id=court_id,
                    start_at=now - timedelta(hours=2),
                    end_at=now - timedelta(hours=1),
                    status="CONFIRMED",
                )
            )

        start = Barrier(2, timeout=10)

        def database():
            with Session(engine) as db:
                # Reserve separate PostgreSQL connections before releasing both requests.
                db.connection()
                start.wait()
                yield db

        app = create_app()
        app.dependency_overrides[get_db] = database
        app.dependency_overrides[get_current_user] = lambda: User(id=user_id)
        with TestClient(app) as client, ThreadPoolExecutor(max_workers=2) as pool:
            path = f"/api/v1/me/bookings/{booking_id}/review"
            futures = [pool.submit(client.post, path, json={"rating": rating}) for rating in (3, 5)]
            responses = sorted(
                (future.result(timeout=20) for future in futures), key=lambda r: r.status_code
            )
        assert [r.status_code for r in responses] == [201, 409]
        assert responses[1].json()["code"] == "ALREADY_REVIEWED"
        with Session(engine) as db:
            saved = db.scalars(select(Review).where(Review.booking_id == booking_id)).one()
            assert str(saved.id) == responses[0].json()["id"]
            assert saved.rating == responses[0].json()["rating"]
    finally:
        with Session(engine) as db, db.begin():
            db.execute(delete(Review).where(Review.booking_id == booking_id))
            for model, key in (
                (Booking, booking_id),
                (Court, court_id),
                (Venue, venue_id),
                (User, user_id),
            ):
                db.execute(delete(model).where(model.id == key))
        engine.dispose()
