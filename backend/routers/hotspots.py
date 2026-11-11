"""Hotspots Router – zone hotspots and historical crime records"""

import csv
import os
from functools import lru_cache
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from models import Zone
from security import get_current_user
from services.crime_engine import get_engine
from utils import centroid, safe_points

router = APIRouter(prefix="/api/hotspots", tags=["hotspots"], dependencies=[Depends(get_current_user)])

DATASET_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dataset")
CRIME_CSV = os.path.join(DATASET_DIR, "crime_dataset.csv")


def _centroid(coords):
    return centroid(coords, (19.08, 72.88))


@lru_cache(maxsize=1)
def _load_crimes() -> List[Dict]:
    """Parse the historical crime dataset once per instance."""
    if not os.path.exists(CRIME_CSV):
        return []
    crimes = []
    with open(CRIME_CSV, "r", encoding="utf-8") as f:
        for i, row in enumerate(csv.DictReader(f)):
            try:
                crimes.append({
                    "id": i + 1,
                    "timestamp": row.get("timestamp", ""),
                    "hour": int(row.get("hour") or 0),
                    "dayOfWeek": int(row.get("day_of_week") or 0),
                    "isWeekend": row.get("is_weekend") == "1",
                    "month": int(row.get("month") or 1),
                    "zoneId": row.get("zone_id", "Unknown"),
                    "zoneType": row.get("zone_type", "Unknown"),
                    "latitude": float(row.get("latitude") or 0),
                    "longitude": float(row.get("longitude") or 0),
                    "category": row.get("category", "Unknown"),
                    "subtype": row.get("subtype", "Unknown"),
                    "severity": int(row.get("severity") or 1),
                    "season": row.get("season", "Unknown"),
                    "weather": row.get("weather", "Unknown"),
                    "isHoliday": row.get("is_holiday") == "1",
                    "holidayName": row.get("holiday_name", ""),
                })
            except (TypeError, ValueError):
                continue
    return crimes


@router.get("/data")
def get_hotspot_data(db: Session = Depends(get_db)):
    """Zone-based hotspot data for heatmap"""
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    hotspots = []
    for z in zones:
        coords = safe_points(z.coords)
        lat, lng = _centroid(coords)
        hotspots.append({
            "zoneId": z.zone_id,
            "name": z.name,
            "lat": lat,
            "lng": lng,
            "riskBase": z.risk_base,
            "riskScore": z.risk_score if z.risk_score is not None else z.risk_base,
            "type": z.type,
            "crimeRates": z.crime_rates or {},
            "coords": coords,
        })
    return hotspots


@router.get("/all-coordinates")
def get_all_coordinates(db: Session = Depends(get_db)):
    result = []
    for z in db.query(Zone).all():
        for c in safe_points(z.coords):
            result.append({"lat": c[0], "lng": c[1], "zone": z.name, "risk": z.risk_base})
    return result


@router.get("/crimes")
def get_crimes(
    limit: int = Query(3000, ge=1, le=10000, description="Max records (evenly sampled across the dataset)"),
    zone_id: Optional[str] = Query(None, max_length=64, description="Filter by dataset zone id"),
    category: Optional[str] = Query(None, max_length=40),
):
    """Historical crime records for map plotting.

    The full dataset has ~49k rows; returning all of it would exceed serverless
    response limits, so records are evenly sampled down to ``limit``.
    """
    crimes = _load_crimes()
    if zone_id:
        crimes = [c for c in crimes if c["zoneId"] == zone_id]
    if category:
        crimes = [c for c in crimes if c["category"] == category]
    if len(crimes) <= limit:
        return crimes
    step = len(crimes) / limit
    return [crimes[int(i * step)] for i in range(limit)]


@router.get("/crimes/summary")
def get_crimes_summary():
    """Summary statistics by category, zone, hour, severity and weather."""
    summary = get_engine().artifacts.get("summary")
    if summary:
        return summary
    # Fallback: compute from the CSV if artifacts are missing
    crimes = _load_crimes()
    out = {"totalCrimes": len(crimes), "byCategory": {}, "byZone": {}, "byHour": {}, "bySeverity": {}, "byWeather": {}}
    sev_sum: Dict[str, int] = {}
    for c in crimes:
        out["byCategory"][c["category"]] = out["byCategory"].get(c["category"], 0) + 1
        z = out["byZone"].setdefault(c["zoneId"], {"count": 0, "avgSeverity": 0})
        z["count"] += 1
        sev_sum[c["zoneId"]] = sev_sum.get(c["zoneId"], 0) + c["severity"]
        out["byHour"][str(c["hour"])] = out["byHour"].get(str(c["hour"]), 0) + 1
        out["bySeverity"][str(c["severity"])] = out["bySeverity"].get(str(c["severity"]), 0) + 1
        out["byWeather"][c["weather"]] = out["byWeather"].get(c["weather"], 0) + 1
    for zid, z in out["byZone"].items():
        z["avgSeverity"] = round(sev_sum[zid] / z["count"], 2)
    return out


@router.get("/stats")
def get_hotspot_stats(db: Session = Depends(get_db)):
    total_zones = db.query(func.count(Zone.id)).scalar() or 0
    high_risk = db.query(func.count(Zone.id)).filter(Zone.risk_base >= 0.6).scalar() or 0
    medium_risk = db.query(func.count(Zone.id)).filter(Zone.risk_base >= 0.3, Zone.risk_base < 0.6).scalar() or 0
    low_risk = db.query(func.count(Zone.id)).filter(Zone.risk_base < 0.3).scalar() or 0
    return {"totalZones": total_zones, "highRisk": high_risk, "mediumRisk": medium_risk, "lowRisk": low_risk}
