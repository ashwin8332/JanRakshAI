"""Zones Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy import or_
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

from database import get_db
from models import Zone
from seed import seed_zones

router = APIRouter(prefix="/api/zones", tags=["zones"])


class ZoneCreate(BaseModel):
    zoneId: str
    name: str
    coords: list
    type: str
    popDensity: int
    crowdBase: float
    lighting: float
    cctvDensity: float
    policeScore: float
    patrolFreq: int
    riskBase: float
    crimeRates: dict


@router.get("")
def get_zones(db: Session = Depends(get_db)):
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    return [z.to_dict() for z in zones]


@router.get("/{zone_id}")
def get_zone(zone_id: str, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(
        or_(Zone.id == zone_id, Zone.zone_id == zone_id)
    ).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone.to_dict()


@router.post("")
def create_zone(data: ZoneCreate, db: Session = Depends(get_db)):
    if db.query(Zone).filter(Zone.zone_id == data.zoneId).first():
        raise HTTPException(status_code=400, detail="Zone with this zoneId already exists")
    zone = Zone(
        zone_id=data.zoneId,
        name=data.name,
        coords=data.coords,
        type=data.type.upper(),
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


@router.post("/seed")
def seed_zones_endpoint(db: Session = Depends(get_db)):
    """Seed zones from dataset/zones.json (idempotent)"""
    created = seed_zones(db)
    return {"message": f"Seeded {created} zones", "total": db.query(Zone).count()}


@router.patch("/{zone_id}/risk-score")
def update_risk_score(zone_id: str, risk_score: float, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    zone.risk_score = risk_score
    zone.last_updated = datetime.utcnow()
    db.commit()
    db.refresh(zone)
    return zone.to_dict()
