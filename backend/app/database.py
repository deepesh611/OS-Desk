from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from app.config import settings


def sqlite_file_path(database_url: str) -> Path | None:
    if not database_url.startswith("sqlite"):
        return None
    return Path(database_url.replace("sqlite:///", "", 1))


def data_dir() -> Path:
    db_path = sqlite_file_path(settings.database_url)
    if db_path is None:
        path = Path("data")
    else:
        path = db_path.parent
    path.mkdir(parents=True, exist_ok=True)
    return path


def media_dir() -> Path:
    path = data_dir() / "media"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _ensure_sqlite_dir(database_url: str) -> None:
    db_path = sqlite_file_path(database_url)
    if db_path is None:
        return
    parent = db_path.parent
    if str(parent) not in {"", "."}:
        parent.mkdir(parents=True, exist_ok=True)


_ensure_sqlite_dir(settings.database_url)

engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _enable_sqlite_fks(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_schema() -> None:
    """Add new columns to existing SQLite tables if the DB predates them."""
    if not settings.database_url.startswith("sqlite"):
        return
    with engine.begin() as conn:
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(operating_systems)")).fetchall()
        }
        if not cols:
            return
        if "deployment_targets" not in cols:
            conn.execute(text("ALTER TABLE operating_systems ADD COLUMN deployment_targets JSON NOT NULL DEFAULT '[]'"))
        if "deployment_notes" not in cols:
            conn.execute(text("ALTER TABLE operating_systems ADD COLUMN deployment_notes TEXT DEFAULT ''"))
