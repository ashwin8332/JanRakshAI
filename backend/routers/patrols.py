"""Patrols Router"""

from datetime import datetime
from typing import Annotated, Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models import Patrol, PatrolStatus, PoliceOfficer, Zone
from schemas import CI, BodycamStatusIn, Latitude, Longitude, OptShortText, PatrolStatusIn, SignalStrengthIn
from security import get_current_user, require_admin
from utils import next_sequence, parse_datetime, require_officer

router = APIRouter(prefix="/api/patrols", tags=["patrols"], dependencies=[Depends(get_current_user)])

PatrolNumber = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40,
                                                pattern=r"^[A-Za-z0-9_\-]+$")]


class PatrolCreate(BaseModel):
    patrolNumber: Optional[PatrolNumber] = None   # auto-generated if omitted
    zoneId: OptShortText = None
    leadOfficerId: OptShortText = None
    scheduledStart: Optional[str] = None
    scheduledEnd: Optional[str] = None
    routeData: Optional[Dict[str, Any]] = None
    checkpoints: Optional[List[Dict[str, Any]]] = Field(default=None, max_length=200)
    totalCheckpoints: int = Field(default=0, ge=0, le=200)
    officerIds: List[str] = Field(default_factory=list, max_length=20)
    patrolType: OptShortText = None


class PatrolUpdate(BaseModel):
    status: Optional[CI(PatrolStatusIn)] = None
    bodycamStatus: Optional[CI(BodycamStatusIn)] = None
    signalStrength: Optional[CI(SignalStrengthIn)] = None
    # Admin-only assignment changes
    zoneId: OptShortText = None
    leadOfficerId: Optional[str] = Field(default=None, max_length=64)
    officerIds: Optional[List[str]] = Field(default=None, max_length=20)


class LocationUpdate(BaseModel):
    latitude: Latitude
    longitude: Longitude


def _query(db: Session):
    return db.query(Patrol).options(
        joinedload(Patrol.zone), joinedload(Patrol.lead_officer), joinedload(Patrol.officers),
    )


def _get(db: Session, patrol_id: str) -> Patrol:
    patrol = db.query(Patrol).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    return patrol


@router.get("")
def get_patrols(
    status: Optional[CI(PatrolStatusIn)] = None,
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    q = _query(db)
    if status:
        q = q.filter(Patrol.status == status.value)
    patrols = q.order_by(Patrol.created_at.desc()).offset(offset).limit(limit).all()
    return [p.to_dict() for p in patrols]


@router.get("/active")
def get_active_patrols(db: Session = Depends(get_db)):
    patrols = _query(db).filter(Patrol.status == PatrolStatus.ACTIVE.value).all()
    return [p.to_dict() for p in patrols]


@router.get("/mine")
def get_my_patrols(user=Depends(get_current_user), db: Session = Depends(get_db)):
    """Patrols led by, or assigned to, the signed-in officer (most recent first)."""
    patrols = (
        _query(db)
        .filter(or_(Patrol.lead_officer_id == user.id, Patrol.officers.any(PoliceOfficer.id == user.id)))
        .order_by(Patrol.created_at.desc())
        .limit(100)
        .all()
    )
    return [p.to_dict() for p in patrols]


@router.get("/{patrol_id}")
def get_patrol(patrol_id: str, db: Session = Depends(get_db)):
    patrol = _query(db).filter(Patrol.id == patrol_id).first()
    if not patrol:
        raise HTTPException(status_code=404, detail="Patrol not found")
    return patrol.to_dict()


@router.post("", dependencies=[Depends(require_admin)])
def create_patrol(data: PatrolCreate, db: Session = Depends(get_db)):
    if data.patrolNumber:
        if db.query(Patrol).filter(Patrol.patrol_number == data.patrolNumber).first():
            raise HTTPException(status_code=400, detail="Patrol number already exists")
        patrol_number = data.patrolNumber
    else:
        patrol_number = next_sequence(db, Patrol.patrol_number, "PTL")

    start = parse_datetime(data.scheduledStart, "scheduledStart")
    end = parse_datetime(data.scheduledEnd, "scheduledEnd")
    if start and end and end <= start:
        raise HTTPException(status_code=422, detail="scheduledEnd must be after scheduledStart")

    zone_db_id = None
    if data.zoneId:
        zone = db.query(Zone).filter(or_(Zone.id == data.zoneId, Zone.zone_id == data.zoneId)).first()
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found")
        zone_db_id = zone.id

    require_officer(db, data.leadOfficerId)
    patrol = Patrol(
        patrol_number=patrol_number,
        zone_id=zone_db_id,
        lead_officer_id=data.leadOfficerId or None,
        scheduled_start=start,
        scheduled_end=end,
        route_data=data.routeData or ({"patrolType": data.patrolType} if data.patrolType else None),
        checkpoints=data.checkpoints,
        total_checkpoints=data.totalCheckpoints or len(data.checkpoints or []),
    )
    db.add(patrol)
    db.flush()

    for oid in dict.fromkeys(data.officerIds):  # de-duplicate, keep order
        officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == oid).first()
        if not officer:
            raise HTTPException(status_code=404, detail=f"Officer {oid} not found")
        patrol.officers.append(officer)

    db.commit()
    return get_patrol(patrol.id, db)


