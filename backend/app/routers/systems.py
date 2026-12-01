import io
import json
import logging
import zipfile
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from app import models, schemas
from app.database import get_db
from app.media import delete_media_file, download_remote_image, media_file_path, save_image_bytes
from app.tags import normalize_tags

logger = logging.getLogger(__name__)

router = APIRouter()

DEFAULT_CATEGORIES = [
    "NAS and Storage",
    "Homelab",
    "Desktop",
    "Server",
    "Hypervisor",
    "Firewall and Router",
    "Media",
    "Live and Rescue",
    "Embedded and SBC",
    "Other",
]


def _normalize_homepage(url: str | None) -> str:
    raw = (url or "").strip()
    if not raw:
        return ""
    if "://" not in raw:
        raw = f"https://{raw}"
    parsed = urlparse(raw)
    host = (parsed.netloc or "").lower().removeprefix("www.")
    path = (parsed.path or "").rstrip("/")
    if not host:
        return ""
    return f"{host}{path}"


def _find_duplicate_os(
    db: Session,
    name: str | None = None,
    homepage: str | None = None,
    exclude_id: int | None = None,
) -> models.OperatingSystem | None:
    clean_name = (name or "").strip().lower()
    clean_home = _normalize_homepage(homepage)

    query = db.query(models.OperatingSystem)
    if exclude_id is not None:
        query = query.filter(models.OperatingSystem.id != exclude_id)

    for row in query.all():
        if clean_name and row.name.strip().lower() == clean_name:
            return row
        if clean_home and _normalize_homepage(row.homepage) == clean_home:
            return row
    return None


def _picture_to_out(pic: models.Picture) -> schemas.PictureOut:
    url = f"/api/media/{pic.stored_name}" if pic.stored_name else (pic.source_url or "")
    return schemas.PictureOut(
        id=pic.id,
        kind=pic.kind,
        source=pic.source,
        caption=pic.caption or "",
        source_url=pic.source_url,
        sort_order=pic.sort_order,
        url=url,
    )


def _release_to_out(rel: models.Release) -> schemas.ReleaseOut:
    return schemas.ReleaseOut(
        id=rel.id,
        os_id=rel.os_id,
        version=rel.version,
        codename=rel.codename,
        released_on=rel.released_on,
        channel=rel.channel,
        summary=rel.summary or "",
        highlights=list(rel.highlights or []),
        hardware_notes=rel.hardware_notes or "",
        install_notes=rel.install_notes or "",
        download_page_url=rel.download_page_url,
        release_notes_url=rel.release_notes_url,
        personal_notes=rel.personal_notes or "",
        isos=[schemas.IsoOut.model_validate(iso) for iso in rel.isos],
        pictures=[_picture_to_out(pic) for pic in rel.pictures],
        created_at=rel.created_at,
    )


def _latest_version(releases: list[models.Release]) -> str | None:
    if not releases:
        return None
    for ch in ("stable", "lts"):
        for rel in releases:
            if (rel.channel or "").lower() == ch and rel.version:
                return rel.version
    return releases[0].version


def _logo_url(pictures: list[models.Picture]) -> str | None:
    logos = [p for p in pictures if p.release_id is None and p.kind == "logo"]
    if not logos:
        return None
    logos.sort(key=lambda p: (p.sort_order, -p.id))
    return _picture_to_out(logos[0]).url


def _system_to_out(sys_row: models.OperatingSystem) -> schemas.SystemOut:
    os_pics = [p for p in sys_row.pictures if p.release_id is None]
    os_pics.sort(key=lambda p: (p.sort_order, p.id))
    return schemas.SystemOut(
        id=sys_row.id,
        name=sys_row.name,
        description=sys_row.description or "",
        category=sys_row.category or "Other",
        homepage=sys_row.homepage,
        docs_url=sys_row.docs_url,
        source_url=sys_row.source_url,
        license=sys_row.license,
        based_on=sys_row.based_on,
        what_it_is=sys_row.what_it_is,
        who_its_for=sys_row.who_its_for,
        deployment_targets=list(sys_row.deployment_targets or []),
        deployment_notes=sys_row.deployment_notes or "",
        highlights=list(sys_row.highlights or []),
        tags=list(sys_row.tags or []),
        personal_notes=sys_row.personal_notes or "",
        query_url=sys_row.query_url,
        created_at=sys_row.created_at,
        updated_at=sys_row.updated_at,
        releases=[_release_to_out(rel) for rel in sys_row.releases],
        pictures=[_picture_to_out(p) for p in os_pics],
        latest_version=_latest_version(list(sys_row.releases)),
        logo_url=_logo_url(list(sys_row.pictures)),
    )


