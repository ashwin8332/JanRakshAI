"""Officers Router – SQLAlchemy"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime

from database import get_db
from models import PoliceOfficer, OfficerStatus, Role

router = APIRouter(prefix="/api/officers", tags=["officers"])


class OfficerCreate(BaseModel):
    email: str
    name: Optional[str] = None
    rank: Optional[str] = None
    badge: Optional[str] = None
    phone: Optional[str] = None
    role: Optional[str] = "OFFICER"


class OfficerUpdate(BaseModel):
    name: Optional[str] = None
    rank: Optional[str] = None
    badge: Optional[str] = None
    phone: Optional[str] = None
    status: Optional[str] = None


@router.get("/")
def get_officers(db: Session = Depends(get_db)):
    officers = db.query(PoliceOfficer).order_by(PoliceOfficer.created_at.desc()).all()
    return [o.to_dict() for o in officers]


@router.get("/available")
def get_available_officers(db: Session = Depends(get_db)):
    officers = db.query(PoliceOfficer).filter(
        PoliceOfficer.status == OfficerStatus.ACTIVE.value
    ).all()
    return [o.to_dict() for o in officers]


@router.get("/{officer_id}")
def get_officer(officer_id: str, db: Session = Depends(get_db)):
    officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(status_code=404, detail="Officer not found")
    return officer.to_dict()


@router.post("/invite")
def invite_officer(data: OfficerCreate, db: Session = Depends(get_db)):
    existing = db.query(PoliceOfficer).filter(PoliceOfficer.email == data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Officer with this email already exists")

    officer = PoliceOfficer(
        email=data.email,
        name=data.name,
        rank=data.rank,
        badge=data.badge,
        phone=data.phone,
        role=data.role or Role.OFFICER.value,
        status=OfficerStatus.ACTIVE.value,
    )
    db.add(officer)
    db.commit()
    db.refresh(officer)
    return officer.to_dict()


@router.patch("/{officer_id}")
def update_officer(officer_id: str, data: OfficerUpdate, db: Session = Depends(get_db)):
    officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(status_code=404, detail="Officer not found")

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(officer, key, value)
    officer.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(officer)
    return officer.to_dict()


@router.delete("/{officer_id}")
def delete_officer(officer_id: str, db: Session = Depends(get_db)):
    officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(status_code=404, detail="Officer not found")
    db.delete(officer)
    db.commit()
    return {"message": "Officer deleted"}
