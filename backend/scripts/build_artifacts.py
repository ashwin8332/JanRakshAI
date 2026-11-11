"""
Build lightweight runtime artifacts for the crime prediction engine.
====================================================================

The API runs as a serverless function, so it must not depend on pandas or
scikit-learn at runtime (they add ~270 MB to the bundle). This script is run
offline (whenever the dataset or model is retrained) and compiles everything
the engine needs into ``dataset/model_artifacts.json``:

* label-encoder vocabularies (replaces ``label_encoders.joblib``)
* feature thresholds used during training (medians from the EDA notebook)
* monthly climate averages, temporal intensity factors
* per-zone / per-hour crime subtype frequencies
* the dataset summary served by ``/api/hotspots/crimes/summary``

Usage (from ``backend/``)::

    pip install pandas joblib scikit-learn
    python scripts/build_artifacts.py
"""

import json
import os
import sys

import joblib
import numpy as np
import pandas as pd

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATASET_DIR = os.path.join(BACKEND_DIR, "dataset")


def _factor(series: pd.Series) -> dict:
    """Relative intensity of each bucket versus the mean bucket."""
    mean = series.mean()
    return {str(k): round(float(v / mean), 4) for k, v in series.items()}


def main() -> int:
    df = pd.read_csv(os.path.join(DATASET_DIR, "crime_dataset.csv"))
    encoders = joblib.load(os.path.join(DATASET_DIR, "label_encoders.joblib"))

    vocab = {}
    for name, enc in encoders.items():
        vocab[name] = [None if (isinstance(c, float) and np.isnan(c)) else str(c) for c in enc.classes_]

    # Thresholds exactly as computed in EDA.ipynb (medians over the dataset)
    thresholds = {
        "lighting_median": float(df["lighting_score"].median()),
        "cctv_median": float(df["cctv_density"].median()),
        "crowd_median": float(df["crowd_level"].median()),
        "night_start": 20,
        "night_end": 6,
        "peak_start": 18,
        "peak_end": 23,
    }

    climate = (
        df.groupby("month")[["temperature", "humidity"]].mean().round(1)
        .to_dict(orient="index")
    )
    climate = {str(m): v for m, v in climate.items()}

    days = df["timestamp"].str.slice(0, 10).nunique()
    hol = df.groupby("is_holiday")["timestamp"].apply(lambda s: len(s) / s.str.slice(0, 10).nunique())
    factors = {
        "day_of_week": _factor(df.groupby("day_of_week").size()),
        "month": _factor(df.groupby("month").size()),
        "holiday": round(float(hol.get(1, hol.mean()) / hol.get(0, hol.mean())), 4),
    }

    # Per zone, per hour subtype counts
    zone_hour = {}
    for (zone, hour), g in df.groupby(["zone_id", "hour"]):
        zone_hour.setdefault(zone, {})[str(hour)] = g["subtype"].value_counts().to_dict()
    zone_totals = df.groupby("zone_id").size()
    zone_hour_counts = df.groupby(["zone_id", "hour"]).size()

    subtype_category = df.groupby("subtype")["category"].first().to_dict()
    subtype_severity = df.groupby("subtype")["severity"].mean().round(3).to_dict()
    global_hour = df.groupby(["hour", "subtype"]).size()
    global_hour_dist = {}
    for (hour, subtype), n in global_hour.items():
        global_hour_dist.setdefault(str(hour), {})[subtype] = int(n)

    by_zone = df.groupby("zone_id")["severity"].agg(["count", "mean"])
    summary = {
        "totalCrimes": int(len(df)),
        "byCategory": {k: int(v) for k, v in df["category"].value_counts().items()},
        "byZone": {
            z: {"count": int(r["count"]), "avgSeverity": round(float(r["mean"]), 2)}
            for z, r in by_zone.iterrows()
        },
        "byHour": {str(k): int(v) for k, v in df.groupby("hour").size().items()},
        "bySeverity": {str(k): int(v) for k, v in df.groupby("severity").size().items()},
        "byWeather": {k: int(v) for k, v in df["weather"].value_counts().items()},
        "dateRange": {"from": df["timestamp"].min(), "to": df["timestamp"].max()},
    }

    artifacts = {
        "version": "2.0",
        "trained_on": {"rows": int(len(df)), "days": int(days)},
        "vocab": vocab,
        "thresholds": thresholds,
        "climate": climate,
        "factors": factors,
        "zone_hour_subtypes": zone_hour,
        "zone_totals": {k: int(v) for k, v in zone_totals.items()},
        "max_zone_hour_count": int(zone_hour_counts.max()),
        "global_hour_subtypes": global_hour_dist,
        "subtype_category": subtype_category,
        "subtype_severity": subtype_severity,
        "summary": summary,
    }

    out = os.path.join(DATASET_DIR, "model_artifacts.json")
    with open(out, "w") as f:
        json.dump(artifacts, f, separators=(",", ":"), default=int)
    print(f"Wrote {out} ({os.path.getsize(out) / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
