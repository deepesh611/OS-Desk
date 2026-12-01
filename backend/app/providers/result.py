import json
import re
from typing import Any, Iterator

from app.schemas import clean_channel
from app.tags import normalize_tags
from app.websearch import github_repo_url, rank_source_url


def sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def activity_event(action: str, phase: str, **fields) -> str:
    return sse({"type": "activity", "action": action, "phase": phase, **fields})


def as_text(content: Any) -> str:
    """Flatten chat content that may be a string or a list of text blocks."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                if block:
                    parts.append(block)
                continue
            text = getattr(block, "text", None)
            if text is None and isinstance(block, dict):
                text = block.get("text") or block.get("content") or ""
            flattened = as_text(text)
            if flattened:
                parts.append(flattened)
        return "\n".join(parts)
    text = getattr(content, "text", None)
    if isinstance(text, str):
        return text
    return str(content)


def extract_json_block(text: str) -> str | None:
    if not isinstance(text, str):
        text = as_text(text)
    if not text:
        return None
    fenced = list(re.finditer(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL | re.I))
    if fenced:
        return fenced[-1].group(1)
    match = re.search(r"\{[\s\S]*\"name\"[\s\S]*\}", text)
    if match:
        return match.group(0)
    return None


def _loads_lenient(raw: str) -> Any:
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        cleaned = re.sub(r",\s*([}\]])", r"\1", raw)
        return json.loads(cleaned)


def _as_list(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []


def _coerce_isos(raw_isos: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_isos, list):
        return []
    out: list[dict[str, Any]] = []
    for item in raw_isos:
        if not isinstance(item, dict):
            continue
        out.append({
            "architecture": str(item.get("architecture") or "").strip(),
            "edition": str(item.get("edition") or "").strip(),
            "filename": item.get("filename") or None,
            "size": item.get("size") or None,
            "download_url": item.get("download_url") or None,
            "sha256": item.get("sha256") or None,
            "checksum_url": item.get("checksum_url") or None,
        })
    return out


def _coerce_releases(raw_releases: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_releases, list):
        return []
    out: list[dict[str, Any]] = []
    for item in raw_releases:
        if not isinstance(item, dict):
            continue
        version = str(item.get("version") or "").strip()
        if not version:
            continue
        out.append({
            "version": version,
            "codename": item.get("codename") or None,
            "released_on": item.get("released_on") or None,
            "channel": clean_channel(item.get("channel")),
            "summary": str(item.get("summary") or "").strip(),
            "highlights": _as_list(item.get("highlights")),
            "hardware_notes": str(item.get("hardware_notes") or "").strip(),
            "install_notes": str(item.get("install_notes") or "").strip(),
            "download_page_url": item.get("download_page_url") or None,
            "release_notes_url": item.get("release_notes_url") or None,
            "personal_notes": "",
            "isos": _coerce_isos(item.get("isos")),
        })
    return out


def coerce_system(
    data: dict[str, Any] | None,
    query: str,
    image_candidates: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    payload = data or {}
    name = str(payload.get("name") or query).strip() or query
    candidates = image_candidates if image_candidates is not None else payload.get("image_candidates") or []
    return {
        "name": name,
        "description": str(payload.get("description") or "").strip(),
        "category": str(payload.get("category") or "Other").strip() or "Other",
        "homepage": payload.get("homepage") or "",
        "docs_url": payload.get("docs_url") or "",
        "source_url": payload.get("source_url") or "",
        "license": payload.get("license") or "",
        "based_on": payload.get("based_on") or "",
        "what_it_is": payload.get("what_it_is") or "",
        "who_its_for": payload.get("who_its_for") or "",
        "deployment_targets": _as_list(payload.get("deployment_targets")),
        "deployment_notes": str(payload.get("deployment_notes") or "").strip(),
        "highlights": _as_list(payload.get("highlights")),
        "tags": normalize_tags(_as_list(payload.get("tags"))),
        "releases": _coerce_releases(payload.get("releases")),
        "image_candidates": candidates,
        "query_url": query,
    }


def partial_from_text(query: str, text: str) -> dict[str, Any]:
    paragraphs = [
        line.strip()
        for line in (text or "").split("\n")
        if line.strip() and not line.strip().startswith("```")
    ]
    description = paragraphs[0][:400] if paragraphs else ""
    return coerce_system(
        {
            "name": query,
            "description": description,
            "what_it_is": (text or "")[:2000],
        },
        query,
    )


def partial_from_search(query: str, search_hits: list[dict[str, Any]] | None) -> dict[str, Any]:
    homepage = ""
    source_url = ""
    docs_url = ""
    titles: list[str] = []
    description = ""
    what_it_is = ""
    for item in search_hits or []:
        url = str(item.get("url") or "")
        title = str(item.get("title") or "").strip()
        content = str(item.get("content") or "").strip()
        if title:
            titles.append(title)
        if content and not description:
            description = content[:400]
        if content and len(content) > len(what_it_is):
            what_it_is = content[:2000]
        lowered = url.lower()
        if github_repo_url(url):
            if not source_url or rank_source_url(url, query) < rank_source_url(source_url, query):
                source_url = github_repo_url(url) or url
        elif ("docs." in lowered or "/docs" in lowered or "/manual" in lowered) and not docs_url:
            docs_url = url
        elif url and not homepage:
            homepage = url
    return coerce_system(
        {
            "name": query,
            "description": description,
            "what_it_is": what_it_is,
            "homepage": homepage,
            "source_url": source_url,
            "docs_url": docs_url,
            "highlights": titles[:5],
        },
        query,
    )


def emit_research_result(
    final_text: str,
    query: str,
    search_hits: list[dict[str, Any]] | None = None,
    image_candidates: list[dict[str, str]] | None = None,
    error_message: str | None = None,
) -> Iterator[str]:
    final_text = as_text(final_text)
    if final_text:
        yield sse({"type": "text", "content": final_text})

    parsed: dict[str, Any] | None = None
    parse_error = error_message
    raw = extract_json_block(final_text or "")
    if raw:
        try:
            loaded = _loads_lenient(raw)
            if isinstance(loaded, dict):
                parsed = coerce_system(loaded, query, image_candidates=image_candidates)
        except json.JSONDecodeError as exc:
            parse_error = parse_error or f"JSON parse error: {exc}"
    elif final_text and not parse_error:
        parse_error = "Could not extract structured data. Review the draft and save what we gathered."
    elif not final_text and not parse_error:
        parse_error = "Research did not finish. Review the draft and save what we gathered."

    from_search = partial_from_search(query, search_hits)
    from_text = partial_from_text(query, final_text or "")
    merged = {**from_search, **{k: v for k, v in from_text.items() if v}}
    if parsed:
        merged = {**merged, **{k: v for k, v in parsed.items() if v not in ("", [], None)}}
        merged["name"] = parsed.get("name") or merged["name"]
        merged["query_url"] = query

    yield sse({
        "type": "result",
        "data": coerce_system(merged, query, image_candidates=image_candidates or []),
    })
    if parse_error:
        yield sse({"type": "error", "message": parse_error})
    yield "data: [DONE]\n\n"
