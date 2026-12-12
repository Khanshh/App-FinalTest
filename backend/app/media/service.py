from pathlib import Path
from uuid import UUID, uuid4

from sqlalchemy import or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.chat.models import Conversation, ConversationMember, Message, MessageAttachment
from app.core.problems import ApiProblem
from app.identity.models import User, UserRole
from app.media.models import MediaAsset
from app.media.storage import asset_path, persist_image


def create_image_asset(db: Session, user: User, data: bytes, mime_type: str) -> MediaAsset:
    asset_id = uuid4()
    storage_key = f"{asset_id.hex[:2]}/{asset_id.hex}"
    try:
        persist_image(storage_key, data)
    except OSError:
        raise ApiProblem(503, "MEDIA_UNAVAILABLE", "Tạm thời chưa thể lưu ảnh.") from None
    except RuntimeError:
        raise ApiProblem(
            503, "MEDIA_UNAVAILABLE", "Kho lưu ảnh chưa được cấu hình hợp lệ."
        ) from None

    asset = MediaAsset(
        id=asset_id,
        uploaded_by=user.id,
        storage_key=storage_key,
        mime_type=mime_type,
        size_bytes=len(data),
    )
    try:
        db.commit()
        with db.begin():
            db.add(asset)
            db.flush()
    except SQLAlchemyError:
        db.rollback()
        asset_path(storage_key).unlink(missing_ok=True)
        raise ApiProblem(503, "MEDIA_UNAVAILABLE", "Tạm thời chưa thể lưu thông tin ảnh.") from None
    return asset


def get_image_asset(db: Session, user: User, asset_id: UUID) -> tuple[MediaAsset, Path]:
    conversation_access = (
        select(MessageAttachment.message_id)
        .join(Message, Message.id == MessageAttachment.message_id)
        .join(
            ConversationMember,
            (ConversationMember.conversation_id == Message.conversation_id)
            & (ConversationMember.user_id == user.id),
        )
        .where(MessageAttachment.media_asset_id == MediaAsset.id)
        .exists()
    )
    support_queue_access = (
        select(MessageAttachment.message_id)
        .join(Message, Message.id == MessageAttachment.message_id)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .where(
            MessageAttachment.media_asset_id == MediaAsset.id,
            Conversation.kind == "SUPPORT",
            or_(
                Conversation.assigned_admin_id.is_(None), Conversation.assigned_admin_id == user.id
            ),
            select(UserRole.user_id)
            .where(UserRole.user_id == user.id, UserRole.role_code == "ADMIN")
            .exists(),
        )
        .exists()
    )
    try:
        asset = db.scalar(
            select(MediaAsset).where(
                MediaAsset.id == asset_id,
                or_(MediaAsset.uploaded_by == user.id, conversation_access, support_queue_access),
            )
        )
    except SQLAlchemyError:
        raise ApiProblem(503, "MEDIA_UNAVAILABLE", "Tạm thời chưa thể tải ảnh.") from None
    if asset is None:
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy ảnh.")

    try:
        path = asset_path(asset.storage_key)
    except RuntimeError:
        raise ApiProblem(
            503, "MEDIA_UNAVAILABLE", "Kho lưu ảnh chưa được cấu hình hợp lệ."
        ) from None
    if not path.is_file():
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy ảnh.")
    return asset, path
