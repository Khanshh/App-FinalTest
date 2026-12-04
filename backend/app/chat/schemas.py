from datetime import datetime
import re
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


def to_camel(value: str) -> str:
    return re.sub(r"_([a-z])", lambda match: match.group(1).upper(), value)


class ApiSchema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ParticipantResponse(ApiSchema):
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


class MessageSenderResponse(ApiSchema):
    id: UUID
    display_name: str
    member_kind: str


class AttachmentResponse(ApiSchema):
    media_asset_id: UUID
    position: int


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


class MessageHistoryResponse(ApiSchema):
    items: list[MessageResponse]
    has_more_before: bool
    has_more_after: bool
    oldest_sequence: int | None
    latest_sequence: int | None
