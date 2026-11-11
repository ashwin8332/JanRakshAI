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


def init_db() -> None:
    """Create tables and seed reference data (idempotent)."""
    import models  # noqa: F401 – ensure all models are registered with Base
    from seed import seed_all

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_all(db)
    except Exception:  # never block start-up on seeding
        db.rollback()
        logger.exception("Database seeding failed")
    finally:
        db.close()
    logger.info("Database ready (%s)", "sqlite" if IS_SQLITE else engine.url.get_backend_name())
