"""
Public Pages Router
===================
Contact form and access-request submissions are public (rate limited, with a
honeypot field against bots). Listing and updating submissions is admin-only,
because they contain personal data.
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from database import get_db
from models import AccessRequest, ContactRequest
from schemas import CI, Email, LongText, MediumText, Phone, ShortText, SubmissionStatusIn
from security import RateLimiter, client_ip, require_admin

router = APIRouter(prefix="/api/public", tags=["public"])

# 5 submissions per 10 minutes per IP
_form_limiter = RateLimiter(max_events=5, window_seconds=600)


class ContactSubmission(BaseModel):
    name: ShortText
    email: Email
    subject: MediumText
    message: LongText
    phone: Phone = None
    website: Optional[str] = Field(default=None, max_length=200)  # honeypot – must stay empty


class AccessRequestSubmission(BaseModel):
    name: ShortText
    email: Email
    organization: MediumText
    role: ShortText
    reason: LongText
    phone: Phone = None
    website: Optional[str] = Field(default=None, max_length=200)  # honeypot – must stay empty


def _guard(request: Request, honeypot: Optional[str]) -> bool:
    """Rate-limit by IP; returns True when the submission looks like a bot."""
    _form_limiter.hit(client_ip(request))
    return bool(honeypot and honeypot.strip())


# ─── Contact Form ───────────────────────────────────────

@router.post("/contact")
def submit_contact(data: ContactSubmission, request: Request, db: Session = Depends(get_db)):
    response = {"success": True, "message": "Your message has been received. We will get back to you shortly."}
    if _guard(request, data.website):
        return response  # silently drop bot submissions
    entry = ContactRequest(name=data.name, email=data.email, subject=data.subject,
                           message=data.message, phone=data.phone)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {**response, "id": entry.id}


@router.get("/contact", dependencies=[Depends(require_admin)])
def list_contacts(
    status: Optional[CI(SubmissionStatusIn)] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(ContactRequest)
    if status:
        q = q.filter(ContactRequest.status == status.value)
    total = q.count()
    entries = q.order_by(desc(ContactRequest.created_at)).offset(skip).limit(limit).all()
    return {"total": total, "items": [e.to_dict() for e in entries]}


@router.patch("/contact/{contact_id}", dependencies=[Depends(require_admin)])
def update_contact_status(contact_id: str, status: CI(SubmissionStatusIn), db: Session = Depends(get_db)):
    entry = db.query(ContactRequest).filter(ContactRequest.id == contact_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Contact request not found")
    entry.status = status.value
    db.commit()
    db.refresh(entry)
    return entry.to_dict()


# ─── Access Requests ────────────────────────────────────

@router.post("/request")
def submit_access_request(data: AccessRequestSubmission, request: Request, db: Session = Depends(get_db)):
    response = {"success": True, "message": "Your access request has been submitted and is pending review."}
    if _guard(request, data.website):
        return response
    entry = AccessRequest(name=data.name, email=data.email, organization=data.organization,
                          role=data.role, reason=data.reason, phone=data.phone)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {**response, "id": entry.id}


@router.get("/request", dependencies=[Depends(require_admin)])
def list_access_requests(
    status: Optional[CI(SubmissionStatusIn)] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(AccessRequest)
    if status:
        q = q.filter(AccessRequest.status == status.value)
    total = q.count()
    entries = q.order_by(desc(AccessRequest.created_at)).offset(skip).limit(limit).all()
    return {"total": total, "items": [e.to_dict() for e in entries]}


@router.patch("/request/{request_id}", dependencies=[Depends(require_admin)])
def update_access_request(request_id: str, status: CI(SubmissionStatusIn), db: Session = Depends(get_db)):
    entry = db.query(AccessRequest).filter(AccessRequest.id == request_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Access request not found")
    entry.status = status.value
    db.commit()
    db.refresh(entry)
    return entry.to_dict()
