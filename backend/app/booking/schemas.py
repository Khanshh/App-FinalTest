from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

CourtCategory = Literal["SINGLE", "DOUBLE", "STANDARD", "VIP"]
SlotStatus = Literal["AVAILABLE", "BOOKED"]
PaymentStatus = Literal["PAID", "PENDING", "REFUNDED"]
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
    occupancyPercent: int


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
    playerCount: int
    totalPriceVnd: str
    customerNote: str | None
    timeline: list[BookingTimelineEventDto]
