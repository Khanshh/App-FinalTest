import re
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


def to_camel(value: str) -> str:
    return re.sub(r"_([a-z])", lambda match: match.group(1).upper(), value)


class ApiSchema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ParticipantResponse(ApiSchema):
    avatar_url: str | None = None
    id: UUID
    display_name: str
    member_kind: str


class VenueResponse(ApiSchema):
    id: UUID
    name: str | None = None


class LastMessageResponse(ApiSchema):
    id: UUID
    sequence: int
    type: str
    preview: str
    created_at: datetime


class ConversationResponse(ApiSchema):
    id: UUID
    kind: Literal["VENUE", "SUPPORT"]
    venue: VenueResponse | None
    other_participant: ParticipantResponse | None
    last_message: LastMessageResponse | None
    unread_count: int
    needs_reply: bool
    updated_at: datetime
    support_assignment: Literal["UNASSIGNED", "ASSIGNED_TO_ME"] | None = None


class ConversationListResponse(ApiSchema):
    items: list[ConversationResponse]
    page: int
    size: int
    total_elements: int


class ConversationCreateRequest(ApiSchema):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    kind: Literal["VENUE", "SUPPORT"]
    venue_id: UUID | None = None
    booking_id: UUID | None = None

    @model_validator(mode="after")
    def validate_context(self) -> "ConversationCreateRequest":
        if self.kind == "VENUE" and self.venue_id is None:
            raise ValueError("venue conversations require venueId")
        if self.kind == "SUPPORT" and (self.venue_id is not None or self.booking_id is not None):
            raise ValueError("support conversations cannot contain venueId or bookingId")
        return self


class ConversationCreateResponse(ApiSchema):
    id: UUID
    kind: Literal["VENUE", "SUPPORT"]


class ConversationClaimResponse(ApiSchema):
    id: UUID
    support_assignment: Literal["ASSIGNED_TO_ME"]


class MessageSenderResponse(ApiSchema):
    id: UUID
    display_name: str
    member_kind: str


class AttachmentResponse(ApiSchema):
    media_asset_id: UUID
    position: int
    url: str


class ActionResponse(ApiSchema):
    kind: str
    payload: dict[str, Any]
    valid_until: datetime | None


class MessageResponse(ApiSchema):
    id: UUID
    sequence: int
    type: Literal["TEXT", "IMAGE", "ACTION"]
    sender: MessageSenderResponse
    text: str | None
    attachments: list[AttachmentResponse]
    action: ActionResponse | None
    created_at: datetime
    deleted_at: datetime | None = None


class MessageHistoryResponse(ApiSchema):
    other_participant: ParticipantResponse | None = None
    items: list[MessageResponse]
    has_more_before: bool
    has_more_after: bool
    oldest_sequence: int | None
    latest_sequence: int | None


class MessageCreateRequest(ApiSchema):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    client_message_id: UUID
    type: Literal["TEXT", "IMAGE"]
    text: str | None = Field(default=None, min_length=1, max_length=4000)
    media_asset_ids: list[UUID] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def validate_payload_for_type(self) -> "MessageCreateRequest":
        if self.type == "TEXT":
            if self.text is None or not self.text.strip():
                raise ValueError("text messages require non-empty text")
            if self.media_asset_ids:
                raise ValueError("text messages cannot contain mediaAssetIds")
        else:
            if self.text is not None:
                raise ValueError("image messages cannot contain text")
            if not 1 <= len(self.media_asset_ids) <= 10:
                raise ValueError("image messages require between 1 and 10 mediaAssetIds")
            if len(set(self.media_asset_ids)) != len(self.media_asset_ids):
                raise ValueError("mediaAssetIds must be unique")
        return self


class MarkReadRequest(ApiSchema):
    last_read_sequence: int = Field(ge=0)


class ReadCursorResponse(ApiSchema):
    last_read_sequence: int
    unread_count: int
