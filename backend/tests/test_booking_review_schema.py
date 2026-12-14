from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, insert
from sqlalchemy.exc import IntegrityError

from app.booking.models import Booking
from app.identity.models import User
from app.media.models import MediaAsset
from app.reviews.models import Review, ReviewMedia, ReviewTag, ReviewTagLink
from app.venue.models import Court, Venue


@pytest.mark.integration
def test_booking_review_constraints(test_database_url):
    engine = create_engine(test_database_url)
    try:
        with engine.connect() as db:

            def add(model, **values):
                return db.execute(insert(model).values(**values)).inserted_primary_key[0]

            owner = add(User, email=f"{uuid4()}@gmail.com")
            customer = add(User, email=f"{uuid4()}@gmail.com")
            venue = add(Venue, owner_id=owner, name="Test")
            court = add(Court, venue_id=venue, name="Test court", hourly_price_vnd=100000)
            end = datetime.now(UTC)
            booking = add(
                Booking,
                booking_code=uuid4().hex,
                customer_id=customer,
                court_id=court,
                start_at=end - timedelta(hours=1),
                end_at=end,
                status="CONFIRMED",
            )
            for author, rating in [(owner, 5), (customer, 0), (customer, 6)]:
                with pytest.raises(IntegrityError), db.begin_nested():
                    add(Review, booking_id=booking, author_id=author, rating=rating)
            review = add(Review, booking_id=booking, author_id=customer, rating=5)
            with pytest.raises(IntegrityError), db.begin_nested():
                add(Review, booking_id=booking, author_id=customer, rating=1)
            tag = add(ReviewTag, label=uuid4().hex, sort_order=1)
            add(ReviewTagLink, review_id=review, tag_id=tag)
            for mime, limit in [("image/png", 5 * 1024**2), ("video/mp4", 30 * 1024**2)]:
                media = {"uploaded_by": customer, "mime_type": mime, "storage_key": uuid4().hex}
                with pytest.raises(IntegrityError), db.begin_nested():
                    add(MediaAsset, **media, size_bytes=limit + 1)
                media_id = add(MediaAsset, **media, size_bytes=limit)
                with pytest.raises(IntegrityError), db.begin_nested():
                    add(ReviewMedia, review_id=review, media_id=media_id, sort_order=6)
                add(
                    ReviewMedia,
                    review_id=review,
                    media_id=media_id,
                    sort_order=1 if mime == "image/png" else 2,
                )
    finally:
        engine.dispose()
