import logging
import mimetypes
import uuid
from pathlib import Path
from urllib.parse import urljoin

import httpx

from app.database import media_dir
from app.websearch import _assert_public_http_url, canonical_fetch_url

logger = logging.getLogger(__name__)

MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB

ALLOWED_MIME_TO_EXT: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}

EXT_TO_MIME: dict[str, str] = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
}


def detect_image_ext(data: bytes, content_type: str | None = None, filename: str | None = None) -> str | None:
    if not data:
        return None
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return ".gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"

    if content_type:
        mime = content_type.split(";")[0].strip().lower()
        if mime in ALLOWED_MIME_TO_EXT:
            return ALLOWED_MIME_TO_EXT[mime]

    if filename:
        ext = Path(filename).suffix.lower()
        if ext in EXT_TO_MIME:
            return ".jpg" if ext == ".jpeg" else ext

    return None


def save_image_bytes(data: bytes, content_type: str | None = None, filename: str | None = None) -> str:
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("Image exceeds 8 MB size limit")
    ext = detect_image_ext(data, content_type=content_type, filename=filename)
    if ext is None:
        raise ValueError("Unsupported image format. Allowed: jpeg, png, webp, gif")
    stored_name = f"{uuid.uuid4().hex}{ext}"
    target = media_dir() / stored_name
    target.write_bytes(data)
    return stored_name


def delete_media_file(stored_name: str | None) -> None:
    if not stored_name:
        return
    safe_name = Path(stored_name).name
    if not safe_name or safe_name != stored_name:
        return
    target = media_dir() / safe_name
    try:
        if target.is_file():
            target.unlink()
    except OSError:
        logger.warning("Could not delete media file %s", safe_name)


def media_file_path(stored_name: str) -> Path | None:
    safe_name = Path(stored_name).name
    if not safe_name or safe_name != stored_name:
        return None
    target = media_dir() / safe_name
    if not target.is_file():
        return None
    return target


def media_mime_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in EXT_TO_MIME:
        return EXT_TO_MIME[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"


async def fetch_remote_image(url: str) -> tuple[bytes, str]:
    current = canonical_fetch_url(url)
    headers = {"User-Agent": "Mozilla/5.0 (compatible; ImageKeeper/1.0; +https://localhost)"}
    async with httpx.AsyncClient(timeout=20.0, follow_redirects=False, headers=headers) as client:
        for _ in range(5):
            _assert_public_http_url(current)
            response = await client.get(current)
            if response.is_redirect:
                location = response.headers.get("Location")
                if not location:
                    raise RuntimeError("Redirect without Location header")
                current = urljoin(current, location)
                continue
            response.raise_for_status()
            content_type = (response.headers.get("content-type") or "").split(";")[0].strip().lower()
            if len(response.content) > MAX_IMAGE_BYTES:
                raise ValueError("Remote image exceeds 8 MB limit")
            ext = detect_image_ext(response.content, content_type=content_type, filename=current)
            if ext is None:
                raise ValueError("Remote file is not a supported image (jpeg, png, webp, gif)")
            mime = EXT_TO_MIME.get(ext, content_type or "image/png")
            return response.content, mime
    raise RuntimeError("Too many redirects")


async def download_remote_image(url: str) -> str:
    data, mime = await fetch_remote_image(url)
    return save_image_bytes(data, content_type=mime, filename=url)
