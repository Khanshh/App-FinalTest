from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from app.identity.dependencies import CurrentUser, Database
from app.identity.sessions import utc_now
from app.reviews import service
from app.reviews.schemas import ReviewInput, ReviewResponse, TagResponse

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
