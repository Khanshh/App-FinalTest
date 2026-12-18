from collections import defaultdict
from datetime import UTC, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.booking.schemas import AvailabilitySlot

VENUE_TIME_ZONE = ZoneInfo("Asia/Ho_Chi_Minh")
SLOT_DURATION = timedelta(minutes=30)


def _overlap(start: datetime, end: datetime, now: datetime):
    return (
        Booking.start_at < end,
        Booking.end_at > start,
        or_(
            Booking.status.in_(("CONFIRMED", "PENDING_PAYMENT")),
            (Booking.status == "HELD") & (Booking.hold_expires_at > now),
        ),
    )


def occupying_period(court_id: UUID, start: datetime, end: datetime, now: datetime):
    return Booking.court_id == court_id, *_overlap(start, end, now)


def occupied_bookings(court_id: UUID, start: datetime, end: datetime, now: datetime):
    return select(Booking.start_at, Booking.end_at).where(
        *occupying_period(court_id, start, end, now)
    )


def build_slots(
    opens_at: datetime, closes_at: datetime, occupied, now: datetime
) -> list[AvailabilitySlot]:
    slots = []
    start_at = opens_at
    while start_at + SLOT_DURATION <= closes_at:
        end_at = start_at + SLOT_DURATION
        available = start_at > now and not any(
            booked_start < end_at and booked_end > start_at for booked_start, booked_end in occupied
        )
        slots.append(AvailabilitySlot(start_at=start_at, end_at=end_at, available=available))
        start_at = end_at
    return slots


def available_counts_today(
    db: Session, court_hours: dict[UUID, tuple[int, int]], now: datetime
) -> dict[UUID, int]:
    if not court_hours:
        return {}
    day = now.astimezone(VENUE_TIME_ZONE).date()
    midnight = datetime.combine(day, time.min, tzinfo=VENUE_TIME_ZONE).astimezone(UTC)
    periods = db.execute(
        select(Booking.court_id, Booking.start_at, Booking.end_at).where(
            Booking.court_id.in_(court_hours.keys()),
            *_overlap(midnight, midnight + timedelta(days=1), now),
        )
    )
    occupied = defaultdict(list)
    for court_id, start, end in periods:
        occupied[court_id].append((start, end))

    counts = {}
    for court_id, (opening, closing) in court_hours.items():
        slots = build_slots(
            midnight + timedelta(hours=opening),
            midnight + timedelta(hours=closing),
            occupied[court_id],
            now,
        )
        counts[court_id] = sum(slot.available for slot in slots)
    return counts
