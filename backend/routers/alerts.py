"""Alerts Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from database import get_db
from models import Alert, AlertType, ComplaintPriority
from utils import require_officer

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


class AlertCreate(BaseModel):
    type: str
    message: str
    priority: Optional[str] = "MEDIUM"
    zoneId: Optional[str] = None
    patrolId: Optional[str] = None
    createdById: Optional[str] = None
    metadata: Optional[dict] = None


@router.get("")
def get_alerts(
    acknowledged: Optional[bool] = None,
    type: Optional[str] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    q = db.query(Alert)
    if acknowledged is not None:
        q = q.filter(Alert.acknowledged == acknowledged)
    if type:
        q = q.filter(Alert.type == type.upper())
    alerts = q.order_by(Alert.created_at.desc()).limit(limit).all()
    return [a.to_dict() for a in alerts]


@router.get("/unacknowledged")
def get_unacknowledged(db: Session = Depends(get_db)):
    alerts = db.query(Alert).filter(Alert.acknowledged == False).order_by(Alert.created_at.desc()).all()
    return [a.to_dict() for a in alerts]


@router.get("/count")
def get_counts(db: Session = Depends(get_db)):
    total = db.query(func.count(Alert.id)).scalar() or 0
    unacknowledged = db.query(func.count(Alert.id)).filter(Alert.acknowledged == False).scalar() or 0
    emergency = db.query(func.count(Alert.id)).filter(
        Alert.type == AlertType.EMERGENCY.value, Alert.acknowledged == False
    ).scalar() or 0
    return {"total": total, "unacknowledged": unacknowledged, "emergency": emergency}


@router.post("")
def create_alert(data: AlertCreate, db: Session = Depends(get_db)):
    alert = Alert(
        type=data.type.upper(),
        message=data.message,
        priority=data.priority or ComplaintPriority.MEDIUM.value,
        zone_id=data.zoneId,
        patrol_id=data.patrolId,
        created_by_id=data.createdById,
        metadata_json=data.metadata,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert.to_dict()


@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: str, officer_id: Optional[str] = None, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = True
    alert.acknowledged_at = datetime.utcnow()
    if officer_id:
        require_officer(db, officer_id)
        alert.acknowledged_by_id = officer_id
    db.commit()
    return alert.to_dict()


@router.post("/acknowledge-all")
def acknowledge_all(db: Session = Depends(get_db)):
    now = datetime.utcnow()
    count = db.query(Alert).filter(Alert.acknowledged == False).update(
        {"acknowledged": True, "acknowledged_at": now}
    )
    db.commit()
    return {"acknowledged": count}


@router.post("/emergency")
def create_emergency(message: str, patrol_id: Optional[str] = None, zone_id: Optional[str] = None, db: Session = Depends(get_db)):
    alert = Alert(
        type=AlertType.EMERGENCY.value,
        message=message,
        priority=ComplaintPriority.HIGH.value,
        patrol_id=patrol_id,
        zone_id=zone_id,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert.to_dict()
