from collections import defaultdict
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.chat.models import Conversation, ConversationMember, Message, MessageAction, MessageAttachment
from app.chat.schemas import (
    ActionResponse,
    AttachmentResponse,
    ConversationResponse,
    LastMessageResponse,
    MessageResponse,
    MessageSenderResponse,
    ParticipantResponse,
    VenueResponse,
)
from app.core.problems import ApiProblem
from app.identity.models import User


@dataclass
class MessageHistoryResponseData:
    items: list[MessageResponse]
    has_more_before: bool
    has_more_after: bool
    oldest_sequence: int | None
    latest_sequence: int | None


def list_conversations(
    db: Session,
    user: User,
    *,
    page: int,
    size: int,
    kind: str | None,
) -> tuple[list[ConversationResponse], int]:
    try:
        query = (
            select(Conversation)
            .join(
                ConversationMember,
                ConversationMember.conversation_id == Conversation.id,
            )
            .where(ConversationMember.user_id == user.id)
        )
        count_query = (
            select(func.count())
            .select_from(Conversation)
            .join(
                ConversationMember,
                ConversationMember.conversation_id == Conversation.id,
            )
            .where(ConversationMember.user_id == user.id)
        )
        if kind is not None:
            query = query.where(Conversation.kind == kind)
            count_query = count_query.where(Conversation.kind == kind)

        total = db.scalar(count_query) or 0
        conversations = list(
            db.scalars(
                query.order_by(
                    Conversation.last_message_at.desc().nulls_last(),
                    Conversation.id.desc(),
                )
                .offset(page * size)
                .limit(size)
            )
        )
        if not conversations:
            return [], total

        conversation_ids = [conversation.id for conversation in conversations]
        members = db.execute(
            select(ConversationMember, User)
            .join(User, User.id == ConversationMember.user_id)
            .where(
                ConversationMember.conversation_id.in_(conversation_ids),
                ConversationMember.user_id != user.id,
            )
        ).all()
        others: dict[UUID, list[tuple[ConversationMember, User]]] = defaultdict(list)
        for member, participant in members:
            others[member.conversation_id].append((member, participant))

        own_memberships = {
            member.conversation_id: member
            for member in db.scalars(
                select(ConversationMember).where(
                    ConversationMember.conversation_id.in_(conversation_ids),
                    ConversationMember.user_id == user.id,
                )
            )
        }
        latest_sequences = (
            select(Message.conversation_id, func.max(Message.sequence).label("sequence"))
            .where(Message.conversation_id.in_(conversation_ids))
            .group_by(Message.conversation_id)
            .subquery()
        )
        latest_messages = {
            message.conversation_id: message
            for message in db.scalars(
                select(Message).join(
                    latest_sequences,
                    (Message.conversation_id == latest_sequences.c.conversation_id)
                    & (Message.sequence == latest_sequences.c.sequence),
                )
            )
        }
        unread_rows = db.execute(
            select(ConversationMember.conversation_id, func.count(Message.id))
            .outerjoin(
                Message,
                (Message.conversation_id == ConversationMember.conversation_id)
                & (Message.sequence > ConversationMember.last_read_seq)
                & (Message.sender_id != user.id),
            )
            .where(
                ConversationMember.conversation_id.in_(conversation_ids),
                ConversationMember.user_id == user.id,
            )
            .group_by(ConversationMember.conversation_id)
        ).all()
        unread_counts = {conversation_id: count for conversation_id, count in unread_rows}

        items = []
        for conversation in conversations:
            latest = latest_messages.get(conversation.id)
            participant_pair = others.get(conversation.id, [])
            other = participant_pair[0] if participant_pair else None
            preview = None
            if latest is not None:
                preview = (
                    latest.body
                    if latest.message_type == "TEXT"
                    else "Ảnh"
                    if latest.message_type == "IMAGE"
                    else "Nội dung được chia sẻ"
                )
            items.append(
                ConversationResponse(
                    id=conversation.id,
                    kind=conversation.kind,
                    venue=(VenueResponse(id=conversation.venue_id) if conversation.venue_id else None),
                    other_participant=(
                        ParticipantResponse(
                            id=other[1].id,
                            display_name=other[1].full_name or other[1].email,
                            member_kind=other[0].member_kind,
                        )
                        if other
                        else None
                    ),
                    last_message=(
                        LastMessageResponse(
                            id=latest.id,
                            sequence=latest.sequence,
                    type=(
                        latest.message_type
                        if latest.message_type in ("TEXT", "IMAGE")
                        else "ACTION"
                    ),
                            preview=preview or "",
                            created_at=latest.created_at,
                        )
                        if latest and preview is not None
                        else None
                    ),
                    unread_count=unread_counts.get(conversation.id, 0),
                    needs_reply=(
                        latest is not None
                        and own_memberships[conversation.id].member_kind == "OWNER"
                        and latest.sender_id != user.id
                    ),
                    updated_at=conversation.last_message_at or conversation.created_at,
                    support_assignment=(
                        None
                        if (
                            conversation.kind != "SUPPORT"
                            or own_memberships[conversation.id].member_kind != "ADMIN"
                        )
                        else "ASSIGNED_TO_ME"
                        if conversation.assigned_admin_id == user.id
                        else "UNASSIGNED"
                    ),
                )
            )
        return items, total
    except SQLAlchemyError:
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể tải hộp thư.") from None


