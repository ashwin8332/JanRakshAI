"""
Database seeding
================

* Zones are reference data and are always seeded from ``dataset/zones.json``
  when missing (the prediction engine needs them).
* A small, clearly-fictional demo data set (officers, complaints, FIRs,
  alerts) is added on an empty database unless ``SEED_DEMO_DATA=false``.
  Demo accounts (``*@janrakshai.demo``) can sign in with ``DEMO_PASSWORD``
  only while demo mode is on; turning it off revokes their passwords.
* ``ADMIN_EMAIL`` + ``ADMIN_PASSWORD`` bootstrap (or reset) a real admin.

Both steps are idempotent and safe to run on every cold start.
"""

import json
import logging
import os
import uuid
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from models import FIR, Alert, Complaint, Patrol, PoliceOfficer, Zone

logger = logging.getLogger("janrakshai.seed")

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))

# Seeded rows get deterministic ids. Without a shared database each serverless
# instance seeds its own SQLite copy; stable ids keep sessions and links valid
# no matter which instance serves a request.
_NS = uuid.UUID("6f1c2b8e-3d4a-4f5b-9c7d-2a1e0b9c8d7f")


def stable_id(kind: str, key: str) -> str:
    return str(uuid.uuid5(_NS, f"{kind}:{key}"))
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
            id=stable_id("zone", zd["zone_id"]),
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


def _demo_checkpoints(zone, zone_key: str, hour: int):
    """Four stops on the zone's real incident clusters for the patrol's hours."""
    from services.incidents import hotspots, order_route

    spots = order_route(hotspots(zone_key, {hour, (hour + 1) % 24, (hour + 2) % 24, (hour + 3) % 24}, limit=4))
    name = zone.name if zone else "Zone"
    if not spots:
        coords = (zone.coords if zone else []) or []
        return [{"id": j + 1, "name": f"{name}: stop {j + 1}", "lat": c[0], "lng": c[1],
                 "zone": zone.id if zone else None} for j, c in enumerate(coords[:4])]
    return [{
        "id": j + 1,
        "name": f"{name}: {sp['topCrime'].lower()} cluster",
        "detail": f"{sp['count']} past incidents here in these hours, mostly {sp['topCrime'].lower()}.",
        "lat": sp["lat"], "lng": sp["lng"], "zone": zone.id if zone else None, "incidents": sp["count"],
    } for j, sp in enumerate(spots)]


def seed_demo_data(db: Session) -> bool:
    if db.query(PoliceOfficer).first() is not None:
        return False
    zones = {z.zone_id: z for z in db.query(Zone).all()}
    now = datetime.utcnow()

    officers = []
    for email, name, rank, badge, role in DEMO_OFFICERS:
        o = PoliceOfficer(id=stable_id("officer", email), email=email, name=name, rank=rank, badge=badge,
                          role=role, status="ACTIVE")
        db.add(o)
        officers.append(o)
    db.flush()

    for i, (ctype, desc, zone_key, priority, status) in enumerate(DEMO_COMPLAINTS, start=1):
        zone = zones.get(zone_key)
        db.add(Complaint(
            id=stable_id("complaint", str(i)),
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
            id=stable_id("fir", str(i)),
            fir_number=f"FIR-{i:05d}", incident_type=itype,
            incident_date=now - timedelta(days=i), incident_time=f"{18 + i}:30",
            location=loc, description=desc, complainant_name=complainant,
            zone_id=zone.id if zone else None, status="FILED" if i != 2 else "UNDER_INVESTIGATION",
            registered_by_id=officers[0].id, assigned_to_id=officers[2].id if i == 2 else None,
            created_at=now - timedelta(days=i),
        ))

    # One active patrol for the demo officer and one completed patrol for history
    for key, zone_key, status, hours_ago, done in (
        ("active", "Gorai_Depot", "ACTIVE", 2, 1),
        ("completed", "Charkop_market", "COMPLETED", 26, 3),
    ):
        zone = zones.get(zone_key)
        start = now - timedelta(hours=hours_ago)
        checkpoints = _demo_checkpoints(zone, zone_key, start.hour)
        patrol = Patrol(
            id=stable_id("patrol", key), patrol_number=f"PTL-DEMO-{1 if key == 'active' else 2}", status=status,
            zone_id=zone.id if zone else None, lead_officer_id=officers[1].id,
            start_time=start, end_time=start + timedelta(hours=4) if status == "COMPLETED" else None,
            scheduled_start=start + timedelta(hours=5, minutes=30), scheduled_end=start + timedelta(hours=9, minutes=30),
            checkpoints=checkpoints, total_checkpoints=len(checkpoints),
            completed_checkpoints=len(checkpoints) if status == "COMPLETED" else min(done, len(checkpoints)),
            route_data={"route_coords": [[c["lat"], c["lng"]] for c in checkpoints], "patrolType": "Foot patrol"},
            bodycam_status="RECORDING" if status == "ACTIVE" else "OFFLINE",
            signal_strength="STRONG" if status == "ACTIVE" else "NONE",
            incidents_reported=1 if status == "COMPLETED" else 0,
        )
        patrol.officers = [officers[1], officers[2]]
        db.add(patrol)

    for i, (atype, msg, priority, zone_key) in enumerate(DEMO_ALERTS, start=1):
        zone = zones.get(zone_key) if zone_key else None
        db.add(Alert(id=stable_id("alert", str(i)), type=atype, message=msg, priority=priority, zone_id=zone.id if zone else None))

    db.commit()
    return True


