"""
Crime Prediction & Patrol Generation Router
===========================================
Uses the XGBoost-backed ``CrimePredictionEngine`` (see services/crime_engine.py).
"""

from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import or_
from sqlalchemy.orm import Session

from database import get_db
from models import Patrol, PatrolStatus, Zone
from services.crime_engine import get_engine
from security import get_current_user, require_admin
from utils import local_now, parse_date

router = APIRouter(prefix="/api/predictions", tags=["predictions"], dependencies=[Depends(get_current_user)])


# ─── Response Models ────────────────────────────────────

class PatrolRecommendation(BaseModel):
    patrol_id: int
    name: str
    assigned_zones: List[Dict[str, Any]]
    time_slot: str
    start_time: str
    end_time: str
    predicted_crimes: List[str]
    total_risk_score: float
    recommended_officers: int
    checkpoints: List[Dict[str, Any]]
    route_coords: List[List[float]]
    route_km: float = 0.0
    reasons: List[str] = []


class DayPredictionResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    date: str
    is_holiday: bool
    holiday_name: Optional[str]
    weather: str
    total_predictions: int
    high_risk_count: int
    time_slots: List[Dict[str, Any]]
    patrol_recommendations: List[PatrolRecommendation]
    model_info: Dict[str, str]


# ─── Helpers ────────────────────────────────────────────

def _parse_date(value: Optional[str]) -> date:
    return parse_date(value, "date")


def _zone_dict(z: Zone) -> Dict[str, Any]:
    return {
        "id": z.id, "zoneId": z.zone_id, "name": z.name, "type": z.type,
        "popDensity": z.pop_density, "crowdBase": z.crowd_base, "lighting": z.lighting,
        "cctvDensity": z.cctv_density, "policeScore": z.police_score, "riskBase": z.risk_base,
        "coords": z.coords or [[19.23, 72.85]],
    }


def _predict_day(zones: List[Zone], target_date: date):
    """Run the engine for every zone and 2-hour slot of a day."""
    engine = get_engine()
    is_hol, hol_name = engine.is_holiday(target_date)
    weather = engine.get_weather_for_date(target_date)
    zdicts = [_zone_dict(z) for z in zones]

    all_predictions, time_slots, high_risk = [], [], 0
    for slot_start, slot_end, label in engine.TIME_SLOTS:
        hour = int(slot_start.split(":")[0])
        slot_preds = []
        for zd in zdicts:
            pred = engine.predict_for_zone(
                zd, hour, target_date.weekday(), target_date.month,
                1 if is_hol else 0, weather, target_date,
            )
            priority = (
                pred["combined_risk"] * 0.5 + pred["confidence"] * 0.2
                + (1 - zd["lighting"]) * 0.15 + (1 - zd["cctvDensity"]) * 0.15
            )
            item = {
                "slot_start": slot_start, "slot_end": slot_end, "slot_label": label,
                "zone_id": zd["id"], "zone_name": zd["name"], "zone_type": zd["type"],
                "predicted_category": pred["predicted_category"],
                "predicted_subtype": pred.get("predicted_subtype"),
                "confidence": round(pred["confidence"], 3),
                "risk_level": pred["risk_level"],
                "base_risk": round(pred["base_risk"], 3),
                "combined_risk": pred["combined_risk"],
                "patrol_priority": round(priority, 3),
                "top_driver": next((d["detail"] for d in pred.get("drivers", []) if d["effect"] == "up"), ""),
                "drivers": pred.get("drivers", [])[:4],
                "likely_crimes": pred.get("likely_crimes", [])[:3],
                "basis": pred.get("basis", ""),
            }
            slot_preds.append(item)
            all_predictions.append(item)
            if pred["risk_level"] in ("High", "Critical"):
                high_risk += 1
        slot_preds.sort(key=lambda x: x["patrol_priority"], reverse=True)
        time_slots.append({
            "slot_start": slot_start, "slot_end": slot_end, "slot_label": label, "hour": hour,
            "predictions": slot_preds[:5],
            "high_risk_zones": [p for p in slot_preds if p["risk_level"] in ("High", "Critical")],
        })
    return engine, is_hol, hol_name, weather, zdicts, all_predictions, time_slots, high_risk


def _load_zones(db: Session) -> List[Zone]:
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    if not zones:
        raise HTTPException(status_code=404, detail="No zones found. Seed zones first (POST /api/zones/seed).")
    return zones


# ─── Endpoints ──────────────────────────────────────────

@router.get("/day/{date_str}", response_model=DayPredictionResponse)
def get_day_predictions(date_str: str, num_patrols: int = Query(10, ge=1, le=20), db: Session = Depends(get_db)):
    target_date = _parse_date(date_str)
    zones = _load_zones(db)
    engine, is_hol, hol_name, weather, zdicts, preds, slots, high_risk = _predict_day(zones, target_date)
    recs = engine.generate_patrol_recommendations(zdicts, preds, target_date, num_patrols)
    return DayPredictionResponse(
        date=str(target_date), is_holiday=is_hol, holiday_name=hol_name, weather=weather,
        total_predictions=len(preds), high_risk_count=high_risk, time_slots=slots,
        patrol_recommendations=[PatrolRecommendation(**r) for r in recs],
        model_info={
            "model_type": engine.metadata["best_model"],
            "version": engine.metadata["artifacts_version"],
            "last_trained": str(engine.metadata["training_date"]),
        },
    )


