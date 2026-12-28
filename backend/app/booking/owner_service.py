import json
from datetime import date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.account.service import (
    ResourceNotFoundError,
    ValidationRuleError,
    require_owner,
)
from app.booking.availability import occupying_period
from app.booking.models import Booking, PaymentAttempt
from app.booking.schemas import (
    BookingTimelineEventDto,
    OwnerBookingDetailDto,
    OwnerCourtCreateRequest,
    OwnerCourtDto,
    OwnerCourtUpdateRequest,
    OwnerDailyStatsDto,
    OwnerScheduleSlotDto,
    OwnerVenueScheduleDto,
    OwnerVenuesOverviewDto,
    OwnerVenueSummaryDto,
)
from app.booking.statistics import owner_totals
from app.identity.models import User, UserRole
from app.identity.sessions import utc_now
from app.media.images import image_id, require_images
from app.venue.models import Court, Venue
from app.venue.service import court_operating_hours

VENUE_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def _parse_json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(item) for item in parsed if isinstance(item, str)]
    except json.JSONDecodeError:
        pass
    return []


def _extract_district(address: str) -> str:
    parts = [part.strip() for part in address.split(",") if part.strip()]
    if len(parts) >= 2:
        return parts[-1]
    return address.strip()


def _format_minutes(total_minutes: int) -> str:
    hours = total_minutes // 60
    minutes = total_minutes % 60
    return f"{hours:02d}:{minutes:02d}"


def _to_court_dto(court: Court) -> OwnerCourtDto:
    return OwnerCourtDto(
        id=court.id,
        venueId=court.venue_id,
        name=court.name,
        courtCategory=court.court_category,
        description=court.description,
        hourlyPriceVnd=str(court.hourly_price_vnd),
        openingHour=court.opening_hour,
        closingHour=court.closing_hour,
        isActive=court.is_active,
        imageUrls=[url for url in _parse_json_list(court.image_urls) if image_id(url)],
        updatedAt=court.updated_at,
    )


def _to_venue_summary(venue: Venue, courts: list[Court]) -> OwnerVenueSummaryDto:
    active_count = sum(1 for court in courts if court.is_active)
    return OwnerVenueSummaryDto(
        id=venue.id,
        name=venue.name,
        address=venue.address or "",
        district=_extract_district(venue.address or ""),
        contactPhone=venue.contact_phone or "",
        courtCount=len(courts),
        activeCourtCount=active_count,
        isActive=active_count > 0,
        openingHour=venue.opening_hour if venue.opening_hour is not None else 6,
        closingHour=venue.closing_hour if venue.closing_hour is not None else 22,
    )


def _get_owned_venue(db: Session, user: User, venue_id: UUID) -> Venue:
    require_owner(db, user)
    venue = db.get(Venue, venue_id)
    if venue is None or venue.owner_id != user.id:
        raise ResourceNotFoundError
    return venue


def list_owner_venues(db: Session, user: User) -> OwnerVenuesOverviewDto:
    require_owner(db, user)
    venues = db.scalars(
        select(Venue).where(Venue.owner_id == user.id).order_by(Venue.created_at.asc(), Venue.id)
    ).all()
    if not venues:
        return OwnerVenuesOverviewDto(
            venues=[],
            totalBookingsCount=0,
            totalRevenueVnd="0",
            occupancyPercent=None,
        )

    venue_ids = [venue.id for venue in venues]
    courts = db.scalars(
        select(Court)
        .where(Court.venue_id.in_(venue_ids))
        .order_by(Court.created_at.asc(), Court.id)
    ).all()
    courts_by_venue: dict[UUID, list[Court]] = {vid: [] for vid in venue_ids}
    for court in courts:
        courts_by_venue[court.venue_id].append(court)

    confirmed, revenue = owner_totals(db, user.id)
    return OwnerVenuesOverviewDto(
        venues=[_to_venue_summary(venue, courts_by_venue[venue.id]) for venue in venues],
        totalBookingsCount=confirmed or 0,
        totalRevenueVnd=str(revenue or 0),
        occupancyPercent=None,
    )


