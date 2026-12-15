"""Sample bookings and review photos from the supplied mobile design."""

from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.media.models import MediaAsset
from app.media.storage import asset_path, persist_image
from app.reviews.models import Review, ReviewMedia, ReviewTag, ReviewTagLink
from app.venue.models import Court, Venue


def seed_design(db: Session, customer_id, owner_id):
    def key(name):
        return uuid5(NAMESPACE_URL, f"shuttle/test/booking-design/{name}")

    for venue, courts in (("Tân Bình Arena", (2, 3)), ("Phú Nhuận Sport", (1,))):
        if not db.get(Venue, key(venue)):
            db.add(Venue(id=key(venue), owner_id=owner_id, name=venue))
            db.flush()
        for n in courts:
            if not db.get(Court, key(f"court-{n}")):
                db.add(
                    Court(
                        id=key(f"court-{n}"),
                        venue_id=key(venue),
                        name=f"Sân {n}",
                        hourly_price_vnd=100000,
                    )
                )
    db.flush()
    zone = timezone(timedelta(hours=7))
    now = datetime.now(zone)
    first_day = now.date() + timedelta(days=int(now.hour >= 18))

    def booking(code, court, days, hour, status="CONFIRMED", cancelled=None):
        start = datetime.combine(first_day + timedelta(days=days), time(hour), tzinfo=zone)
        entry = db.get(Booking, key(code))
        if entry is None:
            entry = Booking(
                id=key(code),
                booking_code=f"UI-{code}",
                customer_id=customer_id,
                court_id=key(f"court-{court}"),
                status=status,
            )
            db.add(entry)
        entry.start_at = start
        entry.end_at = start + timedelta(minutes=90)
        entry.cancelled_at = now - cancelled if cancelled else None

    for code, court, days, hour, status, since in (
        ("TB3", 3, 0, 18, "CONFIRMED", timedelta(hours=2)),
        ("PN1", 1, 4, 7, "CONFIRMED", timedelta(days=4)),
        ("TB2", 2, 6, 19, "PENDING_PAYMENT", timedelta(days=6)),
    ):
        booking(code, court, days, hour, status)
        booking(f"CANCEL-{code}", court, days, hour, "CANCELLED", since)
    booking("REVIEW-5", 2, -6, 14)
    booking("OPEN-PN", 1, -9, 19)
    booking("REVIEW-4", 3, -13, 7)
    booking("OPEN-TB", 2, -16, 14)
    db.flush()
    for code, rating, comment in (
        (
            "REVIEW-5",
            5,
            "Sân thảm mới, đèn sáng đều, nhân viên dọn sân đúng giờ. Bãi xe rộng, sẽ quay lại cùng đội.",
        ),
        ("REVIEW-4", 4, "Thảm tốt, nhân viên thân thiện"),
    ):
        if not db.get(Review, key("rated-" + code)):
            db.add(
                Review(
                    id=key("rated-" + code),
                    booking_id=key(code),
                    author_id=customer_id,
                    rating=rating,
                    comment=comment,
                    is_anonymous=False,
                )
            )
    db.flush()
    review_id = key("rated-REVIEW-5")
    for label in ("Sân sạch sẽ", "Đèn sáng tốt", "Bãi xe rộng"):
        tag = db.execute(select(ReviewTag.id).where(ReviewTag.label == label)).scalar_one()
        if not db.get(ReviewTagLink, (review_id, tag)):
            db.add(ReviewTagLink(review_id=review_id, tag_id=tag))
    for n in (1, 2):
        asset_id = key(f"photo-{n}")
        storage_key = f"{asset_id.hex[:2]}/{asset_id.hex}"
        data = (Path(__file__).parent / "fixtures" / "booking" / f"review-{n}.jpg").read_bytes()
        if not asset_path(storage_key).exists():
            persist_image(storage_key, data)
        if not db.get(MediaAsset, asset_id):
            db.add(
                MediaAsset(
                    id=asset_id,
                    uploaded_by=customer_id,
                    storage_key=storage_key,
                    mime_type="image/jpeg",
                    size_bytes=len(data),
                )
            )
            db.flush()
        if not db.get(ReviewMedia, (review_id, asset_id)):
            db.add(ReviewMedia(review_id=review_id, media_id=asset_id, sort_order=n))
