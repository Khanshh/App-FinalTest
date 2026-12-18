from dataclasses import dataclass
from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.booking.models import Booking, PaymentAttempt
from app.venue.models import Court, Venue


@dataclass(frozen=True)
class CustomerStats:
    bookings: int = 0
    hours: float = 0
    cancellations: int = 0


@dataclass(frozen=True)
class RecentBooking:
    id: UUID
    venue: str
    time_range: str
    status: str


def customer_stats(
    db: Session, customer_ids: list[UUID], now: datetime
) -> dict[UUID, CustomerStats]:
    if not customer_ids:
        return {}
    duration = func.extract("epoch", Booking.end_at - Booking.start_at)
    rows = db.execute(
        select(
            Booking.customer_id,
            func.count(Booking.id),
            func.sum(duration).filter(Booking.status == "CONFIRMED", Booking.end_at <= now),
            func.count(Booking.id).filter(Booking.status == "CANCELLED"),
        )
        .where(Booking.customer_id.in_(customer_ids))
        .group_by(Booking.customer_id)
    )
    return {
        uid: CustomerStats(count, round(float(seconds or 0) / 3600, 2), cancelled)
        for uid, count, seconds, cancelled in rows
    }


def recent_bookings(db: Session, customer_id: UUID) -> list[RecentBooking]:
    zone = ZoneInfo("Asia/Ho_Chi_Minh")
    rows = db.execute(
        select(Booking, Venue.name)
        .join(Court, Court.id == Booking.court_id)
        .join(Venue, Venue.id == Court.venue_id)
        .where(Booking.customer_id == customer_id)
        .order_by(Booking.created_at.desc(), Booking.id.desc())
        .limit(5)
    )
    return [
        RecentBooking(
            booking.id,
            venue,
            f"{booking.start_at.astimezone(zone):%d/%m/%Y %H:%M} – "
            f"{booking.end_at.astimezone(zone):%H:%M}",
            booking.status,
        )
        for booking, venue in rows
    ]


def owner_totals(db: Session, owner_id: UUID) -> tuple[int, int]:
    owned = select(Booking.id).join(Court).join(Venue).where(Venue.owner_id == owner_id)
    confirmed = db.scalar(
        select(func.count()).select_from(owned.where(Booking.status == "CONFIRMED").subquery())
    )
    revenue = db.scalar(
        select(func.sum(PaymentAttempt.amount_vnd)).where(
            PaymentAttempt.booking_id.in_(owned), PaymentAttempt.status == "PAID"
        )
    )
    return confirmed or 0, revenue or 0
