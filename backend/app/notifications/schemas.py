from datetime import UTC
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, SecretStr
from pydantic.alias_generators import to_camel

UtcTimestamp = Annotated[AwareDatetime, AfterValidator(lambda value: value.astimezone(UTC))]


class ResponseModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class PushRegistration(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: SecretStr = Field(min_length=1, max_length=2048)


class PushStatus(ResponseModel):
    registered: bool


class NotificationResponse(ResponseModel):
    id: UUID
    type: str
    title: str
    body: str
    target_kind: str | None
    target_id: UUID | None
    read_at: UtcTimestamp | None
    created_at: UtcTimestamp


class NotificationPageResponse(ResponseModel):
    items: list[NotificationResponse]
    page: int
    size: int
    total_elements: int


class UnreadCountResponse(ResponseModel):
    unread_count: int


class MarkAllReadResponse(ResponseModel):
    updated_count: int


class ProblemDetails(ResponseModel):
    type: str = "about:blank"
    title: str
    status: int
    detail: str
    instance: str
    code: str
    request_id: UUID
