"""
Crime Prediction & Patrol Generation Router – SQLAlchemy
========================================================
Preserves the full CrimePredictionEngine, rewrites DB calls to use SQLAlchemy
"""

from fastapi import APIRouter, HTTPException, Query, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel, ConfigDict
from typing import List, Optional, Dict, Any
from datetime import datetime, date, timedelta
import os, sys, json, numpy as np, pandas as pd, joblib, holidays

from database import get_db
from models import Zone, Patrol, PoliceOfficer, PatrolStatus

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.dirname(SCRIPT_DIR)
MODELS_DIR = os.path.join(BACKEND_DIR, "models")
DATASET_DIR = os.path.join(BACKEND_DIR, "dataset")

router = APIRouter(prefix="/api/predictions", tags=["predictions"])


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

class ZonePredictionRequest(BaseModel):
    zone_id: str
    date: str
    hour: int

# ============== Prediction Engine ==============

class CrimePredictionEngine:
    """
    Crime prediction engine using trained ML models
    """
    
    SEASON_MAP = {
        1: 'winter', 2: 'winter', 3: 'spring',
        4: 'spring', 5: 'spring', 6: 'summer',
        7: 'summer', 8: 'summer', 9: 'fall',
        10: 'fall', 11: 'fall', 12: 'winter'
    }
    
    LIGHTING_THRESHOLD = 0.4
    CCTV_THRESHOLD = 0.3
    TIME_SLOTS = [
        ("00:00","02:00","Late Night 1"),("02:00","04:00","Late Night 2"),
        ("04:00","06:00","Early Morning"),("06:00","08:00","Morning Rush"),
        ("08:00","10:00","Mid Morning"),("10:00","12:00","Late Morning"),
        ("12:00","14:00","Afternoon 1"),("14:00","16:00","Afternoon 2"),
        ("16:00","18:00","Evening Rush"),("18:00","20:00","Early Night"),
        ("20:00","22:00","Night 1"),("22:00","00:00","Night 2"),
    ]

    def __init__(self):
        self.model = None
        self.target_encoder = None
        self.onehot_encoder = None
        self.scaler = None
        self.zone_stats = {}
        self.metadata = {}
        self.feature_names = []
        self.classes = []
        self.use_xgboost = False
        self.label_encoders = {}
        self.label_offset = 1
        self.india_holidays = holidays.India(years=range(2024, 2028))
        self._load_models()

    def _load_models(self):
        # Try loading XGBoost model from dataset directory first
        xgb_model_path = os.path.join(DATASET_DIR, "xgboost_crime_model.joblib")
        xgb_features_path = os.path.join(DATASET_DIR, "model_features.json")
        xgb_encoders_path = os.path.join(DATASET_DIR, "label_encoders.joblib")
        
        if os.path.exists(xgb_model_path):
            try:
                self.model = joblib.load(xgb_model_path)
                self.use_xgboost = True
                
                if os.path.exists(xgb_features_path):
                    with open(xgb_features_path) as f:
                        meta = json.load(f)
                        self.feature_names = meta.get("features", [])
                        self.label_offset = meta.get("label_offset", 1)
                        self.classes = list(range(meta.get("num_classes", 4)))
                
                if os.path.exists(xgb_encoders_path):
                    self.label_encoders = joblib.load(xgb_encoders_path)
                else:
                    self.label_encoders = {}
                
                print(f"[OK] XGBoost crime model loaded ({len(self.feature_names)} features)")
                return
            except Exception as e:
                print(f"[WARN] Failed to load XGBoost model: {e}")
        
        # Fallback to original model format
        self.use_xgboost = False
        try:
            paths = {
                "model": os.path.join(MODELS_DIR, "best_model.pkl"),
                "target_enc": os.path.join(MODELS_DIR, "target_encoder.pkl"),
                "onehot_enc": os.path.join(MODELS_DIR, "onehot_encoder.pkl"),
                "scaler": os.path.join(MODELS_DIR, "scaler.pkl"),
            }
            if not all(os.path.exists(p) for p in paths.values()):
                print("[INFO] ML artifacts not found in backend/models; prediction engine running in fallback mode")
                return
            self.model = joblib.load(paths["model"])
            self.target_encoder = joblib.load(paths["target_enc"])
            self.onehot_encoder = joblib.load(paths["onehot_enc"])
            self.scaler = joblib.load(paths["scaler"])
            zone_stats_path = os.path.join(MODELS_DIR, "zone_stats.json")
            if os.path.exists(zone_stats_path):
                with open(zone_stats_path) as f:
                    self.zone_stats = json.load(f)
            metadata_path = os.path.join(MODELS_DIR, "model_metadata.json")
            if os.path.exists(metadata_path):
                with open(metadata_path) as f:
                    self.metadata = json.load(f)
                    self.feature_names = self.metadata.get("feature_names", [])
                    self.classes = self.metadata.get("classes", [])
            print("[OK] Crime prediction models loaded successfully")
        except Exception as e:
            print(f"[INFO] Failed to initialize prediction models, using fallback mode: {e}")
            self.model = None

    def is_holiday(self, check_date: date):
        name = self.india_holidays.get(check_date)
        return (name is not None, name)

    def get_weather_for_date(self, check_date: date) -> str:
        m = check_date.month
        if m in [6,7,8,9]:
            return np.random.choice(["rain","cloudy","storm"], p=[0.5,0.35,0.15])
        elif m in [12,1,2]:
            return np.random.choice(["clear","fog","cloudy"], p=[0.5,0.3,0.2])
        return np.random.choice(["clear","cloudy"], p=[0.7,0.3])

    def _cyclical_encode(self, value, period):
        return np.sin(2*np.pi*value/period), np.cos(2*np.pi*value/period)

    def _get_zone_stats(self, zone_id):
        return self.zone_stats.get(zone_id, {
            "zone_risk_score":0.01,"zone_severity_mean":2.0,
            "zone_crowd_mean":1.0,"zone_crime_diversity":0.5
        })

    def _transform_features(self, raw):
        t = {}
        hour = raw.get("hour",12)
        t["hour_sin"], t["hour_cos"] = self._cyclical_encode(hour, 24)
        t["day_of_week_sin"], t["day_of_week_cos"] = self._cyclical_encode(raw.get("day_of_week",0), 7)
        t["month_sin"], t["month_cos"] = self._cyclical_encode(raw.get("month",1), 12)
        t["is_weekend"] = int(raw.get("is_weekend",0))
        t["is_holiday"] = int(raw.get("is_holiday",0))
        severity = raw.get("severity",2)
        t["severity"] = severity
        zs = self._get_zone_stats(raw.get("zone_id",""))
        t["zone_risk_score"] = zs["zone_risk_score"]
        t["zone_severity_mean"] = zs["zone_severity_mean"]
        t["zone_crowd_mean"] = zs["zone_crowd_mean"]
        t["zone_crime_diversity"] = zs["zone_crime_diversity"]
        t["pop_density_log"] = np.log1p(raw.get("pop_density",10000))
        t["crowd_level"] = raw.get("crowd_level",1.0)
        t["lighting_score"] = raw.get("lighting_score",0.5)
        t["cctv_density"] = raw.get("cctv_density",0.3)
        t["low_lighting"] = int(t["lighting_score"] < self.LIGHTING_THRESHOLD)
        t["low_cctv"] = int(t["cctv_density"] < self.CCTV_THRESHOLD)
        t["severity_x_crowd"] = severity * t["crowd_level"]
        t["severity_x_lighting"] = severity * t["lighting_score"]
        t["severity_x_cctv"] = severity * t["cctv_density"]
        t["severity_x_hour_sin"] = severity * t["hour_sin"]
        t["severity_x_hour_cos"] = severity * t["hour_cos"]
        if self.onehot_encoder:
            try:
                names = self.onehot_encoder.get_feature_names_out(["weather","season"])
                cat = pd.DataFrame({"weather":[raw.get("weather","clear")],"season":[raw.get("season","summer")]})
                vals = self.onehot_encoder.transform(cat)[0]
                for i, n in enumerate(names):
                    t[n] = vals[i]
            except:
                pass
        return t

    def predict_for_zone(self, zone, hour, day_of_week, month, is_holiday=0, weather="clear"):
        if self.model is None:
            return self._mock_prediction(zone, hour)
        
        # Use XGBoost model with direct features
        if self.use_xgboost:
            return self._xgboost_prediction(zone, hour, day_of_week, month, is_holiday, weather)
        
        raw = {
            "hour":hour,"day_of_week":day_of_week,"is_weekend":1 if day_of_week>=5 else 0,
            "month":month,"zone_id":zone.get("zoneId",""),"severity":2,
            "season":self.SEASON_MAP[month],"weather":weather,"is_holiday":is_holiday,
            "pop_density":zone.get("popDensity",10000),"crowd_level":zone.get("crowdBase",1.0),
            "lighting_score":zone.get("lighting",0.5),"cctv_density":zone.get("cctvDensity",0.3),
        }
        transformed = self._transform_features(raw)
        df = pd.DataFrame([transformed])
        for f in self.feature_names:
            if f not in df.columns:
                df[f] = 0
        if self.feature_names:
            df = df[self.feature_names]
        try:
            pred_encoded = self.model.predict(df)[0]
            confidence = float(max(self.model.predict_proba(df)[0])) if hasattr(self.model,"predict_proba") else 0.7
            predicted_category = self.target_encoder.inverse_transform([pred_encoded])[0] if self.target_encoder else str(pred_encoded)
            base_risk = zone.get("riskBase",0.5)
            combined = confidence*0.6 + base_risk*0.4
            risk = "Critical" if combined>=0.5 else "High" if combined>=0.4 else "Medium" if combined>=0.25 else "Low"
            return {"predicted_category":predicted_category,"confidence":confidence,"risk_level":risk,"base_risk":base_risk,"combined_risk":combined}
        except Exception as e:
            print(f"Prediction error: {e}")
            return self._mock_prediction(zone, hour)

    def _mock_prediction(self, zone, hour):
        base_risk = zone.get("riskBase",0.5)
        time_factor = 1.3 if (hour>=22 or hour<6) else 1.0
        adjusted = min(base_risk*time_factor, 1.0)
        if adjusted>=0.6:
            cat = np.random.choice(["Property Crimes","Violent Crimes"], p=[0.6,0.4])
            risk = "High"
        elif adjusted>=0.4:
            cat = np.random.choice(["Property Crimes","White-Collar Crimes"], p=[0.7,0.3])
            risk = "Medium"
        else:
            cat = "Property Crimes"
            risk = "Low"
        return {"predicted_category":cat,"confidence":0.65+np.random.random()*0.2,"risk_level":risk,"base_risk":base_risk,"combined_risk":adjusted}

    def generate_patrol_recommendations(self, zones, predictions, target_date, num_patrols=10):
        zone_dict = {z.get("id",z.get("zoneId")):z for z in zones}
        slot_preds = {}
        for p in predictions:
            s = p.get("slot_label","Unknown")
            slot_preds.setdefault(s,[]).append(p)
        for s in slot_preds:
            slot_preds[s].sort(key=lambda x:x.get("patrol_priority",0), reverse=True)
        patrols = []
        pid = 1
        for slot_name, sp in slot_preds.items():
            if pid > num_patrols:
                break
            top = sp[:3]
            if not top:
                continue
            assigned, checkpoints, route_coords, crimes, risk = [], [], [], set(), 0
            for pred in top:
                zid = pred.get("zone_id")
                z = zone_dict.get(zid,{})
                coords = z.get("coords",[[19.23,72.85]])
                clat = sum(c[0] for c in coords)/len(coords) if coords else 19.23
                clng = sum(c[1] for c in coords)/len(coords) if coords else 72.85
                assigned.append({"zone_id":zid,"zone_name":pred.get("zone_name",""),"risk_level":pred.get("risk_level","Medium"),
                                 "predicted_crime":pred.get("predicted_category",""),"confidence":pred.get("confidence",0.5),"center":[clat,clng]})
                crimes.add(pred.get("predicted_category",""))
                risk += pred.get("patrol_priority",0.5)
                for j,c in enumerate(coords[:3]):
                    checkpoints.append({"id":len(checkpoints)+1,"name":f"{pred.get('zone_name','Zone')} - Point {j+1}","lat":c[0],"lng":c[1],"zone":zid})
                    route_coords.append(c)
            patrols.append(PatrolRecommendation(
                patrol_id=pid, name=f"AI Patrol {pid} - {slot_name}", assigned_zones=assigned,
                time_slot=slot_name, start_time=f"{target_date}T{top[0].get('slot_start','00:00')}:00",
                end_time=f"{target_date}T{top[0].get('slot_end','02:00')}:00",
                predicted_crimes=list(crimes), total_risk_score=round(risk/len(top),3),
                recommended_officers=2 if risk>1.5 else 1, checkpoints=checkpoints, route_coords=route_coords
            ))
            pid += 1
        patrols.sort(key=lambda x:x.total_risk_score, reverse=True)
        return patrols[:num_patrols]