@router.post("/generate-patrols", dependencies=[Depends(require_admin)])
def generate_and_save_patrols(
    date_str: str = Query(...),
    num_patrols: int = Query(10, ge=1, le=20),
    auto_assign_officers: bool = Query(False),
    db: Session = Depends(get_db),
):
    from models import OfficerStatus, PoliceOfficer

    target_date = _parse_date(date_str)
    zones = _load_zones(db)
    engine, _, _, _, zdicts, preds, _, _ = _predict_day(zones, target_date)
    recs = engine.generate_patrol_recommendations(zdicts, preds, target_date, num_patrols)

    officers = []
    if auto_assign_officers:
        officers = db.query(PoliceOfficer).filter(PoliceOfficer.status == OfficerStatus.ACTIVE.value).all()

    prefix = f"AI-{target_date.strftime('%Y%m%d')}-"
    existing = db.query(Patrol.patrol_number).filter(Patrol.patrol_number.like(f"{prefix}%")).all()
    used = {p[0] for p in existing}
    seq = 1
    created = []
    officer_idx = 0
    for rec in recs:
        while f"{prefix}{seq:02d}" in used:
            seq += 1
        patrol_number = f"{prefix}{seq:02d}"
        used.add(patrol_number)
        primary_zone_id = rec["assigned_zones"][0]["zone_id"] if rec["assigned_zones"] else None
        patrol = Patrol(
            patrol_number=patrol_number,
            status=PatrolStatus.ACTIVE.value,
            scheduled_start=datetime.fromisoformat(rec["start_time"]),
            scheduled_end=datetime.fromisoformat(rec["end_time"]),
            route_data={
                "ai_generated": True, "prediction_date": str(target_date), "time_slot": rec["time_slot"],
                "assigned_zones": rec["assigned_zones"], "predicted_crimes": rec["predicted_crimes"],
                "risk_score": rec["total_risk_score"], "route_coords": rec["route_coords"],
                "route_km": rec.get("route_km"), "reasons": rec.get("reasons", []),
                "recommended_officers": rec["recommended_officers"],
            },
            checkpoints=rec["checkpoints"],
            total_checkpoints=len(rec["checkpoints"]),
            zone_id=primary_zone_id,
        )
        if officers:
            team = [officers[(officer_idx + k) % len(officers)] for k in range(min(rec["recommended_officers"], len(officers)))]
            officer_idx += len(team)
            patrol.lead_officer_id = team[0].id
            for o in team:
                if o not in patrol.officers:
                    patrol.officers.append(o)
        db.add(patrol)
        db.flush()
        created.append({
            "id": patrol.id, "patrolNumber": patrol_number,
            "time_slot": rec["time_slot"], "risk_score": rec["total_risk_score"],
        })
    db.commit()
    return {
        "success": True,
        "message": f"Generated {len(created)} AI-powered patrols",
        "date": str(target_date),
        "patrols": created,
    }


@router.get("/zone/{zone_id}/timeline")
def get_zone_timeline(zone_id: str, date_str: Optional[str] = None, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(or_(Zone.id == zone_id, Zone.zone_id == zone_id)).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    engine = get_engine()
    target_date = _parse_date(date_str)
    is_hol, hol_name = engine.is_holiday(target_date)
    weather = engine.get_weather_for_date(target_date)
    zd = _zone_dict(zone)
    timeline = []
    for hour in range(24):
        pred = engine.predict_for_zone(
            zd, hour, target_date.weekday(), target_date.month, 1 if is_hol else 0, weather, target_date,
        )
        timeline.append({
            "hour": hour, "time": f"{hour:02d}:00",
            "predicted_category": pred["predicted_category"],
            "predicted_subtype": pred.get("predicted_subtype"),
            "confidence": round(pred["confidence"], 3),
            "risk_level": pred["risk_level"],
            "combined_risk": round(pred["combined_risk"], 3),
            "drivers": pred.get("drivers", []),
            "likely_crimes": pred.get("likely_crimes", []),
            "components": pred.get("components", {}),
            "history": pred.get("history", {}),
            "basis": pred.get("basis", ""),
        })
    return {
        "zone_id": zone.id, "zone_name": zone.name, "date": str(target_date),
        "is_holiday": is_hol, "holiday_name": hol_name, "weather": weather, "timeline": timeline,
    }


@router.get("/stats")
def get_prediction_stats():
    engine = get_engine()
    return {
        "engine_status": "active" if engine.model_loaded else "fallback",
        "model_loaded": engine.model_loaded,
        "model_type": engine.metadata["best_model"],
        "feature_count": len(engine.feature_names),
        "classes": engine.classes,
        "time_slots": len(engine.TIME_SLOTS),
        "zone_stats_loaded": bool(engine.artifacts.get("zone_hour_subtypes")),
    }


@router.get("/outlook")
def get_outlook(hours: int = Query(4, ge=1, le=12), limit: int = Query(6, ge=1, le=30), db: Session = Depends(get_db)):
    """Riskiest zones over the next few hours, why, and whether a patrol covers them."""
    from services.assistant import _covered_zone_ids, _upcoming_risk

    covered = _covered_zone_ids(db)
    rows = []
    for z, p, hour in _upcoming_risk(db, hours=hours, limit=30)[:limit]:
        rows.append({
            "zoneId": z.id, "zoneName": z.name, "zoneType": z.type, "hour": hour, "time": f"{hour:02d}:00",
            "riskLevel": p["risk_level"], "combinedRisk": p["combined_risk"], "confidence": p["confidence"],
            "predictedCategory": p["predicted_category"], "likelyCrimes": p.get("likely_crimes", [])[:3],
            "drivers": p.get("drivers", [])[:4], "basis": p.get("basis", ""), "covered": z.id in covered,
        })
    gaps = [r for r in rows if not r["covered"] and r["riskLevel"] in ("High", "Critical")]
    return {"generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), "hours": hours, "zones": rows,
            "coverageGaps": [g["zoneName"] for g in gaps]}
