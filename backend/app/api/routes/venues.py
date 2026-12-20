from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.otp import problem
from app.core.database import get_db
from app.venue.schemas import CourtType, PublicVenueDetailDto, VenueSearchPageDto, VenueSort
from app.venue.service import (
    VenueNotFoundError,
    VenueSearchParams,
    get_public_venue_detail,
    public_court_photo,
    search_public_venues,
)

router = APIRouter(prefix="/venues")
Database = Annotated[Session, Depends(get_db)]


@router.get("", response_model=VenueSearchPageDto)
def list_venues(
    db: Database,
    q: Annotated[str, Query(max_length=150)] = "",
    maxDistanceKm: Annotated[float | None, Query(gt=0, le=100)] = None,
    minPriceVnd: Annotated[int | None, Query(ge=0)] = None,
    maxPriceVnd: Annotated[int | None, Query(ge=0)] = None,
    minRating: Annotated[float | None, Query(ge=0, le=5)] = None,
    courtType: Annotated[CourtType | None, Query()] = None,
    amenities: Annotated[str | None, Query(max_length=300)] = None,
    availableOnly: Annotated[bool, Query()] = False,
    sort: Annotated[VenueSort, Query()] = "relevance",
    page: Annotated[int, Query(ge=0)] = 0,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    if minPriceVnd is not None and maxPriceVnd is not None and minPriceVnd > maxPriceVnd:
        return problem(400, "VALIDATION_ERROR", "Giá tối thiểu không được lớn hơn giá tối đa.")

    amenity_tuple = (
        tuple(item.strip() for item in amenities.split(",") if item.strip()) if amenities else ()
    )
    params = VenueSearchParams(
        q=q,
        max_distance_km=maxDistanceKm,
        min_price_vnd=minPriceVnd,
        max_price_vnd=maxPriceVnd,
        min_rating=minRating,
        court_type=courtType,
        amenities=amenity_tuple,
        available_only=availableOnly,
        sort=sort,
        page=page,
        size=size,
    )
    try:
        return search_public_venues(db, params)
    except SQLAlchemyError:
        return problem(503, "VENUE_SEARCH_UNAVAILABLE", "Tạm thời chưa thể tìm kiếm sân.")


@router.get("/courts/{court_id}/images/{asset_id}")
def court_photo(court_id: UUID, asset_id: UUID, db: Database):
    try:
        return public_court_photo(db, court_id, asset_id)
    except VenueNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy ảnh sân.")


@router.get("/{venue_id}", response_model=PublicVenueDetailDto)
def venue_detail(venue_id: UUID, db: Database):
    try:
        return get_public_venue_detail(db, venue_id)
    except VenueNotFoundError:
        return problem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy cơ sở cầu lông.")
    except SQLAlchemyError:
        return problem(503, "VENUE_UNAVAILABLE", "Tạm thời chưa thể tải thông tin cơ sở.")
