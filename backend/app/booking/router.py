from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from app.booking import sepay, service
from app.booking.schemas import (
    BookingCheckout,
    BookingQuote,
    HoldRequest,
    QuoteRequest,
)
from app.core.config import Settings, get_settings
from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database

router = APIRouter(tags=["bookings"])
Configuration = Annotated[Settings, Depends(get_settings)]


@router.post("/bookings/quote", response_model=BookingQuote)
def quote(body: QuoteRequest, db: Database, response: Response) -> BookingQuote:
    response.headers["Cache-Control"] = "no-store"
    return service.get_quote(db, body)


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
        checkout, created = service.hold(db, user.id, key, body, settings)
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
    response.status_code = 201 if created else 200
    if created:
        response.headers["Location"] = f"/api/v1/bookings/{checkout.id}"
    return checkout


@router.get("/bookings/{booking_id}", response_model=BookingCheckout)
def read_checkout(booking_id: UUID, user: CurrentUser, db: Database) -> BookingCheckout:
    return service.get_checkout(db, booking_id, user.id)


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
    await run_in_threadpool(sepay.reconcile, db, transfer, occurred)
    return {"success": True}
