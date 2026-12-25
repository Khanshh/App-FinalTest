from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

from app.media.schemas import MediaResponse


class ReviewSchema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class ReviewInput(ReviewSchema):
    model_config = ConfigDict(extra="forbid")
    rating: int = Field(strict=True, ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)
    is_anonymous: bool = False
    tag_ids: list[UUID] = Field(default_factory=list)
    media_ids: list[UUID] = Field(default_factory=list, max_length=5)

    @field_validator("tag_ids", "media_ids")
    @classmethod
    def unique_ids(cls, values: list[UUID]) -> list[UUID]:
        if len(set(values)) != len(values):
            raise ValueError("Mỗi ID chỉ được chọn một lần.")
        return values


class TagResponse(ReviewSchema):
    id: UUID
    label: str


class ReviewResponse(ReviewSchema):
    id: UUID
    booking_id: UUID
    rating: int
    comment: str | None
    is_anonymous: bool
    created_at: AwareDatetime
    tags: list[TagResponse]
    media: list[MediaResponse]


class ReviewAttachment(ReviewSchema):
    position: int
    mime_type: str


class VenueReview(ReviewSchema):
    id: UUID
    court_name: str
    attachments: list[ReviewAttachment]
    author_name: str | None
    rating: int
    comment: str | None
    created_at: AwareDatetime
    tags: list[TagResponse]


class VenueReviewPage(ReviewSchema):
    items: list[VenueReview]
    page: int
    size: int
    total_elements: int
