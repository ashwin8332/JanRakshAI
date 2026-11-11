"""Authentication Router – login, current user, password change, demo info"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, StringConstraints
from sqlalchemy.orm import Session
from typing import Annotated

from database import get_db
from models import OfficerStatus, PoliceOfficer
from schemas import Password
from security import (
    TOKEN_TTL_SECONDS, RateLimiter, client_ip, create_token, get_current_user, hash_password, verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

# 10 attempts per 5 minutes per IP, and per account
_login_limiter = RateLimiter(max_events=10, window_seconds=300)


class LoginRequest(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=3, max_length=254)]
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class ChangePasswordRequest(BaseModel):
    currentPassword: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    newPassword: Password


def _session(officer: PoliceOfficer) -> dict:
    return {
        "token": create_token(officer),
        "tokenType": "bearer",
        "expiresIn": TOKEN_TTL_SECONDS,
        "user": officer.to_dict(),
    }


@router.post("/login")
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    _login_limiter.hit(f"ip:{ip}")
    _login_limiter.hit(f"user:{data.email}")

    officer = db.query(PoliceOfficer).filter(PoliceOfficer.email == data.email).first()
    if not verify_password(data.password, officer.password_hash if officer else None):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if officer.status != OfficerStatus.ACTIVE.value:
        raise HTTPException(status_code=403, detail="This account is not active. Contact your administrator.")

    _login_limiter.reset(f"user:{data.email}")
    officer.last_login_at = datetime.utcnow()
    db.commit()
    db.refresh(officer)
    return _session(officer)


@router.get("/me")
def me(user: PoliceOfficer = Depends(get_current_user)):
    return user.to_dict()


@router.post("/change-password")
def change_password(data: ChangePasswordRequest, user: PoliceOfficer = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    if not verify_password(data.currentPassword, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if user.email.endswith("@janrakshai.demo"):
        raise HTTPException(status_code=400, detail="Demo account passwords cannot be changed")
    user.password_hash = hash_password(data.newPassword)
    db.commit()
    db.refresh(user)
    # Old tokens are now invalid; hand back a fresh session
    return _session(user)


@router.get("/demo")
def demo_accounts():
    """Public: tells the login page whether one-click demo sign-in is available."""
    from seed import DEMO_ADMIN_EMAIL, DEMO_OFFICER_EMAIL, demo_enabled, demo_password

    if not demo_enabled():
        return {"enabled": False}
    return {
        "enabled": True,
        "password": demo_password(),
        "accounts": {"admin": DEMO_ADMIN_EMAIL, "officer": DEMO_OFFICER_EMAIL},
    }