def get_message_history(
    db: Session,
    user: User,
    conversation_id: UUID,
    *,
    after_sequence: int | None,
    before_sequence: int | None,
    limit: int,
) -> MessageHistoryResponseData:
    try:
        is_member = db.scalar(
            select(ConversationMember.conversation_id).where(
                ConversationMember.conversation_id == conversation_id,
                ConversationMember.user_id == user.id,
            )
        )
        if is_member is None:
            raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")

        query = select(Message).where(Message.conversation_id == conversation_id)
        if after_sequence is not None:
            query = query.where(Message.sequence > after_sequence).order_by(Message.sequence.asc())
            selected = list(db.scalars(query.limit(limit + 1)))
            has_more_after = len(selected) > limit
            messages = selected[:limit]
            before_cursor = messages[0].sequence if messages else after_sequence
            has_more_before = bool(
                before_cursor > 0
                and db.scalar(
                    select(func.count())
                    .select_from(Message)
                    .where(
                        Message.conversation_id == conversation_id,
                        Message.sequence < before_cursor,
                    )
                )
            )
        elif before_sequence is not None:
            query = query.where(Message.sequence < before_sequence).order_by(Message.sequence.desc())
            selected = list(db.scalars(query.limit(limit + 1)))
            has_more_before = len(selected) > limit
            messages = list(reversed(selected[:limit]))
            latest_sequence = db.scalar(
                select(func.max(Message.sequence)).where(Message.conversation_id == conversation_id)
            )
            has_more_after = bool(
                messages and latest_sequence is not None and latest_sequence > messages[-1].sequence
            )
        else:
            selected = list(db.scalars(query.order_by(Message.sequence.desc()).limit(limit + 1)))
            has_more_before = len(selected) > limit
            messages = list(reversed(selected[:limit]))
            has_more_after = False

        if not messages:
            if before_sequence is not None:
                latest_sequence = db.scalar(
                    select(func.max(Message.sequence)).where(
                        Message.conversation_id == conversation_id
                    )
                )
                has_more_after = bool(
                    latest_sequence is not None and latest_sequence >= before_sequence
                )
            return MessageHistoryResponseData([], has_more_before, has_more_after, None, None)

        message_ids = [message.id for message in messages]
        sender_rows = db.execute(
            select(Message.id, User, ConversationMember.member_kind)
            .join(User, User.id == Message.sender_id)
            .join(
                ConversationMember,
                (ConversationMember.conversation_id == Message.conversation_id)
                & (ConversationMember.user_id == Message.sender_id),
            )
            .where(Message.id.in_(message_ids))
        ).all()
        senders = {
            message_id: (sender, member_kind)
            for message_id, sender, member_kind in sender_rows
        }
        actions = {
            action.message_id: action
            for action in db.scalars(
                select(MessageAction).where(MessageAction.message_id.in_(message_ids))
            )
        }
        attachment_rows = db.scalars(
            select(MessageAttachment)
            .where(MessageAttachment.message_id.in_(message_ids))
            .order_by(MessageAttachment.message_id, MessageAttachment.position)
        ).all()
        attachments: dict[UUID, list[AttachmentResponse]] = defaultdict(list)
        for attachment in attachment_rows:
            attachments[attachment.message_id].append(
                AttachmentResponse(
                    media_asset_id=attachment.media_asset_id,
                    position=attachment.position,
                )
            )

        response_items = []
        for message in messages:
            sender, member_kind = senders[message.id]
            action = actions.get(message.id)
            response_items.append(
                MessageResponse(
                    id=message.id,
                    sequence=message.sequence,
                    type=(
                        message.message_type
                        if message.message_type in ("TEXT", "IMAGE")
                        else "ACTION"
                    ),
                    sender=MessageSenderResponse(
                        id=sender.id,
                        display_name=sender.full_name or sender.email,
                        member_kind=member_kind,
                    ),
                    text=message.body,
                    attachments=attachments.get(message.id, []),
                    action=(
                        ActionResponse(
                            kind=action.action_kind,
                            payload=action.payload,
                            valid_until=action.valid_until,
                        )
                        if action
                        else None
                    ),
                    created_at=message.created_at,
                )
            )
        return MessageHistoryResponseData(
            response_items,
            has_more_before,
            has_more_after,
            messages[0].sequence,
            messages[-1].sequence,
        )
    except SQLAlchemyError:
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể tải tin nhắn.") from None

