from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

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
    status: Literal["HELD", "CONFIRMED", "EXPIRED"]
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
