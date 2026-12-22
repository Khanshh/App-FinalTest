from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query
from fastapi.responses import FileResponse

from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database
from app.identity.sessions import utc_now
from app.reviews import service
from app.reviews.schemas import ReviewInput, ReviewResponse, TagResponse, VenueReviewPage
from app.venue.service import is_public_venue

router = APIRouter(tags=["reviews"])
BookingId = Annotated[UUID, Path(alias="bookingId")]


@router.get("/review-tags", summary="Lấy thẻ đánh giá")
def review_tags(user: CurrentUser, db: Database) -> list[TagResponse]:
    return service.active_tags(db)


@router.post("/me/bookings/{bookingId}/review", status_code=201, summary="Gửi đánh giá")
def submit(
    booking_id: BookingId,
    body: ReviewInput,
    user: CurrentUser,
    db: Database,
    now: Annotated[datetime, Depends(utc_now)],
) -> ReviewResponse:
    return service.submit_review(db, user.id, booking_id, body, now)


@router.get("/me/bookings/{bookingId}/review", summary="Xem lại đánh giá")
def read(booking_id: BookingId, user: CurrentUser, db: Database) -> ReviewResponse:
    return service.read_review(db, user.id, booking_id)


@router.get("/venues/{venueId}/reviews", summary="Đánh giá tại cơ sở")
def list_venue_reviews(
    venue_id: Annotated[UUID, Path(alias="venueId")],
    db: Database,
    page: Annotated[int, Query(ge=0)] = 0,
    size: Annotated[int, Query(ge=1, le=50)] = 10,
) -> VenueReviewPage:
    if not is_public_venue(db, venue_id):
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy cơ sở.")
    return service.venue_reviews(db, venue_id, page, size)


@router.get("/venues/{venueId}/reviews/{reviewId}/attachments/{position}")
def get_review_attachment(
    venue_id: Annotated[UUID, Path(alias="venueId")],
    review_id: Annotated[UUID, Path(alias="reviewId")],
    position: Annotated[int, Path(ge=1, le=5)],
    db: Database,
) -> FileResponse:
    if not is_public_venue(db, venue_id):
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy cơ sở.")
    return service.review_attachment(db, venue_id, review_id, position)
