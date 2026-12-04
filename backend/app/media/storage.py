import os
from io import BytesIO
from pathlib import Path
import warnings

from PIL import Image

from app.core.config import PROJECT_DIR, get_settings

MAX_IMAGE_BYTES = 5_242_880
MAX_IMAGE_PIXELS = 25_000_000
IMAGE_SIGNATURES = {
    "jpeg": (b"\xff\xd8\xff", "JPEG", "image/jpeg"),
    "png": (b"\x89PNG\r\n\x1a\n", "PNG", "image/png"),
    "webp": (b"RIFF", "WEBP", "image/webp"),
}


class UnsupportedImage(Exception):
    pass


class InvalidImage(Exception):
    pass


def validate_image(data: bytes) -> str:
    signature_format = None
    if data.startswith(IMAGE_SIGNATURES["jpeg"][0]):
        signature_format = "JPEG"
    elif data.startswith(IMAGE_SIGNATURES["png"][0]):
        signature_format = "PNG"
    elif len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        signature_format = "WEBP"
    if signature_format is None:
        raise UnsupportedImage

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as image:
                if image.format != signature_format:
                    raise InvalidImage
                if image.width <= 0 or image.height <= 0:
                    raise InvalidImage
                if image.width * image.height > MAX_IMAGE_PIXELS:
                    raise InvalidImage
                if getattr(image, "n_frames", 1) != 1:
                    raise InvalidImage
                image.verify()
            with Image.open(BytesIO(data)) as image:
                image.load()
    except (
        EOFError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        OSError,
        SyntaxError,
        ValueError,
    ) as exc:
        raise InvalidImage from exc

    return IMAGE_SIGNATURES[signature_format.lower()][2]


def asset_path(storage_key: str) -> Path:
    root = get_settings().media_storage_dir.expanduser().resolve()
    project_root = PROJECT_DIR.resolve()
    if root == project_root or root.is_relative_to(project_root):
        raise RuntimeError("MEDIA_STORAGE_DIR must be outside the project source tree")
    path = (root / storage_key).resolve()
    if not path.is_relative_to(root):
        raise RuntimeError("Invalid media storage key")
    return path


def persist_image(storage_key: str, data: bytes) -> Path:
    destination = asset_path(storage_key)
    root = get_settings().media_storage_dir.expanduser().resolve()
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if os.name != "nt":
        os.chmod(root, 0o700)
        os.chmod(destination.parent, 0o700)
    temporary = destination.with_name(f".{destination.name}.upload")
    try:
        with temporary.open("xb") as file:
            if os.name != "nt":
                os.chmod(temporary, 0o600)
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, destination)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    return destination
