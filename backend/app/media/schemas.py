from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.core.serialization import to_camel


class MediaResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: UUID
    url: str
    mime_type: str
    size_bytes: int