def get_owner_venue_schedule(
    db: Session,
    user: User,
    venue_id: UUID,
    booking_date: str | None = None,
    court_id: UUID | None = None,
) -> OwnerVenueScheduleDto:
    venue = _get_owned_venue(db, user, venue_id)
    now = utc_now()
    try:
        day = date.fromisoformat(booking_date) if booking_date else now.astimezone(VENUE_TZ).date()
    except ValueError as exc:
        raise ValidationRuleError("Ngày xem lịch phải theo định dạng YYYY-MM-DD.") from exc

    courts = db.scalars(
        select(Court).where(Court.venue_id == venue.id).order_by(Court.created_at.asc(), Court.id)
    ).all()
    venue_summary = _to_venue_summary(venue, courts)

    selected_court: Court | None = None
    if court_id is not None:
        selected_court = next((c for c in courts if c.id == court_id), None)
        if selected_court is None:
            raise ResourceNotFoundError
    elif courts:
        selected_court = courts[0]

    slots: list[OwnerScheduleSlotDto] = []
    confirmed_ids: list[UUID] = []
    booked_slots = 0
    revenue = 0
    operating_slots = 0
    if selected_court is not None:
        open_hour, close_hour = court_operating_hours(selected_court, venue)
        midnight = datetime.combine(day, time.min, VENUE_TZ)
        bookings = db.execute(
            select(Booking, User.full_name)
            .join(User, User.id == Booking.customer_id)
            .where(
                *occupying_period(
                    selected_court.id,
                    midnight,
                    midnight + timedelta(days=1),
                    now,
                )
            )
            .order_by(Booking.start_at, Booking.id)
        ).all()
        confirmed_ids = [booking.id for booking, _ in bookings if booking.status == "CONFIRMED"]
        if confirmed_ids:
            revenue = (
                db.scalar(
                    select(func.sum(PaymentAttempt.amount_vnd)).where(
                        PaymentAttempt.booking_id.in_(confirmed_ids),
                        PaymentAttempt.status == "PAID",
                    )
                )
                or 0
            )
        for current in range(0, 24 * 60, 30):
            start = midnight + timedelta(minutes=current)
            end = start + timedelta(minutes=30)
            in_hours = selected_court.is_active and open_hour * 60 <= current < close_hour * 60
            occupied = next(
                (
                    (booking, name)
                    for booking, name in bookings
                    if booking.start_at < end and booking.end_at > start
                ),
                None,
            )
            booking, name = occupied if occupied else (None, None)
            if not in_hours and booking is None:
                continue
            confirmed_booking = (
                booking if booking is not None and booking.status == "CONFIRMED" else None
            )
            if in_hours:
                operating_slots += 1
                if booking is not None:
                    booked_slots += 1
            slots.append(
                OwnerScheduleSlotDto(
                    time=_format_minutes(current),
                    endTime=_format_minutes(current + 30),
                    status="BOOKED" if booking is not None else "AVAILABLE",
                    priceVnd=str(selected_court.hourly_price_vnd),
                    bookingId=confirmed_booking.id if confirmed_booking else None,
                    bookingCode=confirmed_booking.booking_code if confirmed_booking else None,
                    customerName=name if confirmed_booking else None,
                )
            )

    return OwnerVenueScheduleDto(
        venue=venue_summary,
        date=day.isoformat(),
        selectedCourtId=selected_court.id if selected_court else None,
        courts=[_to_court_dto(court) for court in courts],
        stats=OwnerDailyStatsDto(
            bookingsCount=len(confirmed_ids),
            averageRevenueVnd=str(revenue // len(confirmed_ids) if confirmed_ids else 0),
            occupancyPercent=round(booked_slots * 100 / operating_slots) if operating_slots else 0,
        ),
        slots=slots,
    )


def create_owner_court(
    db: Session, user: User, venue_id: UUID, body: OwnerCourtCreateRequest
) -> OwnerCourtDto:
    venue = _get_owned_venue(db, user, venue_id)
    if body.openingHour >= body.closingHour:
        raise ValidationRuleError("Giờ đóng cửa phải sau giờ mở cửa.")

    now = utc_now()
    try:
        require_images(db, user.id, body.imageUrls, "court")
        court = Court(
            venue_id=venue.id,
            name=body.name,
            court_category=body.courtCategory.strip(),
            description=body.description.strip() if body.description else None,
            hourly_price_vnd=int(body.hourlyPriceVnd),
            opening_hour=body.openingHour,
            closing_hour=body.closingHour,
            image_urls=json.dumps(body.imageUrls, ensure_ascii=False),
            is_active=body.isActive,
            created_at=now,
            updated_at=now,
        )
        db.add(court)
        db.flush()
        dto = _to_court_dto(court)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def update_owner_court(
    db: Session, user: User, venue_id: UUID, court_id: UUID, body: OwnerCourtUpdateRequest
) -> OwnerCourtDto:
    venue = _get_owned_venue(db, user, venue_id)
    fields = body.model_fields_set
    if not fields:
        raise ValidationRuleError("Cần cung cấp ít nhất một trường để cập nhật sân.")

    now = utc_now()
    try:
        court = db.get(Court, court_id)
        if court is None or court.venue_id != venue.id:
            raise ResourceNotFoundError

        next_open = (
            body.openingHour
            if "openingHour" in fields and body.openingHour is not None
            else court.opening_hour
        )
        next_close = (
            body.closingHour
            if "closingHour" in fields and body.closingHour is not None
            else court.closing_hour
        )
        if next_open >= next_close:
            raise ValidationRuleError("Giờ đóng cửa phải sau giờ mở cửa.")

        if "name" in fields and body.name is not None:
            cleaned_name = body.name.strip()
            if not cleaned_name:
                raise ValidationRuleError("Tên sân không được để trống.")
            court.name = cleaned_name
        if "courtCategory" in fields and body.courtCategory is not None:
            court.court_category = body.courtCategory.strip()
        if "description" in fields:
            court.description = body.description.strip() if body.description else None
        if "hourlyPriceVnd" in fields and body.hourlyPriceVnd is not None:
            digits = body.hourlyPriceVnd.replace(".", "").replace(",", "").strip()
            if not digits.isdigit() or int(digits) <= 0:
                raise ValidationRuleError("Giá mỗi giờ phải là số nguyên dương.")
            court.hourly_price_vnd = int(digits)
        court.opening_hour = next_open
        court.closing_hour = next_close
        if "isActive" in fields and body.isActive is not None:
            court.is_active = body.isActive
        if "imageUrls" in fields and body.imageUrls is not None:
            require_images(db, user.id, body.imageUrls, "court")
            court.image_urls = json.dumps(body.imageUrls, ensure_ascii=False)
        court.updated_at = now
        db.flush()
        dto = _to_court_dto(court)
        db.commit()
        return dto
    except Exception:
        db.rollback()
        raise


def get_owner_booking_detail(db: Session, user: User, booking_id: UUID) -> OwnerBookingDetailDto:
    require_owner(db, user)
    row = db.execute(
        select(Booking, Court, Venue, User)
        .join(Court, Court.id == Booking.court_id)
        .join(Venue, Venue.id == Court.venue_id)
        .join(User, User.id == Booking.customer_id)
        .where(
            Booking.id == booking_id,
            Venue.owner_id == user.id,
            Booking.status.in_(("CONFIRMED", "CANCELLED")),
        )
    ).one_or_none()
    if row is None:
        raise ResourceNotFoundError
    booking, court, venue, customer = row
    paid_at = db.scalar(
        select(func.max(PaymentAttempt.paid_at)).where(
            PaymentAttempt.booking_id == booking.id, PaymentAttempt.status == "PAID"
        )
    )
    timeline = [
        BookingTimelineEventDto(key="BOOKED", label="Khách đặt sân", timestamp=booking.created_at)
    ]
    if paid_at is not None:
        timeline.append(
            BookingTimelineEventDto(key="PAID", label="Thanh toán thành công", timestamp=paid_at)
        )
    if booking.cancelled_at is not None:
        timeline.append(
            BookingTimelineEventDto(
                key="CANCELLED",
                label="Khách hủy lịch · Không hoàn tiền",
                timestamp=booking.cancelled_at,
            )
        )
    starts = booking.start_at.astimezone(VENUE_TZ)
    ends = booking.end_at.astimezone(VENUE_TZ)
    return OwnerBookingDetailDto(
        id=booking.id,
        bookingCode=booking.booking_code,
        status=booking.status,
        paymentStatus="PAID" if paid_at is not None else "UNKNOWN",
        customerName=customer.full_name or "Khách đặt sân",
        customerPhone=customer.phone or "",
        venueId=venue.id,
        venueName=venue.name,
        courtId=court.id,
        courtName=court.name,
        courtCategory=court.court_category,
        bookingDate=starts.date().isoformat(),
        startTime=starts.strftime("%H:%M"),
        endTime=ends.strftime("%H:%M"),
        playerCount=booking.player_count,
        totalPriceVnd=str(booking.total_vnd) if booking.total_vnd is not None else None,
        customerNote=None,
        timeline=timeline,
    )


def owner_booking_customer(
    db: Session, owner_id: UUID, booking_id: UUID, venue_id: UUID
) -> UUID | None:
    """Resolve a chat recipient only from a booking visible to this venue's owner."""
    return db.scalar(
        select(Booking.customer_id)
        .join(Court, Court.id == Booking.court_id)
        .join(Venue, Venue.id == Court.venue_id)
        .join(UserRole, UserRole.user_id == Venue.owner_id)
        .where(
            Booking.id == booking_id,
            Booking.status.in_(("CONFIRMED", "CANCELLED")),
            Venue.id == venue_id,
            Venue.owner_id == owner_id,
            UserRole.role_code == "OWNER",
        )
        .with_for_update(read=True, of=[Booking, UserRole])
    )
