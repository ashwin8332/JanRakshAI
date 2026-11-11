"""FIRs Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from database import get_db
from models import FIR, FIRStatus, Patrol, Zone
from utils import next_sequence, parse_datetime, require_officer

router = APIRouter(prefix="/api/firs", tags=["firs"])


def _next_fir_number(db: Session) -> str:
    return next_sequence(db, FIR.fir_number, "FIR")


def _resolve_zone(db: Session, zone_id: Optional[str]) -> Optional[str]:
    if not zone_id:
        return None
    from sqlalchemy import or_
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    return zone.id if zone else None


class FIRCreate(BaseModel):
    incidentType: str
    incidentDate: str
    incidentTime: Optional[str] = None
    location: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    description: Optional[str] = None
    complainantName: str
    complainantPhone: Optional[str] = None
    complainantEmail: Optional[str] = None
    complainantAddress: Optional[str] = None
    accusedName: Optional[str] = None
    accusedDescription: Optional[str] = None
    registeredById: Optional[str] = None   # optional; set server-side when auth is added
    zoneId: Optional[str] = None
    patrolId: Optional[str] = None


class FIRUpdate(BaseModel):
    status: Optional[str] = None
    investigationNotes: Optional[str] = None
    closureReason: Optional[str] = None


@router.get("")
def get_firs(
    status: Optional[str] = None,
    incidentType: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(FIR)
    if status:
        q = q.filter(FIR.status == status.upper())
    if incidentType:
        q = q.filter(FIR.incident_type == incidentType)
    firs = q.order_by(FIR.created_at.desc()).all()
    return [f.to_dict() for f in firs]


@router.get("/stats")
def get_fir_stats(db: Session = Depends(get_db)):
    total = db.query(func.count(FIR.id)).scalar() or 0
    filed = db.query(func.count(FIR.id)).filter(FIR.status == FIRStatus.FILED.value).scalar() or 0
    investigating = db.query(func.count(FIR.id)).filter(
        FIR.status == FIRStatus.UNDER_INVESTIGATION.value
    ).scalar() or 0
    closed = db.query(func.count(FIR.id)).filter(FIR.status == FIRStatus.CLOSED.value).scalar() or 0
    return {"total": total, "filed": filed, "underInvestigation": investigating, "closed": closed}


@router.get("/recent")
def get_recent_firs(limit: int = 10, db: Session = Depends(get_db)):
    firs = db.query(FIR).order_by(FIR.created_at.desc()).limit(limit).all()
    return [f.to_dict() for f in firs]


@router.get("/{fir_id}")
def get_fir(fir_id: str, db: Session = Depends(get_db)):
    fir = db.query(FIR).filter(FIR.id == fir_id).first()
    if not fir:
        raise HTTPException(status_code=404, detail="FIR not found")
    return fir.to_dict()


@router.post("")
def create_fir(data: FIRCreate, db: Session = Depends(get_db)):
    incident_date = parse_datetime(data.incidentDate, "incidentDate")
    if incident_date is None:
        raise HTTPException(status_code=422, detail="incidentDate is required")
    require_officer(db, data.registeredById)
    patrol_id = data.patrolId if data.patrolId and db.query(Patrol).filter(Patrol.id == data.patrolId).first() else None
    fir = FIR(
        fir_number=_next_fir_number(db),
        incident_type=data.incidentType,
        incident_date=incident_date,
        incident_time=data.incidentTime,
        location=data.location,
        latitude=data.latitude,
        longitude=data.longitude,
        description=data.description,
        complainant_name=data.complainantName,
        complainant_phone=data.complainantPhone,
        complainant_email=data.complainantEmail,
        complainant_address=data.complainantAddress,
        accused_name=data.accusedName,
        accused_description=data.accusedDescription,
        registered_by_id=data.registeredById,
        zone_id=_resolve_zone(db, data.zoneId),
        patrol_id=patrol_id,
        status=FIRStatus.FILED.value,
    )
    db.add(fir)
    db.commit()
    db.refresh(fir)
    return fir.to_dict()


@router.patch("/{fir_id}")
def update_fir(fir_id: str, data: FIRUpdate, db: Session = Depends(get_db)):
    fir = db.query(FIR).filter(FIR.id == fir_id).first()
    if not fir:
        raise HTTPException(status_code=404, detail="FIR not found")
    if data.status:
        fir.status = data.status.upper()
        if data.status.upper() == FIRStatus.CLOSED.value:
            fir.closed_at = datetime.utcnow()
    if data.investigationNotes:
        fir.investigation_notes = data.investigationNotes
    if data.closureReason:
        fir.closure_reason = data.closureReason
    fir.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(fir)
    return fir.to_dict()


@router.post("/{fir_id}/assign")
def assign_fir(fir_id: str, officer_id: str, db: Session = Depends(get_db)):
    fir = db.query(FIR).filter(FIR.id == fir_id).first()
    if not fir:
        raise HTTPException(status_code=404, detail="FIR not found")
    require_officer(db, officer_id)
    fir.assigned_to_id = officer_id
    fir.status = FIRStatus.UNDER_INVESTIGATION.value
    db.commit()
    return fir.to_dict()
