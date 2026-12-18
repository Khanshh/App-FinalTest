from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

ApplicationStatus = Literal["PENDING", "APPROVED", "REJECTED"]


class OwnerApplicationCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    applicantName: str = Field(min_length=1, max_length=120)
    venueName: str = Field(min_length=1, max_length=150)
    hourlyPriceVnd: str = Field(min_length=1, max_length=20)
    address: str = Field(min_length=1, max_length=300)
    contactPhone: str | None = Field(default=None, max_length=20)
    attachments: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("applicantName", "venueName", "address")
    @classmethod
    def strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống.")
        return cleaned

    @field_validator("hourlyPriceVnd")
    @classmethod
    def validate_price(cls, value: str) -> str:
        digits = value.replace(".", "").replace(",", "").strip()
        if not digits.isdigit() or int(digits) <= 0:
            raise ValueError("Giá sân phải là số nguyên dương.")
        return str(int(digits))

    @field_validator("attachments")
    @classmethod
    def clean_attachments(cls, value: list[str]) -> list[str]:
        return [item.strip() for item in value if item and item.strip()]


class OwnerApplicationUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    applicantName: str | None = Field(default=None, min_length=1, max_length=120)
    venueName: str | None = Field(default=None, min_length=1, max_length=150)
    hourlyPriceVnd: str | None = Field(default=None, min_length=1, max_length=20)
    address: str | None = Field(default=None, min_length=1, max_length=300)
    contactPhone: str | None = Field(default=None, max_length=20)
    attachments: list[str] | None = Field(default=None, max_length=10)

    @field_validator("applicantName", "venueName", "address")
    @classmethod
    def strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Trường này không được để trống.")
        return cleaned

    @field_validator("hourlyPriceVnd")
    @classmethod
    def validate_price(cls, value: str | None) -> str | None:
        if value is None:
            return None
        digits = value.replace(".", "").replace(",", "").strip()
        if not digits.isdigit() or int(digits) <= 0:
            raise ValueError("Giá sân phải là số nguyên dương.")
        return str(int(digits))


class OwnerApplicationDto(BaseModel):
    id: UUID
    applicationCode: str
    applicantName: str
    venueName: str
    hourlyPriceVnd: str
    address: str
    contactPhone: str | None
    attachments: list[str]
    status: ApplicationStatus
    rejectionReason: str | None
    createdVenueId: UUID | None
    createdAt: datetime
    updatedAt: datetime
    reviewedAt: datetime | None


class ApplicationDocumentDto(BaseModel):
    id: UUID
    docType: str
    title: str
    fileMeta: str
    fileUrl: str | None
    viewedByAdmin: bool


class ApplicationReviewDto(BaseModel):
    id: UUID
    reviewerUserId: UUID
    reviewerEmail: str | None
    decision: str
    reason: str | None
    createdAt: datetime


class ApplicationSummaryDto(BaseModel):
    id: UUID
    applicantUserId: UUID
    applicantName: str
    applicantPhone: str
    applicantEmail: str
    facilityName: str
    facilityAddress: str
    status: str
    rejectionReason: str | None
    reviewerEmail: str | None
    submittedAt: datetime
    reviewedAt: datetime | None


class ApplicationListResponse(BaseModel):
    pending: list[ApplicationSummaryDto]
    processed: list[ApplicationSummaryDto]


class ApplicationDetailResponse(BaseModel):
    id: UUID
    applicantUserId: UUID
    applicantName: str
    applicantPhone: str
    applicantEmail: str
    reviewerEmail: str | None
    facilityName: str
    facilityAddress: str
    facilityDescription: str | None
    facilityCourtType: str
    facilityPhotoCount: int
    status: str
    rejectionReason: str | None
    approvedVenueId: UUID | None
    submittedAt: datetime
    reviewedAt: datetime | None
    documents: list[ApplicationDocumentDto]
    reviews: list[ApplicationReviewDto]


class RejectApplicationRequest(BaseModel):
    reason: str = Field(min_length=1, max_length=200)


class ApproveApplicationResponse(BaseModel):
    applicationId: UUID
    status: str
    applicantUserId: UUID
    applicantName: str
    venueId: UUID
    facilityName: str
    reviewerEmail: str
    reviewedAt: datetime


class RejectApplicationResponse(BaseModel):
    applicationId: UUID
    status: str
    reason: str
    reviewerEmail: str
    reviewedAt: datetime
