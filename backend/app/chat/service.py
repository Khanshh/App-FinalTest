from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from fastapi.responses import FileResponse
from sqlalchemy import String, and_, func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.account.service import profile_avatars
from app.booking.owner_service import owner_booking_customer
from app.chat.models import (
    Conversation,
    ConversationMember,
    Message,
    MessageAction,
    MessageAttachment,
)
from app.chat.schemas import (
    ActionResponse,
    AttachmentResponse,
    ConversationClaimResponse,
    ConversationCreateResponse,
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
from app.identity.models import User, UserRole
from app.media.images import image_file, image_id, unscoped_media
from app.media.models import MediaAsset
from app.notifications.service import (
    create_notification,
    read_conversation_notifications,
    withdraw_event,
)
from app.venue.service import get_chat_target, get_chat_targets

DELETED_MESSAGE_PREVIEW = "Tin nhắn đã được thu hồi"


def _last_message_response(message: Message | None) -> LastMessageResponse | None:
    if message is None:
        return None
    message_type = message.message_type if message.message_type in ("TEXT", "IMAGE") else "ACTION"
    if message.deleted_at is not None:
        preview = DELETED_MESSAGE_PREVIEW
    elif message_type == "TEXT":
        preview = message.body or ""
    else:
        preview = "Ảnh" if message_type == "IMAGE" else "Nội dung được chia sẻ"
    return LastMessageResponse(
        id=message.id,
        sequence=message.sequence,
        type=message_type,
        preview=preview,
        created_at=message.created_at,
    )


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
        text=message.body if message.deleted_at is None else None,
        attachments=attachments if message.deleted_at is None else [],
        action=None,
        created_at=message.created_at,
        deleted_at=message.deleted_at,
    )


@dataclass
class MessageHistoryResponseData:
    items: list[MessageResponse]
    has_more_before: bool
    has_more_after: bool
    oldest_sequence: int | None
    latest_sequence: int | None
    other_participant: ParticipantResponse | None


def create_venue_conversation(
    db: Session,
    user: User,
    venue_id: UUID | None,
    booking_id: UUID | None = None,
) -> tuple[ConversationCreateResponse, bool]:
    if venue_id is None:
        raise ApiProblem(422, "VALIDATION_ERROR", "venueId is required for venue conversations.")
    try:
        db.commit()
        with db.begin():
            target = get_chat_target(db, venue_id, lock=True)
            if target is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy cơ sở.")
            customer_id = user.id
            if booking_id is not None:
                customer_id = owner_booking_customer(db, user.id, booking_id, venue_id)
                if customer_id is None:
                    raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy lượt đặt sân.")
            if target.owner_id == customer_id:
                raise ApiProblem(
                    403, "FORBIDDEN", "Chủ cơ sở không thể nhắn tin với chính cơ sở của mình."
                )
            is_customer = db.scalar(
                select(UserRole.user_id).where(
                    UserRole.user_id == customer_id,
                    UserRole.role_code == "CUSTOMER",
                )
            )
            if is_customer is None:
                raise ApiProblem(403, "FORBIDDEN", "Chỉ khách hàng được mở hội thoại với cơ sở.")

            existing = db.scalar(
                select(Conversation).where(
                    Conversation.kind == "VENUE",
                    Conversation.venue_id == venue_id,
                    Conversation.customer_id == customer_id,
                )
            )
            if existing is not None:
                return ConversationCreateResponse(id=existing.id, kind="VENUE"), False

            conversation = Conversation(
                kind="VENUE",
                venue_id=venue_id,
                customer_id=customer_id,
                created_by=user.id,
            )
            db.add(conversation)
            db.flush()
            db.add_all(
                [
                    ConversationMember(
                        conversation_id=conversation.id,
                        user_id=customer_id,
                        member_kind="CUSTOMER",
                    ),
                    ConversationMember(
                        conversation_id=conversation.id,
                        user_id=target.owner_id,
                        member_kind="OWNER",
                    ),
                ]
            )
            db.flush()
            return ConversationCreateResponse(id=conversation.id, kind="VENUE"), True
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(
            503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể mở hội thoại với cơ sở."
        ) from None


