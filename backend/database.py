"""
SQLAlchemy Database Configuration
=================================

* ``DATABASE_URL`` set  -> use it (PostgreSQL recommended in production, e.g.
  Neon / Vercel Postgres / Supabase). ``postgres://`` URLs are normalised to
  the psycopg v3 driver automatically.
* ``DATABASE_URL`` unset -> SQLite. Locally that is ``backend/janrakshai.db``;
  on Vercel (read-only filesystem) it is ``/tmp/janrakshai.db``, which is
  ephemeral – fine for demos, use PostgreSQL for persistent data.
"""

import logging
import os

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

logger = logging.getLogger("janrakshai.db")

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
IS_SERVERLESS = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))


def _resolve_database_url() -> str:
    url = (os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or "").strip()
    if not url:
        if IS_SERVERLESS:
            return "sqlite:////tmp/janrakshai.db"
        return f"sqlite:///{os.path.join(BACKEND_DIR, 'janrakshai.db')}"
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _resolve_database_url()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if IS_SQLITE:
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    # Small pool + pre-ping: serverless instances are short-lived and the
    # provider may close idle connections at any time.
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_size=int(os.getenv("DB_POOL_SIZE", "2")),
        max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "3")),
        pool_recycle=300,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    """FastAPI dependency for database sessions"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Columns added after the first release. ``create_all`` does not alter existing
# tables, so they are added here (idempotent, works on SQLite and PostgreSQL).
_ADDED_COLUMNS = {
    "police_officers": {"password_hash": "VARCHAR", "last_login_at": "TIMESTAMP"},
}


def _migrate() -> None:
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    for table, columns in _ADDED_COLUMNS.items():
        if not inspector.has_table(table):
            continue
        existing = {c["name"] for c in inspector.get_columns(table)}
        for name, ddl in columns.items():
            if name not in existing:
                with engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
                logger.info("Added column %s.%s", table, name)


def check_db() -> bool:
    """Lightweight connectivity check used by the health endpoint."""
    from sqlalchemy import text

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        logger.exception("Database health check failed")
        return False


def init_db() -> None:
    """Create tables, apply additive migrations and seed data (idempotent)."""
    import models  # noqa: F401 – ensure all models are registered with Base
    from seed import seed_all

    Base.metadata.create_all(bind=engine)
    try:
        _migrate()
    except Exception:
        logger.exception("Schema migration failed")
    db = SessionLocal()
    try:
        seed_all(db)
    except Exception:  # never block start-up on seeding
        db.rollback()
        logger.exception("Database seeding failed")
    finally:
        db.close()
    logger.info("Database ready (%s)", "sqlite" if IS_SQLITE else engine.url.get_backend_name())
