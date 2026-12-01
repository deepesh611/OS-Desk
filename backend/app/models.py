from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import relationship

from app.database import Base


class OperatingSystem(Base):
    __tablename__ = "operating_systems"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    category = Column(String(100), nullable=False, index=True, default="Other")
    homepage = Column(String(500), nullable=True)
    docs_url = Column(String(500), nullable=True)
    source_url = Column(String(500), nullable=True)
    license = Column(String(200), nullable=True)
    based_on = Column(String(200), nullable=True)
    what_it_is = Column(Text, nullable=True)
    who_its_for = Column(Text, nullable=True)
    deployment_targets = Column(JSON, nullable=False, default=list)
    deployment_notes = Column(Text, nullable=True, default="")
    highlights = Column(JSON, nullable=False, default=list)
    tags = Column(JSON, nullable=False, default=list)
    personal_notes = Column(Text, nullable=True, default="")
    query_url = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    releases = relationship(
        "Release",
        back_populates="operating_system",
        cascade="all, delete-orphan",
        order_by="Release.id.desc()",
    )
    pictures = relationship(
        "Picture",
        back_populates="operating_system",
        cascade="all, delete-orphan",
        foreign_keys="Picture.os_id",
    )


class Release(Base):
    __tablename__ = "releases"

    id = Column(Integer, primary_key=True, index=True)
    os_id = Column(Integer, ForeignKey("operating_systems.id", ondelete="CASCADE"), nullable=False, index=True)
    version = Column(String(120), nullable=False)
    codename = Column(String(200), nullable=True)
    released_on = Column(String(40), nullable=True)
    channel = Column(String(40), nullable=False, default="stable")
    summary = Column(Text, nullable=True, default="")
    highlights = Column(JSON, nullable=False, default=list)
    hardware_notes = Column(Text, nullable=True, default="")
    install_notes = Column(Text, nullable=True, default="")
    download_page_url = Column(String(500), nullable=True)
    release_notes_url = Column(String(500), nullable=True)
    personal_notes = Column(Text, nullable=True, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    operating_system = relationship("OperatingSystem", back_populates="releases")
    isos = relationship(
        "IsoArtifact",
        back_populates="release",
        cascade="all, delete-orphan",
        order_by="IsoArtifact.id",
    )
    pictures = relationship(
        "Picture",
        back_populates="release",
        foreign_keys="Picture.release_id",
        order_by="Picture.sort_order",
    )


class IsoArtifact(Base):
    __tablename__ = "iso_artifacts"

    id = Column(Integer, primary_key=True, index=True)
    release_id = Column(Integer, ForeignKey("releases.id", ondelete="CASCADE"), nullable=False, index=True)
    architecture = Column(String(40), nullable=False, default="")
    edition = Column(String(80), nullable=False, default="")
    filename = Column(String(300), nullable=True)
    size = Column(String(80), nullable=True)
    download_url = Column(String(800), nullable=True)
    sha256 = Column(String(128), nullable=True)
    checksum_url = Column(String(800), nullable=True)

    release = relationship("Release", back_populates="isos")


class Picture(Base):
    __tablename__ = "pictures"

    id = Column(Integer, primary_key=True, index=True)
    os_id = Column(Integer, ForeignKey("operating_systems.id", ondelete="CASCADE"), nullable=False, index=True)
    release_id = Column(Integer, ForeignKey("releases.id", ondelete="CASCADE"), nullable=True, index=True)
    kind = Column(String(40), nullable=False, default="screenshot")
    source = Column(String(40), nullable=False, default="upload")
    stored_name = Column(String(200), nullable=False)
    caption = Column(String(300), nullable=True, default="")
    source_url = Column(String(800), nullable=True)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    operating_system = relationship("OperatingSystem", back_populates="pictures", foreign_keys=[os_id])
    release = relationship("Release", back_populates="pictures", foreign_keys=[release_id])