@router.patch("/{patrol_id}")
def update_patrol(patrol_id: str, data: PatrolUpdate, user=Depends(get_current_user), db: Session = Depends(get_db)):
    patrol = _get(db, patrol_id)
    fields = data.model_dump(exclude_unset=True)
    assignment = {"zoneId", "leadOfficerId", "officerIds"} & set(fields)
    if assignment and user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only administrators can change patrol assignments")
    if "zoneId" in fields:
        if data.zoneId:
            zone = db.query(Zone).filter(or_(Zone.id == data.zoneId, Zone.zone_id == data.zoneId)).first()
            if not zone:
                raise HTTPException(status_code=404, detail="Zone not found")
            patrol.zone_id = zone.id
        else:
            patrol.zone_id = None
    if "leadOfficerId" in fields:
        if data.leadOfficerId:
            require_officer(db, data.leadOfficerId)
        patrol.lead_officer_id = data.leadOfficerId or None
    if data.officerIds is not None:
        members = []
        for oid in dict.fromkeys(data.officerIds):
            officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == oid).first()
            if not officer:
                raise HTTPException(status_code=404, detail=f"Officer {oid} not found")
            members.append(officer)
        patrol.officers = members
    if data.status is not None:
        patrol.status = data.status.value
        if data.status in (PatrolStatusIn.COMPLETED, PatrolStatusIn.CANCELLED) and not patrol.end_time:
            patrol.end_time = datetime.utcnow()
    if data.bodycamStatus is not None:
        patrol.bodycam_status = data.bodycamStatus.value
    if data.signalStrength is not None:
        patrol.signal_strength = data.signalStrength.value
    patrol.updated_at = datetime.utcnow()
    db.commit()
    return get_patrol(patrol.id, db)


@router.post("/{patrol_id}/location")
def update_location(patrol_id: str, data: LocationUpdate, db: Session = Depends(get_db)):
    patrol = _get(db, patrol_id)
    patrol.current_lat = data.latitude
    patrol.current_lng = data.longitude
    patrol.last_location_update = datetime.utcnow()
    db.commit()
    return {"message": "Location updated"}


@router.post("/{patrol_id}/start")
def start_patrol(patrol_id: str, db: Session = Depends(get_db)):
    patrol = _get(db, patrol_id)
    if patrol.status in (PatrolStatus.COMPLETED.value, PatrolStatus.CANCELLED.value):
        raise HTTPException(status_code=409, detail="This patrol has already ended")
    patrol.status = PatrolStatus.ACTIVE.value
    patrol.start_time = datetime.utcnow()
    db.commit()
    return {"message": "Patrol started"}


@router.post("/{patrol_id}/end")
def end_patrol(patrol_id: str, db: Session = Depends(get_db)):
    patrol = _get(db, patrol_id)
    patrol.status = PatrolStatus.COMPLETED.value
    patrol.end_time = datetime.utcnow()
    db.commit()
    return {"message": "Patrol ended"}


@router.post("/{patrol_id}/checkpoint")
def complete_checkpoint(patrol_id: str, db: Session = Depends(get_db)):
    patrol = _get(db, patrol_id)
    total = patrol.total_checkpoints or 0
    done = patrol.completed_checkpoints or 0
    if total and done >= total:
        raise HTTPException(status_code=409, detail="All checkpoints are already completed")
    patrol.completed_checkpoints = done + 1
    db.commit()
    return {"completedCheckpoints": patrol.completed_checkpoints, "totalCheckpoints": patrol.total_checkpoints}
