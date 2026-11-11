"""Complaints Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from database import get_db
from models import Complaint, ComplaintStatus, ComplaintPriority, Zone
from utils import next_sequence, require_officer

router = APIRouter(prefix="/api/complaints", tags=["complaints"])

def _next_complaint_number(db: Session) -> str:
    return next_sequence(db, Complaint.complaint_number, "CMP")


def _resolve_zone(db: Session, zone_id: Optional[str]) -> Optional[str]:
    if not zone_id:
        return None
    from sqlalchemy import or_
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    return zone.id if zone else None


class ComplaintCreate(BaseModel):
    type: str
    description: str
    location: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: Optional[str] = "LOW"
    reporterName: Optional[str] = None
    reporterPhone: Optional[str] = None
    reporterEmail: Optional[str] = None
    isAnonymous: Optional[bool] = False
    zoneId: Optional[str] = None


class ComplaintUpdate(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = None
    handlerId: Optional[str] = None


@router.get("")
def get_complaints(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Complaint)
    if status:
        q = q.filter(Complaint.status == status.upper())
    if priority:
        q = q.filter(Complaint.priority == priority.upper())
    if type:
        q = q.filter(Complaint.type == type)
    complaints = q.order_by(Complaint.created_at.desc()).all()
    return [c.to_dict() for c in complaints]


@router.get("/stats")
def get_stats(db: Session = Depends(get_db)):
    total = db.query(func.count(Complaint.id)).scalar() or 0
    open_count = db.query(func.count(Complaint.id)).filter(
        Complaint.status == ComplaintStatus.OPEN.value
    ).scalar() or 0
    investigating = db.query(func.count(Complaint.id)).filter(
        Complaint.status == ComplaintStatus.INVESTIGATING.value
    ).scalar() or 0
    resolved = db.query(func.count(Complaint.id)).filter(
        Complaint.status == ComplaintStatus.RESOLVED.value
    ).scalar() or 0
    return {"total": total, "open": open_count, "investigating": investigating, "resolved": resolved}


@router.get("/{complaint_id}")
def get_complaint(complaint_id: str, db: Session = Depends(get_db)):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return c.to_dict()


@router.post("")
def create_complaint(data: ComplaintCreate, db: Session = Depends(get_db)):
    complaint = Complaint(
        complaint_number=_next_complaint_number(db),
        type=data.type,
        description=data.description,
        location=data.location,
        latitude=data.latitude,
        longitude=data.longitude,
        priority=data.priority or ComplaintPriority.LOW.value,
        reporter_name=data.reporterName,
        reporter_phone=data.reporterPhone,
        reporter_email=data.reporterEmail,
        is_anonymous=data.isAnonymous or False,
        zone_id=_resolve_zone(db, data.zoneId),
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return complaint.to_dict()


@router.patch("/{complaint_id}")
def update_complaint(complaint_id: str, data: ComplaintUpdate, db: Session = Depends(get_db)):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    if data.status:
        c.status = data.status.upper()
    if data.priority:
        c.priority = data.priority.upper()
    if data.handlerId:
        require_officer(db, data.handlerId)
        c.handler_id = data.handlerId
    c.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(c)
    return c.to_dict()


@router.post("/{complaint_id}/resolve")
def resolve_complaint(complaint_id: str, resolution: str, db: Session = Depends(get_db)):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    c.status = ComplaintStatus.RESOLVED.value
    c.resolution = resolution
    c.resolved_at = datetime.utcnow()
    db.commit()
    return c.to_dict()


@router.post("/{complaint_id}/escalate")
def escalate_complaint(complaint_id: str, officer_id: str, db: Session = Depends(get_db)):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    require_officer(db, officer_id)
    c.handler_id = officer_id
    c.status = ComplaintStatus.INVESTIGATING.value
    c.priority = ComplaintPriority.HIGH.value
    db.commit()
    return c.to_dict()
