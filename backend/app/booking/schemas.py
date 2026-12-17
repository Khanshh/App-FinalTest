from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

BookingTab = Literal["upcoming", "past", "cancelled"]


class BookingSchema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ReviewSummary(BookingSchema):
    id: UUID
    rating: int
    comment: str | None


class BookingItem(BookingSchema):
    id: UUID
    booking_code: str
    court_id: UUID
    court_name: str
    venue_id: UUID
    venue_name: str
    start_at: AwareDatetime
    end_at: AwareDatetime
    status: Literal["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"]
    cancelled_at: AwareDatetime | None
    can_review: bool
    review: ReviewSummary | None


class BookingDetail(BookingSchema):
    booking_code: str
    venue_name: str
    address: str | None
    contact_phone: str | None
    court_name: str
    start_at: AwareDatetime
    end_at: AwareDatetime
    status: Literal["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"]
    can_cancel: bool


class BookingPage(BookingSchema):
    items: list[BookingItem]
    page: int
    size: int
    total_elements: int
    pending_review_count: int


class AvailabilitySlot(BookingSchema):
    start_at: AwareDatetime
    end_at: AwareDatetime
    available: bool


class CourtAvailability(BookingSchema):
    court_id: UUID
    date: date
    slots: list[AvailabilitySlot]


Vnd = Annotated[str, Field(pattern=r"^[1-9][0-9]{0,18}$")]
PositiveBigInt = Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]


class QuoteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    courtId: UUID
    startsAt: AwareDatetime
    endsAt: AwareDatetime

    @field_validator("startsAt", "endsAt")
    @classmethod
    def validate_calendar_range(cls, value: AwareDatetime) -> AwareDatetime:
        if not 2 <= value.year <= 9998:
            raise ValueError("Ngày đặt sân không hợp lệ.")
        return value


class HoldRequest(QuoteRequest):
    playerCount: Annotated[int, Field(strict=True, gt=0, le=2**31 - 1)]
    expectedTotalVnd: Vnd


class VenueSummary(BaseModel):
    id: UUID
    name: str
    address: str | None


class CourtSummary(BaseModel):
    id: UUID
    name: str
    description: str | None


class BookingQuote(QuoteRequest):
    venue: VenueSummary
    court: CourtSummary
    durationMinutes: int
    hourlyPriceVnd: Vnd
    totalVnd: Vnd


class PaymentInfo(BaseModel):
    reference: str
    amountVnd: Vnd
    bankName: str
    recipientName: str
    accountNumber: str
    qrImageUrl: str
    expiresAt: AwareDatetime


class BookingCheckout(BaseModel):
    id: UUID
    bookingCode: str
    status: Literal["HELD", "CONFIRMED", "EXPIRED", "CANCELLED"]
    quote: BookingQuote
    playerCount: int
    holdExpiresAt: AwareDatetime
    confirmedAt: AwareDatetime | None
    serverTime: AwareDatetime
    payment: PaymentInfo | None


class SepayTransfer(BaseModel):
    id: PositiveBigInt
    transactionDate: Annotated[
        str, Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$")
    ]
    accountNumber: Annotated[str, Field(min_length=1, max_length=32)]
    code: Annotated[str, Field(max_length=64)] | None = None
    content: Annotated[str, Field(max_length=4096)]
    transferType: Literal["in", "out"]
    transferAmount: PositiveBigInt
    referenceCode: Annotated[str, Field(max_length=128)] = ""