def create_support_conversation(
    db: Session,
    user: User,
) -> tuple[ConversationCreateResponse, bool]:
    try:
        db.commit()
        with db.begin():
            requester_roles = set(
                db.scalars(
                    select(UserRole.role_code).where(
                        UserRole.user_id == user.id,
                        UserRole.role_code.in_(("CUSTOMER", "OWNER")),
                    )
                )
            )
            if not requester_roles:
                raise ApiProblem(403, "FORBIDDEN", "Chỉ khách hàng hoặc chủ sân được mở hỗ trợ.")

            db.scalar(select(User).where(User.id == user.id).with_for_update())
            existing = db.scalar(
                select(Conversation).where(
                    Conversation.kind == "SUPPORT",
                    Conversation.support_requester_id == user.id,
                )
            )
            if existing is not None:
                return ConversationCreateResponse(id=existing.id, kind="SUPPORT"), False

            conversation = Conversation(
                kind="SUPPORT",
                support_requester_id=user.id,
                created_by=user.id,
            )
            db.add(conversation)
            db.flush()
            db.add(
                ConversationMember(
                    conversation_id=conversation.id,
                    user_id=user.id,
                    member_kind="SUPPORT_REQUESTER",
                )
            )
            db.flush()
            return ConversationCreateResponse(id=conversation.id, kind="SUPPORT"), True
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(
            503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể mở hội thoại hỗ trợ."
        ) from None


def claim_support_conversation(
    db: Session,
    user: User,
    conversation_id: UUID,
) -> ConversationClaimResponse:
    try:
        db.commit()
        with db.begin():
            is_admin = db.scalar(
                select(UserRole.user_id).where(
                    UserRole.user_id == user.id,
                    UserRole.role_code == "ADMIN",
                )
            )
            if is_admin is None:
                raise ApiProblem(403, "FORBIDDEN", "Chỉ admin được nhận hội thoại hỗ trợ.")

            conversation = db.scalar(
                select(Conversation).where(Conversation.id == conversation_id).with_for_update()
            )
            if conversation is None or conversation.kind != "SUPPORT":
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại hỗ trợ.")
            if conversation.support_requester_id == user.id:
                raise ApiProblem(403, "FORBIDDEN", "Admin không thể nhận yêu cầu hỗ trợ của mình.")
            if conversation.assigned_admin_id not in (None, user.id):
                raise ApiProblem(
                    409,
                    "CONVERSATION_ALREADY_CLAIMED",
                    "Hội thoại đã được admin khác nhận xử lý.",
                )

            if conversation.assigned_admin_id is None:
                conversation.assigned_admin_id = user.id
                conversation.assigned_at = datetime.now(UTC)
            member = db.get(ConversationMember, (conversation_id, user.id))
            if member is None:
                db.add(
                    ConversationMember(
                        conversation_id=conversation_id,
                        user_id=user.id,
                        member_kind="ADMIN",
                    )
                )
            elif member.member_kind != "ADMIN":
                raise ApiProblem(
                    409, "CONVERSATION_ALREADY_CLAIMED", "Không thể nhận hội thoại này."
                )
            return ConversationClaimResponse(
                id=conversation_id, support_assignment="ASSIGNED_TO_ME"
            )
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể nhận hội thoại.") from None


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
                select(Conversation).where(Conversation.id == conversation_id).with_for_update()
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
                                unscoped_media(),
                                MediaAsset.id.in_(body.media_asset_ids),
                                MediaAsset.uploaded_by == user.id,
                                MediaAsset.mime_type.in_(("image/jpeg", "image/png", "image/webp")),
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
                recipients = db.scalars(
                    select(ConversationMember.user_id).where(
                        ConversationMember.conversation_id == conversation_id,
                        ConversationMember.user_id != user.id,
                    )
                )
                for recipient_id in recipients:
                    create_notification(
                        db,
                        recipient_id,
                        notification_type="message",
                        title="Tin nhắn mới",
                        body="Bạn vừa nhận được một ảnh."
                        if body.type == "IMAGE"
                        else "Bạn có tin nhắn mới trong SHUTTLE.",
                        target_kind="conversation",
                        target_id=conversation_id,
                        source_event_key=f"message:{message.id}",
                    )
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


def _read_alerts(db: Session, user_id: UUID, conversation_id: UUID, through: int) -> None:
    # A newer message may already have arrived while the read request was in flight.
    keys = select("message:" + Message.id.cast(String)).where(
        Message.conversation_id == conversation_id, Message.sequence <= through
    )
    read_conversation_notifications(db, user_id, conversation_id, keys)


