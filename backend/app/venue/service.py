import json
import unicodedata
from dataclasses import dataclass
from uuid import NAMESPACE_URL, UUID, uuid5

from fastapi.responses import Response
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.booking.availability import available_counts_today
from app.identity.otp import utc_now
from app.media.images import court_cover_response, image_file, image_id
from app.reviews.service import venue_ratings
from app.venue.models import Court, Venue
from app.venue.schemas import (
    CourtType,
    PublicCourtDto,
    PublicVenueDetailDto,
    PublicVenueSummaryDto,
    VenueSearchPageDto,
    VenueSort,
)


class VenueNotFoundError(Exception):
    pass


def court_locations():
    """Court and venue labels for booking history, including inactive courts."""
    return (
        select(
            Court.id.label("court_id"),
            Court.name.label("court_name"),
            Venue.address,
            Venue.contact_phone,
            Venue.id.label("venue_id"),
            Venue.name.label("venue_name"),
        )
        .join(Venue, Venue.id == Court.venue_id)
        .subquery()
    )


def public_venue_conditions():
    return and_(
        Venue.opening_hour.is_not(None),
        Venue.closing_hour.is_not(None),
        Venue.address.is_not(None),
        Venue.contact_phone.is_not(None),
    )


def court_operating_hours(court: Court, venue: Venue) -> tuple[int, int]:
    opening, closing = court.opening_hour, court.closing_hour
    if venue.opening_hour is not None:
        opening = max(opening, venue.opening_hour)
    if venue.closing_hour is not None:
        closing = min(closing, venue.closing_hour)
    return opening, closing


def public_court_conditions():
    return and_(
        Court.is_active.is_(True),
        Court.opening_hour < Venue.closing_hour,
        Court.closing_hour > Venue.opening_hour,
    )


def get_public_court(db: Session, court_id: UUID, *, lock: bool = False) -> tuple[Court, Venue]:
    query = (
        select(Court, Venue)
        .join(Venue, Venue.id == Court.venue_id)
        .where(Court.id == court_id, public_court_conditions(), public_venue_conditions())
    )
    row = db.execute(query.with_for_update(of=[Court, Venue]) if lock else query).one_or_none()
    if row is None:
        raise VenueNotFoundError
    return row[0], row[1]


def get_public_court_hours(db: Session, court_id: UUID) -> tuple[int, int]:
    return court_operating_hours(*get_public_court(db, court_id))


@dataclass(frozen=True)
class VenueChatTarget:
    id: UUID
    owner_id: UUID
    name: str


def create_venue(db: Session, *, owner_id: UUID, name: str) -> Venue:
    venue = Venue(owner_id=owner_id, name=name)
    db.add(venue)
    db.flush()
    return venue


def get_chat_target(db: Session, venue_id: UUID, *, lock: bool = False) -> VenueChatTarget | None:
    query = select(Venue).where(Venue.id == venue_id)
    if lock:
        query = query.with_for_update()
    venue = db.scalar(query)
    if venue is None:
        return None
    return VenueChatTarget(id=venue.id, owner_id=venue.owner_id, name=venue.name)


def get_chat_targets(db: Session, venue_ids: set[UUID]) -> dict[UUID, VenueChatTarget]:
    if not venue_ids:
        return {}
    venues = db.scalars(select(Venue).where(Venue.id.in_(venue_ids))).all()
    return {
        venue.id: VenueChatTarget(id=venue.id, owner_id=venue.owner_id, name=venue.name)
        for venue in venues
    }


@dataclass(frozen=True)
class VenueSearchParams:
    q: str = ""
    max_distance_km: float | None = None
    min_price_vnd: int | None = None
    max_price_vnd: int | None = None
    min_rating: float | None = None
    court_type: CourtType | None = None
    amenities: tuple[str, ...] = ()
    available_only: bool = False
    sort: VenueSort = "relevance"
    page: int = 0
    size: int = 20


def _format_hour(hour: int) -> str:
    return f"{hour:02d}:00"


def _parse_amenities(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip() for part in raw.split(",") if part.strip()]


def _normalize_vi(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value.strip().lower().replace("đ", "d"))
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def _relevance_score(venue: Venue, court_names: list[str], query: str) -> int:
    if not query:
        return 0
    score = 0
    q_norm = _normalize_vi(query)
    name_l = _normalize_vi(venue.name)
    addr_l = _normalize_vi(venue.address or "")
    if name_l == q_norm:
        score += 100
    elif name_l.startswith(q_norm):
        score += 70
    elif q_norm in name_l:
        score += 50
    if any(q_norm in _normalize_vi(cname) for cname in court_names):
        score += 40
    if q_norm in addr_l:
        score += 30
    return score


