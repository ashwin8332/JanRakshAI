"""Alerts Router"""

from datetime import datetime
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from models import Alert, AlertType, ComplaintPriority, Patrol, Zone
from schemas import CI, AlertTypeIn, LongText, OptShortText, PriorityIn
from security import get_current_user, require_admin

router = APIRouter(prefix="/api/alerts", tags=["alerts"], dependencies=[Depends(get_current_user)])


class AlertCreate(BaseModel):
    type: CI(AlertTypeIn)
    message: LongText
    priority: CI(PriorityIn) = PriorityIn.MEDIUM
    zoneId: OptShortText = None
    patrolId: OptShortText = None
    metadata: Optional[Dict[str, Any]] = Field(default=None, max_length=50)


def _valid_zone(db: Session, zone_id: Optional[str]) -> Optional[str]:
    return zone_id if zone_id and db.query(Zone.id).filter(Zone.id == zone_id).first() else None


def _valid_patrol(db: Session, patrol_id: Optional[str]) -> Optional[str]:
    return patrol_id if patrol_id and db.query(Patrol.id).filter(Patrol.id == patrol_id).first() else None


@router.get("")
def get_alerts(
    acknowledged: Optional[bool] = None,
    type: Optional[CI(AlertTypeIn)] = None,
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    q = db.query(Alert)
    if acknowledged is not None:
        q = q.filter(Alert.acknowledged == acknowledged)
    if type:
        q = q.filter(Alert.type == type.value)
    alerts = q.order_by(Alert.created_at.desc()).limit(limit).all()
    return [a.to_dict() for a in alerts]


@router.get("/unacknowledged")
def get_unacknowledged(limit: int = Query(200, ge=1, le=500), db: Session = Depends(get_db)):
    alerts = (db.query(Alert).filter(Alert.acknowledged.is_(False))
              .order_by(Alert.created_at.desc()).limit(limit).all())
    return [a.to_dict() for a in alerts]


@router.get("/count")
def get_counts(db: Session = Depends(get_db)):
    total = db.query(func.count(Alert.id)).scalar() or 0
    unacknowledged = db.query(func.count(Alert.id)).filter(Alert.acknowledged.is_(False)).scalar() or 0
    emergency = db.query(func.count(Alert.id)).filter(
        Alert.type == AlertType.EMERGENCY.value, Alert.acknowledged.is_(False)
    ).scalar() or 0
    return {"total": total, "unacknowledged": unacknowledged, "emergency": emergency}


@router.post("")
def create_alert(data: AlertCreate, user=Depends(get_current_user), db: Session = Depends(get_db)):
    alert = Alert(
        type=data.type.value,
        message=data.message,
        priority=data.priority.value,
        zone_id=_valid_zone(db, data.zoneId),
        patrol_id=_valid_patrol(db, data.patrolId),
        created_by_id=user.id,
        metadata_json=data.metadata,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert.to_dict()


@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: str, user=Depends(get_current_user), db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if not alert.acknowledged:
        alert.acknowledged = True
        alert.acknowledged_at = datetime.utcnow()
        alert.acknowledged_by_id = user.id
        db.commit()
        db.refresh(alert)
    return alert.to_dict()


@router.post("/acknowledge-all", dependencies=[Depends(require_admin)])
def acknowledge_all(user=Depends(get_current_user), db: Session = Depends(get_db)):
    count = db.query(Alert).filter(Alert.acknowledged.is_(False)).update(
        {"acknowledged": True, "acknowledged_at": datetime.utcnow(), "acknowledged_by_id": user.id},
        synchronize_session=False,
    )
    db.commit()
    return {"acknowledged": count}


@router.post("/emergency")
def create_emergency(
    message: str = Query(..., min_length=1, max_length=1000),
    patrol_id: Optional[str] = Query(None, max_length=64),
    zone_id: Optional[str] = Query(None, max_length=64),
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = Alert(
        type=AlertType.EMERGENCY.value,
        message=message.strip(),
        priority=ComplaintPriority.HIGH.value,
        patrol_id=_valid_patrol(db, patrol_id),
        zone_id=_valid_zone(db, zone_id),
        created_by_id=user.id,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert.to_dict()
