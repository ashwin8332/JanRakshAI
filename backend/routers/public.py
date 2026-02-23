"""
Public Pages Router – SQLAlchemy
================================
Handles contact form and access request submissions
"""

from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from database import get_db
from models import ContactRequest, AccessRequest

router = APIRouter(prefix="/api/public", tags=["public"])


# ─── Schemas ────────────────────────────────────────────

class ContactSubmission(BaseModel):
    name: str
    email: str
    subject: str
    message: str
    phone: Optional[str] = None


class AccessRequestSubmission(BaseModel):
    name: str
    email: str
    organization: str
    role: str
    reason: str
    phone: Optional[str] = None


# ─── Contact Form Endpoints ────────────────────────────

@router.post("/contact")
def submit_contact(data: ContactSubmission, db: Session = Depends(get_db)):
    """Submit a contact form inquiry"""
    entry = ContactRequest(
        name=data.name,
        email=data.email,
        subject=data.subject,
        message=data.message,
        phone=data.phone,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {
        "success": True,
        "message": "Your message has been received. We will get back to you shortly.",
        "id": entry.id,
    }


@router.get("/contact")
def list_contacts(
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List contact submissions (admin only)"""
    q = db.query(ContactRequest)
    if status:
        q = q.filter(ContactRequest.status == status)
    total = q.count()
    entries = q.order_by(desc(ContactRequest.created_at)).offset(skip).limit(limit).all()
    return {"total": total, "items": [e.to_dict() for e in entries]}


@router.patch("/contact/{contact_id}")
def update_contact_status(contact_id: str, status: str, db: Session = Depends(get_db)):
    """Update contact request status (admin only)"""
    entry = db.query(ContactRequest).filter(ContactRequest.id == contact_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Contact request not found")
    entry.status = status
    db.commit()
    db.refresh(entry)
    return entry.to_dict()


# ─── Access Request Endpoints ──────────────────────────

@router.post("/request")
def submit_access_request(data: AccessRequestSubmission, db: Session = Depends(get_db)):
    """Submit an access request for the platform"""
    entry = AccessRequest(
        name=data.name,
        email=data.email,
        organization=data.organization,
        role=data.role,
        reason=data.reason,
        phone=data.phone,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {
        "success": True,
        "message": "Your access request has been submitted and is pending review.",
        "id": entry.id,
    }


@router.get("/request")
def list_access_requests(
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List access requests (admin only)"""
    q = db.query(AccessRequest)
    if status:
        q = q.filter(AccessRequest.status == status)
    total = q.count()
    entries = q.order_by(desc(AccessRequest.created_at)).offset(skip).limit(limit).all()
    return {"total": total, "items": [e.to_dict() for e in entries]}


@router.patch("/request/{request_id}")
def update_access_request(request_id: str, status: str, db: Session = Depends(get_db)):
    """Update access request status (admin only)"""
    entry = db.query(AccessRequest).filter(AccessRequest.id == request_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Access request not found")
    entry.status = status
    db.commit()
    db.refresh(entry)
    return entry.to_dict()
