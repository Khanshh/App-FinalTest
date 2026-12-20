from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, UploadFile
from fastapi.responses import FileResponse

from app.core.problems import ApiProblem
from app.identity.dependencies import CurrentUser, Database
from app.media.images import ImagePurpose
from app.media.schemas import MediaResponse
from app.media.service import create_image_asset, get_image_asset
from app.media.storage import (
    MAX_IMAGE_BYTES,
    MAX_VIDEO_BYTES,
    InvalidImage,
    UnsupportedImage,
    valid_mp4_video,
    validate_image,
)

router = APIRouter(prefix="/media")


@router.post("", response_model=MediaResponse, status_code=201)
def upload_media(
    user: CurrentUser,
    db: Database,
    file: Annotated[UploadFile, File()],
    purpose: ImagePurpose | None = None,
) -> MediaResponse:
    try:
        header = file.file.read(12)
        is_video = header[4:8] == b"ftyp"
        limit = MAX_VIDEO_BYTES if is_video else MAX_IMAGE_BYTES
        data = header + file.file.read(limit + 1 - len(header))
    finally:
        file.file.close()
    if not data:
        raise ApiProblem(400, "INVALID_IMAGE", "Tệp ảnh không được để trống.")
    if len(data) > limit:
        raise ApiProblem(413, "FILE_TOO_LARGE", "Ảnh tối đa 5 MiB, video MP4 tối đa 30 MiB.")
    try:
        if is_video:
            if purpose:
                raise ApiProblem(
                    415, "UNSUPPORTED_IMAGE_TYPE", "Chỉ chấp nhận ảnh JPEG, PNG, WebP."
                )
            if not valid_mp4_video(data):
                raise ApiProblem(400, "INVALID_VIDEO", "Tệp MP4 phải chứa video hợp lệ.")
            mime_type = "video/mp4"
        else:
            mime_type = validate_image(data)
    except UnsupportedImage:
        raise ApiProblem(
            415, "UNSUPPORTED_IMAGE_TYPE", "Chỉ chấp nhận JPEG, PNG, WebP hoặc video MP4."
        ) from None
    except InvalidImage:
        raise ApiProblem(400, "INVALID_IMAGE", "Dữ liệu ảnh không hợp lệ.") from None

    asset = create_image_asset(db, user, data, mime_type, purpose=purpose)
    return MediaResponse(
        id=asset.id,
        url=f"/api/v1/media/{asset.id}",
        mime_type=asset.mime_type,
        size_bytes=asset.size_bytes,
    )


@router.get("/{media_id}")
def get_image(media_id: UUID, user: CurrentUser, db: Database) -> FileResponse:
    asset, path = get_image_asset(db, user, media_id)
    suffix = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "video/mp4": ".mp4",
    }[asset.mime_type]
    return FileResponse(
        path,
        media_type=asset.mime_type,
        filename=f"{asset.id}{suffix}",
        content_disposition_type="inline",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
