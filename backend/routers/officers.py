"""Officers Router – listing for all signed-in users, management for admins"""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models import OfficerStatus, PoliceOfficer
from schemas import CI, Email, OfficerStatusIn, OptShortText, Password, Phone, RoleIn
from security import get_current_user, hash_password, require_admin

router = APIRouter(prefix="/api/officers", tags=["officers"], dependencies=[Depends(get_current_user)])


class OfficerCreate(BaseModel):
    email: Email
    name: OptShortText = None
    rank: OptShortText = None
    badge: OptShortText = None
    phone: Phone = None
    role: CI(RoleIn) = RoleIn.OFFICER
    # Optional initial password. Without one the officer stays INVITED and
    # cannot sign in until an admin sets a password.
    password: Optional[Password] = None


class OfficerUpdate(BaseModel):
    name: OptShortText = None
    rank: OptShortText = None
    badge: OptShortText = None
    phone: Phone = None
    status: Optional[CI(OfficerStatusIn)] = None
    role: Optional[CI(RoleIn)] = None
    password: Optional[Password] = None


def _get(db: Session, officer_id: str) -> PoliceOfficer:
    officer = db.query(PoliceOfficer).filter(PoliceOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(status_code=404, detail="Officer not found")
    return officer


@router.get("")
def get_officers(limit: int = Query(500, ge=1, le=1000), offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    officers = db.query(PoliceOfficer).order_by(PoliceOfficer.created_at.desc()).offset(offset).limit(limit).all()
    return [o.to_dict() for o in officers]


@router.get("/available")
def get_available_officers(db: Session = Depends(get_db)):
    officers = db.query(PoliceOfficer).filter(PoliceOfficer.status == OfficerStatus.ACTIVE.value).all()
    return [o.to_dict() for o in officers]


@router.get("/{officer_id}")
def get_officer(officer_id: str, db: Session = Depends(get_db)):
    return _get(db, officer_id).to_dict()


@router.post("/invite", dependencies=[Depends(require_admin)])
def invite_officer(data: OfficerCreate, db: Session = Depends(get_db)):
    if db.query(PoliceOfficer).filter(PoliceOfficer.email == data.email).first():
        raise HTTPException(status_code=400, detail="Officer with this email already exists")
    officer = PoliceOfficer(
        email=data.email,
        name=data.name or None,
        rank=data.rank or None,
        badge=data.badge or None,
        phone=data.phone,
        role=data.role.value,
        status=OfficerStatus.ACTIVE.value if data.password else OfficerStatus.INVITED.value,
        password_hash=hash_password(data.password) if data.password else None,
    )
    db.add(officer)
    db.commit()
    db.refresh(officer)
    return officer.to_dict()


@router.patch("/{officer_id}")
def update_officer(officer_id: str, data: OfficerUpdate, current=Depends(require_admin), db: Session = Depends(get_db)):
    officer = _get(db, officer_id)
    update = data.model_dump(exclude_unset=True)

    if officer.id == current.id:
        if update.get("role") not in (None, RoleIn.ADMIN):
            raise HTTPException(status_code=400, detail="You cannot remove your own administrator role")
        if update.get("status") not in (None, OfficerStatusIn.ACTIVE):
            raise HTTPException(status_code=400, detail="You cannot deactivate your own account")

    for key in ("name", "rank", "badge", "phone"):
        if key in update:
            setattr(officer, key, update[key] or None)
    if update.get("role") is not None:
        officer.role = update["role"].value
    if update.get("password"):
        officer.password_hash = hash_password(update["password"])
        if officer.status == OfficerStatus.INVITED.value and update.get("status") is None:
            officer.status = OfficerStatus.ACTIVE.value
    if update.get("status") is not None:
        officer.status = update["status"].value
    officer.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(officer)
    return officer.to_dict()


@router.delete("/{officer_id}")
def delete_officer(officer_id: str, current=Depends(require_admin), db: Session = Depends(get_db)):
    officer = _get(db, officer_id)
    if officer.id == current.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")
    # Detach references first so the delete works with FK-enforcing databases
    from models import Alert, Complaint, FIR, Patrol
    db.query(Patrol).filter(Patrol.lead_officer_id == officer_id).update({"lead_officer_id": None})
    db.query(Complaint).filter(Complaint.handler_id == officer_id).update({"handler_id": None})
    db.query(FIR).filter(FIR.registered_by_id == officer_id).update({"registered_by_id": None})
    db.query(FIR).filter(FIR.assigned_to_id == officer_id).update({"assigned_to_id": None})
    db.query(Alert).filter(Alert.acknowledged_by_id == officer_id).update({"acknowledged_by_id": None})
    db.query(Alert).filter(Alert.created_by_id == officer_id).update({"created_by_id": None})
    officer.patrols = []
    db.delete(officer)
    db.commit()
    return {"message": "Officer deleted"}
