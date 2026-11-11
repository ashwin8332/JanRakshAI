"""
JanRakshAI Assistant
====================

A multilingual assistant that runs entirely inside this API: no third-party
service, no API key, no usage limits.

* Understands questions typed in English, Hinglish or 12 Indian languages
  (keyword intents + script detection) and replies in the user's language.
* Signed-in staff get answers built from live data (zone risk via the AI
  model, complaints, FIRs, alerts, patrols, crowd levels). Public visitors get
  citizen help only: emergency numbers, how to report a crime, safety tips.
* Optional: if ASSISTANT_LLM_URL points to an OpenAI-compatible endpoint
  (e.g. a self-hosted open-source model via Ollama, vLLM or LocalAI), questions
  the rules cannot answer, and free-text translation, are sent there.
"""

from __future__ import annotations

import json
import logging
import os
import re
import unicodedata
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from services.assistant_i18n import (
    CATEGORIES, CATEGORY_KEYS, HELPLINES, KEYWORDS, LANGUAGES, LEVELS, SCRIPTS, SHARED_SCRIPT, T,
)

logger = logging.getLogger("janrakshai.assistant")

STAFF_INTENTS = {"risk", "zone", "complaints", "firs", "alerts", "patrol", "crowd"}
LEVEL_INDEX = {"low": 0, "medium": 1, "high": 2, "critical": 3}


# ─── Language helpers ───────────────────────────────────

def detect_script_language(text: str) -> Optional[str]:
    counts: Dict[str, int] = {}
    for ch in text:
        cp = ord(ch)
        for lo, hi, lang in SCRIPTS:
            if lo <= cp <= hi:
                counts[lang] = counts.get(lang, 0) + 1
                break
    if not counts:
        return None
    lang = max(counts, key=counts.get)
    # Assamese uses the Bengali script plus distinctive letters ৰ (ra) and ৱ (wa)
    if lang == "bn" and ("\u09f0" in text or "\u09f1" in text):
        return "as"
    return lang


def resolve_language(message: str, requested: Optional[str]) -> str:
    requested = (requested or "auto").lower()
    detected = detect_script_language(message)
    if requested in LANGUAGES and requested != "auto":
        # A different script than the chosen language means the user switched language
        if detected and requested not in SHARED_SCRIPT.get(detected, {detected}):
            return detected
        return requested
    return detected or "en"


def tr(lang: str, key: str, **kwargs) -> str:
    template = T.get(lang, T["en"]).get(key) or T["en"][key]
    return template.format(**kwargs) if kwargs else template


def level_label(lang: str, level: str) -> str:
    idx = LEVEL_INDEX.get((level or "").lower(), 0)
    return LEVELS.get(lang, LEVELS["en"])[idx]


def category_label(lang: str, category: str) -> str:
    if lang == "en" or category not in CATEGORY_KEYS:
        return category
    return CATEGORIES.get(lang, CATEGORY_KEYS)[CATEGORY_KEYS.index(category)]


# ─── Intent detection ───────────────────────────────────

def _norm(text: str) -> str:
    """Lower-case and replace punctuation/symbols with spaces.

    Keeps letters, digits AND combining marks: Indic vowel signs (e.g. the
    matras in आपातकालीन) are category M and must not be stripped.
    """
    out = []
    for ch in text.lower():
        cat = unicodedata.category(ch)
        out.append(ch if cat[0] in "LMN" or ch in "._" or ch == "\u200c" or ch == "\u200d" else " ")
    return re.sub(r"\s+", " ", "".join(out)).strip()


def _has(text: str, intent: str) -> bool:
    for kw in KEYWORDS[intent]:
        if kw.isascii():
            if re.search(r"(?<![^\W_])" + re.escape(kw) + r"(?![^\W_])", text):
                return True
        elif kw in text:
            return True
    return False


def _match_zone(text: str, zones) -> Optional[object]:
    best, best_len = None, 0
    for z in zones:
        for candidate in {(z.name or "").lower(), (z.zone_id or "").lower().replace("_", " ")}:
            candidate = _norm(candidate)
            if len(candidate) >= 4 and re.search(r"(?<![\w])" + re.escape(candidate) + r"(?![\w])", text):
                if len(candidate) > best_len:
                    best, best_len = z, len(candidate)
    return best


def detect_intent(message: str, zones) -> Tuple[str, Optional[object]]:
    text = _norm(message)
    if not text:
        return "help", None
    if _has(text, "translate"):
        return "translate", None
    if _has(text, "emergency"):
        return "emergency", None
    zone = _match_zone(text, zones)
    if zone is not None:
        return "zone", zone
    if _has(text, "fir") and _has(text, "howto"):
        return "fir_howto", None
    if _has(text, "risk"):
        return "risk", None
    if _has(text, "complaints") and not _has(text, "howto"):
        return "complaints", None
    if _has(text, "fir"):
        return "firs", None
    if _has(text, "alerts"):
        return "alerts", None
    if _has(text, "patrol"):
        return "patrol", None
    if _has(text, "crowd"):
        return "crowd", None
    if _has(text, "report") or (_has(text, "complaints") and _has(text, "howto")):
        return "report", None
    if _has(text, "safety"):
        return "safety", None
    if _has(text, "access"):
        return "access", None
    if _has(text, "thanks"):
        return "thanks", None
    if _has(text, "greeting"):
        return "greeting", None
    if _has(text, "help"):
        return "help", None
    return "unknown", None


