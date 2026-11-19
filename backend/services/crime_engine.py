"""
Crime Prediction Engine
=======================

Runs the trained XGBoost model (``dataset/xgboost_crime_model.json``) with
only ``numpy`` at runtime (see ``services/xgb_numpy.py``), so it fits in a
serverless bundle.

The model predicts the **severity class (1-4)** of a crime from 31 features
(time, place, environment and the crime category / subtype). To forecast risk
for a zone at a given hour we:

1. estimate which crime subtypes are likely there at that hour from the
   historical per-zone, per-hour frequencies (``model_artifacts.json``);
2. score the most likely subtypes with the XGBoost model to obtain the
   expected severity;
3. combine expected volume (zone/hour intensity, adjusted for weekday,
   month and holidays), expected severity and the zone's base risk into a
   single ``combined_risk`` in [0, 1] and a risk level.

If the model or artifacts are unavailable the engine falls back to a
deterministic heuristic so the API keeps working.
"""

from __future__ import annotations

import json
import logging
import math
import os
from datetime import date
from functools import lru_cache
from typing import Any, Dict, List, Optional, Tuple

import holidays
import numpy as np

logger = logging.getLogger("janrakshai.engine")

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATASET_DIR = os.path.join(BACKEND_DIR, "dataset")

CATEGORY_LABELS = {
    "property": "Property Crimes",
    "violent": "Violent Crimes",
    "white_collar": "White-Collar Crimes",
    "organized": "Organized Crimes",
    "hate": "Hate Crimes",
    "victimless": "Consensual/Victimless Crimes",
}

SEASON_BY_MONTH = {
    1: "winter", 2: "winter", 3: "summer", 4: "summer", 5: "summer",
    6: "monsoon", 7: "monsoon", 8: "monsoon", 9: "monsoon",
    10: "post_monsoon", 11: "post_monsoon", 12: "winter",
}

TIME_SLOTS: List[Tuple[str, str, str]] = [
    ("00:00", "02:00", "Late Night 1"), ("02:00", "04:00", "Late Night 2"),
    ("04:00", "06:00", "Early Morning"), ("06:00", "08:00", "Morning Rush"),
    ("08:00", "10:00", "Mid Morning"), ("10:00", "12:00", "Late Morning"),
    ("12:00", "14:00", "Afternoon 1"), ("14:00", "16:00", "Afternoon 2"),
    ("16:00", "18:00", "Evening Rush"), ("18:00", "20:00", "Early Night"),
    ("20:00", "22:00", "Night 1"), ("22:00", "00:00", "Night 2"),
]

# Number of candidate subtypes scored by the model for each prediction
TOP_K = 4

DAY_NAMES = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"]
MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August",
               "September", "October", "November", "December"]

# Weights of the three parts of combined_risk (see _model_prediction)
W_HISTORY, W_SEVERITY, W_BASELINE = 0.4, 0.3, 0.3


def _pct_change(factor: float) -> str:
    diff = round((factor - 1.0) * 100)
    return f"{abs(diff)}% {'more' if diff > 0 else 'fewer'}"


def risk_level_for(score: float) -> str:
    # Calibrated on the training zones: ~60% Low, ~28% Medium, ~7% High, ~5% Critical
    if score >= 0.55:
        return "Critical"
    if score >= 0.42:
        return "High"
    if score >= 0.3:
        return "Medium"
    return "Low"


