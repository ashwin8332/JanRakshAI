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
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from services.assistant_i18n import (
    CATEGORIES, CATEGORY_KEYS, HELPLINES, KEYWORDS, LANGUAGES, LEVELS, SCRIPTS, SHARED_SCRIPT, T,
)

logger = logging.getLogger("janrakshai.assistant")

STAFF_INTENTS = {"risk", "zone", "complaints", "firs", "alerts", "patrol", "crowd", "briefing", "coverage"}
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
    if _has(text, "coverage"):
        return "coverage", None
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
    if _has(text, "briefing"):
        return "briefing", None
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


def _crowd(z, now, db=None) -> dict:
    from routers.crowd import current_crowd
    from services.crowd_engine import crowd_engine
    if db is not None:
        return current_crowd(db, [z])[0]
    return crowd_engine.predict({"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "coords": z.coords}, now)


def _level_index(level: str) -> int:
    return LEVEL_INDEX.get((level or "").lower(), 0)


def _risk_line(lang: str, z, p, hour: Optional[int] = None) -> str:
    parts = [f"• {z.name} – {level_label(lang, p['risk_level'])} ({round(p['combined_risk'] * 100)}%)"]
    if hour is not None:
        parts.append(f"{hour:02d}:00")
    parts.append(category_label(lang, p["predicted_category"]))
    n = (p.get("history") or {}).get("incidentsAtHour")
    if n:
        parts.append(tr(lang, "past_incidents", n=n))
    return " · ".join(parts)


def _upcoming_risk(db: Session, hours: int = 4, limit: int = 12):
    """(zone, best prediction, hour) for the riskiest zones over the next few hours."""
    from models import Zone
    from services.crime_engine import get_engine

    engine = get_engine()
    now = _now()
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).limit(limit).all()
    out = []
    for z in zones:
        best, best_hour = None, now.hour
        for k in range(hours):
            when = now + timedelta(hours=k)
            is_hol, _ = engine.is_holiday(when.date())
            p = engine.predict_for_zone(_zone_dict(z), when.hour, when.weekday(), when.month, 1 if is_hol else 0,
                                        engine.get_weather_for_date(when.date()), when.date())
            if best is None or p["combined_risk"] > best["combined_risk"]:
                best, best_hour = p, when.hour
        out.append((z, best, best_hour))
    out.sort(key=lambda t: t[1]["combined_risk"], reverse=True)
    return out


def _covered_zone_ids(db: Session) -> set:
    """Zones with an active patrol (primary zone or any zone an AI plan covers)."""
    from models import Patrol

    covered = set()
    for p in db.query(Patrol).filter(Patrol.status == "ACTIVE").all():
        if p.zone_id:
            covered.add(p.zone_id)
        for a in (p.route_data or {}).get("assigned_zones", []) or []:
            if isinstance(a, dict) and a.get("zone_id"):
                covered.add(a["zone_id"])
    return covered


def answer_risk(db: Session, lang: str) -> str:
    from models import Zone
    now = _now()
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).limit(12).all()
    scored = sorted(((z, _predict(z, now)) for z in zones), key=lambda t: t[1]["combined_risk"], reverse=True)[:5]
    lines = [tr(lang, "risk_title")] + [_risk_line(lang, z, p) for z, p in scored]
    if lang == "en" and scored and scored[0][1].get("drivers"):
        lines.append(f"Why {scored[0][0].name} is top: {scored[0][1]['drivers'][0]['detail']}")
    return "\n".join(lines)


def answer_zone(db: Session, z, lang: str) -> str:
    from models import FIR, Complaint, Patrol
    from services.crime_engine import get_engine

    now = _now()
    p = _predict(z, now)
    c = _crowd(z, now, db)
    text = tr(lang, "zone_info", name=z.name, level=level_label(lang, p["risk_level"]),
              pct=round(p["combined_risk"] * 100), crime=category_label(lang, p["predicted_category"]),
              crowd=level_label(lang, c["riskLevel"]))
    people = format(c["estimatedCount"], ",")
    text += f" ({tr(lang, 'crowd_people', people=people)})"
    week = datetime.utcnow() - timedelta(days=7)
    firs = db.query(func.count(FIR.id)).filter(FIR.zone_id == z.id, FIR.created_at >= week).scalar() or 0
    comps = db.query(func.count(Complaint.id)).filter(Complaint.zone_id == z.id, Complaint.created_at >= week).scalar() or 0
    patrols = db.query(func.count(Patrol.id)).filter(Patrol.zone_id == z.id, Patrol.status == "ACTIVE").scalar() or 0
    engine = get_engine()
    is_hol, _ = engine.is_holiday(now.date())
    weather = engine.get_weather_for_date(now.date())
    day = [(h, engine.predict_for_zone(_zone_dict(z), h, now.weekday(), now.month, 1 if is_hol else 0, weather, now.date()))
           for h in range(24)]
    peak_h, peak = max(day, key=lambda t: t[1]["combined_risk"])
    text += "\n" + tr(lang, "zone_more", firs=firs, complaints=comps, patrols=patrols, peak=f"{peak_h:02d}:00",
                       pct=round(peak["combined_risk"] * 100))
    if lang == "en" and p.get("drivers"):
        text += "\nWhy: " + " ".join(d["detail"] for d in p["drivers"][:2])
    return text