def _system_to_card(sys_row: models.OperatingSystem) -> schemas.SystemCard:
    return schemas.SystemCard(
        id=sys_row.id,
        name=sys_row.name,
        description=sys_row.description or "",
        category=sys_row.category or "Other",
        tags=list(sys_row.tags or []),
        latest_version=_latest_version(list(sys_row.releases)),
        logo_url=_logo_url(list(sys_row.pictures)),
        created_at=sys_row.created_at,
    )


def _load_system(db: Session, os_id: int) -> models.OperatingSystem:
    row = (
        db.query(models.OperatingSystem)
        .options(
            joinedload(models.OperatingSystem.releases).joinedload(models.Release.isos),
            joinedload(models.OperatingSystem.releases).joinedload(models.Release.pictures),
            joinedload(models.OperatingSystem.pictures),
        )
        .filter(models.OperatingSystem.id == os_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Operating system not found")
    return row


async def _download_picked_images(
    db: Session,
    os_id: int,
    images: list[schemas.ImagePick],
    release_id: int | None = None,
) -> None:
    for idx, pick in enumerate(images):
        url = (pick.url or "").strip()
        if not url:
            continue
        try:
            stored_name = await download_remote_image(url)
        except Exception as exc:
            logger.warning("Skipping remote image %s: %s", url, exc)
            continue
        pic = models.Picture(
            os_id=os_id,
            release_id=release_id,
            kind=pick.kind if release_id is None else "screenshot",
            source="research",
            stored_name=stored_name,
            caption=(pick.alt or "")[:300],
            source_url=url[:800],
            sort_order=idx,
        )
        db.add(pic)


def _add_release_record(
    db: Session,
    os_id: int,
    rel_in: schemas.ReleaseIn,
) -> models.Release:
    rel = models.Release(
        os_id=os_id,
        version=rel_in.version.strip(),
        codename=rel_in.codename,
        released_on=rel_in.released_on,
        channel=rel_in.channel,
        summary=rel_in.summary,
        highlights=list(rel_in.highlights or []),
        hardware_notes=rel_in.hardware_notes,
        install_notes=rel_in.install_notes,
        download_page_url=rel_in.download_page_url,
        release_notes_url=rel_in.release_notes_url,
        personal_notes=rel_in.personal_notes,
    )
    db.add(rel)
    db.flush()
    for iso_in in rel_in.isos:
        db.add(
            models.IsoArtifact(
                release_id=rel.id,
                architecture=iso_in.architecture,
                edition=iso_in.edition,
                filename=iso_in.filename,
                size=iso_in.size,
                download_url=iso_in.download_url,
                sha256=iso_in.sha256,
                checksum_url=iso_in.checksum_url,
            )
        )
    return rel


@router.get("", response_model=list[schemas.SystemCard])
def list_systems(
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    tag: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.OperatingSystem)
        .options(
            joinedload(models.OperatingSystem.releases),
            joinedload(models.OperatingSystem.pictures),
        )
        .order_by(models.OperatingSystem.created_at.desc(), models.OperatingSystem.id.desc())
        .all()
    )
    q_lower = (q or "").strip().lower()
    cat_lower = (category or "").strip().lower()
    tag_lower = (tag or "").strip().lower()

    results: list[schemas.SystemCard] = []
    for row in rows:
        if q_lower:
            haystack = f"{row.name} {row.description or ''}".lower()
            if q_lower not in haystack:
                continue
        if cat_lower and (row.category or "").strip().lower() != cat_lower:
            continue
        if tag_lower:
            row_tags = [t.lower() for t in (row.tags or [])]
            if tag_lower not in row_tags:
                continue
        results.append(_system_to_card(row))
    return results


@router.get("/categories", response_model=list[str])
def list_categories(db: Session = Depends(get_db)):
    used = [
        r[0]
        for r in db.query(models.OperatingSystem.category).distinct().all()
        if r[0]
    ]
    seen: set[str] = set()
    ordered: list[str] = []
    for cat in [*DEFAULT_CATEGORIES, *sorted(used)]:
        if cat not in seen:
            seen.add(cat)
            ordered.append(cat)
    return ordered


@router.get("/tags", response_model=list[str])
def list_tags(db: Session = Depends(get_db)):
    all_tags: set[str] = set()
    for (tags,) in db.query(models.OperatingSystem.tags).all():
        for t in tags or []:
            if t:
                all_tags.add(t)
    return sorted(all_tags)


@router.get("/check-duplicate", response_model=schemas.DuplicateCheckResponse)
def check_duplicate(
    name: Optional[str] = Query(None),
    url: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    match = _find_duplicate_os(db, name=name, homepage=url)
    if match is None:
        return schemas.DuplicateCheckResponse(exists=False)
    return schemas.DuplicateCheckResponse(exists=True, id=match.id, name=match.name)


@router.get("/export")
def export_catalog(db: Session = Depends(get_db)):
    rows = (
        db.query(models.OperatingSystem)
        .options(
            joinedload(models.OperatingSystem.releases).joinedload(models.Release.isos),
            joinedload(models.OperatingSystem.releases).joinedload(models.Release.pictures),
            joinedload(models.OperatingSystem.pictures),
        )
        .order_by(models.OperatingSystem.id.asc())
        .all()
    )

    buf = io.BytesIO()
    exported_systems: list[dict] = []
    written_media: set[str] = set()

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for sys_row in rows:
            os_pics_meta: list[dict] = []
            for pic in sorted([p for p in sys_row.pictures if p.release_id is None], key=lambda p: (p.sort_order, p.id)):
                file_ref = None
                if pic.stored_name:
                    path = media_file_path(pic.stored_name)
                    if path is not None:
                        file_ref = f"media/{pic.stored_name}"
                        if pic.stored_name not in written_media:
                            zf.write(path, arcname=file_ref)
                            written_media.add(pic.stored_name)
                os_pics_meta.append(
                    {
                        "kind": pic.kind,
                        "source": pic.source,
                        "caption": pic.caption or "",
                        "source_url": pic.source_url,
                        "sort_order": pic.sort_order,
                        "file": file_ref,
                    }
                )

            releases_meta: list[dict] = []
            for rel in sorted(sys_row.releases, key=lambda r: r.id):
                rel_pics_meta: list[dict] = []
                for pic in sorted(rel.pictures, key=lambda p: (p.sort_order, p.id)):
                    file_ref = None
                    if pic.stored_name:
                        path = media_file_path(pic.stored_name)
                        if path is not None:
                            file_ref = f"media/{pic.stored_name}"
                            if pic.stored_name not in written_media:
                                zf.write(path, arcname=file_ref)
                                written_media.add(pic.stored_name)
                    rel_pics_meta.append(
                        {
                            "kind": pic.kind,
                            "source": pic.source,
                            "caption": pic.caption or "",
                            "source_url": pic.source_url,
                            "sort_order": pic.sort_order,
                            "file": file_ref,
                        }
                    )

                releases_meta.append(
                    {
                        "version": rel.version,
                        "codename": rel.codename,
                        "released_on": rel.released_on,
                        "channel": rel.channel,
                        "summary": rel.summary or "",
                        "highlights": list(rel.highlights or []),
                        "hardware_notes": rel.hardware_notes or "",
                        "install_notes": rel.install_notes or "",
                        "download_page_url": rel.download_page_url,
                        "release_notes_url": rel.release_notes_url,
                        "personal_notes": rel.personal_notes or "",
                        "isos": [
                            {
                                "architecture": iso.architecture,
                                "edition": iso.edition,
                                "filename": iso.filename,
                                "size": iso.size,
                                "download_url": iso.download_url,
                                "sha256": iso.sha256,
                                "checksum_url": iso.checksum_url,
                            }
                            for iso in rel.isos
                        ],
                        "pictures": rel_pics_meta,
                    }
                )

            exported_systems.append(
                {
                    "name": sys_row.name,
                    "description": sys_row.description or "",
                    "category": sys_row.category or "Other",
                    "homepage": sys_row.homepage,
                    "docs_url": sys_row.docs_url,
                    "source_url": sys_row.source_url,
                    "license": sys_row.license,
                    "based_on": sys_row.based_on,
                    "what_it_is": sys_row.what_it_is,
                    "who_its_for": sys_row.who_its_for,
                    "deployment_targets": list(sys_row.deployment_targets or []),
                    "deployment_notes": sys_row.deployment_notes or "",
                    "highlights": list(sys_row.highlights or []),
                    "tags": list(sys_row.tags or []),
                    "personal_notes": sys_row.personal_notes or "",
                    "query_url": sys_row.query_url,
                    "pictures": os_pics_meta,
                    "releases": releases_meta,
                }
            )

        catalog = {
            "version": 1,
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "operating_systems": exported_systems,
        }
        zf.writestr("catalog.json", json.dumps(catalog, indent=2))

    buf.seek(0)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="image-keeper-{stamp}.zip"'},
    )


def _restore_picture_from_import(
    db: Session,
    os_id: int,
    pic_data: dict,
    zf: zipfile.ZipFile | None,
    release_id: int | None = None,
) -> None:
    if not isinstance(pic_data, dict):
        return
    file_ref = pic_data.get("file")
    source_url = pic_data.get("source_url")
    stored_name = ""

    if zf is not None and isinstance(file_ref, str) and file_ref in zf.namelist():
        try:
            raw_bytes = zf.read(file_ref)
            stored_name = save_image_bytes(raw_bytes, filename=file_ref)
        except Exception as exc:
            logger.warning("Could not restore picture %s from zip: %s", file_ref, exc)
            stored_name = ""

    if not stored_name and not source_url:
        return

    kind = str(pic_data.get("kind") or ("screenshot" if release_id else "logo")).lower()
    if kind not in {"logo", "screenshot"}:
        kind = "screenshot" if release_id else "logo"
    source = str(pic_data.get("source") or "upload").lower()
    if source not in {"research", "upload"}:
        source = "upload"

    db.add(
        models.Picture(
            os_id=os_id,
            release_id=release_id,
            kind=kind,
            source=source,
            stored_name=stored_name,
            caption=str(pic_data.get("caption") or "")[:300],
            source_url=str(source_url)[:800] if source_url else None,
            sort_order=int(pic_data.get("sort_order") or 0),
        )
    )


@router.post("/import", response_model=schemas.ImportResult)
async def import_catalog(file: UploadFile = File(...), db: Session = Depends(get_db)):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty import file")

    zf: zipfile.ZipFile | None = None
    payload: object = None

    if raw.startswith(b"PK\x03\x04") or (file.filename or "").lower().endswith(".zip"):
        try:
            zf = zipfile.ZipFile(io.BytesIO(raw), "r")
            if "catalog.json" in zf.namelist():
                payload = json.loads(zf.read("catalog.json").decode("utf-8"))
            else:
                json_names = [n for n in zf.namelist() if n.lower().endswith(".json")]
                if not json_names:
                    raise HTTPException(status_code=400, detail="Zip archive does not contain catalog.json")
                payload = json.loads(zf.read(json_names[0]).decode("utf-8"))
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid zip catalog: {exc}") from exc
    else:
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON catalog: {exc}") from exc

    if isinstance(payload, dict):
        items = payload.get("operating_systems")
        if items is None and "name" in payload:
            items = [payload]
    elif isinstance(payload, list):
        items = payload
    else:
        items = None

    if not isinstance(items, list):
        raise HTTPException(status_code=400, detail="Catalog must be a JSON array or contain 'operating_systems'")

    imported = 0
    skipped = 0
    invalid = 0

    try:
        for item in items:
            if not isinstance(item, dict) or not str(item.get("name") or "").strip():
                invalid += 1
                continue

            name = str(item.get("name")).strip()
            homepage = item.get("homepage")
            if _find_duplicate_os(db, name=name, homepage=homepage) is not None:
                skipped += 1
                continue

            sys_row = models.OperatingSystem(
                name=name[:200],
                description=str(item.get("description") or ""),
                category=str(item.get("category") or "Other").strip() or "Other",
                homepage=homepage,
                docs_url=item.get("docs_url"),
                source_url=item.get("source_url"),
                license=item.get("license"),
                based_on=item.get("based_on"),
                what_it_is=item.get("what_it_is"),
                who_its_for=item.get("who_its_for"),
                deployment_targets=[str(d) for d in (item.get("deployment_targets") or []) if str(d).strip()],
                deployment_notes=str(item.get("deployment_notes") or ""),
                highlights=[str(h) for h in (item.get("highlights") or []) if str(h).strip()],
                tags=normalize_tags(item.get("tags") or []),
                personal_notes=str(item.get("personal_notes") or ""),
                query_url=item.get("query_url"),
            )
            db.add(sys_row)
            db.flush()

            for pic_data in item.get("pictures") or []:
                _restore_picture_from_import(db, sys_row.id, pic_data, zf, release_id=None)

            seen_rel_keys: set[tuple[str, str]] = set()
            for rel_data in item.get("releases") or []:
                if not isinstance(rel_data, dict):
                    continue
                version = str(rel_data.get("version") or "").strip()
                if not version:
                    continue
                channel = schemas.clean_channel(rel_data.get("channel"))
                rel_key = (version.lower(), channel)
                if rel_key in seen_rel_keys:
                    continue
                seen_rel_keys.add(rel_key)

                rel_row = models.Release(
                    os_id=sys_row.id,
                    version=version[:120],
                    codename=rel_data.get("codename"),
                    released_on=rel_data.get("released_on"),
                    channel=channel,
                    summary=str(rel_data.get("summary") or ""),
                    highlights=[str(h) for h in (rel_data.get("highlights") or []) if str(h).strip()],
                    hardware_notes=str(rel_data.get("hardware_notes") or ""),
                    install_notes=str(rel_data.get("install_notes") or ""),
                    download_page_url=rel_data.get("download_page_url"),
                    release_notes_url=rel_data.get("release_notes_url"),
                    personal_notes=str(rel_data.get("personal_notes") or ""),
                )
                db.add(rel_row)
                db.flush()

                for iso_data in rel_data.get("isos") or []:
                    if not isinstance(iso_data, dict):
                        continue
                    db.add(
                        models.IsoArtifact(
                            release_id=rel_row.id,
                            architecture=str(iso_data.get("architecture") or ""),
                            edition=str(iso_data.get("edition") or ""),
                            filename=iso_data.get("filename"),
                            size=iso_data.get("size"),
                            download_url=iso_data.get("download_url"),
                            sha256=iso_data.get("sha256"),
                            checksum_url=iso_data.get("checksum_url"),
                        )
                    )

                for pic_data in rel_data.get("pictures") or []:
                    _restore_picture_from_import(db, sys_row.id, pic_data, zf, release_id=rel_row.id)

            imported += 1

        db.commit()
    finally:
        if zf is not None:
            zf.close()

    return schemas.ImportResult(imported=imported, skipped=skipped, invalid=invalid)


@router.post("", response_model=schemas.SystemOut, status_code=201)
async def create_system(body: schemas.SystemCreate, db: Session = Depends(get_db)):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Operating system name is required")

    dup = _find_duplicate_os(db, name=name, homepage=body.homepage)
    if dup is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Operating system '{dup.name}' already exists in the catalog",
        )

    sys_row = models.OperatingSystem(
        name=name,
        description=body.description,
        category=body.category,
        homepage=body.homepage,
        docs_url=body.docs_url,
        source_url=body.source_url,
        license=body.license,
        based_on=body.based_on,
        what_it_is=body.what_it_is,
        who_its_for=body.who_its_for,
        deployment_targets=list(body.deployment_targets or []),
        deployment_notes=body.deployment_notes,
        highlights=list(body.highlights or []),
        tags=list(body.tags or []),
        personal_notes=body.personal_notes,
        query_url=body.query_url,
    )
    db.add(sys_row)
    db.flush()

    await _download_picked_images(db, sys_row.id, body.images, release_id=None)

    seen_releases: set[tuple[str, str]] = set()
    for rel_in in body.releases:
        ver = rel_in.version.strip()
        if not ver:
            continue
        key = (ver.lower(), rel_in.channel)
        if key in seen_releases:
            continue
        seen_releases.add(key)
        rel_row = _add_release_record(db, sys_row.id, rel_in)
        await _download_picked_images(db, sys_row.id, rel_in.images, release_id=rel_row.id)

    db.commit()
    return _system_to_out(_load_system(db, sys_row.id))


