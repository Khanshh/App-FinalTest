from pathlib import Path
from uuid import UUID, uuid4

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.chat.models import Conversation, ConversationMember, Message, MessageAttachment
from app.core.problems import ApiProblem
from app.identity.models import User, UserRole
from app.media.images import ImagePurpose, unscoped_media
from app.media.models import MediaAsset
from app.media.schemas import MediaResponse
from app.media.storage import asset_path, persist_image
from app.reviews.access import reviewed_media_ids


def review_assets():
    """Exclude purpose-specific uploads and all chat attachments, including recalled ones."""
    attached = (
        select(MessageAttachment.message_id)
        .where(MessageAttachment.media_asset_id == MediaAsset.id)
        .exists()
    )
    return select(MediaAsset).where(unscoped_media(), ~attached).subquery()


def owned_media(db: Session, user_id: UUID, ids: list[UUID]) -> dict[UUID, MediaResponse]:
    if not ids:
        return {}
    assets = db.scalars(
        select(MediaAsset).where(
            MediaAsset.uploaded_by == user_id, MediaAsset.id.in_(ids), unscoped_media()
        )
    )
    return {
        a.id: MediaResponse(
            id=a.id, url=f"/api/v1/media/{a.id}", mime_type=a.mime_type, size_bytes=a.size_bytes
        )
        for a in assets
    }


def create_image_asset(
    db: Session, user: User, data: bytes, mime_type: str, *, purpose: ImagePurpose | None = None
) -> MediaAsset:
    asset_id = uuid4()
    storage_key = f"{asset_id.hex[:2]}/{asset_id.hex}"
    if purpose:
        storage_key = f"{purpose}/{storage_key}"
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
        .where(
            MessageAttachment.media_asset_id == MediaAsset.id,
            Message.deleted_at.is_(None),
            Message.sequence > func.coalesce(ConversationMember.cleared_through_seq, 0),
        )
        .exists()
    )
    support_queue_access = (
        select(MessageAttachment.message_id)
        .join(Message, Message.id == MessageAttachment.message_id)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .where(
            MessageAttachment.media_asset_id == MediaAsset.id,
            Conversation.kind == "SUPPORT",
            Conversation.assigned_admin_id.is_(None),
            Message.deleted_at.is_(None),
            select(UserRole.user_id)
            .where(UserRole.user_id == user.id, UserRole.role_code == "ADMIN")
            .exists(),
        )
        .exists()
    )
    is_attached = (
        select(MessageAttachment.message_id)
        .where(MessageAttachment.media_asset_id == MediaAsset.id)
        .exists()
    )
    try:
        asset = db.scalar(
            select(MediaAsset).where(
                MediaAsset.id == asset_id,
                or_(
                    and_(MediaAsset.uploaded_by == user.id, ~is_attached),
                    MediaAsset.id.in_(reviewed_media_ids(user.id)),
                    conversation_access,
                    support_queue_access,
                ),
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
