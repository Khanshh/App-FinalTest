import json
from datetime import date as date_cls
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.account.service import (
    ResourceNotFoundError,
    ValidationRuleError,
    require_owner,
)
from app.booking.schemas import (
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
from app.identity.models import User
from app.identity.otp import utc_now
from app.venue.models import Court, Venue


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
        imageUrls=_parse_json_list(court.image_urls),
        updatedAt=court.updated_at,
    )


def _to_venue_summary(venue: Venue, courts: list[Court]) -> OwnerVenueSummaryDto:
    active_count = sum(1 for court in courts if court.is_active)
    return OwnerVenueSummaryDto(
        id=venue.id,
        name=venue.name,
        address=venue.address,
        district=_extract_district(venue.address),
        contactPhone=venue.contact_phone,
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
            occupancyPercent=0,
        )

    venue_ids = [venue.id for venue in venues]
    courts = db.scalars(
        select(Court).where(Court.venue_id.in_(venue_ids)).order_by(Court.created_at.asc(), Court.id)
    ).all()
    courts_by_venue: dict[UUID, list[Court]] = {vid: [] for vid in venue_ids}
    for court in courts:
        courts_by_venue[court.venue_id].append(court)

    return OwnerVenuesOverviewDto(
        venues=[_to_venue_summary(venue, courts_by_venue[venue.id]) for venue in venues],
        totalBookingsCount=0,
        totalRevenueVnd="0",
        occupancyPercent=0,
    )


def get_owner_venue_schedule(
    db: Session,
    user: User,
    venue_id: UUID,
    booking_date: str | None = None,
    court_id: UUID | None = None,
) -> OwnerVenueScheduleDto:
    venue = _get_owned_venue(db, user, venue_id)
    target_date = booking_date or date_cls.today().isoformat()
    try:
        date_cls.fromisoformat(target_date)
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
    if selected_court is not None:
        open_hour = selected_court.opening_hour
        close_hour = selected_court.closing_hour
        current = open_hour * 60
        end_limit = close_hour * 60
        while current < end_limit:
            slots.append(
                OwnerScheduleSlotDto(
                    time=_format_minutes(current),
                    endTime=_format_minutes(current + 30),
                    status="AVAILABLE",
                    priceVnd=str(selected_court.hourly_price_vnd),
                )
            )
            current += 30

    return OwnerVenueScheduleDto(
        venue=venue_summary,
        date=target_date,
        selectedCourtId=selected_court.id if selected_court else None,
        courts=[_to_court_dto(court) for court in courts],
        stats=OwnerDailyStatsDto(
            bookingsCount=0,
            averageRevenueVnd="0",
            occupancyPercent=0,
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
    _ = booking_id
    # Chờ bảng bookings từ module Đặt sân khi nhóm tích hợp
    raise ResourceNotFoundError
