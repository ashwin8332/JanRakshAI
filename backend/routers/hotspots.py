"""Hotspots Router – SQLAlchemy"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
import os, json

from database import get_db
from models import Zone

router = APIRouter(prefix="/api/hotspots", tags=["hotspots"])

DATASET_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "dataset")


@router.get("/data")
def get_hotspot_data(db: Session = Depends(get_db)):
    """Zone-based hotspot data for heatmap"""
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    hotspots = []
    for z in zones:
        coords = z.coords or []
        if coords:
            center_lat = sum(c[0] for c in coords) / len(coords)
            center_lng = sum(c[1] for c in coords) / len(coords)
        else:
            center_lat, center_lng = 19.08, 72.88
        hotspots.append({
            "zoneId": z.zone_id,
            "name": z.name,
            "lat": center_lat,
            "lng": center_lng,
            "riskBase": z.risk_base,
            "riskScore": z.risk_score or z.risk_base,
            "type": z.type,
            "crimeRates": z.crime_rates or {},
            "coords": coords,
        })
    return hotspots


@router.get("/all-coordinates")
def get_all_coordinates(db: Session = Depends(get_db)):
    zones = db.query(Zone).all()
    result = []
    for z in zones:
        coords = z.coords or []
        for c in coords:
            result.append({"lat": c[0], "lng": c[1], "zone": z.name, "risk": z.risk_base})
    return result


@router.get("/crimes")
def get_crimes():
    """Return crime dataset records"""
    csv_path = os.path.join(DATASET_DIR, "crime_dataset.csv")
    if not os.path.exists(csv_path):
        return []
    import pandas as pd
    df = pd.read_csv(csv_path)
    return df.head(500).to_dict(orient="records")


@router.get("/crimes/summary")
def get_crimes_summary():
    csv_path = os.path.join(DATASET_DIR, "crime_dataset.csv")
    if not os.path.exists(csv_path):
        return {"total": 0, "categories": {}}
    import pandas as pd
    df = pd.read_csv(csv_path)
    category_col = None
    for col in ["crime_category", "Category", "category", "crime_type"]:
        if col in df.columns:
            category_col = col
            break
    categories = {}
    if category_col:
        categories = df[category_col].value_counts().to_dict()
    return {"total": len(df), "categories": categories}


@router.get("/stats")
def get_hotspot_stats(db: Session = Depends(get_db)):
    total_zones = db.query(func.count(Zone.id)).scalar() or 0
    high_risk = db.query(func.count(Zone.id)).filter(Zone.risk_base >= 0.6).scalar() or 0
    medium_risk = db.query(func.count(Zone.id)).filter(
        Zone.risk_base >= 0.3, Zone.risk_base < 0.6
    ).scalar() or 0
    low_risk = db.query(func.count(Zone.id)).filter(Zone.risk_base < 0.3).scalar() or 0
    return {
        "totalZones": total_zones,
        "highRisk": high_risk,
        "mediumRisk": medium_risk,
        "lowRisk": low_risk,
    }
