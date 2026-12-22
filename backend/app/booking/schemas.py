from datetime import date, datetime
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
    can_resume_payment: bool = False
    review: ReviewSummary | None


class BookingDetail(BookingSchema):
    venue_id: UUID
    booking_code: str
    venue_name: str
    address: str | None
    contact_phone: str | None
    court_name: str
    start_at: AwareDatetime
    end_at: AwareDatetime
    status: Literal["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"]
    can_cancel: bool
    total_vnd: str | None = None
    payment_status: Literal["PENDING", "PAID", "EXPIRED"] | None = None
    can_resume_payment: bool = False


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
    contactPhone: str | None = None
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
    confirmationMode: Literal["SEPAY"]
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
    referenceCode: Annotated[str, Field(max_length=128)] | None = None


CourtCategory = Literal["SINGLE", "DOUBLE", "STANDARD", "VIP"]
SlotStatus = Literal["AVAILABLE", "BOOKED"]
PaymentStatus = Literal["PAID", "PENDING", "REFUNDED", "UNKNOWN"]
BookingStatus = Literal["CONFIRMED", "PENDING", "CANCELLED", "COMPLETED"]


class OwnerCourtDto(BaseModel):
    id: UUID
    venueId: UUID
    name: str
    courtCategory: str
    description: str | None
    hourlyPriceVnd: str
    openingHour: int
    closingHour: int
    isActive: bool
    imageUrls: list[str]
    updatedAt: datetime


class OwnerVenueSummaryDto(BaseModel):
    id: UUID
    name: str
    address: str
    district: str
    contactPhone: str
    courtCount: int
    activeCourtCount: int
    isActive: bool
    openingHour: int
    closingHour: int


class OwnerVenuesOverviewDto(BaseModel):
    venues: list[OwnerVenueSummaryDto]
    totalBookingsCount: int
    totalRevenueVnd: str
    occupancyPercent: int | None


class OwnerScheduleSlotDto(BaseModel):
    time: str
    endTime: str
    status: SlotStatus
    priceVnd: str
    bookingId: UUID | None = None
    bookingCode: str | None = None
    customerShortName: str | None = None
    customerName: str | None = None


class OwnerDailyStatsDto(BaseModel):
    bookingsCount: int
    averageRevenueVnd: str
    occupancyPercent: int


class OwnerVenueScheduleDto(BaseModel):
    venue: OwnerVenueSummaryDto
    date: str
    selectedCourtId: UUID | None
    courts: list[OwnerCourtDto]
    stats: OwnerDailyStatsDto
    slots: list[OwnerScheduleSlotDto]


class OwnerCourtCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    courtCategory: str = Field(default="STANDARD", min_length=1, max_length=32)
    description: str | None = Field(default=None, max_length=500)
    hourlyPriceVnd: str = Field(min_length=1, max_length=20)
    openingHour: int = Field(default=6, ge=0, le=23)
    closingHour: int = Field(default=22, ge=1, le=24)
    isActive: bool = True
    imageUrls: list[str] = Field(default_factory=list, max_length=5)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tên sân không được để trống.")
        return cleaned

    @field_validator("hourlyPriceVnd")
    @classmethod
    def validate_price(cls, value: str) -> str:
        digits = value.replace(".", "").replace(",", "").strip()
        if not digits.isdigit() or int(digits) <= 0:
            raise ValueError("Giá mỗi giờ phải là số nguyên dương.")
        return str(int(digits))


class OwnerCourtUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=100)
    courtCategory: str | None = Field(default=None, min_length=1, max_length=32)
    description: str | None = Field(default=None, max_length=500)
    hourlyPriceVnd: str | None = Field(default=None, min_length=1, max_length=20)
    openingHour: int | None = Field(default=None, ge=0, le=23)
    closingHour: int | None = Field(default=None, ge=1, le=24)
    isActive: bool | None = None
    imageUrls: list[str] | None = Field(default=None, max_length=5)


class BookingTimelineEventDto(BaseModel):
    key: str
    label: str
    timestamp: datetime | None


class OwnerBookingDetailDto(BaseModel):
    id: UUID
    bookingCode: str
    status: BookingStatus
    paymentStatus: PaymentStatus
    customerName: str
    customerPhone: str
    venueId: UUID
    venueName: str
    courtId: UUID
    courtName: str
    courtCategory: str
    bookingDate: str
    startTime: str
    endTime: str
    playerCount: int | None
    totalPriceVnd: str | None
    customerNote: str | None
    timeline: list[BookingTimelineEventDto]