@router.get("/{os_id}", response_model=schemas.SystemOut)
def get_system(os_id: int, db: Session = Depends(get_db)):
    return _system_to_out(_load_system(db, os_id))


@router.put("/{os_id}", response_model=schemas.SystemOut)
def update_system(os_id: int, body: schemas.SystemUpdate, db: Session = Depends(get_db)):
    sys_row = _load_system(db, os_id)
    updates = body.model_dump(exclude_unset=True)

    new_name = updates.get("name", sys_row.name)
    new_home = updates.get("homepage", sys_row.homepage)
    if "name" in updates or "homepage" in updates:
        dup = _find_duplicate_os(db, name=new_name, homepage=new_home, exclude_id=os_id)
        if dup is not None:
            raise HTTPException(
                status_code=409,
                detail=f"Operating system '{dup.name}' already exists in the catalog",
            )

    for key, value in updates.items():
        setattr(sys_row, key, value)

    db.commit()
    return _system_to_out(_load_system(db, os_id))


@router.patch("/{os_id}/notes", response_model=schemas.SystemOut)
def update_system_notes(os_id: int, body: schemas.NotesUpdate, db: Session = Depends(get_db)):
    sys_row = _load_system(db, os_id)
    sys_row.personal_notes = body.personal_notes
    db.commit()
    return _system_to_out(_load_system(db, os_id))


