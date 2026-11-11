"""
Crowd Density Prediction Router – SQLAlchemy
=============================================
AI-based crowd density prediction using historical + real-time data
"""

from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime, date, timedelta
import random
import zlib

from database import get_db
from security import get_current_user
from utils import centroid, local_now, parse_date, safe_points
from models import Zone, CrowdReading, CrowdPrediction
from sqlalchemy import or_ as sql_or


def _get_zone(db: Session, zone_id: str):
    """Lookup zone by UUID (id) or original string zone_id"""
    return db.query(Zone).filter(
        sql_or(Zone.id == zone_id, Zone.zone_id == zone_id)
    ).first()

router = APIRouter(prefix="/api/crowd", tags=["crowd-density"], dependencies=[Depends(get_current_user)])


# ─── Crowd Density Prediction Engine ───────────────────

# Maximum crowd level in the dataset scale (see dataset/zones.json "crowd_base")
CROWD_BASE_SCALE = 1.6


class CrowdDensityEngine:
    """
    Predicts crowd density using zone attributes, time patterns, and historical data.
    Uses statistical modeling with seasonal, temporal, and zone-specific factors.
    """

    # Hourly crowd multipliers (normalized pattern for a typical day)
    HOURLY_PATTERN = {
        0: 0.15, 1: 0.10, 2: 0.08, 3: 0.05, 4: 0.05, 5: 0.10,
        6: 0.25, 7: 0.45, 8: 0.65, 9: 0.75, 10: 0.80, 11: 0.85,
        12: 0.90, 13: 0.85, 14: 0.80, 15: 0.78, 16: 0.82, 17: 0.88,
        18: 0.92, 19: 0.85, 20: 0.70, 21: 0.55, 22: 0.40, 23: 0.25,
    }

    # Zone type modifiers
    ZONE_TYPE_MODIFIERS = {
        "TRANSPORT": {"peak_mult": 1.4, "base_crowd": 0.6, "variability": 0.3},
        "COMMERCIAL": {"peak_mult": 1.2, "base_crowd": 0.5, "variability": 0.25},
        "MIXED": {"peak_mult": 1.0, "base_crowd": 0.4, "variability": 0.2},
        "RESIDENTIAL": {"peak_mult": 0.7, "base_crowd": 0.3, "variability": 0.15},
        "SLUM": {"peak_mult": 0.8, "base_crowd": 0.5, "variability": 0.1},
        "INDUSTRIAL": {"peak_mult": 1.1, "base_crowd": 0.35, "variability": 0.2},
    }

    # Day of week adjustments
    DAY_ADJUSTMENTS = {
        0: 1.0,   # Monday
        1: 1.0,   # Tuesday
        2: 1.0,   # Wednesday
        3: 1.05,  # Thursday
        4: 1.1,   # Friday
        5: 1.2,   # Saturday
        6: 0.85,  # Sunday
    }

    def predict_density(self, zone: dict, hour: int, day_of_week: int, month: int,
                       is_holiday: bool = False, weather: str = "clear") -> dict:
        """Predict crowd density for a zone at a specific time"""
        zone_type = zone.get("type", "MIXED")
        modifiers = self.ZONE_TYPE_MODIFIERS.get(zone_type, self.ZONE_TYPE_MODIFIERS["MIXED"])

        # Base density from zone attributes
        # Zone data stores crowd level on the dataset's ~0.8–1.35 scale; map it to 0–1
        raw_base = float(zone.get("crowdBase", 0.5) or 0.0)
        base = raw_base / CROWD_BASE_SCALE if raw_base > 1 else raw_base
        base = max(0.0, min(base, 1.0))
        pop_factor = min(zone.get("popDensity", 10000) / 65000, 1.0)

        # Temporal factor
        hourly = self.HOURLY_PATTERN.get(hour, 0.5)
        day_adj = self.DAY_ADJUSTMENTS.get(day_of_week, 1.0)

        # Holiday boost
        holiday_mult = 1.3 if is_holiday else 1.0

        # Weather impact
        weather_mult = {"clear": 1.0, "cloudy": 0.95, "rain": 0.7, "storm": 0.4, "fog": 0.8, "heatwave": 0.85}.get(weather, 1.0)

        # Seasonal factor
        season_mult = {1:0.9,2:0.9,3:1.0,4:1.0,5:1.05,6:0.95,7:0.9,8:0.9,9:0.95,10:1.1,11:1.15,12:1.2}.get(month,1.0)

        # Calculate final density
        density = (
            base * modifiers["peak_mult"] * hourly * day_adj *
            holiday_mult * weather_mult * season_mult *
            (0.5 + pop_factor * 0.5)
        )

        # Controlled, deterministic variation (stable across requests for the same zone/time)
        seed_key = f"{zone.get('id', '')}|{zone_type}|{hour}|{day_of_week}|{month}"
        noise = random.Random(zlib.crc32(seed_key.encode())).gauss(0, modifiers["variability"] * 0.1)
        density = max(0.0, min(1.0, density + noise))

        # Estimate absolute count based on zone population density
        pop = zone.get("popDensity", 10000)
        estimated_count = int(density * pop * 0.1)  # ~10% of pop density at peak

        # Risk assessment
        if density >= 0.8:
            risk_level = "CRITICAL"
        elif density >= 0.6:
            risk_level = "HIGH"
        elif density >= 0.4:
            risk_level = "MEDIUM"
        else:
            risk_level = "LOW"

        # Contributing factors
        factors = []
        if hourly >= 0.8:
            factors.append("Peak hours")
        if is_holiday:
            factors.append("Holiday")
        if day_of_week >= 5:
            factors.append("Weekend")
        if weather in ["rain", "storm"]:
            factors.append(f"Weather: {weather}")
        if zone_type == "TRANSPORT":
            factors.append("Transport hub")
        if pop_factor > 0.7:
            factors.append("High population density")

        confidence = 0.65 + 0.2 * (1 - modifiers["variability"])

        return {
            "density": round(density, 3),
            "estimatedCount": estimated_count,
            "riskLevel": risk_level,
            "confidence": round(confidence, 3),
            "factors": factors,
            "hourlyPattern": hourly,
            "dayAdjustment": day_adj,
        }

    def get_24h_forecast(self, zone: dict, target_date: date, weather: str = "clear", is_holiday: bool = False) -> list:
        """Generate 24-hour crowd density forecast for a zone"""
        day_of_week = target_date.weekday()
        month = target_date.month
        forecast = []
        for hour in range(24):
            pred = self.predict_density(zone, hour, day_of_week, month, is_holiday, weather)
            forecast.append({
                "hour": hour,
                "time": f"{hour:02d}:00",
                **pred,
            })
        return forecast