prediction_engine = CrimePredictionEngine()


# ─── Endpoints ──────────────────────────────────────────

@router.get("/day/{date_str}", response_model=DayPredictionResponse)
def get_day_predictions(date_str: str, num_patrols: int = Query(10, ge=1, le=20), db: Session = Depends(get_db)):
    target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    day_of_week = target_date.weekday()
    month = target_date.month
    is_hol, hol_name = prediction_engine.is_holiday(target_date)
    weather = prediction_engine.get_weather_for_date(target_date)
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    if not zones:
        raise HTTPException(status_code=404, detail="No zones found. Please seed zones first.")

    all_predictions, time_slots_data, high_risk = [], [], 0
    for ss, se, sl in prediction_engine.TIME_SLOTS:
        hour = int(ss.split(":")[0])
        slot_preds = []
        for z in zones:
            zd = {"id":z.id,"zoneId":z.zone_id,"name":z.name,"type":z.type,"popDensity":z.pop_density,
                  "crowdBase":z.crowd_base,"lighting":z.lighting,"cctvDensity":z.cctv_density,"riskBase":z.risk_base,
                  "coords":z.coords or [[19.23,72.85]]}
            pred = prediction_engine.predict_for_zone(zd, hour, day_of_week, month, 1 if is_hol else 0, weather)
            pp = pred["confidence"]*0.5 + pred["base_risk"]*0.3 + (1-z.lighting)*0.1 + (1-z.cctv_density)*0.1
            pd_item = {"slot_start":ss,"slot_end":se,"slot_label":sl,"zone_id":z.id,"zone_name":z.name,
                        "zone_type":z.type,"predicted_category":pred["predicted_category"],
                        "confidence":round(pred["confidence"],3),"risk_level":pred["risk_level"],
                        "base_risk":round(pred["base_risk"],3),"patrol_priority":round(pp,3)}
            slot_preds.append(pd_item)
            all_predictions.append(pd_item)
            if pred["risk_level"] in ["High","Critical"]:
                high_risk += 1
        slot_preds.sort(key=lambda x:x["patrol_priority"], reverse=True)
        time_slots_data.append({"slot_start":ss,"slot_end":se,"slot_label":sl,"hour":hour,
                                "predictions":slot_preds[:5],
                                "high_risk_zones":[p for p in slot_preds if p["risk_level"] in ["High","Critical"]]})

    zdicts = [{"id":z.id,"zoneId":z.zone_id,"name":z.name,"coords":z.coords or [[19.23,72.85]]} for z in zones]
    recs = prediction_engine.generate_patrol_recommendations(zdicts, all_predictions, target_date, num_patrols)
    return DayPredictionResponse(
        date=date_str, is_holiday=is_hol, holiday_name=hol_name, weather=weather,
        total_predictions=len(all_predictions), high_risk_count=high_risk,
        time_slots=time_slots_data, patrol_recommendations=recs,
        model_info={"model_type":"CatBoost/XGBoost Ensemble","version":"1.0",
                    "last_trained":prediction_engine.metadata.get("training_date","Unknown")}
    )


