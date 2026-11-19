"""
Crowd Router
============
Crowd estimates per zone (see ``services/crowd_engine.py`` for the method),
planned events that add people to a zone, and field reports that correct the
estimate on the ground.
"""

from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy import or_ as sql_or
from sqlalchemy.orm import Session

from database import get_db
from models import CrowdEvent, CrowdReading, Zone
from schemas import LongText, ShortText
from security import get_current_user, require_admin
from services.crowd_engine import crowd_engine
from utils import centroid, local_now, parse_date, parse_datetime, safe_points

router = APIRouter(prefix="/api/crowd", tags=["crowd-density"], dependencies=[Depends(get_current_user)])

# A field report describes the zone for about this long.
READING_TTL = timedelta(minutes=90)


def _get_zone(db: Session, zone_id: str) -> Optional[Zone]:
    """Lookup zone by UUID (id) or original string zone_id"""
    return db.query(Zone).filter(sql_or(Zone.id == zone_id, Zone.zone_id == zone_id)).first()


def _zone_dict(z: Zone) -> Dict[str, Any]:
    return {"id": z.id, "type": z.type, "crowdBase": z.crowd_base, "popDensity": z.pop_density, "coords": z.coords}


def _holiday(day: date) -> Optional[str]:
    from services.crime_engine import get_engine

    is_hol, name = get_engine().is_holiday(day)
    return name if is_hol else None


def _events_between(db: Session, start: datetime, end: datetime, zone_id: Optional[str] = None) -> List[CrowdEvent]:
    q = db.query(CrowdEvent).filter(CrowdEvent.end_time >= start - timedelta(hours=1),
                                    CrowdEvent.start_time <= end + timedelta(hours=1))
    if zone_id:
        q = q.filter(CrowdEvent.zone_id == zone_id)
    return q.all()


def _latest_readings(db: Session) -> Dict[str, CrowdReading]:
    """Most recent field report per zone from the last 90 minutes."""
    since = datetime.utcnow() - READING_TTL
    rows = (db.query(CrowdReading).filter(CrowdReading.timestamp >= since, CrowdReading.source != "prediction")
            .order_by(CrowdReading.timestamp.desc()).all())
    latest: Dict[str, CrowdReading] = {}
    for r in rows:
        latest.setdefault(r.zone_id, r)
    return latest


def current_crowd(db: Session, zones: Optional[List[Zone]] = None) -> List[Dict[str, Any]]:
    """Estimate for every zone right now (used by the API and the assistant)."""
    zones = zones if zones is not None else db.query(Zone).all()
    now = local_now()
    holiday = _holiday(now.date())
    events = _events_between(db, now, now)
    readings = _latest_readings(db)
    out = []
    for z in zones:
        pred = crowd_engine.predict(_zone_dict(z), now, holiday=holiday,
                                    events=[e for e in events if e.zone_id == z.id], reading=readings.get(z.id))
        lat, lng = centroid(z.coords, (19.08, 72.88))
        out.append({"zoneId": z.id, "zoneName": z.name, "zoneType": z.type, "lat": lat, "lng": lng, **pred})
    return out


# ─── Estimates ──────────────────────────────────────────

@router.get("/zones/current")
def get_current_crowd_all_zones(db: Session = Depends(get_db)):
    """Current crowd estimate for all zones, busiest first."""
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    return sorted(current_crowd(db, zones), key=lambda r: r["density"], reverse=True)


@router.get("/zone/{zone_id}/forecast")
def get_zone_forecast(zone_id: str, date_str: Optional[str] = None, db: Session = Depends(get_db)):
    """24-hour crowd forecast for one zone, with the reasons for each hour."""
    zone = _get_zone(db, zone_id)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    target = parse_date(date_str, "date_str")
    day_start = datetime(target.year, target.month, target.day)
    events = _events_between(db, day_start, day_start + timedelta(days=1), zone.id)
    now = local_now()
    forecast = crowd_engine.day_forecast(
        _zone_dict(zone), target, holiday=_holiday(target), events=events,
        reading=_latest_readings(db).get(zone.id), now=now,
    )
    peak = max(forecast, key=lambda f: f["density"])
    return {
        "zoneId": zone.id,
        "zoneName": zone.name,
        "zoneType": zone.type,
        "date": str(target),
        "holiday": _holiday(target),
        "capacity": forecast[0]["capacity"],
        "areaHectares": forecast[0]["areaHectares"],
        "peak": {"hour": peak["hour"], "time": peak["time"], "density": peak["density"],
                 "estimatedCount": peak["estimatedCount"], "riskLevel": peak["riskLevel"]},
        "events": [e.to_dict() for e in events],
        "forecast": forecast,
    }


