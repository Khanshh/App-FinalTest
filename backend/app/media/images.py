"""Attach only uploaded images of the intended purpose, never client file paths."""

from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi.responses import FileResponse, Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.problems import ApiProblem
from app.media.models import MediaAsset
from app.media.storage import asset_path, court_cover_thumbnail

ImagePurpose = Literal["avatar", "court", "application"]
MEDIA_PREFIX = "/api/v1/media/"
_IMAGE_HEADERS = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}


def image_id(url: str | None) -> UUID | None:
    if not url or not url.startswith(MEDIA_PREFIX):
        return None
    try:
        value = UUID(url.removeprefix(MEDIA_PREFIX))
    except ValueError:
        return None
    return value if url == f"{MEDIA_PREFIX}{value}" else None


def _images(owner_id: UUID, purpose: ImagePurpose):
    return select(MediaAsset).where(
        MediaAsset.uploaded_by == owner_id,
        MediaAsset.mime_type.in_(("image/png", "image/jpeg", "image/webp")),
        MediaAsset.storage_key.startswith(f"{purpose}/"),
    )


def unscoped_media():
    """Chat and review uploads have no specific image destination."""
    return ~or_(
        MediaAsset.storage_key.startswith("avatar/"),
        MediaAsset.storage_key.startswith("application/"),
        MediaAsset.storage_key.startswith("court/"),
    )


def _stored_file(asset: MediaAsset) -> Path:
    try:
        return asset_path(asset.storage_key)
    except RuntimeError:
        raise ApiProblem(
            503, "MEDIA_UNAVAILABLE", "Kho lưu ảnh chưa được cấu hình hợp lệ."
        ) from None


def require_images(db: Session, owner_id: UUID, urls: list[str], purpose: ImagePurpose) -> None:
    if not urls:
        return
    ids = {image_id(url) for url in urls}
    if None not in ids and len(ids) == len(urls):
        assets = db.scalars(_images(owner_id, purpose).where(MediaAsset.id.in_(ids))).all()
        if len(assets) == len(ids) and all(_stored_file(a).is_file() for a in assets):
            return
    raise ApiProblem(
        422, "INVALID_IMAGE", "Ảnh không hợp lệ hoặc không còn tồn tại. Hãy chọn lại ảnh."
    )


def _find_image(
    db: Session, owner_id: UUID, asset_id: UUID, purpose: ImagePurpose
) -> tuple[MediaAsset, Path]:
    asset = db.scalar(_images(owner_id, purpose).where(MediaAsset.id == asset_id))
    if asset is None or not (path := _stored_file(asset)).is_file():
        raise ApiProblem(404, "RESOURCE_NOT_FOUND", "Không tìm thấy ảnh.")
    return asset, path


def image_file(db: Session, owner_id: UUID, asset_id: UUID, purpose: ImagePurpose) -> FileResponse:
    asset, path = _find_image(db, owner_id, asset_id, purpose)
    return FileResponse(path, media_type=asset.mime_type, headers=_IMAGE_HEADERS)


def court_cover_response(db: Session, owner_id: UUID, asset_id: UUID) -> Response:
    _, path = _find_image(db, owner_id, asset_id, "court")
    try:
        data = court_cover_thumbnail(path)
    except (OSError, ValueError) as exc:
        raise ApiProblem(503, "MEDIA_UNAVAILABLE", "Tạm thời chưa thể tải ảnh bìa sân.") from exc
    return Response(data, media_type="image/webp", headers=_IMAGE_HEADERS)
