"""
Shared validation types
=======================
Constrained field types and enums used by the request models of every router,
so invalid input is rejected with a clear 422 instead of being stored or
crashing later.
"""

import re
from enum import Enum
from typing import Annotated, List, Optional

from pydantic import AfterValidator, BeforeValidator, Field, StringConstraints

# ─── Strings ────────────────────────────────────────────

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
MediumText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
OptShortText = Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]]
OptMediumText = Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)]]
OptLongText = Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)]]

_EMAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$")
_PHONE_RE = re.compile(r"^[0-9+()\-.\s]{6,20}$")


def _email(v: str) -> str:
    v = v.strip().lower()
    if len(v) > 254 or not _EMAIL_RE.match(v):
        raise ValueError("Invalid email address")
    return v


def _phone(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    if not _PHONE_RE.match(v):
        raise ValueError("Invalid phone number")
    return v


Email = Annotated[str, AfterValidator(_email)]
Phone = Annotated[Optional[str], AfterValidator(_phone)]

Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]
Unit = Annotated[float, Field(ge=0, le=1)]

Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]


def _coords(v: List[List[float]]) -> List[List[float]]:
    for point in v:
        if len(point) != 2:
            raise ValueError("Each coordinate must be [latitude, longitude]")
        lat, lng = point
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise ValueError("Coordinate out of range")
    return v


Coords = Annotated[List[List[float]], Field(max_length=500), AfterValidator(_coords)]


# ─── Enums ──────────────────────────────────────────────

class RoleIn(str, Enum):
    ADMIN = "ADMIN"
    OFFICER = "OFFICER"


class OfficerStatusIn(str, Enum):
    INVITED = "INVITED"
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    INACTIVE = "INACTIVE"


class PatrolStatusIn(str, Enum):
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    PAUSED = "PAUSED"


class BodycamStatusIn(str, Enum):
    RECORDING = "RECORDING"
    OFFLINE = "OFFLINE"
    PAUSED = "PAUSED"
    ERROR = "ERROR"


class SignalStrengthIn(str, Enum):
    STRONG = "STRONG"
    MEDIUM = "MEDIUM"
    WEAK = "WEAK"
    NONE = "NONE"


class ComplaintStatusIn(str, Enum):
    OPEN = "OPEN"
    INVESTIGATING = "INVESTIGATING"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"


class PriorityIn(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class FIRStatusIn(str, Enum):
    DRAFT = "DRAFT"
    FILED = "FILED"
    UNDER_INVESTIGATION = "UNDER_INVESTIGATION"
    CLOSED = "CLOSED"
    TRANSFERRED = "TRANSFERRED"


class AlertTypeIn(str, Enum):
    EMERGENCY = "EMERGENCY"
    HOTSPOT = "HOTSPOT"
    SYSTEM = "SYSTEM"
    FIR = "FIR"
    PATROL = "PATROL"
    COMPLAINT = "COMPLAINT"


class ZoneTypeIn(str, Enum):
    TRANSPORT = "TRANSPORT"
    COMMERCIAL = "COMMERCIAL"
    MIXED = "MIXED"
    RESIDENTIAL = "RESIDENTIAL"
    SLUM = "SLUM"
    INDUSTRIAL = "INDUSTRIAL"


class SubmissionStatusIn(str, Enum):
    PENDING = "PENDING"
    REVIEWED = "REVIEWED"
    RESPONDED = "RESPONDED"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


def _upper(v):
    return v.strip().upper() if isinstance(v, str) else v


def CI(enum_cls):
    """Case-insensitive enum field type (e.g. "open" -> ComplaintStatusIn.OPEN)."""
    return Annotated[enum_cls, BeforeValidator(_upper)]