# ─── Data answers ───────────────────────────────────────

def _zone_dict(z) -> dict:
    return {
        "id": z.id, "zoneId": z.zone_id, "name": z.name, "type": z.type, "popDensity": z.pop_density,
        "crowdBase": z.crowd_base, "lighting": z.lighting, "cctvDensity": z.cctv_density,
        "policeScore": z.police_score, "riskBase": z.risk_base, "coords": z.coords or [],
    }


def _now():
    from utils import local_now
    return local_now()


def _predict(z, now) -> dict:
    from services.crime_engine import get_engine
    engine = get_engine()
    is_hol, _ = engine.is_holiday(now.date())
    weather = engine.get_weather_for_date(now.date())
    return engine.predict_for_zone(_zone_dict(z), now.hour, now.weekday(), now.month,
                                   1 if is_hol else 0, weather, now.date())


def _crowd(z, now) -> dict:
    from routers.crowd import crowd_engine
    return crowd_engine.predict_density(
        {"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "popDensity": z.pop_density},
        now.hour, now.weekday(), now.month,
    )


def answer_risk(db: Session, lang: str) -> str:
    from models import Zone
    now = _now()
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).limit(12).all()
    scored = sorted(((z, _predict(z, now)) for z in zones), key=lambda t: t[1]["combined_risk"], reverse=True)[:5]
    lines = [tr(lang, "risk_title")]
    for z, p in scored:
        lines.append(f"• {z.name} – {level_label(lang, p['risk_level'])} ({round(p['combined_risk'] * 100)}%) · "
                     f"{category_label(lang, p['predicted_category'])}")
    return "\n".join(lines)


def answer_zone(z, lang: str) -> str:
    now = _now()
    p = _predict(z, now)
    c = _crowd(z, now)
    return tr(lang, "zone_info", name=z.name, level=level_label(lang, p["risk_level"]),
              pct=round(p["combined_risk"] * 100), crime=category_label(lang, p["predicted_category"]),
              crowd=level_label(lang, c["riskLevel"]))


def answer_crowd(db: Session, lang: str) -> str:
    from models import Zone
    now = _now()
    ranked = sorted(((z, _crowd(z, now)) for z in db.query(Zone).all()), key=lambda t: t[1]["density"], reverse=True)[:5]
    lines = [tr(lang, "crowd_title")]
    for z, c in ranked:
        lines.append(f"• {z.name} – {level_label(lang, c['riskLevel'])} ({round(c['density'] * 100)}%)")
    return "\n".join(lines)


def answer_complaints(db: Session, lang: str) -> str:
    from models import Complaint

    def count(status=None):
        q = db.query(func.count(Complaint.id))
        return (q.filter(Complaint.status == status) if status else q).scalar() or 0

    return tr(lang, "complaints", total=count(), open=count("OPEN"), inv=count("INVESTIGATING"), res=count("RESOLVED"))


def answer_firs(db: Session, lang: str) -> str:
    from models import FIR
    now = datetime.utcnow()
    total = db.query(func.count(FIR.id)).scalar() or 0
    d1 = db.query(func.count(FIR.id)).filter(FIR.created_at >= now - timedelta(hours=24)).scalar() or 0
    d7 = db.query(func.count(FIR.id)).filter(FIR.created_at >= now - timedelta(days=7)).scalar() or 0
    inv = db.query(func.count(FIR.id)).filter(FIR.status == "UNDER_INVESTIGATION").scalar() or 0
    return tr(lang, "firs", total=total, d1=d1, d7=d7, inv=inv)


def answer_alerts(db: Session, lang: str) -> str:
    from models import Alert
    q = db.query(Alert).filter(Alert.acknowledged.is_(False))
    n = q.count()
    if not n:
        return tr(lang, "alerts_none")
    latest = q.order_by(Alert.created_at.desc()).first()
    return tr(lang, "alerts_some", n=n, msg=latest.message)


def answer_patrol(db: Session, lang: str, user) -> str:
    from models import Patrol, PoliceOfficer
    mine = (db.query(Patrol)
            .filter(Patrol.status.in_(["ACTIVE", "PAUSED"]),
                    or_(Patrol.lead_officer_id == user.id, Patrol.officers.any(PoliceOfficer.id == user.id)))
            .order_by(Patrol.created_at.desc()).first())
    if mine:
        return tr(lang, "my_patrol", num=mine.patrol_number, zone=mine.zone.name if mine.zone else "—",
                  done=mine.completed_checkpoints or 0, total=mine.total_checkpoints or 0)
    active = db.query(func.count(Patrol.id)).filter(Patrol.status == "ACTIVE").scalar() or 0
    if user.role == "ADMIN":
        return tr(lang, "patrols", n=active)
    return tr(lang, "no_patrol")