DEMO_DOMAIN = "@janrakshai.demo"
DEMO_ADMIN_EMAIL = DEMO_OFFICERS[0][0]
DEMO_OFFICER_EMAIL = DEMO_OFFICERS[1][0]


def demo_enabled() -> bool:
    return os.getenv("SEED_DEMO_DATA", "true").lower() in ("1", "true", "yes")


def demo_password() -> str:
    return os.getenv("DEMO_PASSWORD", "demo@1234")


def sync_demo_accounts(db: Session) -> None:
    """Give demo accounts the demo password, or revoke it when demo mode is off."""
    from security import hash_password, seeded_salt

    officers = db.query(PoliceOfficer).filter(PoliceOfficer.email.like(f"%{DEMO_DOMAIN}")).all()
    enabled = demo_enabled()
    pwd = demo_password()
    changed = False
    for o in officers:
        expected = hash_password(pwd, seeded_salt(o.email))
        if enabled and o.password_hash != expected:
            o.password_hash = expected
            changed = True
        elif not enabled and o.password_hash:
            o.password_hash = None
            changed = True
    if changed:
        db.commit()


def ensure_admin(db: Session) -> None:
    """Create/refresh the bootstrap administrator from ADMIN_EMAIL / ADMIN_PASSWORD."""
    from security import hash_password, seeded_salt, verify_password

    email = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD") or ""
    if not email or not password:
        return
    if len(password) < 8:
        logger.error("ADMIN_PASSWORD must be at least 8 characters; admin account not created")
        return
    admin = db.query(PoliceOfficer).filter(PoliceOfficer.email == email).first()
    if admin is None:
        admin = PoliceOfficer(id=stable_id("officer", email), email=email, name=os.getenv("ADMIN_NAME", "Administrator"),
                              rank="Administrator", role="ADMIN", status="ACTIVE",
                              password_hash=hash_password(password, seeded_salt(email)))
        db.add(admin)
        logger.info("Created bootstrap admin %s", email)
    else:
        admin.role, admin.status = "ADMIN", "ACTIVE"
        if not verify_password(password, admin.password_hash):
            admin.password_hash = hash_password(password, seeded_salt(email))
    db.commit()


def seed_all(db: Session) -> None:
    created = seed_zones(db)
    if created:
        logger.info("Seeded %d zones", created)
    if demo_enabled():
        if seed_demo_data(db):
            logger.info("Seeded demo officers, complaints, FIRs and alerts")
    sync_demo_accounts(db)
    ensure_admin(db)
    if not db.query(PoliceOfficer).filter(PoliceOfficer.role == "ADMIN",
                                          PoliceOfficer.password_hash.isnot(None)).first():
        logger.warning("No administrator can sign in. Set ADMIN_EMAIL and ADMIN_PASSWORD "
                       "(or SEED_DEMO_DATA=true for the demo accounts).")
