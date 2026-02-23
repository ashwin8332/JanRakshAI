"""Patrols Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from database import get_db
from models import Patrol, PoliceOfficer, Zone, PatrolStatus

router = APIRouter(prefix="/api/patrols", tags=["patrols"])


class PatrolCreate(BaseModel):
    patrolNumber: Optional[str] = None   # auto-generated if omitted
    zoneId: Optional[str] = None
    leadOfficerId: Optional[str] = None
    scheduledStart: Optional[str] = None
    scheduledEnd: Optional[str] = None
    routeData: Optional[dict] = None
    checkpoints: Optional[list] = None
    totalCheckpoints: Optional[int] = 0
    officerIds: Optional[list] = []      # convenience: assign officers on creation
    patrolType: Optional[str] = None     # stored in routeData if provided


class PatrolUpdate(BaseModel):
    status: Optional[str] = None
    bodycamStatus: Optional[str] = None
    signalStrength: Optional[str] = None


class LocationUpdate(BaseModel):
    latitude: float
    longitude: float


@router.get("/")
def get_patrols(status: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Patrol).options(
        joinedload(Patrol.zone),
        joinedload(Patrol.lead_officer),
        joinedload(Patrol.officers),
    )
    if status:
        q = q.filter(Patrol.status == status.upper())
    patrols = q.order_by(Patrol.created_at.desc()).all()
    return [p.to_dict() for p in patrols]


@router.get("/active")
def get_active_patrols(db: Session = Depends(get_db)):
    patrols = db.query(Patrol).options(
        joinedload(Patrol.zone),
        joinedload(Patrol.lead_officer),
        joinedload(Patrol.officers),
    ).filter(Patrol.status == PatrolStatus.ACTIVE.value).all()
    return [p.to_dict() for p in patrols]


@router.get("/{patrol_id}")
def get_patrol(patrol_id: str, db: Session = Depends(get_db)):
    patrol = db.query(Patrol).options(
        joinedload(Patrol.zone),
        joinedload(Patrol.lead_officer),
        joinedload(Patrol.officers),
    ).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    return patrol.to_dict()


@router.post("/")
def create_patrol(data: PatrolCreate, db: Session = Depends(get_db)):
    # Auto-generate patrol number if not provided
    if data.patrolNumber:
        patrol_number = data.patrolNumber
    else:
        count = db.query(Patrol).count()
        patrol_number = f"PTL-{count + 1:05d}"

    # Resolve zoneId – support both UUID and zone_id string
    zone_db_id = data.zoneId
    if zone_db_id:
        from sqlalchemy import or_
        from models import Zone
        zone = db.query(Zone).filter(
            or_(Zone.id == zone_db_id, Zone.zone_id == zone_db_id)
        ).first()
        zone_db_id = zone.id if zone else None

    patrol = Patrol(
        patrol_number=patrol_number,
        zone_id=zone_db_id,
        lead_officer_id=data.leadOfficerId,
        scheduled_start=datetime.fromisoformat(data.scheduledStart) if data.scheduledStart else None,
        scheduled_end=datetime.fromisoformat(data.scheduledEnd) if data.scheduledEnd else None,
        route_data=data.routeData or ({"patrolType": data.patrolType} if data.patrolType else None),
        checkpoints=data.checkpoints,
        total_checkpoints=data.totalCheckpoints or 0,
    )
    db.add(patrol)
    db.flush()  # get patrol.id before assigning officers

    # Assign officers if provided
    if data.officerIds:
        from models import PoliceOfficer
        for oid in data.officerIds:
            officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == oid).first()
            if officer and officer not in patrol.officers:
                patrol.officers.append(officer)

    db.commit()
    db.refresh(patrol)
    return patrol.to_dict()


@router.patch("/{patrol_id}")
def update_patrol(patrol_id: str, data: PatrolUpdate, db: Session = Depends(get_db)):
    patrol = db.query(Patrol).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")

    update_data = data.model_dump(exclude_unset=True)
    field_map = {
        "status": "status",
        "bodycamStatus": "bodycam_status",
        "signalStrength": "signal_strength",
    }
    for key, value in update_data.items():
        attr = field_map.get(key, key)
        setattr(patrol, attr, value)
    patrol.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(patrol)
    return patrol.to_dict()


@router.post("/{patrol_id}/location")
def update_location(patrol_id: str, data: LocationUpdate, db: Session = Depends(get_db)):
    patrol = db.query(Patrol).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    patrol.current_lat = data.latitude
    patrol.current_lng = data.longitude
    patrol.last_location_update = datetime.utcnow()
    db.commit()
    return {"message": "Location updated"}


@router.post("/{patrol_id}/start")
def start_patrol(patrol_id: str, db: Session = Depends(get_db)):
    patrol = db.query(Patrol).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    patrol.status = PatrolStatus.ACTIVE.value
    patrol.start_time = datetime.utcnow()
    db.commit()
    return {"message": "Patrol started"}


@router.post("/{patrol_id}/end")
def end_patrol(patrol_id: str, db: Session = Depends(get_db)):
    patrol = db.query(Patrol).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    patrol.status = PatrolStatus.COMPLETED.value
    patrol.end_time = datetime.utcnow()
    db.commit()
    return {"message": "Patrol ended"}


@router.post("/{patrol_id}/checkpoint")
def complete_checkpoint(patrol_id: str, db: Session = Depends(get_db)):
    patrol = db.query(Patrol).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    patrol.completed_checkpoints = (patrol.completed_checkpoints or 0) + 1
    db.commit()
    return {"completedCheckpoints": patrol.completed_checkpoints, "totalCheckpoints": patrol.total_checkpoints}
