from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

Gender = Literal["MALE", "FEMALE", "OTHER"]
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
