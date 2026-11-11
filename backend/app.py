"""
JanRakshAI API
==============
FastAPI application. Runs locally with ``uvicorn app:app --reload`` and on
Vercel as a Python serverless function (see ``api/index.py`` / ``vercel.json``).
"""

import logging
import os

from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("janrakshai")

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.middleware.gzip import GZipMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402

from database import IS_SQLITE, check_db, init_db  # noqa: E402

# Create tables + seed reference data. Done at import time so it also runs on
# serverless platforms that do not send ASGI lifespan events.
init_db()

API_VERSION = "1.2.0"
_docs_enabled = os.getenv("ENABLE_API_DOCS", "true").lower() in ("1", "true", "yes")

app = FastAPI(
    title="JanRakshAI API",
    version=API_VERSION,
    description="AI-powered crime prediction & patrol management API. "
                "Sign in via `POST /api/auth/login` and send `Authorization: Bearer <token>`.",
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
)

app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if request.url.path.startswith("/api/") and request.url.path not in ("/api/health",):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


# ─── CORS ───────────────────────────────────────────────
# CORS_ORIGINS: comma-separated list of allowed origins (use "*" to allow all).
# CORS_ORIGIN_REGEX: optional regex, e.g. ^https://.*\.vercel\.app$ for previews.
def _cors_origins():
    raw = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000")
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


_origins = _cors_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_origin_regex=os.getenv("CORS_ORIGIN_REGEX") or None,
    # Auth is not cookie based, so credentials are not needed (and "*" requires this)
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """422 with a readable top-level message plus field details."""
    errors = exc.errors()
    first = errors[0] if errors else {}
    field = ".".join(str(p) for p in first.get("loc", []) if p not in ("body", "query", "path"))
    msg = first.get("msg", "Invalid request").removeprefix("Value error, ")
    detail = f"{field}: {msg}" if field else msg
    return JSONResponse(status_code=422, content={
        "detail": detail,
        "errors": [{"loc": e.get("loc"), "msg": e.get("msg")} for e in errors],
    })


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


# ─── Routers ────────────────────────────────────────────
from routers import (  # noqa: E402
    alerts, assistant, auth, complaints, crowd, firs, hotspots, officers, patrols, predictions, public, zones,
)

for r in (auth, assistant, officers, zones, patrols, complaints, firs, alerts, hotspots, predictions, crowd, public):
    app.include_router(r.router)


@app.get("/health")
@app.get("/api/health")
def health_check():
    db_ok = check_db()
    body = {
        "status": "healthy" if db_ok else "degraded",
        "service": "janrakshai-api",
        "version": API_VERSION,
        "database": "sqlite" if IS_SQLITE else "postgresql",
        "databaseReachable": db_ok,
        "persistentStorage": not IS_SQLITE or not os.getenv("VERCEL"),
    }
    return JSONResponse(status_code=200 if db_ok else 503, content=body)


@app.get("/")
@app.get("/api")
def root():
    return {"message": "JanRakshAI API", "version": API_VERSION, "docs": "/docs" if _docs_enabled else None}
