from datetime import datetime
from typing import Optional

from pydantic import BaseModel, field_validator

from app.tags import normalize_tags

CHANNELS = {"stable", "beta", "nightly", "lts"}


def clean_channel(value: str | None) -> str:
    text = (value or "stable").strip().lower()
    return text if text in CHANNELS else "stable"


class IsoIn(BaseModel):
    architecture: str = ""
    edition: str = ""
    filename: Optional[str] = None
    size: Optional[str] = None
    download_url: Optional[str] = None
    sha256: Optional[str] = None
    checksum_url: Optional[str] = None


class ImagePick(BaseModel):
    url: str
    alt: str = ""
    kind: str = "screenshot"

    @field_validator("kind")
    @classmethod
    def _kind(cls, value: str) -> str:
        text = (value or "screenshot").strip().lower()
        return text if text in {"logo", "screenshot"} else "screenshot"


class ReleaseIn(BaseModel):
    version: str
    codename: Optional[str] = None
    released_on: Optional[str] = None
    channel: str = "stable"
    summary: str = ""
    highlights: list[str] = []
    hardware_notes: str = ""
    install_notes: str = ""
    download_page_url: Optional[str] = None
    release_notes_url: Optional[str] = None
    personal_notes: str = ""
    isos: list[IsoIn] = []
    images: list[ImagePick] = []

    @field_validator("channel", mode="before")
    @classmethod
    def _channel(cls, value):
        return clean_channel(None if value is None else str(value))


class ReleaseUpdate(BaseModel):
    version: Optional[str] = None
    codename: Optional[str] = None
    released_on: Optional[str] = None
    channel: Optional[str] = None
    summary: Optional[str] = None
    highlights: Optional[list[str]] = None
    hardware_notes: Optional[str] = None
    install_notes: Optional[str] = None
    download_page_url: Optional[str] = None
    release_notes_url: Optional[str] = None
    personal_notes: Optional[str] = None
    isos: Optional[list[IsoIn]] = None

    @field_validator("channel", mode="before")
    @classmethod
    def _channel(cls, value):
        if value is None:
            return None
        return clean_channel(str(value))


class SystemBase(BaseModel):
    name: str
    description: str = ""
    category: str = "Other"
    homepage: Optional[str] = None
    docs_url: Optional[str] = None
    source_url: Optional[str] = None
    license: Optional[str] = None
    based_on: Optional[str] = None
    what_it_is: Optional[str] = None
    who_its_for: Optional[str] = None
    deployment_targets: list[str] = []
    deployment_notes: str = ""
    highlights: list[str] = []
    tags: list[str] = []
    personal_notes: str = ""
    query_url: Optional[str] = None

    @field_validator("tags", mode="before")
    @classmethod
    def _tags(cls, value):
        if value is None:
            return []
        return normalize_tags(value)

    @field_validator("category", mode="before")
    @classmethod
    def _category(cls, value):
        text = str(value or "").strip()
        return text or "Other"


class SystemCreate(SystemBase):
    releases: list[ReleaseIn] = []
    images: list[ImagePick] = []


class SystemUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    homepage: Optional[str] = None
    docs_url: Optional[str] = None
    source_url: Optional[str] = None
    license: Optional[str] = None
    based_on: Optional[str] = None
    what_it_is: Optional[str] = None
    who_its_for: Optional[str] = None
    deployment_targets: Optional[list[str]] = None
    deployment_notes: Optional[str] = None
    highlights: Optional[list[str]] = None
    tags: Optional[list[str]] = None
    personal_notes: Optional[str] = None
    query_url: Optional[str] = None

    @field_validator("tags", mode="before")
    @classmethod
    def _tags(cls, value):
        if value is None:
            return None
        return normalize_tags(value)


class NotesUpdate(BaseModel):
    personal_notes: str = ""


class PictureOut(BaseModel):
    id: int
    kind: str
    source: str
    caption: str = ""
    source_url: Optional[str] = None
    sort_order: int = 0
    url: str


class IsoOut(BaseModel):
    id: int
    architecture: str = ""
    edition: str = ""
    filename: Optional[str] = None
    size: Optional[str] = None
    download_url: Optional[str] = None
    sha256: Optional[str] = None
    checksum_url: Optional[str] = None

    model_config = {"from_attributes": True}


class ReleaseOut(BaseModel):
    id: int
    os_id: int
    version: str
    codename: Optional[str] = None
    released_on: Optional[str] = None
    channel: str
    summary: str = ""
    highlights: list[str] = []
    hardware_notes: str = ""
    install_notes: str = ""
    download_page_url: Optional[str] = None
    release_notes_url: Optional[str] = None
    personal_notes: str = ""
    isos: list[IsoOut] = []
    pictures: list[PictureOut] = []
    created_at: datetime

    model_config = {"from_attributes": True}


class SystemOut(SystemBase):
    id: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    releases: list[ReleaseOut] = []
    pictures: list[PictureOut] = []
    latest_version: Optional[str] = None
    logo_url: Optional[str] = None

    model_config = {"from_attributes": True}


class SystemCard(BaseModel):
    id: int
    name: str
    description: str
    category: str
    tags: list[str] = []
    latest_version: Optional[str] = None
    logo_url: Optional[str] = None
    created_at: datetime


class DuplicateCheckResponse(BaseModel):
    exists: bool
    id: Optional[int] = None
    name: Optional[str] = None


class ResearchRequest(BaseModel):
    query: str


class SuggestRequest(BaseModel):
    description: str


class LlmSettingsUpdate(BaseModel):
    provider: str
    model: str


class CustomLlmCreate(BaseModel):
    name: str
    base_url: str
    model: str
    api_key: str = ""


class CustomLlmUpdate(BaseModel):
    name: str
    base_url: str
    model: str
    api_key: Optional[str] = None


class CustomLlmTest(BaseModel):
    base_url: str
    model: str
    api_key: Optional[str] = None
    id: Optional[str] = None


class ImportResult(BaseModel):
    imported: int
    skipped: int
    invalid: int = 0