@router.get("/heatmap")
def get_crowd_heatmap(db: Session = Depends(get_db)):
    """Crowd heat points: each zone's outline weighted by its current density."""
    points = []
    zones = db.query(Zone).all()
    for z, c in zip(zones, current_crowd(db, zones)):
        for p in safe_points(z.coords):
            points.append({"lat": p[0], "lng": p[1], "weight": min(c["density"], 1.0), "zone": z.name})
    return points


@router.get("/stats")
def get_crowd_stats(db: Session = Depends(get_db)):
    rows = current_crowd(db)
    counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for r in rows:
        counts[r["riskLevel"]] += 1
    densities = [r["density"] for r in rows]
    return {
        "totalZones": len(rows),
        "averageDensity": round(sum(densities) / len(densities), 3) if densities else 0,
        "maxDensity": round(max(densities), 3) if densities else 0,
        "estimatedPeople": sum(r["estimatedCount"] for r in rows),
        "riskBreakdown": counts,
        "zonesWithFieldReports": sum(1 for r in rows if r["basis"] == "field"),
        "zonesWithEvents": sum(1 for r in rows if r["events"]),
        "timestamp": local_now().isoformat(),
        "totalReadings": db.query(func.count(CrowdReading.id)).scalar() or 0,
    }


@router.get("/alerts")
def get_crowd_alerts(db: Session = Depends(get_db)):
    """Zones at 70% of comfortable capacity or more right now."""
    rows = [r for r in current_crowd(db) if r["riskLevel"] in ("CRITICAL", "HIGH")]
    return sorted(rows, key=lambda r: r["density"], reverse=True)


# ─── Field reports ──────────────────────────────────────

@router.get("/zone/{zone_id}/history")
def get_zone_crowd_history(zone_id: str, days: int = Query(7, ge=1, le=90), db: Session = Depends(get_db)):
    """Field reports for a zone, newest first."""
    zone = _get_zone(db, zone_id)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    since = datetime.utcnow() - timedelta(days=days)
    readings = (db.query(CrowdReading).filter(CrowdReading.zone_id == zone.id, CrowdReading.timestamp >= since)
                .order_by(CrowdReading.timestamp.desc()).limit(500).all())
    return [r.to_dict() for r in readings]


@router.post("/zone/{zone_id}/reading")
def submit_crowd_reading(
    zone_id: str,
    density_level: float = Query(..., ge=0, le=1.5),
    estimated_count: Optional[int] = Query(None, ge=0, le=10_000_000),
    source: str = Query("manual", pattern=r"^(sensor|cctv|manual)$"),
    db: Session = Depends(get_db),
):
    """Record what officers or cameras see; it overrides the model for the next 90 minutes."""
    zone = _get_zone(db, zone_id)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    reading = CrowdReading(zone_id=zone.id, density_level=density_level, estimated_count=estimated_count,
                           source=source, confidence={"sensor": 0.9, "cctv": 0.85, "manual": 0.75}[source])
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading.to_dict()


# ─── Planned events ─────────────────────────────────────

class EventIn(BaseModel):
    name: ShortText
    zoneId: ShortText
    startTime: str
    endTime: str
    expectedAttendance: int = Field(ge=1, le=5_000_000)
    notes: Optional[LongText] = None


@router.get("/events")
def list_events(include_past: bool = False, db: Session = Depends(get_db)):
    """Current and upcoming events (or all, newest first, with include_past)."""
    q = db.query(CrowdEvent)
    if not include_past:
        q = q.filter(CrowdEvent.end_time >= local_now())
    return [e.to_dict() for e in q.order_by(CrowdEvent.start_time.asc()).limit(200).all()]


@router.post("/events", dependencies=[Depends(require_admin)])
def create_event(body: EventIn, user=Depends(get_current_user), db: Session = Depends(get_db)):
    zone = _get_zone(db, body.zoneId)
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    start = parse_datetime(body.startTime, "startTime")
    end = parse_datetime(body.endTime, "endTime")
    if not start or not end:
        raise HTTPException(status_code=422, detail="startTime and endTime are required")
    if end <= start:
        raise HTTPException(status_code=422, detail="The event must end after it starts")
    if end - start > timedelta(days=14):
        raise HTTPException(status_code=422, detail="Events longer than 14 days are not supported")
    ev = CrowdEvent(name=body.name, zone_id=zone.id, start_time=start.replace(tzinfo=None),
                    end_time=end.replace(tzinfo=None), expected_attendance=body.expectedAttendance,
                    notes=body.notes, created_by_id=user.id)
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev.to_dict()


@router.delete("/events/{event_id}", dependencies=[Depends(require_admin)])
def delete_event(event_id: str, db: Session = Depends(get_db)):
    ev = db.query(CrowdEvent).filter(CrowdEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(ev)
    db.commit()
    return {"success": True}
