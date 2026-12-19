from datetime import UTC, date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Path, Query, Request, Response
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from app.booking import checkout, sepay, service
from app.booking.schemas import (
    BookingCheckout,
    BookingDetail,
    BookingPage,
    BookingQuote,
    BookingTab,
    CourtAvailability,
    HoldRequest,
    QuoteRequest,
)
from app.core.config import Settings, get_settings
from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database
from app.identity.sessions import utc_now

router = APIRouter(tags=["bookings"])
Configuration = Annotated[Settings, Depends(get_settings)]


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
    return service.get_court_availability(db, court_id, day, now)


@router.get(
    "/me/bookings/{bookingId}",
    response_model=BookingDetail,
    summary="Xem chi tiết lịch đặt của tôi",
)
def get_my_booking(
    bookingId: UUID, user: CurrentUser, db: Database, now: Annotated[datetime, Depends(utc_now)]
) -> BookingDetail:
    return service.customer_booking_detail(db, user.id, bookingId, now)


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
    return service.cancel_customer_booking(db, user.id, bookingId, now)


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
    return service.list_customer_bookings(
        db, user.id, now=now, tab=tab, pending_only=review_status == "pending", page=page, size=size
    )


@router.post("/bookings/quote", response_model=BookingQuote)
def quote(body: QuoteRequest, db: Database, response: Response) -> BookingQuote:
    response.headers["Cache-Control"] = "no-store"
    return checkout.get_quote(db, body)


@router.post(
    "/bookings",
    response_model=BookingCheckout,
    status_code=201,
    responses={200: {"model": BookingCheckout}},
)
def create_hold(
    body: HoldRequest,
    response: Response,
    user: CurrentUser,
    db: Database,
    settings: Configuration,
    key: Annotated[
        str,
        Header(alias="Idempotency-Key", min_length=1, max_length=128, pattern=r"^[A-Za-z0-9._-]+$"),
    ],
) -> BookingCheckout:
    try:
        result, created = checkout.hold(db, user.id, key, body, settings)
    except IntegrityError as exc:
        db.rollback()
        if (
            getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
            == "ex_booking_slots_overlap"
        ):
            raise ApiProblem(
                409, "BOOKING_SLOT_UNAVAILABLE", "Khung giờ này đã có người giữ hoặc đặt."
            ) from None
        raise
    response.headers["Cache-Control"] = "no-store"
    response.status_code = 201 if created else 200
    if created:
        response.headers["Location"] = f"/api/v1/bookings/{result.id}"
    return result


@router.get("/bookings/{booking_id}", response_model=BookingCheckout)
def read_checkout(
    booking_id: UUID, user: CurrentUser, db: Database, response: Response
) -> BookingCheckout:
    response.headers["Cache-Control"] = "no-store"
    return checkout.get_checkout(db, booking_id, user.id)


@router.post("/payments/webhooks/sepay", tags=["payments"])
async def receive_sepay(request: Request, db: Database, settings: Configuration) -> dict[str, bool]:
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 16_384:
            raise ApiProblem(413, "WEBHOOK_BODY_TOO_LARGE", "Dữ liệu giao dịch vượt giới hạn.")
        body.extend(chunk)
    transfer, occurred = sepay.parse_transfer(
        bytes(body),
        request.headers.get("X-SePay-Timestamp", ""),
        request.headers.get("X-SePay-Signature", ""),
        settings.sepay_webhook_secret.get_secret_value(),
        datetime.now(UTC),
    )
    await run_in_threadpool(
        sepay.reconcile, db, transfer, occurred, reference_prefix=settings.payment_reference_prefix
    )
    return {"success": True}