class CrimePredictionEngine:
    TIME_SLOTS = TIME_SLOTS

    def __init__(self) -> None:
        self.booster = None
        self.feature_names: List[str] = []
        self.label_offset = 1
        self.num_classes = 4
        self.artifacts: Dict[str, Any] = {}
        self._vocab_index: Dict[str, Dict[Optional[str], int]] = {}
        self.india_holidays = holidays.India()
        self._load()

    # ─── Loading ────────────────────────────────────────

    def _load(self) -> None:
        try:
            with open(os.path.join(DATASET_DIR, "model_features.json")) as f:
                meta = json.load(f)
            self.feature_names = meta.get("features", [])
            self.label_offset = int(meta.get("label_offset", 1))
            self.num_classes = int(meta.get("num_classes", 4))

            with open(os.path.join(DATASET_DIR, "model_artifacts.json")) as f:
                self.artifacts = json.load(f)
            self._vocab_index = {
                name: {v: i for i, v in enumerate(values)}
                for name, values in self.artifacts.get("vocab", {}).items()
            }
        except Exception as exc:  # pragma: no cover - defensive
            logger.warning("Prediction artifacts unavailable, using fallback mode: %s", exc)
            self.artifacts = {}
            return

        try:
            from services.xgb_numpy import NumpyXGBModel

            self.booster = NumpyXGBModel(os.path.join(DATASET_DIR, "xgboost_crime_model.json"))
            logger.info("XGBoost crime model loaded (%d features)", len(self.feature_names))
        except Exception as exc:  # pragma: no cover - defensive
            logger.warning("XGBoost model unavailable, using fallback mode: %s", exc)
            self.booster = None

    @property
    def model_loaded(self) -> bool:
        return self.booster is not None and bool(self.artifacts)

    @property
    def metadata(self) -> Dict[str, Any]:
        return {
            "best_model": "XGBoost (severity classifier)" if self.model_loaded else "Heuristic fallback",
            "training_date": (self.artifacts.get("summary", {}).get("dateRange", {}) or {}).get("to", "Unknown"),
            "artifacts_version": self.artifacts.get("version", "n/a"),
        }

    @property
    def classes(self) -> List[int]:
        return [i + self.label_offset for i in range(self.num_classes)]

    # ─── Calendar & environment ─────────────────────────

    def is_holiday(self, check_date: date) -> Tuple[bool, Optional[str]]:
        name = self.india_holidays.get(check_date)
        return (name is not None, name)

    @staticmethod
    def get_weather_for_date(check_date: date) -> str:
        """Typical weather for the season (no live weather feed is used).

        June to September is the monsoon in Mumbai, when rain is the norm; the rest
        of the year is mostly dry. Using the seasonal norm keeps forecasts honest and
        repeatable instead of guessing a random day's weather.
        """
        return "rain" if check_date.month in (6, 7, 8, 9) else "clear"

    # ─── Helpers ────────────────────────────────────────

    def _encode(self, name: str, value: Optional[str]) -> float:
        idx = self._vocab_index.get(name, {}).get(value)
        return float(idx) if idx is not None else float("nan")

    @staticmethod
    def _centroid(zone: Dict[str, Any]) -> Tuple[float, float]:
        from utils import centroid

        return centroid(zone.get("coords"))

    def _subtype_distribution(self, zone_key: str, hour: int) -> Dict[str, float]:
        """Smoothed P(subtype | zone, hour)."""
        zh = self.artifacts.get("zone_hour_subtypes", {})
        glob = self.artifacts.get("global_hour_subtypes", {}).get(str(hour), {})
        local = zh.get(zone_key, {}).get(str(hour), {})
        g_total = sum(glob.values()) or 1
        alpha = 3.0  # pseudo-counts drawn from the city-wide hourly distribution
        dist = {s: local.get(s, 0) + alpha * n / g_total for s, n in glob.items()}
        for s, n in local.items():
            dist.setdefault(s, n)
        total = sum(dist.values()) or 1.0
        return {s: v / total for s, v in dist.items()}

    def _feature_row(self, zone: Dict[str, Any], hour: int, day_of_week: int, month: int,
                     is_holiday: int, weather: str, subtype: str, target_date: Optional[date]) -> List[float]:
        t = self.artifacts["thresholds"]
        climate = self.artifacts["climate"].get(str(month), {"temperature": 28.0, "humidity": 65.0})
        lat, lng = self._centroid(zone)
        lighting = float(zone.get("lighting", 0.5))
        cctv = float(zone.get("cctvDensity", 0.3))
        crowd = float(zone.get("crowdBase", 1.0))
        low_lighting = int(lighting < t["lighting_median"])
        low_cctv = int(cctv < t["cctv_median"])
        high_crowd = int(crowd > t["crowd_median"])
        week = target_date.isocalendar()[1] if target_date else max(1, (month - 1) * 4 + 2)
        category = self.artifacts["subtype_category"].get(subtype)

        values = {
            "hour": hour,
            "day_of_week": day_of_week,
            "is_weekend": int(day_of_week >= 5),
            "month": month,
            "zone_id": self._encode("zone_id", zone.get("zoneId")),
            "zone_type": self._encode("zone_type", str(zone.get("type", "mixed")).lower()),
            "latitude": lat,
            "longitude": lng,
            "category": self._encode("category", category),
            "subtype": self._encode("subtype", subtype),
            "season": self._encode("season", SEASON_BY_MONTH[month]),
            "weather": self._encode("weather", weather),
            "temperature": climate["temperature"],
            "humidity": climate["humidity"],
            "is_event": 0,
            "is_holiday": int(is_holiday),
            "holiday_type": self._encode("holiday_type", "national" if is_holiday else None),
            "pop_density": float(zone.get("popDensity", 10000)),
            "crowd_level": crowd,
            "lighting_score": lighting,
            "cctv_density": cctv,
            "police_presence": float(zone.get("policeScore", 0.5)),
            "month_num": month,
            "week_of_year": week,
            "is_night": int(hour >= t["night_start"] or hour < t["night_end"]),
            "is_peak_hours": int(t["peak_start"] <= hour <= t["peak_end"]),
            "low_lighting": low_lighting,
            "low_cctv": low_cctv,
            "high_crowd": high_crowd,
            "high_density_low_lighting": high_crowd * low_lighting,
            "poor_surveillance": low_cctv * low_lighting,
        }
        return [float(values[f]) for f in self.feature_names]

    def _severity_probabilities(self, rows: List[List[float]]) -> np.ndarray:
        return self.booster.predict_proba(np.asarray(rows, dtype=np.float32))

    # ─── Public API ─────────────────────────────────────

    def predict_for_zone(self, zone: Dict[str, Any], hour: int, day_of_week: int, month: int,
                         is_holiday: int = 0, weather: str = "clear",
                         target_date: Optional[date] = None) -> Dict[str, Any]:
        if not self.model_loaded:
            return self._fallback_prediction(zone, hour)
        try:
            return self._model_prediction(zone, hour, day_of_week, month, is_holiday, weather, target_date)
        except Exception as exc:  # pragma: no cover - defensive
            logger.exception("Prediction error, using fallback: %s", exc)
            return self._fallback_prediction(zone, hour)

    def _model_prediction(self, zone, hour, day_of_week, month, is_holiday, weather, target_date):
        zone_key = zone.get("zoneId", "")
        dist = self._subtype_distribution(zone_key, hour)
        candidates = sorted(dist.items(), key=lambda kv: kv[1], reverse=True)[:TOP_K]
        rows = [self._feature_row(zone, hour, day_of_week, month, is_holiday, weather, s, target_date)
                for s, _ in candidates]
        probs = self._severity_probabilities(rows)
        severities = np.arange(self.num_classes) + self.label_offset
        expected = probs @ severities  # expected severity per candidate

        weights = np.array([p for _, p in candidates])
        weights = weights / weights.sum()
        exp_severity = float(weights @ expected)
        sev_norm = (exp_severity - self.label_offset) / (self.num_classes - 1)

        # Expected crime volume at this zone/hour, adjusted for calendar effects
        zh = self.artifacts.get("zone_hour_subtypes", {}).get(zone_key, {}).get(str(hour), {})
        local_count = sum(zh.values()) if zh else 0
        max_count = self.artifacts.get("max_zone_hour_count", 1) or 1
        factors = self.artifacts.get("factors", {})
        volume = (local_count / max_count) \
            * factors.get("day_of_week", {}).get(str(day_of_week), 1.0) \
            * factors.get("month", {}).get(str(month), 1.0) \
            * (factors.get("holiday", 1.0) if is_holiday else 1.0)
        volume = min(volume, 1.0)

        base_risk = float(zone.get("riskBase", 0.5))
        combined = min(max(0.4 * volume + 0.3 * sev_norm + 0.3 * base_risk, 0.0), 1.0)

        # Category of the most likely crime and confidence of that call
        cat_probs: Dict[str, float] = {}
        for s, p in dist.items():
            c = self.artifacts["subtype_category"].get(s, "property")
            cat_probs[c] = cat_probs.get(c, 0.0) + p
        top_cat, top_cat_p = max(cat_probs.items(), key=lambda kv: kv[1])
        support = 1 - math.exp(-local_count / 25)  # more history => more confidence
        model_certainty = float(probs[0].max())
        confidence = min(0.97, 0.45 + 0.35 * top_cat_p * support + 0.15 * model_certainty)

        top_subtype = candidates[0][0]
        dow_f = float(factors.get("day_of_week", {}).get(str(day_of_week), 1.0))
        month_f = float(factors.get("month", {}).get(str(month), 1.0))
        hol_f = float(factors.get("holiday", 1.0)) if is_holiday else 1.0
        likely = [
            {
                "crime": s.replace("_", " ").capitalize(),
                "category": CATEGORY_LABELS.get(self.artifacts["subtype_category"].get(s, ""), ""),
                "share": round(float(p), 3),
                "expectedSeverity": round(float(e), 2),
            }
            for (s, p), e in zip(candidates, expected)
        ]
        explanation = self._explain(
            zone, hour, day_of_week, month, is_holiday, local_count, max_count, volume,
            dow_f, month_f, hol_f, exp_severity, sev_norm, base_risk, likely,
        )
        return {
            "predicted_category": CATEGORY_LABELS.get(top_cat, top_cat.title()),
            "predicted_subtype": top_subtype.replace("_", " ").title(),
            "expected_severity": round(exp_severity, 2),
            "confidence": round(confidence, 3),
            "risk_level": risk_level_for(combined),
            "base_risk": base_risk,
            "combined_risk": round(combined, 3),
            **explanation,
        }

    def _explain(self, zone, hour, day_of_week, month, is_holiday, local_count, max_count, volume,
                 dow_f, month_f, hol_f, exp_severity, sev_norm, base_risk, likely) -> Dict[str, Any]:
        """Why the score is what it is, in terms an officer can check."""
        t = self.artifacts.get("thresholds", {})
        zone_key = zone.get("zoneId", "")
        zone_total = int(self.artifacts.get("zone_totals", {}).get(zone_key, 0))
        years = 2
        drivers: List[Dict[str, Any]] = []

        def add(key: str, label: str, detail: str, effect: str, weight: float) -> None:
            drivers.append({"key": key, "label": label, "detail": detail, "effect": effect,
                            "weight": round(float(weight), 3)})

        add("history", "Incidents at this hour",
            f"{local_count} incidents recorded in this zone between {hour:02d}:00 and {(hour + 1) % 24:02d}:00 "
            f"over {years} years ({zone_total} in total for the zone).",
            "up" if volume >= 0.35 else "down", W_HISTORY * volume)
        if abs(dow_f - 1) >= 0.03:
            add("day", "Day of week", f"{DAY_NAMES[day_of_week]} see {_pct_change(dow_f)} incidents than an average day.",
                "up" if dow_f > 1 else "down", abs(dow_f - 1) * W_HISTORY * volume)
        if abs(month_f - 1) >= 0.03:
            add("month", "Month", f"{MONTH_NAMES[month - 1]} sees {_pct_change(month_f)} incidents than an average month.",
                "up" if month_f > 1 else "down", abs(month_f - 1) * W_HISTORY * volume)
        if is_holiday and hol_f > 1:
            add("holiday", "Public holiday", f"Holidays have historically seen {_pct_change(hol_f)} incidents than normal days.",
                "up", (hol_f - 1) * W_HISTORY * volume)
        if likely:
            top = likely[0]
            others = ", ".join(f"{l['crime'].lower()} ({round(l['share'] * 100)}%)" for l in likely[1:3])
            add("severity", "Likely crimes",
                f"Most likely {top['crime'].lower()} ({round(top['share'] * 100)}%)"
                + (f", then {others}" if others else "")
                + f". Expected severity {exp_severity:.1f} on a 1 to 4 scale.",
                "up" if sev_norm >= 0.4 else "down", W_SEVERITY * sev_norm)
        add("baseline", "Zone baseline", f"Long-run risk score for this zone is {base_risk:.2f} (0 to 1).",
            "up" if base_risk >= 0.5 else "down", W_BASELINE * base_risk)

        lighting = float(zone.get("lighting", 0.5))
        cctv = float(zone.get("cctvDensity", 0.3))
        crowd = float(zone.get("crowdBase", 1.0))
        police = float(zone.get("policeScore", 0.5))
        if "lighting_median" in t and lighting < t["lighting_median"]:
            add("lighting", "Street lighting", f"Lighting score {lighting:.2f} is below the area median of {t['lighting_median']:.2f}.",
                "up", 0.15 * (t["lighting_median"] - lighting))
        if "cctv_median" in t and cctv < t["cctv_median"]:
            add("cctv", "CCTV coverage", f"CCTV density {cctv:.2f} is below the area median of {t['cctv_median']:.2f}.",
                "up", 0.15 * (t["cctv_median"] - cctv))
        if "crowd_median" in t and crowd > t["crowd_median"]:
            add("crowd", "Crowding", "Usually busier than most zones, which gives cover for theft and snatching.",
                "up", 0.05 * (crowd - t["crowd_median"]))
        if "night_start" in t and (hour >= t["night_start"] or hour < t["night_end"]):
            add("night", "Night hours", f"{hour:02d}:00 falls in the night window ({t['night_start']:02d}:00 to {t['night_end']:02d}:00).",
                "up", 0.02)
        if police >= 0.7:
            add("police", "Police presence", f"Police presence score {police:.2f} is high for this area.", "down", 0.02)

        drivers.sort(key=lambda d: d["weight"], reverse=True)
        if local_count >= 100:
            basis = f"Strong history: {local_count} past incidents at this hour."
        elif local_count >= 25:
            basis = f"Moderate history: {local_count} past incidents at this hour."
        else:
            basis = f"Thin history: only {local_count} past incidents at this hour, so the zone baseline carries more weight."
        return {
            "drivers": drivers,
            "likely_crimes": likely,
            "components": {
                "history": round(W_HISTORY * volume, 3),
                "severity": round(W_SEVERITY * sev_norm, 3),
                "baseline": round(W_BASELINE * base_risk, 3),
            },
            "history": {"incidentsAtHour": int(local_count), "zoneTotal": zone_total, "years": years},
            "basis": basis,
        }

    def _fallback_prediction(self, zone: Dict[str, Any], hour: int) -> Dict[str, Any]:
        base_risk = float(zone.get("riskBase", 0.5))
        time_factor = 1.3 if (hour >= 22 or hour < 6) else 1.0
        adjusted = min(base_risk * time_factor, 1.0)
        category = "Violent Crimes" if adjusted >= 0.6 else "Property Crimes"
        drivers = [{"key": "baseline", "label": "Zone baseline",
                    "detail": f"Long-run risk score for this zone is {base_risk:.2f}.", "effect": "up" if base_risk >= 0.5 else "down",
                    "weight": round(base_risk, 3)}]
        if time_factor > 1:
            drivers.append({"key": "night", "label": "Night hours", "detail": "Night hours raise the estimate by 30%.",
                            "effect": "up", "weight": 0.1})
        return {
            "predicted_category": category,
            "predicted_subtype": None,
            "expected_severity": None,
            "confidence": 0.6,
            "risk_level": risk_level_for(adjusted),
            "base_risk": base_risk,
            "combined_risk": round(adjusted, 3),
            "drivers": drivers,
            "likely_crimes": [],
            "components": {"history": 0.0, "severity": 0.0, "baseline": round(adjusted, 3)},
            "history": {"incidentsAtHour": 0, "zoneTotal": 0, "years": 0},
            "basis": "The trained model is unavailable, so this is a simple estimate from the zone baseline and time of day.",
        }

    def generate_patrol_recommendations(self, zones: List[Dict[str, Any]], predictions: List[Dict[str, Any]],
                                        target_date: date, num_patrols: int = 10) -> List[Dict[str, Any]]:
        """One patrol per 2-hour window, covering the three zones that need it most.

        Checkpoints are placed on real incident clusters from the historical
        dataset for that window (not on zone corners), ordered into a short
        walking route, and every plan states why it was chosen.
        """
        from services.incidents import hotspots, order_route, route_length_km

        zone_dict = {z["id"]: z for z in zones}
        slot_preds: Dict[str, List[Dict[str, Any]]] = {}
        for p in predictions:
            slot_preds.setdefault(p.get("slot_label", "Unknown"), []).append(p)

        patrols = []
        for slot_name, sp in slot_preds.items():
            top = sorted(sp, key=lambda x: x.get("patrol_priority", 0), reverse=True)[:3]
            if not top:
                continue
            start, end = top[0].get("slot_start", "00:00"), top[0].get("slot_end", "02:00")
            first_hour = int(start.split(":")[0])
            hours = {first_hour, (first_hour + 1) % 24}

            assigned, stops, crimes, reasons = [], [], [], []
            for pred in top:
                z = zone_dict.get(pred["zone_id"], {})
                clat, clng = self._centroid(z)
                name = pred.get("zone_name", "Zone")
                pct = round(pred.get("combined_risk", 0) * 100)
                why = pred.get("top_driver") or ""
                assigned.append({
                    "zone_id": pred["zone_id"], "zone_name": name,
                    "risk_level": pred.get("risk_level", "Medium"),
                    "combined_risk": pred.get("combined_risk", 0),
                    "predicted_crime": pred.get("predicted_category", ""),
                    "likely_crimes": pred.get("likely_crimes", []),
                    "confidence": pred.get("confidence", 0.5), "center": [clat, clng],
                    "why": why,
                })
                reasons.append(f"{name}: {pred.get('risk_level', 'Medium')} risk ({pct}%). {why}".strip())
                for l in pred.get("likely_crimes", [])[:2]:
                    if l["crime"] not in crimes:
                        crimes.append(l["crime"])
                if not pred.get("likely_crimes") and pred.get("predicted_category") and pred["predicted_category"] not in crimes:
                    crimes.append(pred["predicted_category"])

                spots = hotspots(z.get("zoneId", ""), hours, limit=2)
                if not spots:
                    spots = [{"lat": clat, "lng": clng, "count": 0, "topCrime": None}]
                for j, spot in enumerate(spots, start=1):
                    detail = (f"{spot['count']} past incidents here between {start} and {end}"
                              + (f", mostly {spot['topCrime'].lower()}" if spot.get("topCrime") else "") + "."
                              if spot["count"] else "Zone centre (no incident cluster recorded for this window).")
                    stops.append({
                        "name": (f"{name}: {spot['topCrime'].lower()} cluster" if spot.get("topCrime") else f"{name}: hotspot {j}")
                        if spot["count"] else f"{name}: zone centre",
                        "detail": detail, "lat": spot["lat"], "lng": spot["lng"],
                        "zone": pred["zone_id"], "count": spot["count"],
                    })

            ordered = order_route(stops)
            checkpoints = [{"id": i, **{k: v for k, v in s.items() if k != "count"}, "incidents": s["count"]}
                           for i, s in enumerate(ordered, start=1)]
            route_coords = [[s["lat"], s["lng"]] for s in ordered]
            route_km = route_length_km(ordered)

            avg_risk = sum(a["combined_risk"] for a in assigned) / len(assigned)
            levels = [a["risk_level"] for a in assigned]
            if "Critical" in levels or avg_risk >= 0.55:
                officers, rule = 3, "a zone is Critical or the average risk is 55% or more"
            elif "High" in levels or avg_risk >= 0.42:
                officers, rule = 2, "a zone is High risk or the average risk is 42% or more"
            else:
                officers, rule = 1, "all zones are Medium or Low risk"

            reasons.insert(0, f"Covers {start} to {end}. These zones rank highest for this window on predicted risk, "
                              f"model confidence and gaps in lighting and CCTV.")
            reasons.append(f"{officers} officer{'s' if officers > 1 else ''} because {rule}.")
            reasons.append(f"Route: {len(ordered)} stops placed on past incident clusters, about {route_km} km between stops, "
                           f"starting at the busiest one.")

            end_date = target_date if end != "00:00" else date.fromordinal(target_date.toordinal() + 1)
            patrols.append({
                "name": f"AI Patrol - {slot_name}",
                "assigned_zones": assigned,
                "time_slot": slot_name,
                "start_time": f"{target_date}T{start}:00",
                "end_time": f"{end_date}T{end}:00",
                "predicted_crimes": crimes,
                "total_risk_score": round(avg_risk, 3),
                "recommended_officers": officers,
                "checkpoints": checkpoints,
                "route_coords": route_coords,
                "route_km": route_km,
                "reasons": reasons,
            })

        patrols.sort(key=lambda x: x["total_risk_score"], reverse=True)
        patrols = patrols[:num_patrols]
        for i, p in enumerate(patrols, start=1):
            p["patrol_id"] = i
            p["name"] = f"AI Patrol {i} - {p['time_slot']}"
        return patrols


@lru_cache(maxsize=1)
def get_engine() -> CrimePredictionEngine:
    """Lazily construct the engine (keeps cold starts fast for other routes)."""
    return CrimePredictionEngine()
