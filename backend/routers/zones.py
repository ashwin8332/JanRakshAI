"""Zones Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
import json

from database import get_db
from models import Zone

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


@router.get("/")
def get_zones(db: Session = Depends(get_db)):
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    return [z.to_dict() for z in zones]


@router.get("/{zone_id}")
def get_zone(zone_id: str, db: Session = Depends(get_db)):
    from sqlalchemy import or_
    zone = db.query(Zone).filter(
        or_(Zone.id == zone_id, Zone.zone_id == zone_id)
    ).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone.to_dict()


@router.post("/")
def create_zone(data: ZoneCreate, db: Session = Depends(get_db)):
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
def seed_zones(db: Session = Depends(get_db)):
    """Seed zones from zones.json"""
    import os
    json_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "dataset", "zones.json")
    if not os.path.exists(json_path):
        # Try alternative path
        json_path = os.path.join(os.path.dirname(__file__), "..", "dataset", "zones.json")
    
    with open(json_path, "r") as f:
        data = json.load(f)

    created = 0
    for zd in data["zones"]:
        existing = db.query(Zone).filter(Zone.zone_id == zd["zone_id"]).first()
        if not existing:
            zone = Zone(
                zone_id=zd["zone_id"],
                name=zd["name"],
                coords=zd["coords"],
                type=zd["type"].upper(),
                pop_density=zd["pop_density"],
                crowd_base=zd["crowd_base"],
                lighting=zd["lighting"],
                cctv_density=zd["cctv_density"],
                police_score=zd["police_score"],
                patrol_freq=zd["patrol_freq"],
                risk_base=zd["risk_base"],
                crime_rates=zd["base_crime_rates"],
            )
            db.add(zone)
            created += 1
    db.commit()
    return {"message": f"Seeded {created} zones", "total": len(data["zones"])}


@router.patch("/{zone_id}/risk-score")
def update_risk_score(zone_id: str, risk_score: float, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    zone.risk_score = risk_score
    zone.last_updated = datetime.utcnow()
    db.commit()
    db.refresh(zone)
    return zone.to_dict()
