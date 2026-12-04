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
    MarkReadRequest,
    MessageCreateRequest,
    MessageResponse,
    MessageSenderResponse,
    ParticipantResponse,
    ReadCursorResponse,
    VenueResponse,
)
from app.core.problems import ApiProblem
from app.identity.models import User
from app.media.models import MediaAsset


def _message_response(
    db: Session,
    message: Message,
    user: User,
    member_kind: str,
) -> MessageResponse:
    attachments = [
        AttachmentResponse(
            media_asset_id=attachment.media_asset_id,
            position=attachment.position,
            url=f"/api/v1/media/{attachment.media_asset_id}",
        )
        for attachment in db.scalars(
            select(MessageAttachment)
            .where(MessageAttachment.message_id == message.id)
            .order_by(MessageAttachment.position)
        )
    ]
    return MessageResponse(
        id=message.id,
        sequence=message.sequence,
        type=message.message_type,
        sender=MessageSenderResponse(
            id=user.id,
            display_name=user.full_name or user.email,
            member_kind=member_kind,
        ),
        text=message.body,
        attachments=attachments,
        action=None,
        created_at=message.created_at,
    )


@dataclass
class MessageHistoryResponseData:
    items: list[MessageResponse]
    has_more_before: bool
    has_more_after: bool
    oldest_sequence: int | None
    latest_sequence: int | None


def send_message(
    db: Session,
    user: User,
    conversation_id: UUID,
    body: MessageCreateRequest,
) -> tuple[MessageResponse, bool]:
    text_body = body.text.strip() if body.text is not None else None
    if body.type == "TEXT" and not text_body:
        raise ApiProblem(422, "VALIDATION_ERROR", "Nội dung tin nhắn không được để trống.")

    try:
        # Authentication has already queried through this Session, so close its read transaction
        # before opening the write transaction for sequence allocation and insertion.
        db.commit()
        with db.begin():
            conversation = db.scalar(
                select(Conversation)
                .where(Conversation.id == conversation_id)
                .with_for_update()
            )
            if conversation is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")

            member = db.get(ConversationMember, (conversation_id, user.id))
            if member is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")
            if (
                conversation.kind == "SUPPORT"
                and member.member_kind == "ADMIN"
                and conversation.assigned_admin_id != user.id
            ):
                raise ApiProblem(403, "FORBIDDEN", "Bạn chưa được nhận xử lý hội thoại này.")

            existing = db.scalar(
                select(Message).where(
                    Message.conversation_id == conversation_id,
                    Message.sender_id == user.id,
                    Message.client_message_id == body.client_message_id,
                )
            )
            if existing is not None:
                existing_asset_ids = [
                    attachment.media_asset_id
                    for attachment in db.scalars(
                        select(MessageAttachment)
                        .where(MessageAttachment.message_id == existing.id)
                        .order_by(MessageAttachment.position)
                    )
                ]
                if (
                    existing.message_type != body.type
                    or existing.body != text_body
                    or existing_asset_ids != body.media_asset_ids
                ):
                    raise ApiProblem(
                        409,
                        "IDEMPOTENCY_KEY_REUSED",
                        "clientMessageId đã được dùng cho nội dung khác.",
                    )
                result_message = existing
                created = False
            else:
                if body.type == "IMAGE":
                    media_assets = list(
                        db.scalars(
                            select(MediaAsset)
                            .where(
                                MediaAsset.id.in_(body.media_asset_ids),
                                MediaAsset.uploaded_by == user.id,
                            )
                            .order_by(MediaAsset.id)
                            .with_for_update()
                        )
                    )
                    if {asset.id for asset in media_assets} != set(body.media_asset_ids):
                        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy một số ảnh.")
                    already_attached = db.scalar(
                        select(MessageAttachment.media_asset_id)
                        .where(MessageAttachment.media_asset_id.in_(body.media_asset_ids))
                        .limit(1)
                    )
                    if already_attached is not None:
                        raise ApiProblem(
                            409,
                            "MEDIA_ASSET_ALREADY_ATTACHED",
                            "Một hoặc nhiều ảnh đã được gửi trong hội thoại khác.",
                        )

                conversation.last_message_seq += 1
                message = Message(
                    conversation_id=conversation_id,
                    sequence=conversation.last_message_seq,
                    sender_id=user.id,
                    message_type=body.type,
                    body=text_body if body.type == "TEXT" else None,
                    client_message_id=body.client_message_id,
                )
                db.add(message)
                db.flush()
                if body.type == "IMAGE":
                    db.add_all(
                        MessageAttachment(
                            message_id=message.id,
                            media_asset_id=asset_id,
                            position=position,
                        )
                        for position, asset_id in enumerate(body.media_asset_ids)
                    )
                    db.flush()
                db.refresh(message)
                conversation.last_message_at = message.created_at
                result_message = message
                created = True

            response_message = _message_response(
                db,
                result_message,
                user,
                member.member_kind,
            )
        return response_message, created
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể gửi tin nhắn.") from None


def mark_conversation_read(
    db: Session,
    user: User,
    conversation_id: UUID,
    body: MarkReadRequest,
) -> ReadCursorResponse:
    try:
        db.commit()
        with db.begin():
            member = db.scalar(
                select(ConversationMember)
                .where(
                    ConversationMember.conversation_id == conversation_id,
                    ConversationMember.user_id == user.id,
                )
                .with_for_update()
            )
            if member is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")

            latest_sequence = db.scalar(
                select(Conversation.last_message_seq).where(Conversation.id == conversation_id)
            )
            requested_sequence = body.last_read_sequence
            if requested_sequence > latest_sequence:
                raise ApiProblem(
                    422,
                    "VALIDATION_ERROR",
                    "lastReadSequence không thể vượt qua tin nhắn mới nhất.",
                )
            if requested_sequence > 0:
                target_exists = db.scalar(
                    select(Message.id).where(
                        Message.conversation_id == conversation_id,
                        Message.sequence == requested_sequence,
                    )
                )
                if target_exists is None:
                    raise ApiProblem(
                        422,
                        "VALIDATION_ERROR",
                        "lastReadSequence phải thuộc hội thoại này.",
                    )

            if requested_sequence > member.last_read_seq:
                member.last_read_seq = requested_sequence
            current_cursor = member.last_read_seq
            unread_count = db.scalar(
                select(func.count())
                .select_from(Message)
                .where(
                    Message.conversation_id == conversation_id,
                    Message.sequence > current_cursor,
                    Message.sender_id != user.id,
                )
            ) or 0
        return ReadCursorResponse(
            last_read_sequence=current_cursor,
            unread_count=unread_count,
        )
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể cập nhật trạng thái đọc.") from None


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
                    url=f"/api/v1/media/{attachment.media_asset_id}",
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