def answer_crowd(db: Session, lang: str) -> str:
    from routers.crowd import current_crowd
    ranked = sorted(current_crowd(db), key=lambda c: c["density"], reverse=True)[:5]
    lines = [tr(lang, "crowd_title")]
    for c in ranked:
        lines.append(f"• {c['zoneName']} – {level_label(lang, c['riskLevel'])} ({round(c['density'] * 100)}%) · "
                     f"{tr(lang, 'crowd_people', people=format(c['estimatedCount'], ','))}")
    return "\n".join(lines)


def answer_complaints(db: Session, lang: str) -> str:
    from models import Complaint

    def count(status=None):
        q = db.query(func.count(Complaint.id))
        return (q.filter(Complaint.status == status) if status else q).scalar() or 0

    text = tr(lang, "complaints", total=count(), open=count("OPEN"), inv=count("INVESTIGATING"), res=count("RESOLVED"))
    oldest = (db.query(Complaint).filter(Complaint.status.in_(["OPEN", "INVESTIGATING"]))
              .order_by(Complaint.created_at.asc()).limit(3).all())
    if oldest:
        now = datetime.utcnow()
        text += "\n" + tr(lang, "oldest_complaints")
        for c in oldest:
            age = max(0, (now - c.created_at).days) if c.created_at else 0
            text += f"\n• {c.complaint_number} · {c.type} · {c.location} · {c.priority} · {tr(lang, 'days_old', n=age)}"
    return text


def answer_firs(db: Session, lang: str) -> str:
    from models import FIR
    now = datetime.utcnow()
    total = db.query(func.count(FIR.id)).scalar() or 0
    d1 = db.query(func.count(FIR.id)).filter(FIR.created_at >= now - timedelta(hours=24)).scalar() or 0
    d7 = db.query(func.count(FIR.id)).filter(FIR.created_at >= now - timedelta(days=7)).scalar() or 0
    inv = db.query(func.count(FIR.id)).filter(FIR.status == "UNDER_INVESTIGATION").scalar() or 0
    text = tr(lang, "firs", total=total, d1=d1, d7=d7, inv=inv)
    latest = db.query(FIR).order_by(FIR.created_at.desc()).limit(3).all()
    if latest:
        text += "\n" + tr(lang, "latest_firs")
        for f in latest:
            text += f"\n• {f.fir_number} · {f.incident_type} · {f.location}"
    return text


def answer_alerts(db: Session, lang: str) -> str:
    from models import Alert
    q = db.query(Alert).filter(Alert.acknowledged.is_(False))
    n = q.count()
    if not n:
        return tr(lang, "alerts_none")
    rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    rows = sorted(q.order_by(Alert.created_at.desc()).limit(20).all(), key=lambda a: rank.get(a.priority or "", 4))[:3]
    text = tr(lang, "alerts_some", n=n, msg=rows[0].message)
    for a in rows[1:]:
        text += f"\n• {a.priority} · {a.message}"
    return text


def answer_patrol(db: Session, lang: str, user) -> str:
    from models import Patrol, PoliceOfficer
    mine = (db.query(Patrol)
            .filter(Patrol.status.in_(["ACTIVE", "PAUSED"]),
                    or_(Patrol.lead_officer_id == user.id, Patrol.officers.any(PoliceOfficer.id == user.id)))
            .order_by(Patrol.created_at.desc()).first())
    if mine:
        text = tr(lang, "my_patrol", num=mine.patrol_number, zone=mine.zone.name if mine.zone else "—",
                  done=mine.completed_checkpoints or 0, total=mine.total_checkpoints or 0)
        cps = mine.checkpoints or []
        idx = mine.completed_checkpoints or 0
        if idx < len(cps) and isinstance(cps[idx], dict) and cps[idx].get("name"):
            text += " " + tr(lang, "next_cp", name=cps[idx]["name"])
        return text
    active = db.query(func.count(Patrol.id)).filter(Patrol.status == "ACTIVE").scalar() or 0
    if user.role == "ADMIN":
        return tr(lang, "patrols", n=active)
    return tr(lang, "no_patrol")