def answer_emergency(lang: str) -> str:
    labels = T.get(lang, T["en"])["helplines"]
    lines = [tr(lang, "emergency_title")]
    lines += [f"• {num} – {label}" for num, label in zip(HELPLINES, labels)]
    return "\n".join(lines)


# ─── Optional open-source LLM (OpenAI-compatible) ───────

def llm_enabled() -> bool:
    return bool(os.getenv("ASSISTANT_LLM_URL"))


def ask_llm(message: str, lang: str, staff: bool) -> Optional[str]:
    base = os.getenv("ASSISTANT_LLM_URL", "").rstrip("/")
    if not base:
        return None
    model = os.getenv("ASSISTANT_LLM_MODEL", "llama3.1")
    language = LANGUAGES.get(lang, LANGUAGES["en"])["name"]
    system = (
        "You are the JanRakshAI assistant for Indian police and citizens. Be brief, factual and polite. "
        f"Always reply in {language}. Never invent statistics or case details. For emergencies tell the user "
        "to call 112 (all-India emergency). "
        + ("The user is a signed-in police officer." if staff else "The user is a member of the public; do not reveal police operational data.")
    )
    body = json.dumps({
        "model": model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": message}],
        "temperature": 0.3,
        "max_tokens": 500,
        "stream": False,
    }).encode()
    headers = {"Content-Type": "application/json"}
    if os.getenv("ASSISTANT_LLM_API_KEY"):
        headers["Authorization"] = f"Bearer {os.getenv('ASSISTANT_LLM_API_KEY')}"
    req = urllib.request.Request(f"{base}/chat/completions", data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=float(os.getenv("ASSISTANT_LLM_TIMEOUT", "25"))) as resp:
            data = json.loads(resp.read().decode())
        text = (data.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()
        return text or None
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        logger.warning("Assistant LLM unavailable: %s", exc)
        return None


# ─── Main entry point ───────────────────────────────────

def suggestions(lang: str, staff: bool, role: Optional[str]) -> List[Dict[str, str]]:
    keys = (["risk", "alerts", "crowd", "patrol" if role == "OFFICER" else "complaints", "fir_howto", "emergency"]
            if staff else ["emergency", "report", "safety", "access"])
    labels = T.get(lang, T["en"])["s"]
    return [{"intent": k, "label": labels[k]} for k in keys]


INTENT_ALIASES = {"fir_howto": "fir_howto", "report": "report", "access": "access", "patrol": "patrol",
                  "complaints": "complaints", "crowd": "crowd", "alerts": "alerts", "risk": "risk",
                  "emergency": "emergency", "safety": "safety", "help": "help"}


def respond(db: Session, message: str, lang: Optional[str], user=None, intent: Optional[str] = None) -> dict:
    from models import Zone

    staff = user is not None
    reply_lang = resolve_language(message or "", lang)
    zones = db.query(Zone).all() if staff else []
    zone = None
    if intent and intent in INTENT_ALIASES:
        detected = INTENT_ALIASES[intent]
    else:
        detected, zone = detect_intent(message or "", zones)

    source = "rules"
    if detected in STAFF_INTENTS and not staff:
        reply = tr(reply_lang, "login_required")
    elif detected == "emergency":
        reply = answer_emergency(reply_lang)
    elif detected == "zone":
        reply = answer_zone(zone, reply_lang)
    elif detected == "risk":
        reply = answer_risk(db, reply_lang)
    elif detected == "crowd":
        reply = answer_crowd(db, reply_lang)
    elif detected == "complaints":
        reply = answer_complaints(db, reply_lang)
    elif detected == "firs":
        reply = answer_firs(db, reply_lang)
    elif detected == "alerts":
        reply = answer_alerts(db, reply_lang)
    elif detected == "patrol":
        reply = answer_patrol(db, reply_lang, user)
    elif detected == "fir_howto":
        reply = tr(reply_lang, "fir_howto") if staff else tr(reply_lang, "report_howto")
    elif detected == "report":
        reply = tr(reply_lang, "report_howto")
    elif detected == "safety":
        reply = tr(reply_lang, "safety")
    elif detected == "access":
        reply = tr(reply_lang, "request_access")
    elif detected == "thanks":
        reply = tr(reply_lang, "thanks")
    elif detected == "greeting":
        reply = tr(reply_lang, "greeting") + "\n" + tr(reply_lang, "help_staff" if staff else "help_public")
    elif detected == "help":
        reply = tr(reply_lang, "help_staff" if staff else "help_public")
    else:
        llm = ask_llm(message, reply_lang, staff) if llm_enabled() else None
        if llm:
            reply, source = llm, "llm"
        elif detected == "translate":
            reply = tr(reply_lang, "translate_unavailable")
        else:
            reply = tr(reply_lang, "fallback")

    return {
        "reply": reply,
        "lang": reply_lang,
        "intent": detected,
        "source": source,
        "suggestions": suggestions(reply_lang, staff, getattr(user, "role", None)),
    }
