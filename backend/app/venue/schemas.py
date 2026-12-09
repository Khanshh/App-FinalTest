from typing import Literal
from uuid import UUID

from pydantic import BaseModel

CourtType = Literal["INDOOR", "OUTDOOR", "MIXED"]
VenueSort = Literal["relevance", "price_asc", "price_desc", "rating_desc", "distance_asc"]


class PublicCourtDto(BaseModel):
    id: UUID
    venueId: UUID
    name: str
    description: str | None = None
    hourlyPriceVnd: str


class PublicVenueSummaryDto(BaseModel):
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