def answer_coverage(db: Session, lang: str) -> str:
    covered = _covered_zone_ids(db)
    high = [(z, p, h) for z, p, h in _upcoming_risk(db) if _level_index(p["risk_level"]) >= 2]
    gaps = [z.name for z, _, _ in high if z.id not in covered]
    return tr(lang, "brief_gap", zones=", ".join(gaps)) if gaps else tr(lang, "brief_nogap")


def answer_briefing(db: Session, lang: str) -> str:
    from models import FIR, Alert, Complaint
    from routers.crowd import current_crowd

    now = _now()
    upcoming = _upcoming_risk(db)
    lines = [tr(lang, "briefing_title", time=now.strftime("%d %b %H:%M")), tr(lang, "brief_risk")]
    lines += [_risk_line(lang, z, p, h) for z, p, h in upcoming[:3]]
    covered = _covered_zone_ids(db)
    gaps = [z.name for z, p, _ in upcoming if _level_index(p["risk_level"]) >= 2 and z.id not in covered]
    lines.append(tr(lang, "brief_gap", zones=", ".join(gaps)) if gaps else tr(lang, "brief_nogap"))
    alerts = db.query(func.count(Alert.id)).filter(Alert.acknowledged.is_(False)).scalar() or 0
    open_q = db.query(Complaint).filter(Complaint.status.in_(["OPEN", "INVESTIGATING"]))
    comps = open_q.count()
    high = open_q.filter(Complaint.priority.in_(["HIGH", "URGENT", "CRITICAL"])).count()
    inv = db.query(func.count(FIR.id)).filter(FIR.status == "UNDER_INVESTIGATION").scalar() or 0
    lines.append(tr(lang, "brief_open", alerts=alerts, complaints=comps, high=high, inv=inv))
    crowd = max(current_crowd(db), key=lambda c: c["density"], default=None)
    if crowd:
        lines.append(tr(lang, "brief_crowd", zone=crowd["zoneName"], pct=round(crowd["density"] * 100),
                        people=format(crowd["estimatedCount"], ",")))
    return "\n".join(lines)


ACTION_TARGETS = {
    # intent: [(label key in T[lang]["s"], admin href, officer href), ...]
    "risk": [("risk", "/admin/hotspots", "/patrol")],
    "zone": [("risk", "/admin/hotspots", "/patrol"), ("crowd", "/admin/crowd", None)],
    "briefing": [("risk", "/admin/hotspots", "/patrol"), ("coverage", "/admin/patrols", None)],
    "coverage": [("coverage", "/admin/patrols", None)],
    "crowd": [("crowd", "/admin/crowd", None)],
    "complaints": [("complaints", "/admin/complaints", None)],
    "firs": [("firs", "/admin/fir", "/patrol/fir")],
    "alerts": [("alerts", "/admin/complaints", "/patrol/alerts")],
    "patrol": [("patrol", "/admin/patrols", "/patrol/routes")],
    "fir_howto": [("fir_howto", "/admin/fir", "/patrol/fir")],
}


def actions_for(intent: str, lang: str, user) -> List[Dict[str, str]]:
    if user is None or intent not in ACTION_TARGETS:
        return []
    labels = T.get(lang, T["en"])["s"]
    out = []
    for key, admin_href, officer_href in ACTION_TARGETS[intent]:
        href = admin_href if user.role == "ADMIN" else officer_href
        if not href:
            continue
        label = tr(lang, "latest_firs").rstrip(":：") if key == "firs" else (labels.get(key) or T["en"]["s"].get(key, key))
        out.append({"label": label, "href": href})
    return out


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
    keys = ((["briefing", "risk", "alerts", "patrol", "crowd", "emergency"] if role == "OFFICER"
             else ["briefing", "coverage", "risk", "alerts", "complaints", "crowd"])
            if staff else ["emergency", "report", "safety", "access"])
    labels = T.get(lang, T["en"])["s"]
    return [{"intent": k, "label": labels[k]} for k in keys]


INTENT_ALIASES = {"fir_howto": "fir_howto", "report": "report", "access": "access", "patrol": "patrol",
                  "complaints": "complaints", "crowd": "crowd", "alerts": "alerts", "risk": "risk",
                  "emergency": "emergency", "safety": "safety", "help": "help", "briefing": "briefing",
                  "coverage": "coverage"}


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
        reply = answer_zone(db, zone, reply_lang)
    elif detected == "briefing":
        reply = answer_briefing(db, reply_lang)
    elif detected == "coverage":
        reply = answer_coverage(db, reply_lang)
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
        "actions": actions_for(detected, reply_lang, user) if detected in STAFF_INTENTS or detected == "fir_howto" else [],
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds") if detected in STAFF_INTENTS else None,
        "suggestions": suggestions(reply_lang, staff, getattr(user, "role", None)),
    }