@router.post("/generate-patrols")
def generate_and_save_patrols(
    date_str: str = Query(...), num_patrols: int = Query(10, ge=1, le=20),
    auto_assign_officers: bool = Query(False), db: Session = Depends(get_db)
):
    target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    day_of_week = target_date.weekday()
    month = target_date.month
    is_hol, _ = prediction_engine.is_holiday(target_date)
    weather = prediction_engine.get_weather_for_date(target_date)
    zones = db.query(Zone).order_by(Zone.risk_base.desc()).all()
    if not zones:
        raise HTTPException(status_code=404, detail="No zones found")

    all_predictions = []
    for ss, se, sl in prediction_engine.TIME_SLOTS:
        hour = int(ss.split(":")[0])
        for z in zones:
            zd = {"id":z.id,"zoneId":z.zone_id,"name":z.name,"type":z.type,"popDensity":z.pop_density,
                  "crowdBase":z.crowd_base,"lighting":z.lighting,"cctvDensity":z.cctv_density,"riskBase":z.risk_base,
                  "coords":z.coords or [[19.23,72.85]]}
            pred = prediction_engine.predict_for_zone(zd, hour, day_of_week, month, 1 if is_hol else 0, weather)
            pp = pred["confidence"]*0.5 + pred["base_risk"]*0.3 + (1-z.lighting)*0.1 + (1-z.cctv_density)*0.1
            all_predictions.append({"slot_start":ss,"slot_end":se,"slot_label":sl,"zone_id":z.id,"zone_name":z.name,
                                     "zone_type":z.type,"predicted_category":pred["predicted_category"],
                                     "confidence":pred["confidence"],"risk_level":pred["risk_level"],
                                     "base_risk":pred["base_risk"],"patrol_priority":pp})

    zdicts = [{"id":z.id,"zoneId":z.zone_id,"name":z.name,"coords":z.coords or [[19.23,72.85]]} for z in zones]
    recs = prediction_engine.generate_patrol_recommendations(zdicts, all_predictions, target_date, num_patrols)
    count = db.query(Patrol).count()
    created = []
    for i, rec in enumerate(recs):
        pn = f"AI-{date_str.replace('-','')}-{str(count+i+1).zfill(2)}"
        primary_zone_id = rec.assigned_zones[0]["zone_id"] if rec.assigned_zones else None
        patrol = Patrol(
            patrol_number=pn, status=PatrolStatus.ACTIVE.value,
            scheduled_start=datetime.fromisoformat(rec.start_time),
            scheduled_end=datetime.fromisoformat(rec.end_time),
            route_data={"ai_generated":True,"prediction_date":date_str,"time_slot":rec.time_slot,
                        "assigned_zones":rec.assigned_zones,"predicted_crimes":rec.predicted_crimes,
                        "risk_score":rec.total_risk_score,"route_coords":rec.route_coords},
            checkpoints=[{"id":cp["id"],"name":cp["name"],"lat":cp["lat"],"lng":cp["lng"],"zone":cp["zone"]} for cp in rec.checkpoints],
            total_checkpoints=len(rec.checkpoints), zone_id=primary_zone_id,
        )
        db.add(patrol)
        db.flush()
        created.append({"id":patrol.id,"patrolNumber":pn,"time_slot":rec.time_slot,"risk_score":rec.total_risk_score})
    db.commit()
    return {"success":True,"message":f"Generated {len(created)} AI-powered patrols","date":date_str,"patrols":created}


