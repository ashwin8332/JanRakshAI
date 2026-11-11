"""Assistant Router – multilingual help chat for citizens and staff"""

from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, StringConstraints
from sqlalchemy.orm import Session

from database import get_db
from security import RateLimiter, client_ip, decode_token
from services.assistant import llm_enabled, respond
from services.assistant_i18n import LANGUAGES

router = APIRouter(prefix="/api/assistant", tags=["assistant"])

# Generous but bounded: 40 messages per minute per IP
_chat_limiter = RateLimiter(max_events=40, window_seconds=60)


class ChatRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""
    lang: Annotated[str, StringConstraints(max_length=8)] = "auto"
    intent: Optional[Annotated[str, StringConstraints(max_length=32)]] = None


def optional_user(request: Request, db: Session = Depends(get_db)):
    """Signed-in officer if a valid token is sent, otherwise None (public mode)."""
    from models import PoliceOfficer
    from security import _password_fingerprint

    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return None
    payload = decode_token(header[7:].strip())
    if not payload:
        return None
    user = db.query(PoliceOfficer).filter(PoliceOfficer.id == payload.get("sub")).first()
    if not user or user.status != "ACTIVE" or _password_fingerprint(user.password_hash) != payload.get("pwf"):
        return None
    return user


@router.get("/languages")
def languages():
    return {
        "languages": [{"code": code, **info} for code, info in LANGUAGES.items()],
        "llm": llm_enabled(),
    }


@router.post("/chat")
def chat(data: ChatRequest, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    _chat_limiter.hit(client_ip(request))
    if not data.message and not data.intent:
        data.intent = "help"
    return respond(db, data.message, data.lang, user=user, intent=data.intent)
