from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, Response
from fastapi.responses import FileResponse

from app.chat.schemas import (
    ConversationClaimResponse,
    ConversationCreateRequest,
    ConversationCreateResponse,
    ConversationListResponse,
    MarkReadRequest,
    MessageCreateRequest,
    MessageHistoryResponse,
    MessageResponse,
    ReadCursorResponse,
)
from app.chat.service import (
    claim_support_conversation,
    create_support_conversation,
    create_venue_conversation,
    delete_conversation,
    delete_message,
    get_conversation_avatar,
    get_message_history,
    list_conversations,
    mark_conversation_read,
)
from app.chat.service import (
    send_message as send_chat_message,
)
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
    box: Annotated[Literal["customer", "owner", "support"] | None, Query()] = None,
) -> ConversationListResponse:
    items, total = list_conversations(db, user, page=page, size=size, kind=kind, box=box)
    return ConversationListResponse(items=items, page=page, size=size, total_elements=total)


@router.post("", response_model=ConversationCreateResponse, status_code=201)
def create_conversation(
    body: ConversationCreateRequest,
    response: Response,
    user: CurrentUser,
    db: Database,
) -> ConversationCreateResponse:
    if body.kind == "VENUE":
        conversation, created = create_venue_conversation(db, user, body.venue_id, body.booking_id)
    else:
        conversation, created = create_support_conversation(db, user)
    if not created:
        response.status_code = 200
    return conversation


@router.delete("/{conversation_id}", status_code=204)
def remove_conversation(
    conversation_id: UUID,
    through_sequence: Annotated[int, Query(ge=0, alias="throughSequence")],
    user: CurrentUser,
    db: Database,
) -> None:
    delete_conversation(db, user, conversation_id, through_sequence)


@router.get("/{conversation_id}/avatars/{asset_id}", response_class=FileResponse)
def conversation_avatar(
    conversation_id: UUID, asset_id: UUID, user: CurrentUser, db: Database
) -> FileResponse:
    return get_conversation_avatar(db, user, conversation_id, asset_id)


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
        other_participant=result.other_participant,
        items=result.items,
        has_more_before=result.has_more_before,
        has_more_after=result.has_more_after,
        oldest_sequence=result.oldest_sequence,
        latest_sequence=result.latest_sequence,
    )


@router.post("/{conversation_id}/messages", response_model=MessageResponse, status_code=201)
def send_message(
    conversation_id: UUID,
    body: MessageCreateRequest,
    response: Response,
    user: CurrentUser,
    db: Database,
) -> MessageResponse:
    message, created = send_chat_message(db, user, conversation_id, body)
    if not created:
        response.status_code = 200
    return message


@router.delete("/{conversation_id}/messages/{message_id}", status_code=204)
def remove_message(
    conversation_id: UUID, message_id: UUID, user: CurrentUser, db: Database
) -> None:
    delete_message(db, user, conversation_id, message_id)


@router.patch("/{conversation_id}/read", response_model=ReadCursorResponse)
def mark_read(
    conversation_id: UUID,
    body: MarkReadRequest,
    user: CurrentUser,
    db: Database,
) -> ReadCursorResponse:
    return mark_conversation_read(db, user, conversation_id, body)


@router.post("/{conversation_id}/claim", response_model=ConversationClaimResponse)
def claim_conversation(
    conversation_id: UUID,
    user: CurrentUser,
    db: Database,
) -> ConversationClaimResponse:
    return claim_support_conversation(db, user, conversation_id)
