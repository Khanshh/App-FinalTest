from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from app.chat.schemas import ConversationListResponse, MessageHistoryResponse
from app.chat.service import get_message_history, list_conversations
from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database

router = APIRouter(prefix="/conversations")


@router.get("", response_model=ConversationListResponse)
def conversations(
    user: CurrentUser,
    db: Database,
    page: Annotated[int, Query(ge=0)] = 0,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
    kind: Annotated[Literal["VENUE", "SUPPORT"] | None, Query()] = None,
) -> ConversationListResponse:
    items, total = list_conversations(db, user, page=page, size=size, kind=kind)
    return ConversationListResponse(items=items, page=page, size=size, total_elements=total)


@router.get("/{conversation_id}/messages", response_model=MessageHistoryResponse)
def message_history(
    conversation_id: UUID,
    user: CurrentUser,
    db: Database,
    after_sequence: Annotated[int | None, Query(ge=0)] = None,
    before_sequence: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> MessageHistoryResponse:
    if after_sequence is not None and before_sequence is not None:
        raise ApiProblem(
            422,
            "VALIDATION_ERROR",
            "Chỉ được truyền một trong afterSequence hoặc beforeSequence.",
        )
    result = get_message_history(
        db,
        user,
        conversation_id,
        after_sequence=after_sequence,
        before_sequence=before_sequence,
        limit=limit,
    )
    return MessageHistoryResponse(
        items=result.items,
        has_more_before=result.has_more_before,
        has_more_after=result.has_more_after,
        oldest_sequence=result.oldest_sequence,
        latest_sequence=result.latest_sequence,
    )
