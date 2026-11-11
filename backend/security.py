"""
Authentication & authorization
==============================

* Passwords are hashed with scrypt (Python standard library, no extra deps).
* Sessions use stateless HMAC-SHA256 signed bearer tokens. A token embeds a
  fingerprint of the password hash, so changing a password revokes all
  existing tokens, and every request re-checks that the officer is ACTIVE.
* ``get_current_user`` / ``require_admin`` are FastAPI dependencies.
* ``RateLimiter`` is a best-effort, per-instance limiter used for login and
  public form submissions.
"""

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from database import IS_SERVERLESS, get_db

logger = logging.getLogger("janrakshai.auth")

TOKEN_TTL_SECONDS = int(float(os.getenv("AUTH_TOKEN_TTL_HOURS", "12")) * 3600)


def _resolve_secret() -> bytes:
    secret = os.getenv("AUTH_SECRET", "").strip()
    if secret:
        if len(secret) < 32:
            logger.warning("AUTH_SECRET is shorter than 32 characters; use a long random value")
        return secret.encode()
    db_url = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
    if db_url:
        # Stable across serverless instances and only derivable by someone who
        # already holds the database credentials.
        logger.warning("AUTH_SECRET not set; deriving signing key from DATABASE_URL. Set AUTH_SECRET in production.")
        return hashlib.sha256(b"janrakshai-auth|" + db_url.encode()).digest()
    if IS_SERVERLESS:
        logger.warning("AUTH_SECRET not set on a serverless deployment; using an insecure demo key.")
    return b"janrakshai-insecure-development-key"


SECRET = _resolve_secret()


# ─── Passwords ──────────────────────────────────────────

_SCRYPT = {"n": 2 ** 14, "r": 8, "p": 1, "dklen": 32}


def seeded_salt(email: str) -> bytes:
    """Deterministic salt for accounts created by seeding (demo / bootstrap admin).

    Without a shared database every serverless instance seeds its own copy; the
    same salt makes the stored hash – and therefore session tokens – identical
    on every instance. Derived from the signing secret, so it is not guessable.
    """
    return hmac.new(SECRET, b"seed-salt|" + email.lower().encode(), hashlib.sha256).digest()[:16]


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(digest).decode()


def verify_password(password: str, stored: Optional[str]) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        # Burn comparable time so unknown users are not distinguishable by timing
        hashlib.scrypt(password.encode(), salt=b"0" * 16, **_SCRYPT)
        return False
    try:
        _, salt_b64, digest_b64 = stored.split("$")
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
    except ValueError:
        return False
    actual = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return hmac.compare_digest(actual, expected)


def _password_fingerprint(password_hash: Optional[str]) -> str:
    return hashlib.sha256((password_hash or "").encode()).hexdigest()[:12]


# ─── Tokens ─────────────────────────────────────────────

def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def create_token(officer) -> str:
    payload = {
        "sub": officer.id,
        "role": officer.role,
        "pwf": _password_fingerprint(officer.password_hash),
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    body = _b64(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64(hmac.new(SECRET, body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def decode_token(token: str) -> Optional[dict]:
    try:
        body, sig = token.split(".")
        expected = _b64(hmac.new(SECRET, body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        payload = json.loads(_unb64(body))
        if int(payload.get("exp", 0)) < time.time():
            return None
        return payload
    except Exception:
        return None


# ─── Dependencies ───────────────────────────────────────

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(request: Request, db: Session = Depends(get_db)):
    from models import OfficerStatus, PoliceOfficer

    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        raise _UNAUTHORIZED
    payload = decode_token(header[7:].strip())
    if not payload:
        raise HTTPException(status_code=401, detail="Session expired, please sign in again",
                            headers={"WWW-Authenticate": "Bearer"})
    user = db.query(PoliceOfficer).filter(PoliceOfficer.id == payload.get("sub")).first()
    if (
        user is None
        or user.status != OfficerStatus.ACTIVE.value
        or _password_fingerprint(user.password_hash) != payload.get("pwf")
    ):
        raise HTTPException(status_code=401, detail="Session is no longer valid, please sign in again",
                            headers={"WWW-Authenticate": "Bearer"})
    return user


def require_admin(user=Depends(get_current_user)):
    if user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


# ─── Rate limiting ──────────────────────────────────────

class RateLimiter:
    """Sliding-window limiter (per process; best effort on serverless)."""

    def __init__(self, max_events: int, window_seconds: int):
        self.max_events = max_events
        self.window = window_seconds
        self._events: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            q = self._events[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.max_events:
                retry = int(self.window - (now - q[0])) + 1
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please try again later.",
                    headers={"Retry-After": str(retry)},
                )
            q.append(now)
            if len(self._events) > 10_000:  # bound memory
                for k in list(self._events)[:5_000]:
                    del self._events[k]

    def reset(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
