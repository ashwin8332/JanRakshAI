"""
Crowd forecasting
=================

Estimates how full each zone is, hour by hour, and says why.

Inputs, in order of trust:

1. **Field reports** (``CrowdReading``) submitted by officers, CCTV operators or
   sensors in the last 90 minutes. When one exists it dominates the estimate.
2. **Planned events** (``CrowdEvent``) with an organiser's expected attendance,
   spread over the zone's capacity while the event runs (and half of it in the
   hour before and after, for arrivals and dispersal).
3. **A typical-day model**: the zone's usual busyness (``crowd_base`` from the
   zone survey) shaped by an hourly footfall profile for its type of area
   (railway/bus hub, market street, housing, informal settlement), the day of
   the week, public holidays and festivals (``holidays.India``), and the season.

Density is expressed as a share of the zone's *comfortable capacity*: the open
public space in the zone (polygon area x open-space share for its type) at
1 person per square metre, the level at which people can still walk freely.
Above about 2 people per square metre movement slows; above 4 it is unsafe.

No random numbers are used: the same inputs always give the same answer.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Dict, Iterable, List, Optional

from services.incidents import polygon_area_m2

# Dataset crowd_base runs up to ~1.35; normalise it to a 0-1 "usual busyness".
CROWD_BASE_SCALE = 1.6

# Area assumed when a zone has no usable outline (the median zone is about 10 ha).
TYPICAL_ZONE_M2 = 100_000

# People per square metre at which a space counts as "full but comfortable".
COMFORT_DENSITY = 1.0

# Share of a zone's area that is open public space (streets, platforms, markets).
OPEN_SPACE_SHARE = {
    "TRANSPORT": 0.40, "COMMERCIAL": 0.30, "MIXED": 0.20, "RESIDENTIAL": 0.15, "SLUM": 0.20, "INDUSTRIAL": 0.15,
}

AREA_NAMES = {
    "TRANSPORT": "transport hub", "COMMERCIAL": "market or shopping street", "MIXED": "mixed-use area",
    "RESIDENTIAL": "residential area", "SLUM": "dense informal settlement", "INDUSTRIAL": "industrial area",
}

# Hourly footfall as a share of the area's daily peak (index = hour of day).
PROFILES: Dict[str, List[float]] = {
    # Suburban rail / bus depot: sharp commuter peaks at 8-10 and 18-20.
    "TRANSPORT": [0.10, 0.06, 0.04, 0.04, 0.10, 0.25, 0.45, 0.75, 1.00, 0.95, 0.70, 0.55,
                  0.50, 0.50, 0.55, 0.60, 0.70, 0.85, 1.00, 0.95, 0.75, 0.50, 0.30, 0.18],
    # Market street: opens mid-morning, busiest in the evening, closes by 22-23.
    "COMMERCIAL": [0.08, 0.05, 0.03, 0.03, 0.04, 0.08, 0.15, 0.25, 0.35, 0.50, 0.65, 0.75,
                   0.80, 0.75, 0.70, 0.72, 0.80, 0.90, 1.00, 1.00, 0.90, 0.65, 0.35, 0.15],
    # Housing: school and office runs in the morning, people home in the evening.
    "RESIDENTIAL": [0.10, 0.06, 0.05, 0.05, 0.08, 0.20, 0.45, 0.70, 0.65, 0.45, 0.35, 0.35,
                    0.40, 0.35, 0.35, 0.40, 0.55, 0.75, 0.90, 1.00, 0.95, 0.75, 0.45, 0.20],
    # Informal settlement: lanes are busy from early morning to late night.
    "SLUM": [0.20, 0.15, 0.12, 0.12, 0.20, 0.40, 0.65, 0.80, 0.85, 0.80, 0.75, 0.75,
             0.80, 0.75, 0.75, 0.80, 0.85, 0.90, 1.00, 1.00, 0.95, 0.80, 0.55, 0.35],
}
PROFILES["MIXED"] = [round((c + r) / 2, 3) for c, r in zip(PROFILES["COMMERCIAL"], PROFILES["RESIDENTIAL"])]
PROFILES["INDUSTRIAL"] = PROFILES["TRANSPORT"]

DAY_FACTORS = {
    "TRANSPORT": [1.0, 1.0, 1.0, 1.0, 1.0, 0.85, 0.65],
    "COMMERCIAL": [0.95, 0.95, 0.95, 0.95, 1.0, 1.15, 1.20],
    "RESIDENTIAL": [0.95, 0.95, 0.95, 0.95, 0.95, 1.10, 1.10],
    "SLUM": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.05],
    "MIXED": [0.97, 0.97, 0.97, 0.97, 1.0, 1.05, 1.05],
    "INDUSTRIAL": [1.0, 1.0, 1.0, 1.0, 1.0, 0.8, 0.6],
}
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

# Festivals that draw large crowds onto Mumbai's streets (matched on holidays.India names).
CROWD_FESTIVALS = ("ganesh", "diwali", "deepavali", "dussehra", "vijaya dashami", "navratri", "holi", "eid", "id-ul",
                   "id ul", "bakrid", "christmas", "gudi padwa", "janmashtami", "muharram", "ram navami")


def season_note(month: int) -> Optional[str]:
    if month in (6, 7, 8, 9):
        return "Monsoon: heavy rain often keeps people off the streets."
    return None


def risk_level(density: float) -> str:
    if density >= 0.9:
        return "CRITICAL"
    if density >= 0.7:
        return "HIGH"
    if density >= 0.45:
        return "MEDIUM"
    return "LOW"


class CrowdEngine:
    def capacity(self, zone: Dict[str, Any]) -> Dict[str, float]:
        ztype = str(zone.get("type") or "MIXED").upper()
        area = polygon_area_m2(zone.get("coords"))
        estimated = area < 1_000  # missing or broken outline: assume a typical 10 ha zone
        if estimated:
            area = TYPICAL_ZONE_M2
        share = OPEN_SPACE_SHARE.get(ztype, 0.2)
        return {"areaM2": area, "openShare": share, "people": max(1.0, area * share * COMFORT_DENSITY), "estimatedArea": estimated}

    def predict(self, zone: Dict[str, Any], when: datetime, *, holiday: Optional[str] = None,
                events: Iterable[Any] = (), reading: Any = None) -> Dict[str, Any]:
        ztype = str(zone.get("type") or "MIXED").upper()
        area_name = AREA_NAMES.get(ztype, "area")
        hour, dow, month = when.hour, when.weekday(), when.month
        cap = self.capacity(zone)
        drivers: List[Dict[str, Any]] = []

        raw_base = float(zone.get("crowdBase") or 0.0)
        busyness = max(0.0, min(raw_base / CROWD_BASE_SCALE if raw_base > 1 else raw_base, 1.0))
        profile = PROFILES.get(ztype, PROFILES["MIXED"])[hour]
        day = DAY_FACTORS.get(ztype, DAY_FACTORS["MIXED"])[dow]

        if cap.get("estimatedArea"):
            drivers.append({"key": "area", "label": "Zone outline missing",
                            "detail": "This zone has no usable boundary, so a typical 10 ha area is assumed for capacity.",
                            "effect": "down", "value": 0})
        drivers.append({"key": "hour", "label": "Time of day",
                        "detail": f"At {hour:02d}:00 a {area_name} is typically at {round(profile * 100)}% of its daily peak.",
                        "effect": "up" if profile >= 0.7 else "down", "value": round(profile, 2)})
        drivers.append({"key": "zone", "label": "Usual busyness",
                        "detail": f"At its peak this zone usually reaches {round(busyness * 100)}% of comfortable capacity.",
                        "effect": "up" if busyness >= 0.75 else "down", "value": round(busyness, 2)})
        if abs(day - 1) >= 0.04:
            drivers.append({"key": "day", "label": DAY_NAMES[dow],
                            "detail": f"{DAY_NAMES[dow]}s are about {abs(round((day - 1) * 100))}% "
                                      f"{'busier' if day > 1 else 'quieter'} than an average day for this kind of area.",
                            "effect": "up" if day > 1 else "down", "value": day})

        festival = 1.0
        if holiday:
            big = any(k in holiday.lower() for k in CROWD_FESTIVALS)
            if big:
                festival = 1.2 if ztype == "TRANSPORT" else 1.35
                detail = f"{holiday}: festival crowds on the streets."
            elif ztype == "TRANSPORT":
                festival = 0.75
                detail = f"{holiday}: public holiday, fewer commuters."
            else:
                festival = 1.15
                detail = f"{holiday}: public holiday, more people out locally."
            drivers.append({"key": "holiday", "label": "Holiday", "detail": detail,
                            "effect": "up" if festival > 1 else "down", "value": festival})

        season = 0.9 if month in (6, 7, 8, 9) else 1.0
        if season < 1:
            drivers.append({"key": "season", "label": "Season", "detail": season_note(month), "effect": "down", "value": season})

        model_density = busyness * profile * day * festival * season

        event_load, event_names = 0.0, []
        for ev in events:
            start, end = ev.start_time, ev.end_time
            if start <= when < end:
                part = 1.0
            elif start - timedelta(hours=1) <= when < start or end <= when < end + timedelta(hours=1):
                part = 0.5
            else:
                continue
            load = (ev.expected_attendance or 0) / cap["people"] * part
            event_load += load
            event_names.append(ev.name)
            phase = "under way" if part == 1.0 else ("arrivals" if when < start else "dispersal")
            drivers.append({"key": "event", "label": "Planned event",
                            "detail": f"{ev.name} ({phase}): about {int((ev.expected_attendance or 0) * part):,} people "
                                      f"expected, {round(load * 100)}% of the zone's comfortable capacity.",
                            "effect": "up", "value": round(load, 2)})
        model_density += event_load

        basis, confidence = "model", 0.5
        density = model_density
        field = None
        if reading is not None:
            age_min = max(0, int((datetime.utcnow() - reading.timestamp).total_seconds() // 60))
            density = 0.7 * float(reading.density_level) + 0.3 * model_density
            basis, confidence = "field", 0.85
            field = {"densityLevel": reading.density_level, "source": reading.source, "minutesAgo": age_min,
                     "estimatedCount": reading.estimated_count}
            drivers.insert(0, {"key": "field", "label": "Field report",
                               "detail": f"A {reading.source} report {age_min} min ago put this zone at "
                                         f"{round(reading.density_level * 100)}% of capacity.",
                               "effect": "up" if reading.density_level >= 0.7 else "down",
                               "value": reading.density_level})
        elif event_names:
            basis, confidence = "event", 0.7

        density = max(0.0, min(density, 1.5))
        level = risk_level(density)
        order = {"field": 0, "event": 1, "holiday": 2, "hour": 3, "zone": 4, "day": 5, "season": 6}
        drivers_sorted = sorted(drivers, key=lambda d: order.get(d["key"], 9))
        if basis == "field":
            basis_text = "Based on a recent field report, adjusted by the typical-day model."
        elif basis == "event":
            basis_text = "Typical-day model plus the organiser's expected attendance. Submit a field report to confirm."
        else:
            basis_text = ("Typical-day estimate for this kind of area. No field report in the last 90 minutes; "
                          "submit one from the zone to make this accurate.")
        return {
            "density": round(density, 3),
            "estimatedCount": int(round(density * cap["people"], -1)),
            "capacity": int(round(cap["people"], -2)),
            "areaHectares": round(cap["areaM2"] / 10_000, 1),
            "riskLevel": level,
            "confidence": confidence,
            "basis": basis,
            "basisText": basis_text,
            "drivers": drivers_sorted,
            "factors": [d["label"] for d in drivers_sorted if d["effect"] == "up"][:4],
            "events": event_names,
            "fieldReading": field,
        }

    def day_forecast(self, zone: Dict[str, Any], day: date, *, holiday: Optional[str] = None,
                     events: Iterable[Any] = (), reading: Any = None, now: Optional[datetime] = None) -> List[Dict[str, Any]]:
        events = list(events)
        out = []
        for hour in range(24):
            when = datetime(day.year, day.month, day.day, hour, 30)
            # A field report only describes the next hour or so after it was made.
            use_reading = reading if (reading is not None and now is not None and 0 <= (when - now).total_seconds() <= 3600) else None
            pred = self.predict(zone, when, holiday=holiday, events=events, reading=use_reading)
            out.append({"hour": hour, "time": f"{hour:02d}:00", **pred})
        return out


crowd_engine = CrowdEngine()
