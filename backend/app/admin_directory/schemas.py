from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class AdminSummaryResponse(BaseModel):
    pendingApplicationsCount: int
    approvedApplicationsCount: int
    ownersCount: int
    usersCount: int


class AdminOwnerSummaryDto(BaseModel):
    id: UUID
    name: str
    email: str
    phone: str | None
    facilityCount: int


class AdminOwnerListResponse(BaseModel):
    total: int
    items: list[AdminOwnerSummaryDto]


class AdminOwnerFacilityDto(BaseModel):
    id: UUID
    name: str
    address: str
    isInitial: bool
    visible: bool


class AdminOwnerDetailResponse(BaseModel):
    id: UUID
    name: str
    email: str
    phone: str | None
    approvedByEmail: str | None
    approvedAt: datetime | None
    facilities: list[AdminOwnerFacilityDto]


class AdminUserSummaryDto(BaseModel):
    id: UUID
    name: str
    email: str
    phone: str | None
    roles: list[str]
    isOwner: bool
    bookingCount: int


class AdminUserListResponse(BaseModel):
    total: int
    items: list[AdminUserSummaryDto]


class AdminUserStatsDto(BaseModel):
    bookings: int
    hours: float
    cancellations: int


class AdminUserBookingDto(BaseModel):
    id: UUID
    facilityName: str
    timeRange: str
    status: str


class AdminUserDetailResponse(BaseModel):
    id: UUID
    name: str
    email: str
    phone: str | None
    roles: list[str]
    joinedAt: datetime
    accountStatus: str | None
    ownerApplicationStatus: str | None
    stats: AdminUserStatsDto
    recentBookings: list[AdminUserBookingDto]
