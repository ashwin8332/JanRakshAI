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
import random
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
        """Deterministic climatological weather for a date (same answer every call)."""
        rng = random.Random(check_date.toordinal())
        m = check_date.month
        if m in (6, 7, 8, 9):
            return rng.choices(["rain", "clear"], weights=[0.6, 0.4])[0]
        if m in (12, 1, 2):
            return rng.choices(["clear", "fog"], weights=[0.6, 0.4])[0]
        if m in (3, 4, 5):
            return rng.choices(["clear", "heatwave"], weights=[0.7, 0.3])[0]
        return "clear"

    # ─── Helpers ────────────────────────────────────────

    def _encode(self, name: str, value: Optional[str]) -> float:
        idx = self._vocab_index.get(name, {}).get(value)
        return float(idx) if idx is not None else float("nan")

    @staticmethod
    def _centroid(zone: Dict[str, Any]) -> Tuple[float, float]:
        coords = zone.get("coords") or []
        if not coords:
            return 19.23, 72.85
        return (
            sum(c[0] for c in coords) / len(coords),
            sum(c[1] for c in coords) / len(coords),
        )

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
        return {
            "predicted_category": CATEGORY_LABELS.get(top_cat, top_cat.title()),
            "predicted_subtype": top_subtype.replace("_", " ").title(),
            "expected_severity": round(exp_severity, 2),
            "confidence": round(confidence, 3),
            "risk_level": risk_level_for(combined),
            "base_risk": base_risk,
            "combined_risk": round(combined, 3),
        }

    def _fallback_prediction(self, zone: Dict[str, Any], hour: int) -> Dict[str, Any]:
        base_risk = float(zone.get("riskBase", 0.5))
        time_factor = 1.3 if (hour >= 22 or hour < 6) else 1.0
        adjusted = min(base_risk * time_factor, 1.0)
        category = "Violent Crimes" if adjusted >= 0.6 else "Property Crimes"
        return {
            "predicted_category": category,
            "predicted_subtype": None,
            "expected_severity": None,
            "confidence": 0.6,
            "risk_level": risk_level_for(adjusted),
            "base_risk": base_risk,
            "combined_risk": round(adjusted, 3),
        }

    def generate_patrol_recommendations(self, zones: List[Dict[str, Any]], predictions: List[Dict[str, Any]],
                                        target_date: date, num_patrols: int = 10) -> List[Dict[str, Any]]:
        zone_dict = {z["id"]: z for z in zones}
        slot_preds: Dict[str, List[Dict[str, Any]]] = {}
        for p in predictions:
            slot_preds.setdefault(p.get("slot_label", "Unknown"), []).append(p)

        patrols = []
        for slot_name, sp in slot_preds.items():
            top = sorted(sp, key=lambda x: x.get("patrol_priority", 0), reverse=True)[:3]
            if not top:
                continue
            assigned, checkpoints, route_coords, crimes, risk = [], [], [], [], 0.0
            for pred in top:
                z = zone_dict.get(pred["zone_id"], {})
                coords = z.get("coords") or [[19.23, 72.85]]
                clat, clng = self._centroid(z)
                assigned.append({
                    "zone_id": pred["zone_id"], "zone_name": pred.get("zone_name", ""),
                    "risk_level": pred.get("risk_level", "Medium"),
                    "predicted_crime": pred.get("predicted_category", ""),
                    "confidence": pred.get("confidence", 0.5), "center": [clat, clng],
                })
                if pred.get("predicted_category") and pred["predicted_category"] not in crimes:
                    crimes.append(pred["predicted_category"])
                risk += pred.get("patrol_priority", 0.5)
                for j, c in enumerate(coords[:3]):
                    checkpoints.append({
                        "id": len(checkpoints) + 1,
                        "name": f"{pred.get('zone_name', 'Zone')} - Point {j + 1}",
                        "lat": c[0], "lng": c[1], "zone": pred["zone_id"],
                    })
                    route_coords.append([c[0], c[1]])

            start, end = top[0].get("slot_start", "00:00"), top[0].get("slot_end", "02:00")
            end_date = target_date if end != "00:00" else date.fromordinal(target_date.toordinal() + 1)
            avg_risk = risk / len(top)
            patrols.append({
                "name": f"AI Patrol - {slot_name}",
                "assigned_zones": assigned,
                "time_slot": slot_name,
                "start_time": f"{target_date}T{start}:00",
                "end_time": f"{end_date}T{end}:00",
                "predicted_crimes": crimes,
                "total_risk_score": round(avg_risk, 3),
                "recommended_officers": 3 if avg_risk >= 0.7 else 2 if avg_risk >= 0.5 else 1,
                "checkpoints": checkpoints,
                "route_coords": route_coords,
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