def delete_conversation(
    db: Session, user: User, conversation_id: UUID, through_sequence: int
) -> None:
    try:
        db.commit()
        with db.begin():
            conversation = db.scalar(
                select(Conversation).where(Conversation.id == conversation_id).with_for_update()
            )
            member = db.scalar(
                select(ConversationMember)
                .where(
                    ConversationMember.conversation_id == conversation_id,
                    ConversationMember.user_id == user.id,
                )
                .with_for_update()
            )
            if conversation is None or member is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")
            if through_sequence > conversation.last_message_seq:
                raise ApiProblem(422, "VALIDATION_ERROR", "Mốc xóa vượt quá tin nhắn mới nhất.")
            member.cleared_through_seq = max(member.cleared_through_seq or 0, through_sequence)
            member.last_read_seq = max(member.last_read_seq, through_sequence)
            _read_alerts(db, user.id, conversation_id, through_sequence)
    except SQLAlchemyError:
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể xóa đoạn chat.") from None


def delete_message(db: Session, user: User, conversation_id: UUID, message_id: UUID) -> None:
    try:
        db.commit()
        with db.begin():
            member = db.get(ConversationMember, (conversation_id, user.id))
            if member is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")
            message = db.scalar(
                select(Message)
                .where(Message.id == message_id, Message.conversation_id == conversation_id)
                .with_for_update()
            )
            if message is None or message.sequence <= (member.cleared_through_seq or 0):
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy tin nhắn.")
            if message.sender_id != user.id:
                raise ApiProblem(403, "FORBIDDEN", "Chỉ người gửi được thu hồi tin nhắn.")
            if message.deleted_at is None:
                message.deleted_at = datetime.now(UTC)
                withdraw_event(db, f"message:{message.id}")
    except SQLAlchemyError:
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể thu hồi tin nhắn.") from None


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

            member.last_read_seq = max(member.last_read_seq, requested_sequence)
            current_cursor = member.last_read_seq
            _read_alerts(db, user.id, conversation_id, current_cursor)
            unread_count = (
                db.scalar(
                    select(func.count())
                    .select_from(Message)
                    .where(
                        Message.conversation_id == conversation_id,
                        Message.sequence > current_cursor,
                        Message.sender_id != user.id,
                        Message.deleted_at.is_(None),
                    )
                )
                or 0
            )
        return ReadCursorResponse(
            last_read_sequence=current_cursor,
            unread_count=unread_count,
        )
    except SQLAlchemyError:
        db.rollback()
        raise ApiProblem(
            503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể cập nhật trạng thái đọc."
        ) from None


def _avatar_url(conversation_id: UUID, asset_id: UUID) -> str:
    return f"/api/v1/conversations/{conversation_id}/avatars/{asset_id}"


def _other_participants(
    db: Session, user_id: UUID, conversation_ids: list[UUID]
) -> dict[UUID, ParticipantResponse]:
    """Only call for conversations where the viewer's membership has been checked."""
    avatars = profile_avatars()
    rows = db.execute(
        select(
            ConversationMember.conversation_id,
            ConversationMember.user_id,
            ConversationMember.member_kind,
            User.full_name,
            User.email,
            Conversation.kind,
            avatars.c.avatar_url,
        )
        .join(User, User.id == ConversationMember.user_id)
        .join(Conversation, Conversation.id == ConversationMember.conversation_id)
        .outerjoin(avatars, avatars.c.user_id == User.id)
        .where(
            ConversationMember.conversation_id.in_(conversation_ids),
            ConversationMember.user_id != user_id,
        )
    )
    participants = {}
    for row in rows:
        asset_id = image_id(row.avatar_url) if row.kind == "VENUE" else None
        participants[row.conversation_id] = ParticipantResponse(
            id=row.user_id,
            display_name=row.full_name or row.email,
            member_kind=row.member_kind,
            avatar_url=_avatar_url(row.conversation_id, asset_id) if asset_id else None,
        )
    return participants


def get_conversation_avatar(
    db: Session, user: User, conversation_id: UUID, asset_id: UUID
) -> FileResponse:
    member = db.get(ConversationMember, (conversation_id, user.id))
    if member and member.member_kind in ("OWNER", "CUSTOMER"):
        other = _other_participants(db, user.id, [conversation_id]).get(conversation_id)
        if other and other.avatar_url == _avatar_url(conversation_id, asset_id):
            return image_file(db, other.id, asset_id, "avatar")
    raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy ảnh.")