@router.get("/zone/{zone_id}/timeline")
def get_zone_timeline(zone_id: str, date_str: Optional[str] = None, db: Session = Depends(get_db)):
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    target_date = datetime.strptime(date_str, "%Y-%m-%d").date() if date_str else date.today()
    is_hol, hol_name = prediction_engine.is_holiday(target_date)
    weather = prediction_engine.get_weather_for_date(target_date)
    zd = {"id":zone.id,"zoneId":zone.zone_id,"name":zone.name,"type":zone.type,"popDensity":zone.pop_density,
          "crowdBase":zone.crowd_base,"lighting":zone.lighting,"cctvDensity":zone.cctv_density,"riskBase":zone.risk_base}
    timeline = []
    for hour in range(24):
        pred = prediction_engine.predict_for_zone(zd, hour, target_date.weekday(), target_date.month, 1 if is_hol else 0, weather)
        timeline.append({"hour":hour,"time":f"{hour:02d}:00","predicted_category":pred["predicted_category"],
                         "confidence":round(pred["confidence"],3),"risk_level":pred["risk_level"],
                         "combined_risk":round(pred["combined_risk"],3)})
    return {"zone_id":zone.id,"zone_name":zone.name,"date":str(target_date),
            "is_holiday":is_hol,"holiday_name":hol_name,"weather":weather,"timeline":timeline}


@router.get("/stats")
def get_prediction_stats():
    return {
        "engine_status":"active" if prediction_engine.model else "fallback",
        "model_loaded":prediction_engine.model is not None,
        "model_type":prediction_engine.metadata.get("best_model","Unknown"),
        "feature_count":len(prediction_engine.feature_names),
        "classes":prediction_engine.classes,
        "time_slots":len(prediction_engine.TIME_SLOTS),
        "zone_stats_loaded":len(prediction_engine.zone_stats)>0,
    }
