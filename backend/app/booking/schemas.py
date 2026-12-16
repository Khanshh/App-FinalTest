from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict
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
    review: ReviewSummary | None


class BookingDetail(BookingSchema):
    booking_code: str
    venue_name: str
    address: str | None
    contact_phone: str | None
    court_name: str
    start_at: AwareDatetime
    end_at: AwareDatetime
    status: Literal["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"]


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
