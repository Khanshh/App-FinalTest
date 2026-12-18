from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Gender = Literal["MALE", "FEMALE", "OTHER"]
DiscountType = Literal["PERCENT", "FIXED"]
PromotionStatus = Literal["ACTIVE", "UPCOMING", "ENDED", "DRAFT"]
SupportCategory = Literal["BOOKING", "COURT_ISSUE", "PAYMENT", "OTHER"]


class StrictDto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ProfileDto(BaseModel):
    userId: UUID
    email: str
    fullName: str | None = None
    phone: str | None = None
    avatarUrl: str | None = None
    dateOfBirth: str | None = None
    area: str | None = None
    gender: Gender | None = None
    roles: list[str]
    isOwner: bool


class AccountStatsDto(BaseModel):
    bookingsCount: int
    playHours: float
    favoriteVenues: int | None
    ownerBookingsCount: int
    ownerRevenueVnd: str
    occupancyPercent: int | None


class AccountOverviewDto(BaseModel):
    profile: ProfileDto
    stats: AccountStatsDto
    hasDefaultQr: bool
    activePromotionsCount: int


class ProfileUpdateRequest(StrictDto):
    fullName: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    avatarUrl: str | None = Field(default=None, max_length=500)
    dateOfBirth: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    area: str | None = Field(default=None, max_length=150)
    gender: Gender | None = None

    @field_validator("fullName", "area", "avatarUrl")
    @classmethod
    def trim_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        digits = cleaned.removeprefix("+")
        if not digits.isdigit() or not (9 <= len(digits) <= 15):
            raise ValueError("Số điện thoại phải gồm 9 đến 15 chữ số.")
        return cleaned


class OwnerQrDto(BaseModel):
    id: UUID
    bankName: str
    accountNumber: str
    accountHolder: str
    qrImageUrl: str | None
    isDefault: bool
    updatedAt: datetime


class OwnerQrUpsertRequest(StrictDto):
    id: UUID | None = None
    bankName: str = Field(min_length=1, max_length=100)
    accountNumber: str = Field(min_length=4, max_length=50)
    accountHolder: str = Field(min_length=2, max_length=120)
    qrImageUrl: str | None = Field(default=None, max_length=200000)
    isDefault: bool = True

    @field_validator("bankName", "accountNumber", "accountHolder")
    @classmethod
    def trim_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống.")
        return cleaned

    @field_validator("accountHolder")
    @classmethod
    def uppercase_holder(cls, value: str) -> str:
        return value.strip().upper()


class PromotionDetails(BaseModel):
    id: UUID
    title: str
    description: str | None
    discountType: DiscountType
    discountValue: str
    minOrderVnd: str
    venueName: str
    courtScope: str
    timeWindow: str
    perCustomerLimit: int
    startDate: str
    endDate: str
    status: PromotionStatus


class CustomerPromotionDto(PromotionDetails):
    remaining: int


class OwnerPromotionDto(PromotionDetails):
    totalQuantity: int
    usedCount: int
    updatedAt: datetime


class OwnerPromotionListDto(BaseModel):
    items: list[OwnerPromotionDto]
    totalUsed: int
    activeCount: int
    totalDiscountVnd: str


class OwnerPromotionCreateRequest(StrictDto):
    title: str = Field(min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    discountType: DiscountType
    discountValue: str = Field(pattern=r"^\d+$")
    minOrderVnd: str = Field(default="0", pattern=r"^\d+$")
    venueName: str = Field(min_length=1, max_length=150)
    courtScope: str = Field(min_length=1, max_length=150)
    timeWindow: str = Field(min_length=1, max_length=50)
    totalQuantity: int = Field(gt=0, le=100000)
    perCustomerLimit: int = Field(default=1, gt=0, le=1000)
    startDate: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    endDate: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    status: PromotionStatus = "ACTIVE"

    @field_validator("title", "venueName", "courtScope", "timeWindow")
    @classmethod
    def trim_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống.")
        return cleaned

    @model_validator(mode="after")
    def validate_business_rules(self) -> "OwnerPromotionCreateRequest":
        amount = int(self.discountValue)
        if amount <= 0:
            raise ValueError("Mức giảm giá phải lớn hơn 0.")
        if self.discountType == "PERCENT" and amount > 100:
            raise ValueError("Mức giảm theo phần trăm không vượt quá 100%.")
        if self.endDate < self.startDate:
            raise ValueError("Ngày kết thúc không được trước ngày bắt đầu.")
        return self


class OwnerPromotionUpdateRequest(StrictDto):
    title: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    discountType: DiscountType | None = None
    discountValue: str | None = Field(default=None, pattern=r"^\d+$")
    minOrderVnd: str | None = Field(default=None, pattern=r"^\d+$")
    venueName: str | None = Field(default=None, min_length=1, max_length=150)
    courtScope: str | None = Field(default=None, min_length=1, max_length=150)
    timeWindow: str | None = Field(default=None, min_length=1, max_length=50)
    totalQuantity: int | None = Field(default=None, gt=0, le=100000)
    perCustomerLimit: int | None = Field(default=None, gt=0, le=1000)
    startDate: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    endDate: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    status: PromotionStatus | None = None


class SupportTicketCreateRequest(StrictDto):
    category: SupportCategory
    subject: str = Field(min_length=1, max_length=150)
    message: str = Field(min_length=1, max_length=2000)
    contactPhone: str | None = Field(default=None, max_length=20)

    @field_validator("subject", "message")
    @classmethod
    def trim_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống.")
        return cleaned


class SupportTicketDto(BaseModel):
    id: UUID
    category: SupportCategory
    subject: str
    message: str
    contactPhone: str | None
    status: str
    createdAt: datetime