@dataclass(frozen=True)
class _Metrics:
    rating: float
    reviews: int
    available: int


def _venue_metrics(
    db: Session, venues, courts_by_venue: dict[UUID, list[Court]]
) -> dict[UUID, _Metrics]:
    ratings = venue_ratings(db, list(courts_by_venue))
    hours = {
        court.id: court_operating_hours(court, venue)
        for venue in venues
        for court in courts_by_venue.get(venue.id, [])
    }
    counts = available_counts_today(db, hours, utc_now())
    return {
        venue_id: _Metrics(*ratings.get(venue_id, (0.0, 0)), sum(counts[c.id] for c in courts))
        for venue_id, courts in courts_by_venue.items()
    }


def _court_photo_url(court_id: UUID, asset_id: UUID) -> str:
    return f"/api/v1/venues/courts/{court_id}/images/{asset_id}"


def _cover_thumbnail_id(asset_id: UUID) -> UUID:
    return uuid5(NAMESPACE_URL, f"shuttle/court-cover/{asset_id}")


def _court_photos(court: Court) -> dict[UUID, str]:
    try:
        photos = json.loads(court.image_urls or "[]")
    except json.JSONDecodeError:
        return {}
    if not isinstance(photos, list):
        return {}
    return {
        asset_id: _court_photo_url(court.id, asset_id)
        for url in photos
        if isinstance(url, str) and (asset_id := image_id(url))
    }


def public_court_photo(db: Session, court_id: UUID, asset_id: UUID) -> Response:
    court, venue = get_public_court(db, court_id)
    photos = _court_photos(court)
    if asset_id in photos:
        return image_file(db, venue.owner_id, asset_id, "court")
    for original_id in photos:
        if asset_id == _cover_thumbnail_id(original_id):
            return court_cover_response(db, venue.owner_id, original_id)
    raise VenueNotFoundError


def _build_summary(
    venue: Venue,
    courts: list[Court],
    query: str,
    metrics: _Metrics,
    *,
    thumbnail_cover: bool = False,
) -> PublicVenueSummaryDto:
    prices = [court.hourly_price_vnd for court in courts]
    q_norm = _normalize_vi(query) if query else ""
    matched_courts = (
        [court.name for court in courts if q_norm and q_norm in _normalize_vi(court.name)]
        if q_norm
        else []
    )
    return PublicVenueSummaryDto(
        coverUrl=next(
            (
                _court_photo_url(court.id, _cover_thumbnail_id(asset_id))
                if thumbnail_cover
                else url
                for court in courts
                for asset_id, url in _court_photos(court).items()
            ),
            None,
        ),
        id=venue.id,
        name=venue.name,
        address=venue.address or "",
        contactPhone=venue.contact_phone or "",
        description=venue.description,
        courtType=venue.court_type,  # type: ignore[arg-type]
        amenities=_parse_amenities(venue.amenities),
        rating=metrics.rating,
        reviewCount=metrics.reviews,
        distanceKm=venue.distance_km,
        minPriceVnd=str(min(prices)),
        maxPriceVnd=str(max(prices)),
        activeCourtCount=len(courts),
        availableSlotsToday=metrics.available,
        openingTime=_format_hour(venue.opening_hour if venue.opening_hour is not None else 6),
        closingTime=_format_hour(venue.closing_hour if venue.closing_hour is not None else 22),
        matchedCourtNames=matched_courts,
    )


