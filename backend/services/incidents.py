"""
Historical incidents
====================

Loads the historical crime dataset (``dataset/crime_dataset.csv``, ~49k rows
with coordinates) once per instance and answers the questions the patrol
planner and the assistant need:

* where incidents actually cluster inside a zone during given hours
  (used to place patrol checkpoints on real hotspots instead of polygon corners);
* how many incidents a zone has seen at given hours and which kinds.
"""

from __future__ import annotations

import csv
import math
import os
from collections import Counter, defaultdict
from functools import lru_cache
from typing import Dict, Iterable, List, Optional, Tuple

DATASET_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dataset")
CRIME_CSV = os.path.join(DATASET_DIR, "crime_dataset.csv")

# Grid used to find hotspots: 0.0015 degrees is about 165 m in Mumbai,
# roughly one or two street blocks, which a foot patrol can cover at a stop.
CELL_DEG = 0.0015


@lru_cache(maxsize=1)
def load_crimes() -> List[Dict]:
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


@lru_cache(maxsize=1)
def _by_zone() -> Dict[str, List[Dict]]:
    out: Dict[str, List[Dict]] = defaultdict(list)
    for c in load_crimes():
        out[c["zoneId"]].append(c)
    return dict(out)


def zone_incidents(zone_key: str, hours: Optional[Iterable[int]] = None) -> List[Dict]:
    rows = _by_zone().get(zone_key, [])
    if hours is None:
        return rows
    wanted = set(hours)
    return [c for c in rows if c["hour"] in wanted]


def pretty(subtype: str) -> str:
    return (subtype or "").replace("_", " ").strip().capitalize()


def hotspots(zone_key: str, hours: Optional[Iterable[int]] = None, limit: int = 3,
             min_count: int = 3) -> List[Dict]:
    """Incident clusters inside a zone, busiest first.

    Each cluster is a ~165 m grid cell; its position is the mean of the incidents
    in it (so the checkpoint lands where incidents happened, not on the cell edge).
    """
    rows = zone_incidents(zone_key, hours)
    cells: Dict[Tuple[int, int], List[Dict]] = defaultdict(list)
    for c in rows:
        if not c["latitude"] or not c["longitude"]:
            continue
        cells[(math.floor(c["latitude"] / CELL_DEG), math.floor(c["longitude"] / CELL_DEG))].append(c)
    ranked = sorted(cells.values(), key=len, reverse=True)
    out = []
    for group in ranked:
        if len(group) < min_count and out:
            break
        kinds = Counter(c["subtype"] for c in group)
        top_kind, top_n = kinds.most_common(1)[0]
        out.append({
            "lat": round(sum(c["latitude"] for c in group) / len(group), 6),
            "lng": round(sum(c["longitude"] for c in group) / len(group), 6),
            "count": len(group),
            "topCrime": pretty(top_kind),
            "topCrimeShare": round(top_n / len(group), 2),
            "avgSeverity": round(sum(c["severity"] for c in group) / len(group), 2),
        })
        if len(out) >= limit:
            break
    return out


def order_route(points: List[Dict]) -> List[Dict]:
    """Nearest-neighbour ordering starting from the busiest point (short walking route)."""
    if len(points) <= 2:
        return points
    remaining = sorted(points, key=lambda p: p.get("count", 0), reverse=True)
    route = [remaining.pop(0)]
    while remaining:
        last = route[-1]
        nxt = min(remaining, key=lambda p: (p["lat"] - last["lat"]) ** 2 + (p["lng"] - last["lng"]) ** 2)
        remaining.remove(nxt)
        route.append(nxt)
    return route


def route_length_km(points: List[Dict]) -> float:
    total = 0.0
    for a, b in zip(points, points[1:]):
        total += haversine_km(a["lat"], a["lng"], b["lat"], b["lng"])
    return round(total, 2)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def polygon_area_m2(coords) -> float:
    """Area of a lat/lng polygon in square metres (local equirectangular projection)."""
    from utils import safe_points

    pts = safe_points(coords)
    if len(pts) < 3:
        return 0.0
    lat0 = math.radians(sum(p[0] for p in pts) / len(pts))
    m_per_deg_lat = 111_132.0
    m_per_deg_lng = 111_320.0 * math.cos(lat0)
    xy = [(p[1] * m_per_deg_lng, p[0] * m_per_deg_lat) for p in pts]
    s = 0.0
    for (x1, y1), (x2, y2) in zip(xy, xy[1:] + xy[:1]):
        s += x1 * y2 - x2 * y1
    return abs(s) / 2.0
