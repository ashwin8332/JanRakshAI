"""FIRs Router"""

from datetime import datetime, timedelta
from typing import Annotated, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from database import get_db
from models import FIR, FIRStatus, Patrol, Zone
from schemas import (
    CI, Email, FIRStatusIn, Latitude, Longitude, MediumText, OptLongText, OptMediumText, OptShortText, Phone,
    ShortText,
)
from security import get_current_user, require_admin
from utils import local_now, next_sequence, parse_datetime, require_officer

router = APIRouter(prefix="/api/firs", tags=["firs"], dependencies=[Depends(get_current_user)])

TimeOfDay = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$")]

# Photo evidence: up to 3 compressed images, sent as data URLs (about 400 KB max each)
EvidenceImage = Annotated[str, StringConstraints(max_length=550_000, pattern=r"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$")]


class EvidenceItem(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    image: EvidenceImage


def _next_fir_number(db: Session) -> str:
    return next_sequence(db, FIR.fir_number, "FIR")


def _resolve_zone(db: Session, zone_id: Optional[str]) -> Optional[str]:
    if not zone_id:
        return None
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    return zone.id if zone else None


def _get(db: Session, fir_id: str) -> FIR:
    fir = db.query(FIR).filter(FIR.id == fir_id).first()
    if not fir:
        raise HTTPException(status_code=404, detail="FIR not found")
    return fir


class FIRCreate(BaseModel):
    incidentType: ShortText
    incidentDate: str
    incidentTime: Optional[TimeOfDay] = None
    location: MediumText
    latitude: Optional[Latitude] = None
    longitude: Optional[Longitude] = None
    description: OptLongText = None
    complainantName: ShortText
    complainantPhone: Phone = None
    complainantEmail: Optional[Email] = None
    complainantAddress: OptMediumText = None
    accusedName: OptShortText = None
    accusedDescription: OptMediumText = None
    registeredById: OptShortText = None
    zoneId: OptShortText = None
    patrolId: OptShortText = None
    evidence: Optional[List[EvidenceItem]] = Field(default=None, max_length=3)


class FIRUpdate(BaseModel):
    status: Optional[CI(FIRStatusIn)] = None
    investigationNotes: OptLongText = None
    closureReason: OptMediumText = None


@router.get("")
def get_firs(
    status: Optional[CI(FIRStatusIn)] = None,
    incidentType: Optional[str] = Query(None, max_length=120),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(FIR)
    if status:
        q = q.filter(FIR.status == status.value)
    if incidentType:
        q = q.filter(FIR.incident_type == incidentType)
    firs = q.order_by(FIR.created_at.desc()).offset(offset).limit(limit).all()
    return [f.to_dict() for f in firs]


@router.get("/stats")
def get_fir_stats(db: Session = Depends(get_db)):
    def count(status=None):
        q = db.query(func.count(FIR.id))
        if status:
            q = q.filter(FIR.status == status)
        return q.scalar() or 0

    since = datetime.utcnow() - timedelta(days=7)
    today_start = datetime.utcnow() - timedelta(hours=24)
    return {
        "total": count(),
        "filed": count(FIRStatus.FILED.value),
        "underInvestigation": count(FIRStatus.UNDER_INVESTIGATION.value),
        "closed": count(FIRStatus.CLOSED.value),
        "lastSevenDays": db.query(func.count(FIR.id)).filter(FIR.created_at >= since).scalar() or 0,
        "last24Hours": db.query(func.count(FIR.id)).filter(FIR.created_at >= today_start).scalar() or 0,
    }


@router.get("/recent")
def get_recent_firs(limit: int = Query(10, ge=1, le=100), db: Session = Depends(get_db)):
    firs = db.query(FIR).order_by(FIR.created_at.desc()).limit(limit).all()
    return [f.to_dict() for f in firs]


@router.get("/{fir_id}")
def get_fir(fir_id: str, db: Session = Depends(get_db)):
    return _get(db, fir_id).to_dict()


@router.post("")
def create_fir(data: FIRCreate, user=Depends(get_current_user), db: Session = Depends(get_db)):
    incident_date = parse_datetime(data.incidentDate, "incidentDate")
    if incident_date is None:
        raise HTTPException(status_code=422, detail="incidentDate is required")
    if incident_date.date() > local_now().date() + timedelta(days=1):
        raise HTTPException(status_code=422, detail="incidentDate cannot be in the future")
    registered_by = data.registeredById or user.id
    require_officer(db, registered_by)
    patrol_id = data.patrolId if data.patrolId and db.query(Patrol).filter(Patrol.id == data.patrolId).first() else None
    fir = FIR(
        fir_number=_next_fir_number(db),
        incident_type=data.incidentType,
        incident_date=incident_date,
        incident_time=data.incidentTime,
        location=data.location,
        latitude=data.latitude,
        longitude=data.longitude,
        description=data.description or None,
        complainant_name=data.complainantName,
        complainant_phone=data.complainantPhone,
        complainant_email=data.complainantEmail,
        complainant_address=data.complainantAddress or None,
        accused_name=data.accusedName or None,
        accused_description=data.accusedDescription or None,
        registered_by_id=registered_by,
        zone_id=_resolve_zone(db, data.zoneId),
        patrol_id=patrol_id,
        evidence=[e.model_dump() for e in data.evidence] if data.evidence else None,
        status=FIRStatus.FILED.value,
    )
    db.add(fir)
    db.commit()
    db.refresh(fir)
    return fir.to_dict()


@router.patch("/{fir_id}")
def update_fir(fir_id: str, data: FIRUpdate, db: Session = Depends(get_db)):
    fir = _get(db, fir_id)
    if data.status:
        fir.status = data.status.value
        fir.closed_at = datetime.utcnow() if data.status == FIRStatusIn.CLOSED else None
    if data.investigationNotes:
        fir.investigation_notes = data.investigationNotes
    if data.closureReason:
        fir.closure_reason = data.closureReason
    fir.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(fir)
    return fir.to_dict()


@router.post("/{fir_id}/assign", dependencies=[Depends(require_admin)])
def assign_fir(fir_id: str, officer_id: str = Query(..., max_length=64), db: Session = Depends(get_db)):
    fir = _get(db, fir_id)
    require_officer(db, officer_id)
    fir.assigned_to_id = officer_id
    fir.status = FIRStatus.UNDER_INVESTIGATION.value
    db.commit()
    db.refresh(fir)
    return fir.to_dict()