def search_public_venues(db: Session, params: VenueSearchParams) -> VenueSearchPageDto:
    # Chỉ lấy cơ sở đã cấu hình giờ mở cửa hợp lệ và có ít nhất một sân đang hoạt động
    venues = db.scalars(select(Venue).where(public_venue_conditions())).all()
    if not venues:
        return VenueSearchPageDto(items=[], page=params.page, size=params.size, totalElements=0)

    venue_ids = [venue.id for venue in venues]
    active_courts = db.scalars(
        select(Court)
        .join(Venue, Venue.id == Court.venue_id)
        .where(Court.venue_id.in_(venue_ids), public_court_conditions())
        .order_by(Court.name.asc(), Court.id.asc())
    ).all()

    courts_by_venue: dict[UUID, list[Court]] = {}
    for court in active_courts:
        courts_by_venue.setdefault(court.venue_id, []).append(court)

    metrics = _venue_metrics(db, venues, courts_by_venue)
    query = params.q.strip().lower()
    required_amenities = [item.strip().lower() for item in params.amenities if item.strip()]

    candidates: list[tuple[Venue, list[Court], int]] = []
    for venue in venues:
        courts = courts_by_venue.get(venue.id, [])
        if not courts:
            continue

        court_names = [court.name for court in courts]
        if query:
            q_norm = _normalize_vi(query)
            matches_text = (
                q_norm in _normalize_vi(venue.name)
                or q_norm in _normalize_vi(venue.address or "")
                or any(q_norm in _normalize_vi(cname) for cname in court_names)
            )
            if not matches_text:
                continue

        if (
            params.max_distance_km is not None
            and not 0 < venue.distance_km <= params.max_distance_km
        ):
            continue

        min_price = min(court.hourly_price_vnd for court in courts)
        max_price = max(court.hourly_price_vnd for court in courts)
        if params.min_price_vnd is not None and max_price < params.min_price_vnd:
            continue
        if params.max_price_vnd is not None and min_price > params.max_price_vnd:
            continue

        if params.min_rating is not None and metrics[venue.id].rating < params.min_rating:
            continue

        if params.court_type is not None and venue.court_type != params.court_type:
            continue

        if required_amenities:
            venue_amenities = {item.lower() for item in _parse_amenities(venue.amenities)}
            if not all(req in venue_amenities for req in required_amenities):
                continue

        if params.available_only and metrics[venue.id].available <= 0:
            continue

        score = _relevance_score(venue, court_names, query)
        candidates.append((venue, courts, score))

    if params.sort == "price_asc":
        candidates.sort(
            key=lambda item: (
                min(c.hourly_price_vnd for c in item[1]),
                item[0].name.lower(),
                item[0].id,
            )
        )
    elif params.sort == "price_desc":
        candidates.sort(
            key=lambda item: (
                -min(c.hourly_price_vnd for c in item[1]),
                item[0].name.lower(),
                item[0].id,
            )
        )
    elif params.sort == "rating_desc":
        candidates.sort(
            key=lambda item: (
                -metrics[item[0].id].rating,
                -metrics[item[0].id].reviews,
                item[0].name.lower(),
                item[0].id,
            )
        )
    elif params.sort == "distance_asc":
        candidates.sort(
            key=lambda item: (item[0].distance_km or float("inf"), item[0].name.lower(), item[0].id)
        )
    else:
        candidates.sort(
            key=lambda item: (
                -item[2],
                -metrics[item[0].id].rating,
                item[0].distance_km or float("inf"),
                item[0].name.lower(),
                item[0].id,
            )
        )

    total = len(candidates)
    start = params.page * params.size
    end = start + params.size
    page_items = [
        _build_summary(venue, courts, query, metrics[venue.id], thumbnail_cover=True)
        for venue, courts, _ in candidates[start:end]
    ]
    return VenueSearchPageDto(
        items=page_items, page=params.page, size=params.size, totalElements=total
    )


def get_public_venue_detail(db: Session, venue_id: UUID) -> PublicVenueDetailDto:
    venue = db.get(Venue, venue_id)
    if (
        venue is None
        or venue.opening_hour is None
        or venue.closing_hour is None
        or venue.address is None
        or venue.contact_phone is None
    ):
        raise VenueNotFoundError

    courts = db.scalars(
        select(Court)
        .join(Venue, Venue.id == Court.venue_id)
        .where(Court.venue_id == venue.id, public_court_conditions())
        .order_by(Court.name.asc(), Court.id.asc())
    ).all()
    if not courts:
        raise VenueNotFoundError

    metrics = _venue_metrics(db, [venue], {venue.id: list(courts)})
    summary = _build_summary(venue, list(courts), "", metrics[venue.id])
    court_details = []
    for court in courts:
        opening, closing = court_operating_hours(court, venue)
        court_details.append(
            PublicCourtDto(
                imageUrls=list(_court_photos(court).values()),
                id=court.id,
                venueId=court.venue_id,
                name=court.name,
                description=court.description,
                hourlyPriceVnd=str(court.hourly_price_vnd),
                openingTime=_format_hour(opening),
                closingTime=_format_hour(closing),
            )
        )
    return PublicVenueDetailDto(**summary.model_dump(), courts=court_details)


def is_public_venue(db: Session, venue_id: UUID) -> bool:
    return (
        db.scalar(
            select(Venue.id)
            .join(Court, Court.venue_id == Venue.id)
            .where(Venue.id == venue_id, public_venue_conditions(), public_court_conditions())
            .limit(1)
        )
        is not None
    )
