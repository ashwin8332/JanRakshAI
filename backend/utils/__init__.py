"""Shared helpers for routers."""

from datetime import datetime
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session


def next_sequence(db: Session, column, prefix: str, width: int = 5) -> str:
    """Return the next ``PREFIX-00001`` style identifier for ``column``.

    Uses the highest existing number (not the row count) so identifiers stay
    unique even after rows are deleted.
    """
    rows = db.query(column).filter(column.like(f"{prefix}-%")).all()
    highest = 0
    for (value,) in rows:
        try:
            highest = max(highest, int(str(value).rsplit("-", 1)[-1]))
        except ValueError:
            continue
    return f"{prefix}-{highest + 1:0{width}d}"


def parse_datetime(value: Optional[str], field: str) -> Optional[datetime]:
    """Parse an ISO date/datetime string or raise a 422 with a clear message."""
    if value in (None, ""):
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).replace(tzinfo=None)
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail=f"Invalid {field}: expected ISO date (YYYY-MM-DD)")


def require_officer(db: Session, officer_id: Optional[str]):
    """Validate that an officer exists (avoids FK violations on PostgreSQL)."""
    if not officer_id:
        return None
    from models import PoliceOfficer

    officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(status_code=404, detail="Officer not found")
    return officer


def local_now() -> datetime:
    """Current wall-clock time in the deployment's city (default Asia/Kolkata).

    Crowd/crime patterns are hour-of-day dependent, so they must use local time,
    not the server's UTC clock. Falls back to a fixed IST offset when tz data is
    not available on the host.
    """
    import os
    from datetime import timedelta, timezone

    tz_name = os.getenv("APP_TIMEZONE", "Asia/Kolkata")
    try:
        from zoneinfo import ZoneInfo

        tz = ZoneInfo(tz_name)
    except Exception:
        tz = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(tz).replace(tzinfo=None)