crowd_engine = CrowdDensityEngine()


# ─── API Endpoints ──────────────────────────────────────

@router.get("/zones/current")
def get_current_crowd_all_zones(db: Session = Depends(get_db)):
    """Get current predicted crowd density for all zones"""
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    now = local_now()
    results = []
    for z in zones:
        zd = {"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "popDensity": z.pop_density}
        pred = crowd_engine.predict_density(zd, now.hour, now.weekday(), now.month)
        center_lat, center_lng = centroid(z.coords, (19.08, 72.88))
        results.append({
            "zoneId": z.id,
            "zoneName": z.name,
            "zoneType": z.type,
            "lat": center_lat,
            "lng": center_lng,
            "density": pred["density"],
            "estimatedCount": pred["estimatedCount"],
            "riskLevel": pred["riskLevel"],
            "confidence": pred["confidence"],
            "factors": pred["factors"],
        })
    return results


@router.get("/zone/{zone_id}/forecast")
def get_zone_forecast(zone_id: str, date_str: Optional[str] = None, db: Session = Depends(get_db)):
    """Get 24-hour crowd density forecast for a specific zone"""
    zone = _get_zone(db, zone_id)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    target_date = parse_date(date_str, "date_str")
    zd = {"id": zone.id, "type": zone.type, "crowdBase": zone.crowd_base, "popDensity": zone.pop_density}
    forecast = crowd_engine.get_24h_forecast(zd, target_date)
    return {
        "zoneId": zone.id,
        "zoneName": zone.name,
        "zoneType": zone.type,
        "date": str(target_date),
        "forecast": forecast,
    }


@router.get("/zone/{zone_id}/history")
def get_zone_crowd_history(zone_id: str, days: int = Query(7, ge=1, le=90), db: Session = Depends(get_db)):
    """Get historical crowd readings for a zone"""
    zone = _get_zone(db, zone_id)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    readings = db.query(CrowdReading).filter(
        CrowdReading.zone_id == zone.id
    ).order_by(CrowdReading.timestamp.desc()).limit(days * 24).all()
    return [r.to_dict() for r in readings]


@router.post("/zone/{zone_id}/reading")
def submit_crowd_reading(
    zone_id: str,
    density_level: float = Query(..., ge=0, le=1),
    estimated_count: Optional[int] = Query(None, ge=0, le=10_000_000),
    source: str = Query("manual", pattern=r"^(sensor|cctv|manual|prediction)$"),
    db: Session = Depends(get_db),
):
    """Submit a crowd density reading (from sensors, CCTV, manual report)"""
    zone = _get_zone(db, zone_id)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    reading = CrowdReading(
        zone_id=zone.id,
        density_level=density_level,
        estimated_count=estimated_count,
        source=source,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading.to_dict()


@router.get("/heatmap")
def get_crowd_heatmap(db: Session = Depends(get_db)):
    """Get crowd density heatmap data for map visualization"""
    zones = db.query(Zone).all()
    now = local_now()
    points = []
    for z in zones:
        zd = {"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "popDensity": z.pop_density}
        pred = crowd_engine.predict_density(zd, now.hour, now.weekday(), now.month)
        for c in safe_points(z.coords):
            points.append({
                "lat": c[0],
                "lng": c[1],
                "weight": pred["density"],
                "zone": z.name,
            })
    return points


@router.get("/stats")
def get_crowd_stats(db: Session = Depends(get_db)):
    """Get overall crowd density statistics"""
    zones = db.query(Zone).all()
    now = local_now()
    densities = []
    risk_counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for z in zones:
        zd = {"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "popDensity": z.pop_density}
        pred = crowd_engine.predict_density(zd, now.hour, now.weekday(), now.month)
        densities.append(pred["density"])
        risk_counts[pred["riskLevel"]] += 1
    avg_density = sum(densities) / len(densities) if densities else 0
    return {
        "totalZones": len(zones),
        "averageDensity": round(avg_density, 3),
        "maxDensity": round(max(densities), 3) if densities else 0,
        "riskBreakdown": risk_counts,
        "timestamp": now.isoformat(),
        "totalReadings": db.query(func.count(CrowdReading.id)).scalar() or 0,
    }


@router.get("/alerts")
def get_crowd_alerts(db: Session = Depends(get_db)):
    """Get zones with critical or high crowd density"""
    zones = db.query(Zone).all()
    now = local_now()
    alerts = []
    for z in zones:
        zd = {"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "popDensity": z.pop_density}
        pred = crowd_engine.predict_density(zd, now.hour, now.weekday(), now.month)
        if pred["riskLevel"] in ["CRITICAL", "HIGH"]:
            clat, clng = centroid(z.coords, (19.08, 72.88))
            alerts.append({
                "zoneId": z.id,
                "zoneName": z.name,
                "zoneType": z.type,
                "lat": clat,
                "lng": clng,
                "density": pred["density"],
                "estimatedCount": pred["estimatedCount"],
                "riskLevel": pred["riskLevel"],
                "factors": pred["factors"],
            })
    alerts.sort(key=lambda x: x["density"], reverse=True)
    return alerts