def list_conversations(
    db: Session,
    user: User,
    *,
    page: int,
    size: int,
    kind: str | None,
    box: str | None = None,
) -> tuple[list[ConversationResponse], int]:
    if box == "support":
        if kind not in (None, "SUPPORT"):
            raise ApiProblem(422, "VALIDATION_ERROR", "Hộp thư hỗ trợ chỉ chứa hội thoại SUPPORT.")
        return list_support_queue(db, user, page=page, size=size)

    try:
        inbox_filter = and_(
            ConversationMember.user_id == user.id,
            or_(
                ConversationMember.cleared_through_seq.is_(None),
                Conversation.last_message_seq > ConversationMember.cleared_through_seq,
            ),
        )
        query = (
            select(Conversation)
            .join(
                ConversationMember,
                ConversationMember.conversation_id == Conversation.id,
            )
            .where(inbox_filter)
        )
        count_query = (
            select(func.count())
            .select_from(Conversation)
            .join(
                ConversationMember,
                ConversationMember.conversation_id == Conversation.id,
            )
            .where(inbox_filter)
        )
        if box == "customer":
            query = query.where(
                ConversationMember.member_kind.in_(("CUSTOMER", "SUPPORT_REQUESTER"))
            )
            count_query = count_query.where(
                ConversationMember.member_kind.in_(("CUSTOMER", "SUPPORT_REQUESTER"))
            )
        elif box == "owner":
            query = query.where(ConversationMember.member_kind == "OWNER")
            count_query = count_query.where(ConversationMember.member_kind == "OWNER")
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
        others = _other_participants(db, user.id, conversation_ids)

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
                & (Message.sender_id != user.id)
                & Message.deleted_at.is_(None),
            )
            .where(
                ConversationMember.conversation_id.in_(conversation_ids),
                ConversationMember.user_id == user.id,
            )
            .group_by(ConversationMember.conversation_id)
        ).all()
        unread_counts = {conversation_id: count for conversation_id, count in unread_rows}
        venue_targets = get_chat_targets(
            db,
            {
                conversation.venue_id
                for conversation in conversations
                if conversation.venue_id is not None
            },
        )

        items = []
        for conversation in conversations:
            latest = latest_messages.get(conversation.id)
            items.append(
                ConversationResponse(
                    id=conversation.id,
                    kind=conversation.kind,
                    venue=(
                        VenueResponse(
                            id=conversation.venue_id,
                            name=(
                                venue_targets[conversation.venue_id].name
                                if conversation.venue_id in venue_targets
                                else None
                            ),
                        )
                        if conversation.venue_id
                        else None
                    ),
                    other_participant=others.get(conversation.id),
                    last_message=_last_message_response(latest),
                    unread_count=unread_counts.get(conversation.id, 0),
                    needs_reply=(
                        latest is not None
                        and latest.deleted_at is None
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


def list_support_queue(
    db: Session,
    user: User,
    *,
    page: int,
    size: int,
) -> tuple[list[ConversationResponse], int]:
    try:
        is_admin = db.scalar(
            select(UserRole.user_id).where(
                UserRole.user_id == user.id,
                UserRole.role_code == "ADMIN",
            )
        )
        if is_admin is None:
            raise ApiProblem(403, "FORBIDDEN", "Chỉ admin được xem hàng đợi hỗ trợ.")

        queue_filter = and_(
            Conversation.kind == "SUPPORT",
            Conversation.support_requester_id != user.id,
            or_(
                Conversation.assigned_admin_id.is_(None), Conversation.assigned_admin_id == user.id
            ),
            ~select(ConversationMember.user_id)
            .where(
                ConversationMember.conversation_id == Conversation.id,
                ConversationMember.user_id == user.id,
                ConversationMember.cleared_through_seq >= Conversation.last_message_seq,
            )
            .exists(),
        )
        total = db.scalar(select(func.count()).select_from(Conversation).where(queue_filter)) or 0
        conversations = list(
            db.scalars(
                select(Conversation)
                .where(queue_filter)
                .order_by(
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
        requester_by_conversation = {
            member.conversation_id: (member, requester) for member, requester in members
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
        admin_cursors = (
            select(
                ConversationMember.conversation_id,
                ConversationMember.last_read_seq,
            )
            .where(
                ConversationMember.conversation_id.in_(conversation_ids),
                ConversationMember.user_id == user.id,
            )
            .subquery()
        )
        unread_rows = db.execute(
            select(Message.conversation_id, func.count(Message.id))
            .outerjoin(
                admin_cursors,
                admin_cursors.c.conversation_id == Message.conversation_id,
            )
            .where(
                Message.conversation_id.in_(conversation_ids),
                Message.sender_id != user.id,
                Message.sequence > func.coalesce(admin_cursors.c.last_read_seq, 0),
                Message.deleted_at.is_(None),
            )
            .group_by(Message.conversation_id)
        ).all()
        unread_counts = {conversation_id: count for conversation_id, count in unread_rows}

        items = []
        for conversation in conversations:
            latest = latest_messages.get(conversation.id)
            requester = requester_by_conversation.get(conversation.id)
            items.append(
                ConversationResponse(
                    id=conversation.id,
                    kind="SUPPORT",
                    venue=None,
                    other_participant=(
                        ParticipantResponse(
                            id=requester[1].id,
                            display_name=requester[1].full_name or requester[1].email,
                            member_kind=requester[0].member_kind,
                        )
                        if requester
                        else None
                    ),
                    last_message=_last_message_response(latest),
                    unread_count=unread_counts.get(conversation.id, 0),
                    needs_reply=(
                        latest is not None
                        and latest.deleted_at is None
                        and latest.sender_id != user.id
                    ),
                    updated_at=conversation.last_message_at or conversation.created_at,
                    support_assignment=(
                        "ASSIGNED_TO_ME"
                        if conversation.assigned_admin_id == user.id
                        else "UNASSIGNED"
                    ),
                )
            )
        return items, total
    except SQLAlchemyError:
        raise ApiProblem(
            503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể tải hàng đợi hỗ trợ."
        ) from None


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
        member = db.get(ConversationMember, (conversation_id, user.id))
        if member is None:
            is_admin = db.scalar(
                select(UserRole.user_id).where(
                    UserRole.user_id == user.id,
                    UserRole.role_code == "ADMIN",
                )
            )
            shared_support_access = db.scalar(
                select(Conversation.id).where(
                    Conversation.id == conversation_id,
                    Conversation.kind == "SUPPORT",
                    or_(
                        Conversation.assigned_admin_id.is_(None),
                        Conversation.assigned_admin_id == user.id,
                    ),
                )
            )
            if is_admin is None or shared_support_access is None:
                raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy hội thoại.")

        other = None
        if member and member.member_kind in ("OWNER", "CUSTOMER"):
            other = _other_participants(db, user.id, [conversation_id]).get(conversation_id)
        cleared_through = (member.cleared_through_seq or 0) if member else 0
        visible = (Message.conversation_id == conversation_id, Message.sequence > cleared_through)
        query = select(Message).where(*visible)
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
                        *visible,
                        Message.sequence < before_cursor,
                    )
                )
            )
        elif before_sequence is not None:
            query = query.where(Message.sequence < before_sequence).order_by(
                Message.sequence.desc()
            )
            selected = list(db.scalars(query.limit(limit + 1)))
            has_more_before = len(selected) > limit
            messages = list(reversed(selected[:limit]))
            latest_sequence = db.scalar(select(func.max(Message.sequence)).where(*visible))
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
                        *visible,
                    )
                )
                has_more_after = bool(
                    latest_sequence is not None and latest_sequence >= before_sequence
                )
            return MessageHistoryResponseData(
                [], has_more_before, has_more_after, None, None, other
            )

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
            message_id: (sender, member_kind) for message_id, sender, member_kind in sender_rows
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
            deleted = message.deleted_at is not None
            action = None if deleted else actions.get(message.id)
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
                    text=None if deleted else message.body,
                    attachments=[] if deleted else attachments.get(message.id, []),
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
                    deleted_at=message.deleted_at,
                )
            )
        return MessageHistoryResponseData(
            response_items,
            has_more_before,
            has_more_after,
            messages[0].sequence,
            messages[-1].sequence,
            other,
        )
    except SQLAlchemyError:
        raise ApiProblem(503, "CHAT_UNAVAILABLE", "Tạm thời chưa thể tải tin nhắn.") from None
