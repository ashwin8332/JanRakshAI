"""Complaints Router"""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from database import get_db
from models import Complaint, ComplaintPriority, ComplaintStatus, Zone
from schemas import (
    CI, ComplaintStatusIn, Email, Latitude, LongText, Longitude, MediumText, OptShortText, Phone, PriorityIn,
    ShortText,
)
from security import get_current_user
from utils import next_sequence, require_officer

router = APIRouter(prefix="/api/complaints", tags=["complaints"], dependencies=[Depends(get_current_user)])


def _next_complaint_number(db: Session) -> str:
    return next_sequence(db, Complaint.complaint_number, "CMP")


def _resolve_zone(db: Session, zone_id: Optional[str]) -> Optional[str]:
    if not zone_id:
        return None
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    return zone.id if zone else None


def _get(db: Session, complaint_id: str) -> Complaint:
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return c


class ComplaintCreate(BaseModel):
    type: ShortText
    description: LongText
    location: MediumText
    latitude: Optional[Latitude] = None
    longitude: Optional[Longitude] = None
    priority: CI(PriorityIn) = PriorityIn.LOW
    reporterName: OptShortText = None
    reporterPhone: Phone = None
    reporterEmail: Optional[Email] = None
    isAnonymous: bool = False
    zoneId: OptShortText = None


class ComplaintUpdate(BaseModel):
    status: Optional[CI(ComplaintStatusIn)] = None
    priority: Optional[CI(PriorityIn)] = None
    handlerId: OptShortText = None
    zoneId: OptShortText = None


@router.get("")
def get_complaints(
    status: Optional[CI(ComplaintStatusIn)] = None,
    priority: Optional[CI(PriorityIn)] = None,
    type: Optional[str] = Query(None, max_length=120),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(Complaint)
    if status:
        q = q.filter(Complaint.status == status.value)
    if priority:
        q = q.filter(Complaint.priority == priority.value)
    if type:
        q = q.filter(Complaint.type == type)
    complaints = q.order_by(Complaint.created_at.desc()).offset(offset).limit(limit).all()
    return [c.to_dict() for c in complaints]


@router.get("/stats")
def get_stats(db: Session = Depends(get_db)):
    def count(status=None):
        q = db.query(func.count(Complaint.id))
        if status:
            q = q.filter(Complaint.status == status)
        return q.scalar() or 0

    return {
        "total": count(),
        "open": count(ComplaintStatus.OPEN.value),
        "investigating": count(ComplaintStatus.INVESTIGATING.value),
        "resolved": count(ComplaintStatus.RESOLVED.value),
    }


@router.get("/{complaint_id}")
def get_complaint(complaint_id: str, db: Session = Depends(get_db)):
    return _get(db, complaint_id).to_dict()


@router.post("")
def create_complaint(data: ComplaintCreate, db: Session = Depends(get_db)):
    complaint = Complaint(
        complaint_number=_next_complaint_number(db),
        type=data.type,
        description=data.description,
        location=data.location,
        latitude=data.latitude,
        longitude=data.longitude,
        priority=data.priority.value,
        reporter_name=None if data.isAnonymous else data.reporterName,
        reporter_phone=None if data.isAnonymous else data.reporterPhone,
        reporter_email=None if data.isAnonymous else data.reporterEmail,
        is_anonymous=data.isAnonymous,
        zone_id=_resolve_zone(db, data.zoneId),
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return complaint.to_dict()


@router.patch("/{complaint_id}")
def update_complaint(complaint_id: str, data: ComplaintUpdate, db: Session = Depends(get_db)):
    c = _get(db, complaint_id)
    if data.status:
        c.status = data.status.value
        if data.status in (ComplaintStatusIn.RESOLVED, ComplaintStatusIn.CLOSED) and not c.resolved_at:
            c.resolved_at = datetime.utcnow()
    if data.priority:
        c.priority = data.priority.value
    if data.handlerId:
        require_officer(db, data.handlerId)
        c.handler_id = data.handlerId
    if data.zoneId:
        zone_db_id = _resolve_zone(db, data.zoneId)
        if not zone_db_id:
            raise HTTPException(status_code=404, detail="Zone not found")
        c.zone_id = zone_db_id
    c.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(c)
    return c.to_dict()


@router.post("/{complaint_id}/resolve")
def resolve_complaint(complaint_id: str, resolution: str = Query(..., min_length=1, max_length=5000),
                      db: Session = Depends(get_db)):
    c = _get(db, complaint_id)
    c.status = ComplaintStatus.RESOLVED.value
    c.resolution = resolution.strip()
    c.resolved_at = datetime.utcnow()
    db.commit()
    db.refresh(c)
    return c.to_dict()


@router.post("/{complaint_id}/escalate")
def escalate_complaint(complaint_id: str, officer_id: str = Query(..., max_length=64), db: Session = Depends(get_db)):
    c = _get(db, complaint_id)
    require_officer(db, officer_id)
    c.handler_id = officer_id
    c.status = ComplaintStatus.INVESTIGATING.value
    c.priority = ComplaintPriority.HIGH.value
    db.commit()
    db.refresh(c)
    return c.to_dict()
