"""Zones Router"""

from datetime import datetime
from typing import Annotated, Dict

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import or_
from sqlalchemy.orm import Session

from database import get_db
from models import Zone
from schemas import CI, Coords, ShortText, Unit, ZoneTypeIn
from security import get_current_user, require_admin
from seed import seed_zones

router = APIRouter(prefix="/api/zones", tags=["zones"], dependencies=[Depends(get_current_user)])


class ZoneCreate(BaseModel):
    zoneId: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64,
                                             pattern=r"^[A-Za-z0-9_.\-]+$")]
    name: ShortText
    coords: Coords = Field(min_length=1)
    type: CI(ZoneTypeIn) = ZoneTypeIn.MIXED
    popDensity: int = Field(ge=0, le=1_000_000)
    crowdBase: float = Field(ge=0, le=5)
    lighting: Unit
    cctvDensity: Unit
    policeScore: Unit
    patrolFreq: int = Field(ge=0, le=1000)
    riskBase: Unit
    crimeRates: Dict[str, float] = Field(default_factory=dict, max_length=50)


def _find(db: Session, zone_id: str) -> Zone:
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone


@router.get("")
def get_zones(db: Session = Depends(get_db)):
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    return [z.to_dict() for z in zones]


@router.get("/{zone_id}")
def get_zone(zone_id: str, db: Session = Depends(get_db)):
    return _find(db, zone_id).to_dict()


@router.post("", dependencies=[Depends(require_admin)])
def create_zone(data: ZoneCreate, db: Session = Depends(get_db)):
    if db.query(Zone).filter(Zone.zone_id == data.zoneId).first():
        raise HTTPException(status_code=400, detail="Zone with this zoneId already exists")
    zone = Zone(
        zone_id=data.zoneId,
        name=data.name,
        coords=data.coords,
        type=data.type.value,
        pop_density=data.popDensity,
        crowd_base=data.crowdBase,
        lighting=data.lighting,
        cctv_density=data.cctvDensity,
        police_score=data.policeScore,
        patrol_freq=data.patrolFreq,
        risk_base=data.riskBase,
        crime_rates=data.crimeRates,
    )
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return zone.to_dict()


@router.post("/seed", dependencies=[Depends(require_admin)])
def seed_zones_endpoint(db: Session = Depends(get_db)):
    """Seed zones from dataset/zones.json (idempotent)"""
    created = seed_zones(db)
    return {"message": f"Seeded {created} zones", "total": db.query(Zone).count()}


@router.patch("/{zone_id}/risk-score", dependencies=[Depends(require_admin)])
def update_risk_score(zone_id: str, risk_score: float = Query(..., ge=0, le=1), db: Session = Depends(get_db)):
    zone = _find(db, zone_id)
    zone.risk_score = risk_score
    zone.last_updated = datetime.utcnow()
    db.commit()
    db.refresh(zone)
    return zone.to_dict()
