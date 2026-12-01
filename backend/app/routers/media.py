import logging

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse, Response

from app.media import fetch_remote_image, media_file_path, media_mime_type

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/proxy")
async def proxy_image(url: str = Query(..., min_length=1)):
    try:
        data, mime = await fetch_remote_image(url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.warning("Image proxy failed for %s: %s", url, exc)
        raise HTTPException(status_code=502, detail="Could not fetch remote image") from exc

    return Response(
        content=data,
        media_type=mime,
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/{stored_name}")
def get_media(stored_name: str):
    path = media_file_path(stored_name)
    if path is None:
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(
        path=path,
        media_type=media_mime_type(path),
        headers={"Cache-Control": "public, max-age=86400"},
    )
