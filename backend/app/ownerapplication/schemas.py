from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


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