@router.delete("/{os_id}")
def delete_system(os_id: int, db: Session = Depends(get_db)):
    sys_row = _load_system(db, os_id)
    stored_names = [p.stored_name for p in sys_row.pictures if p.stored_name]
    db.delete(sys_row)
    db.commit()
    for name in stored_names:
        delete_media_file(name)
    return {"ok": True}


@router.post("/{os_id}/pictures", response_model=schemas.PictureOut, status_code=201)
async def upload_system_picture(
    os_id: int,
    file: UploadFile = File(...),
    kind: str = Form("logo"),
    caption: str = Form(""),
    db: Session = Depends(get_db),
):
    _load_system(db, os_id)
    data = await file.read()
    try:
        stored_name = save_image_bytes(data, content_type=file.content_type, filename=file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    clean_kind = kind.strip().lower() if kind else "logo"
    if clean_kind not in {"logo", "screenshot"}:
        clean_kind = "logo"

    pic = models.Picture(
        os_id=os_id,
        release_id=None,
        kind=clean_kind,
        source="upload",
        stored_name=stored_name,
        caption=caption.strip()[:300],
        sort_order=0,
    )
    db.add(pic)
    db.commit()
    db.refresh(pic)
    return _picture_to_out(pic)


@router.post("/{os_id}/pictures/remote", response_model=list[schemas.PictureOut], status_code=201)
async def add_remote_system_pictures(
    os_id: int,
    images: list[schemas.ImagePick],
    db: Session = Depends(get_db),
):
    _load_system(db, os_id)
    created: list[models.Picture] = []
    for idx, pick in enumerate(images):
        url = (pick.url or "").strip()
        if not url:
            continue
        try:
            stored_name = await download_remote_image(url)
        except Exception as exc:
            logger.warning("Skipping remote image %s: %s", url, exc)
            continue
        pic = models.Picture(
            os_id=os_id,
            release_id=None,
            kind=pick.kind,
            source="research",
            stored_name=stored_name,
            caption=(pick.alt or "")[:300],
            source_url=url[:800],
            sort_order=idx,
        )
        db.add(pic)
        created.append(pic)
    db.commit()
    for pic in created:
        db.refresh(pic)
    return [_picture_to_out(p) for p in created]


@router.delete("/{os_id}/pictures/{picture_id}")
def delete_picture(os_id: int, picture_id: int, db: Session = Depends(get_db)):
    pic = (
        db.query(models.Picture)
        .filter(models.Picture.id == picture_id, models.Picture.os_id == os_id)
        .first()
    )
    if pic is None:
        raise HTTPException(status_code=404, detail="Picture not found")
    stored_name = pic.stored_name
    db.delete(pic)
    db.commit()
    delete_media_file(stored_name)
    return {"ok": True}


@router.post("/{os_id}/releases", response_model=schemas.ReleaseOut, status_code=201)
async def create_release(os_id: int, body: schemas.ReleaseIn, db: Session = Depends(get_db)):
    _load_system(db, os_id)
    ver = body.version.strip()
    if not ver:
        raise HTTPException(status_code=400, detail="Release version is required")

    existing = (
        db.query(models.Release)
        .filter(models.Release.os_id == os_id, models.Release.channel == body.channel)
        .all()
    )
    if any(r.version.strip().lower() == ver.lower() for r in existing):
        raise HTTPException(
            status_code=409,
            detail=f"Release {ver} ({body.channel}) already exists for this OS",
        )

    rel_row = _add_release_record(db, os_id, body)
    await _download_picked_images(db, os_id, body.images, release_id=rel_row.id)
    db.commit()

    refreshed = (
        db.query(models.Release)
        .options(joinedload(models.Release.isos), joinedload(models.Release.pictures))
        .filter(models.Release.id == rel_row.id)
        .first()
    )
    return _release_to_out(refreshed)


def _load_release(db: Session, os_id: int, release_id: int) -> models.Release:
    rel = (
        db.query(models.Release)
        .options(joinedload(models.Release.isos), joinedload(models.Release.pictures))
        .filter(models.Release.id == release_id, models.Release.os_id == os_id)
        .first()
    )
    if rel is None:
        raise HTTPException(status_code=404, detail="Release not found")
    return rel


@router.get("/{os_id}/releases/{release_id}", response_model=schemas.ReleaseOut)
def get_release(os_id: int, release_id: int, db: Session = Depends(get_db)):
    return _release_to_out(_load_release(db, os_id, release_id))


@router.put("/{os_id}/releases/{release_id}", response_model=schemas.ReleaseOut)
def update_release(
    os_id: int,
    release_id: int,
    body: schemas.ReleaseUpdate,
    db: Session = Depends(get_db),
):
    rel = _load_release(db, os_id, release_id)
    updates = body.model_dump(exclude_unset=True)
    isos_in = updates.pop("isos", None)

    new_ver = (updates.get("version") if "version" in updates else rel.version) or ""
    new_ver = new_ver.strip()
    if not new_ver:
        raise HTTPException(status_code=400, detail="Release version is required")
    new_channel = updates.get("channel") or rel.channel

    if "version" in updates or "channel" in updates:
        siblings = (
            db.query(models.Release)
            .filter(
                models.Release.os_id == os_id,
                models.Release.channel == new_channel,
                models.Release.id != release_id,
            )
            .all()
        )
        if any(s.version.strip().lower() == new_ver.lower() for s in siblings):
            raise HTTPException(
                status_code=409,
                detail=f"Release {new_ver} ({new_channel}) already exists for this OS",
            )

    for key, value in updates.items():
        setattr(rel, key, value)
    rel.version = new_ver

    if isos_in is not None:
        for old_iso in list(rel.isos):
            db.delete(old_iso)
        db.flush()
        for iso_item in isos_in:
            db.add(
                models.IsoArtifact(
                    release_id=rel.id,
                    architecture=iso_item.get("architecture", ""),
                    edition=iso_item.get("edition", ""),
                    filename=iso_item.get("filename"),
                    size=iso_item.get("size"),
                    download_url=iso_item.get("download_url"),
                    sha256=iso_item.get("sha256"),
                    checksum_url=iso_item.get("checksum_url"),
                )
            )

    db.commit()
    return _release_to_out(_load_release(db, os_id, release_id))


@router.patch("/{os_id}/releases/{release_id}/notes", response_model=schemas.ReleaseOut)
def update_release_notes(
    os_id: int,
    release_id: int,
    body: schemas.NotesUpdate,
    db: Session = Depends(get_db),
):
    rel = _load_release(db, os_id, release_id)
    rel.personal_notes = body.personal_notes
    db.commit()
    return _release_to_out(_load_release(db, os_id, release_id))


@router.delete("/{os_id}/releases/{release_id}")
def delete_release(os_id: int, release_id: int, db: Session = Depends(get_db)):
    rel = _load_release(db, os_id, release_id)
    stored_names = [p.stored_name for p in rel.pictures if p.stored_name]
    db.delete(rel)
    db.commit()
    for name in stored_names:
        delete_media_file(name)
    return {"ok": True}


@router.post("/{os_id}/releases/{release_id}/pictures", response_model=schemas.PictureOut, status_code=201)
async def upload_release_picture(
    os_id: int,
    release_id: int,
    file: UploadFile = File(...),
    caption: str = Form(""),
    db: Session = Depends(get_db),
):
    _load_release(db, os_id, release_id)
    data = await file.read()
    try:
        stored_name = save_image_bytes(data, content_type=file.content_type, filename=file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    pic = models.Picture(
        os_id=os_id,
        release_id=release_id,
        kind="screenshot",
        source="upload",
        stored_name=stored_name,
        caption=caption.strip()[:300],
        sort_order=0,
    )
    db.add(pic)
    db.commit()
    db.refresh(pic)
    return _picture_to_out(pic)
