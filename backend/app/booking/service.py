from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import and_, case, func, select, true
from sqlalchemy.orm import Session

from app.booking.models import Booking
from app.booking.schemas import (
    AvailabilitySlot,
    BookingDetail,
    BookingItem,
    BookingPage,
    BookingTab,
    CourtAvailability,
    ReviewSummary,
)
from app.core.problems import ApiProblem
from app.reviews.service import customer_review_summaries
from app.venue.service import VenueNotFoundError, court_locations, get_public_court_hours

VENUE_TIME_ZONE = ZoneInfo("Asia/Ho_Chi_Minh")
SLOT_DURATION = timedelta(minutes=30)


def get_court_availability(
    db: Session, court_id: UUID, day: date, now: datetime
) -> CourtAvailability:
    if day < now.astimezone(VENUE_TIME_ZONE).date():
        raise ApiProblem(422, "BOOKING_DATE_IN_PAST", "Không thể chọn ngày đã qua.")
    try:
        opening_hour, closing_hour = get_public_court_hours(db, court_id)
    except VenueNotFoundError:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy sân nhận đặt.") from None

    midnight = datetime.combine(day, time.min, tzinfo=VENUE_TIME_ZONE)
    opens_at = (midnight + timedelta(hours=opening_hour)).astimezone(UTC)
    closes_at = (midnight + timedelta(hours=closing_hour)).astimezone(UTC)
    occupied = db.execute(
        select(Booking.start_at, Booking.end_at).where(
            Booking.court_id == court_id,
            Booking.status != "CANCELLED",
            Booking.start_at < closes_at,
            Booking.end_at > opens_at,
        )
    ).all()

    slots = []
    start_at = opens_at
    while start_at + SLOT_DURATION <= closes_at:
        end_at = start_at + SLOT_DURATION
        available = start_at > now and not any(
            booked_start < end_at and booked_end > start_at for booked_start, booked_end in occupied
        )
        slots.append(AvailabilitySlot(start_at=start_at, end_at=end_at, available=available))
        start_at = end_at
    return CourtAvailability(court_id=court_id, date=day, slots=slots)


def customer_booking_detail(db: Session, customer_id: UUID, booking_id: UUID) -> BookingDetail:
    courts = court_locations()
    query = (
        select(Booking.booking_code, Booking.start_at, Booking.end_at, Booking.status, courts)
        .join_from(Booking, courts, courts.c.court_id == Booking.court_id)
        .where(Booking.id == booking_id, Booking.customer_id == customer_id)
    )
    row = db.execute(query).mappings().one_or_none()
    if row is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy lịch đặt.")
    return BookingDetail.model_validate(row)


def cancel_customer_booking(
    db: Session, customer_id: UUID, booking_id: UUID, now: datetime
) -> BookingDetail:
    booking = db.scalar(
        select(Booking)
        .where(Booking.id == booking_id, Booking.customer_id == customer_id)
        .with_for_update()
    )
    if booking is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy lịch đặt.")
    if booking.status == "CANCELLED":
        raise ApiProblem(409, "BOOKING_ALREADY_CANCELLED", "Lịch đặt này đã được hủy trước đó.")
    if booking.status != "CONFIRMED":
        raise ApiProblem(409, "BOOKING_NOT_CANCELLABLE", "Chỉ có thể hủy lịch đã xác nhận.")
    booking.status = "CANCELLED"
    booking.cancelled_at = now
    db.commit()
    return customer_booking_detail(db, customer_id, booking_id)


def list_customer_bookings(
    db: Session,
    customer_id: UUID,
    *,
    now: datetime,
    tab: BookingTab,
    pending_only: bool,
    page: int,
    size: int,
) -> BookingPage:
    reviews = customer_review_summaries(customer_id)
    history = (
        select(
            Booking.id,
            Booking.booking_code,
            Booking.court_id,
            Booking.start_at,
            Booking.end_at,
            Booking.status,
            Booking.cancelled_at,
            reviews.c.review_id,
            reviews.c.rating,
            reviews.c.comment,
            case(
                (Booking.status == "CANCELLED", "cancelled"),
                (Booking.end_at <= now, "past"),
                else_="upcoming",
            ).label("tab"),
            and_(
                Booking.status == "CONFIRMED", Booking.end_at <= now, reviews.c.review_id.is_(None)
            ).label("can_review"),
        )
        .outerjoin(reviews, reviews.c.booking_id == Booking.id)
        .where(Booking.customer_id == customer_id)
        .cte("history")
    )

    matches = history.c.tab == tab
    if pending_only:
        matches = and_(matches, history.c.can_review)
    totals = select(
        func.count().filter(matches).label("total_elements"),
        func.count().filter(history.c.can_review).label("pending_review_count"),
    ).subquery()
    sort_time = history.c.cancelled_at if tab == "cancelled" else history.c.start_at
    order = sort_time.asc() if tab == "upcoming" else sort_time.desc()
    entries = (
        select(history)
        .where(matches)
        .order_by(order, history.c.id)
        .offset(page * size)
        .limit(size)
        .subquery()
    )
    courts = court_locations()
    # Keep the totals row even for an empty page. Counts and rows share one database snapshot.
    sort_column = entries.c.cancelled_at if tab == "cancelled" else entries.c.start_at
    query = (
        select(totals, entries, courts.c.venue_id, courts.c.venue_name, courts.c.court_name)
        .select_from(
            totals.outerjoin(entries, true()).outerjoin(
                courts, courts.c.court_id == entries.c.court_id
            )
        )
        .order_by(sort_column.asc() if tab == "upcoming" else sort_column.desc(), entries.c.id)
    )
    rows = db.execute(query).mappings().all()
    items = []
    for row in rows:
        if row.id is not None:
            review = (
                ReviewSummary(id=row.review_id, rating=row.rating, comment=row.comment)
                if row.review_id
                else None
            )
            items.append(BookingItem(**row, review=review))
    return BookingPage(
        items=items,
        page=page,
        size=size,
        total_elements=rows[0].total_elements,
        pending_review_count=rows[0].pending_review_count,
    )
