from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

CourtType = Literal["INDOOR", "OUTDOOR", "MIXED"]
VenueSort = Literal["relevance", "price_asc", "price_desc", "rating_desc", "distance_asc"]


class VenueCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100)


class VenueResponse(BaseModel):
    id: UUID
    name: str


class PublicCourtDto(BaseModel):
    imageUrls: list[str] = Field(default_factory=list)
    id: UUID
    venueId: UUID
    name: str
    description: str | None = None
    hourlyPriceVnd: str
    openingTime: str
    closingTime: str


class PublicVenueSummaryDto(BaseModel):
    coverUrl: str | None = None
    id: UUID
    name: str
    address: str
    contactPhone: str
    description: str | None = None
    courtType: CourtType
    amenities: list[str]
    rating: float
    reviewCount: int
    distanceKm: float
    minPriceVnd: str
    maxPriceVnd: str
    activeCourtCount: int
    availableSlotsToday: int
    openingTime: str
    closingTime: str
    matchedCourtNames: list[str]


class PublicVenueDetailDto(PublicVenueSummaryDto):
    courts: list[PublicCourtDto]


class VenueSearchPageDto(BaseModel):
    items: list[PublicVenueSummaryDto]
    page: int
    size: int
    totalElements: int
