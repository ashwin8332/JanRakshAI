"""
Database seeding
================

* Zones are reference data and are always seeded from ``dataset/zones.json``
  when missing (the prediction engine needs them).
* A small, clearly-fictional demo data set (officers, complaints, FIRs,
  alerts) is added on an empty database unless ``SEED_DEMO_DATA=false``.

Both steps are idempotent and safe to run on every cold start.
"""

import json
import logging
import os
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from models import FIR, Alert, Complaint, PoliceOfficer, Zone

logger = logging.getLogger("janrakshai.seed")

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
ZONES_JSON = os.path.join(BACKEND_DIR, "dataset", "zones.json")


def seed_zones(db: Session) -> int:
    with open(ZONES_JSON, "r") as f:
        data = json.load(f)
    existing = {z for (z,) in db.query(Zone.zone_id).all()}
    created = 0
    for zd in data["zones"]:
        if zd["zone_id"] in existing:
            continue
        db.add(Zone(
            zone_id=zd["zone_id"],
            name=zd["name"],
            coords=zd["coords"],
            type=zd["type"].upper(),
            pop_density=zd["pop_density"],
            crowd_base=zd["crowd_base"],
            lighting=zd["lighting"],
            cctv_density=zd["cctv_density"],
            police_score=zd["police_score"],
            patrol_freq=zd["patrol_freq"],
            risk_base=zd["risk_base"],
            crime_rates=zd["base_crime_rates"],
        ))
        created += 1
    db.commit()
    return created


DEMO_OFFICERS = [
    ("a.deshmukh@janrakshai.demo", "Arjun Deshmukh", "Inspector", "MUM-1042", "ADMIN"),
    ("p.kulkarni@janrakshai.demo", "Priya Kulkarni", "Sub-Inspector", "MUM-2210", "OFFICER"),
    ("r.shaikh@janrakshai.demo", "Rahul Shaikh", "Head Constable", "MUM-3318", "OFFICER"),
    ("s.iyer@janrakshai.demo", "Sneha Iyer", "Constable", "MUM-4471", "OFFICER"),
    ("v.patil@janrakshai.demo", "Vikram Patil", "Constable", "MUM-4589", "OFFICER"),
]

DEMO_COMPLAINTS = [
    ("Theft", "Mobile phone snatched near the bus depot exit.", "Gorai_Depot", "HIGH", "OPEN"),
    ("Harassment", "Group of men harassing commuters near the market.", "Charkop_market", "HIGH", "INVESTIGATING"),
    ("Noise", "Loud music past midnight from a commercial building.", "lt_road_commercial", "LOW", "OPEN"),
    ("Vandalism", "Parked two-wheelers damaged overnight.", "Kajupada_slum", "MEDIUM", "OPEN"),
    ("Suspicious Activity", "Unattended bag reported near the station road.", "mandapeshwar_road", "MEDIUM", "RESOLVED"),
]

DEMO_FIRS = [
    ("Theft", "Gorai Depot bus stand", "Gorai_Depot", "Wallet and documents stolen from bag.", "Meera Joshi"),
    ("Burglary", "Residential flat, Charkop Sector 5", "Charkop_Sector_5", "House broken into while family was away.", "Anil Sawant"),
    ("Vehicle Theft", "LT Road parking lane", "lt_road_commercial", "Motorcycle stolen from parking lane.", "Farhan Qureshi"),
]

DEMO_ALERTS = [
    ("HOTSPOT", "Elevated property-crime risk forecast for Gorai Depot this evening.", "HIGH", "Gorai_Depot"),
    ("SYSTEM", "AI prediction engine refreshed with the latest model artifacts.", "LOW", None),
]


def seed_demo_data(db: Session) -> bool:
    if db.query(PoliceOfficer).first() is not None:
        return False
    zones = {z.zone_id: z for z in db.query(Zone).all()}
    now = datetime.utcnow()

    officers = []
    for email, name, rank, badge, role in DEMO_OFFICERS:
        o = PoliceOfficer(email=email, name=name, rank=rank, badge=badge, role=role, status="ACTIVE")
        db.add(o)
        officers.append(o)
    db.flush()

    for i, (ctype, desc, zone_key, priority, status) in enumerate(DEMO_COMPLAINTS, start=1):
        zone = zones.get(zone_key)
        db.add(Complaint(
            complaint_number=f"CMP-{i:05d}", type=ctype, description=desc,
            location=zone.name if zone else zone_key, zone_id=zone.id if zone else None,
            priority=priority, status=status, is_anonymous=i % 2 == 0,
            reporter_name=None if i % 2 == 0 else "Demo Citizen",
            handler_id=officers[1].id if status != "OPEN" else None,
            resolution="Area checked, bag belonged to a commuter." if status == "RESOLVED" else None,
            resolved_at=now - timedelta(hours=3) if status == "RESOLVED" else None,
            created_at=now - timedelta(hours=6 * i),
        ))

    for i, (itype, loc, zone_key, desc, complainant) in enumerate(DEMO_FIRS, start=1):
        zone = zones.get(zone_key)
        db.add(FIR(
            fir_number=f"FIR-{i:05d}", incident_type=itype,
            incident_date=now - timedelta(days=i), incident_time=f"{18 + i}:30",
            location=loc, description=desc, complainant_name=complainant,
            zone_id=zone.id if zone else None, status="FILED" if i != 2 else "UNDER_INVESTIGATION",
            registered_by_id=officers[0].id, assigned_to_id=officers[2].id if i == 2 else None,
            created_at=now - timedelta(days=i),
        ))

    for atype, msg, priority, zone_key in DEMO_ALERTS:
        zone = zones.get(zone_key) if zone_key else None
        db.add(Alert(type=atype, message=msg, priority=priority, zone_id=zone.id if zone else None))

    db.commit()
    return True


def seed_all(db: Session) -> None:
    created = seed_zones(db)
    if created:
        logger.info("Seeded %d zones", created)
    if os.getenv("SEED_DEMO_DATA", "true").lower() in ("1", "true", "yes"):
        if seed_demo_data(db):
            logger.info("Seeded demo officers, complaints, FIRs and alerts")
