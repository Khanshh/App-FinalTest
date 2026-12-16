from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, Response

from app.booking.schemas import BookingDetail, BookingPage, BookingTab, CourtAvailability
from app.booking.service import (
    cancel_customer_booking,
    customer_booking_detail,
    get_court_availability,
    list_customer_bookings,
)
from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database
from app.identity.sessions import utc_now

router = APIRouter(tags=["bookings"])


@router.get(
    "/courts/{courtId}/availability",
    response_model=CourtAvailability,
    summary="Xem khung giờ trống của sân",
)
def read_availability(
    court_id: Annotated[UUID, Path(alias="courtId")],
    day: Annotated[date, Query(alias="date", lt=date.max)],
    now: Annotated[datetime, Depends(utc_now)],
    db: Database,
    response: Response,
) -> CourtAvailability:
    response.headers["Cache-Control"] = "no-store"
    return get_court_availability(db, court_id, day, now)


@router.get(
    "/me/bookings/{bookingId}",
    response_model=BookingDetail,
    summary="Xem chi tiết lịch đặt của tôi",
)
def get_my_booking(bookingId: UUID, user: CurrentUser, db: Database) -> BookingDetail:
    return customer_booking_detail(db, user.id, bookingId)


@router.post(
    "/me/bookings/{bookingId}/cancel",
    response_model=BookingDetail,
    summary="Hủy lịch đặt của tôi",
)
def cancel_my_booking(
    bookingId: UUID,
    user: CurrentUser,
    db: Database,
    now: Annotated[datetime, Depends(utc_now)],
) -> BookingDetail:
    return cancel_customer_booking(db, user.id, bookingId, now)


@router.get("/me/bookings", response_model=BookingPage, summary="Xem lịch đặt sân của tôi")
def get_my_bookings(
    user: CurrentUser,
    db: Database,
    now: Annotated[datetime, Depends(utc_now)],
    tab: BookingTab = "upcoming",
    review_status: Annotated[Literal["pending"] | None, Query(alias="reviewStatus")] = None,
    page: Annotated[int, Query(ge=0, le=2147483647)] = 0,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> BookingPage:
    if review_status and tab != "past":
        raise ApiProblem(
            422, "VALIDATION_ERROR", "Bộ lọc chờ đánh giá chỉ áp dụng cho lịch đã qua."
        )
    return list_customer_bookings(
        db, user.id, now=now, tab=tab, pending_only=review_status == "pending", page=page, size=size
    )
