"""End-to-end API tests (run with ``pytest`` from ``backend/``)."""

import os
import sys
import tempfile

import pytest

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)

_db_file = os.path.join(tempfile.mkdtemp(), "test.db")
# Set TEST_DATABASE_URL to run the suite against PostgreSQL instead of SQLite
os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL", f"sqlite:///{_db_file}")
os.environ.setdefault("SEED_DEMO_DATA", "true")

from fastapi.testclient import TestClient  # noqa: E402

from app import app  # noqa: E402

anon = TestClient(app)
_demo = anon.get("/api/auth/demo").json()


def _login(email: str) -> TestClient:
    c = TestClient(app)
    r = c.post("/api/auth/login", json={"email": email, "password": _demo["password"]})
    assert r.status_code == 200, r.text
    c.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return c


client = _login(_demo["accounts"]["admin"])        # admin session
officer = _login(_demo["accounts"]["officer"])     # patrol officer session


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "healthy"


@pytest.mark.parametrize("path", [
    "/api/zones", "/api/officers", "/api/officers/available", "/api/patrols", "/api/patrols/active",
    "/api/complaints", "/api/complaints/stats", "/api/firs", "/api/firs/stats", "/api/firs/recent",
    "/api/alerts", "/api/alerts/unacknowledged", "/api/alerts/count",
    "/api/hotspots/data", "/api/hotspots/all-coordinates", "/api/hotspots/stats",
    "/api/crowd/zones/current", "/api/crowd/stats", "/api/crowd/alerts", "/api/crowd/heatmap",
    "/api/predictions/stats", "/api/public/contact", "/api/public/request",
])
def test_list_endpoints_no_redirect(path):
    r = client.get(path, follow_redirects=False)
    assert r.status_code == 200, r.text


def test_zones_seeded():
    zones = client.get("/api/zones").json()
    assert len(zones) == 30
    assert client.get(f"/api/zones/{zones[0]['zoneId']}").status_code == 200


def test_crimes_summary_shape():
    s = client.get("/api/hotspots/crimes/summary").json()
    assert s["totalCrimes"] > 40000
    assert {"byCategory", "byZone", "byHour", "bySeverity", "byWeather"} <= set(s)
    first = next(iter(s["byZone"].values()))
    assert {"count", "avgSeverity"} <= set(first)


def test_crimes_sampled():
    crimes = client.get("/api/hotspots/crimes?limit=500").json()
    assert len(crimes) == 500
    assert {"zoneId", "latitude", "longitude", "severity", "subtype"} <= set(crimes[0])


def test_prediction_engine_uses_model():
    stats = client.get("/api/predictions/stats").json()
    assert stats["model_loaded"] is True
    assert stats["feature_count"] == 31


def test_day_predictions():
    r = client.get("/api/predictions/day/2026-11-14?num_patrols=5")
    assert r.status_code == 200, r.text
    body = r.json()
    assert len(body["time_slots"]) == 12
    assert 1 <= len(body["patrol_recommendations"]) <= 5
    pred = body["time_slots"][0]["predictions"][0]
    assert pred["risk_level"] in {"Low", "Medium", "High", "Critical"}
    assert 0 <= pred["confidence"] <= 1
    # deterministic: same date => same weather
    assert client.get("/api/predictions/day/2026-11-14?num_patrols=5").json()["weather"] == body["weather"]


def test_bad_date_is_422():
    assert client.get("/api/predictions/day/not-a-date").status_code == 422


def test_zone_timeline():
    zone = client.get("/api/zones").json()[0]
    r = client.get(f"/api/predictions/zone/{zone['id']}/timeline?date_str=2026-07-01")
    assert r.status_code == 200
    assert len(r.json()["timeline"]) == 24


def test_generate_patrols_and_lifecycle():
    r = client.post("/api/predictions/generate-patrols?date_str=2026-11-15&num_patrols=3&auto_assign_officers=true")
    assert r.status_code == 200, r.text
    created = r.json()["patrols"]
    assert len(created) == 3
    # Generating again must not collide on patrol numbers
    assert client.post("/api/predictions/generate-patrols?date_str=2026-11-15&num_patrols=2").status_code == 200

    pid = created[0]["id"]
    patrol = client.get(f"/api/patrols/{pid}").json()
    assert patrol["officers"], "auto-assign should attach officers"
    assert client.post(f"/api/patrols/{pid}/checkpoint").json()["completedCheckpoints"] == 1
    assert client.post(f"/api/patrols/{pid}/location", json={"latitude": 19.2, "longitude": 72.8}).status_code == 200
    assert client.patch(f"/api/patrols/{pid}", json={"bodycamStatus": "RECORDING"}).json()["bodycamStatus"] == "RECORDING"
    assert client.post(f"/api/patrols/{pid}/end").status_code == 200


def test_create_patrol_manual():
    zone = client.get("/api/zones").json()[0]
    r = client.post("/api/patrols", json={"zoneId": zone["zoneId"], "scheduledStart": "2026-11-20T08:00:00"})
    assert r.status_code == 200, r.text
    assert r.json()["patrolNumber"].startswith("PTL-")
    assert client.post("/api/patrols", json={"scheduledStart": "bogus"}).status_code == 422


def test_complaint_flow():
    r = client.post("/api/complaints", json={"type": "Theft", "description": "Bag stolen", "location": "Market"})
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    assert client.post(f"/api/complaints/{cid}/resolve?resolution=Recovered").json()["status"] == "RESOLVED"
    assert client.post(f"/api/complaints/{cid}/escalate?officer_id=missing").status_code == 404


def test_fir_flow():
    officer = client.get("/api/officers").json()[0]
    r = client.post("/api/firs", json={
        "incidentType": "Robbery", "incidentDate": "2026-11-01", "location": "Station Road",
        "complainantName": "Test Person", "registeredById": officer["id"],
    })
    assert r.status_code == 200, r.text
    fir = r.json()
    assert fir["firNumber"].startswith("FIR-")
    assert client.post(f"/api/firs/{fir['id']}/assign?officer_id={officer['id']}").json()["status"] == "UNDER_INVESTIGATION"
    assert client.post("/api/firs", json={
        "incidentType": "X", "incidentDate": "31/31/2026", "location": "Y", "complainantName": "Z",
    }).status_code == 422


def test_alert_flow():
    r = client.post("/api/alerts/emergency?message=Help+needed")
    assert r.status_code == 200
    aid = r.json()["id"]
    assert client.post(f"/api/alerts/{aid}/acknowledge").json()["acknowledged"] is True
    assert client.post("/api/alerts/acknowledge-all").status_code == 200


def test_officer_flow():
    r = client.post("/api/officers/invite", json={"email": "New.Officer@Example.com", "name": "New Officer"})
    assert r.status_code == 200, r.text
    assert r.json()["email"] == "new.officer@example.com"
    assert r.json()["status"] == "INVITED"  # no password yet
    oid = r.json()["id"]
    assert client.post("/api/officers/invite", json={"email": "new.officer@example.com"}).status_code == 400
    assert client.patch(f"/api/officers/{oid}", json={"rank": "Inspector"}).json()["rank"] == "Inspector"
    assert client.delete(f"/api/officers/{oid}").status_code == 200


def test_crowd_forecast_and_reading():
    zone = client.get("/api/crowd/zones/current").json()[0]
    f = client.get(f"/api/crowd/zone/{zone['zoneId']}/forecast").json()
    assert len(f["forecast"]) == 24
    assert client.post(f"/api/crowd/zone/{zone['zoneId']}/reading?density_level=0.5").status_code == 200
    assert len(client.get(f"/api/crowd/zone/{zone['zoneId']}/history").json()) >= 1


def test_public_forms():
    assert anon.post("/api/public/contact", json={
        "name": "A", "email": "a@example.com", "subject": "Hi", "message": "Hello",
    }).json()["success"] is True
    assert anon.post("/api/public/request", json={
        "name": "A", "email": "a@example.com", "organization": "Org", "role": "Analyst", "reason": "Research",
    }).json()["success"] is True
    assert anon.post("/api/public/contact", json={"name": "A"}).status_code == 422
    # submissions contain personal data: only admins may list them
    assert anon.get("/api/public/contact").status_code == 401
    assert officer.get("/api/public/contact").status_code == 403
    assert client.get("/api/public/contact").json()["total"] >= 1


# ─── Auth & permissions ────────────────────────────────

def test_requires_authentication():
    for path in ["/api/zones", "/api/officers", "/api/complaints", "/api/predictions/stats", "/api/hotspots/crimes"]:
        assert anon.get(path).status_code == 401, path


def test_bad_tokens_rejected():
    bad = TestClient(app)
    bad.headers.update({"Authorization": "Bearer abc.def"})
    assert bad.get("/api/zones").status_code == 401


def test_login_failures():
    assert anon.post("/api/auth/login", json={"email": "nobody@example.com", "password": "x"}).status_code == 401
    assert anon.post("/api/auth/login", json={"email": _demo["accounts"]["admin"], "password": "wrong"}).status_code == 401


def test_me_and_roles():
    assert client.get("/api/auth/me").json()["role"] == "ADMIN"
    assert officer.get("/api/auth/me").json()["role"] == "OFFICER"


def test_officer_cannot_do_admin_things():
    assert officer.post("/api/officers/invite", json={"email": "x@example.com"}).status_code == 403
    assert officer.post("/api/predictions/generate-patrols?date_str=2026-01-01").status_code == 403
    assert officer.post("/api/zones/seed").status_code == 403
    # but can do field work
    assert officer.post("/api/alerts/emergency?message=Backup+needed").status_code == 200


def test_invited_officer_gets_password_and_signs_in():
    r = client.post("/api/officers/invite", json={"email": "field@example.com", "password": "Str0ngPass!"})
    assert r.json()["status"] == "ACTIVE"
    login = anon.post("/api/auth/login", json={"email": "field@example.com", "password": "Str0ngPass!"})
    assert login.status_code == 200
    token = login.json()["token"]
    # suspending the account revokes the session immediately
    client.patch(f"/api/officers/{r.json()['id']}", json={"status": "SUSPENDED"})
    c = TestClient(app)
    c.headers.update({"Authorization": f"Bearer {token}"})
    assert c.get("/api/zones").status_code == 401


def test_admin_cannot_lock_themselves_out():
    me = client.get("/api/auth/me").json()
    assert client.patch(f"/api/officers/{me['id']}", json={"role": "OFFICER"}).status_code == 400
    assert client.delete(f"/api/officers/{me['id']}").status_code == 400


# ─── Validation edge cases ─────────────────────────────

@pytest.mark.parametrize("method,path,body", [
    ("POST", "/api/complaints", {"type": "", "description": "d", "location": "l"}),
    ("POST", "/api/complaints", {"type": "x" * 1000, "description": "d", "location": "l"}),
    ("POST", "/api/complaints", {"type": "t", "description": "d", "location": "l", "priority": "ULTRA"}),
    ("POST", "/api/complaints", {"type": "t", "description": "d", "location": "l", "latitude": 999}),
    ("POST", "/api/firs", {"incidentType": "T", "incidentDate": "3026-01-01", "location": "L", "complainantName": "C"}),
    ("POST", "/api/firs", {"incidentType": "T", "incidentDate": "2026-01-01", "incidentTime": "25:99",
                           "location": "L", "complainantName": "C"}),
    ("POST", "/api/officers/invite", {"email": "a@b"}),
    ("POST", "/api/officers/invite", {"email": "ok@example.com", "role": "SUPERUSER"}),
    ("POST", "/api/officers/invite", {"email": "ok@example.com", "password": "short"}),
    ("POST", "/api/zones", {"zoneId": "z", "name": "n", "coords": [[1]], "type": "MIXED", "popDensity": 1,
                            "crowdBase": 1, "lighting": 0.5, "cctvDensity": 0.5, "policeScore": 0.5,
                            "patrolFreq": 1, "riskBase": 0.5}),
    ("POST", "/api/zones", {"zoneId": "z", "name": "n", "coords": [[19, 72]], "type": "MARS", "popDensity": 1,
                            "crowdBase": 1, "lighting": 5, "cctvDensity": 0.5, "policeScore": 0.5,
                            "patrolFreq": 1, "riskBase": 0.5}),
    ("POST", "/api/alerts", {"type": "nonsense", "message": "m"}),
    ("POST", "/api/alerts", {"type": "SYSTEM", "message": "   "}),
    ("POST", "/api/alerts/emergency?message=", None),
    ("PATCH", "/api/zones/Gorai_Depot/risk-score?risk_score=-5", None),
    ("GET", "/api/alerts?limit=-5", None),
    ("GET", "/api/alerts?limit=100000000", None),
    ("GET", "/api/predictions/day/9999-12-31", None),
    ("GET", "/api/predictions/day/0001-01-01", None),
    ("GET", "/api/crowd/zone/Gorai_Depot/forecast?date_str=garbage", None),
    ("POST", "/api/crowd/zone/Gorai_Depot/reading?density_level=0.5&source=hacker", None),
    ("POST", "/api/patrols", {"scheduledStart": "2026-01-02T10:00", "scheduledEnd": "2026-01-02T09:00"}),
    ("PATCH", "/api/complaints/none", {"status": "FLYING"}),
])
def test_invalid_input_is_422(method, path, body):
    r = client.request(method, path, json=body)
    assert r.status_code == 422, (r.status_code, r.text)
    assert isinstance(r.json()["detail"], str)


def test_malformed_stored_coords_do_not_crash():
    """Rows written before validation existed must not break maps/predictions."""
    from database import SessionLocal
    from models import Zone

    db = SessionLocal()
    db.add(Zone(zone_id="legacy_bad", name="Legacy", coords=[[1], "x", [None, 2]], type="MIXED",
                pop_density=1000, crowd_base=1, lighting=0.5, cctv_density=0.5, police_score=0.5,
                patrol_freq=1, risk_base=0.4, crime_rates={}))
    db.commit()
    db.close()
    for path in ["/api/hotspots/data", "/api/hotspots/all-coordinates", "/api/crowd/zones/current",
                 "/api/crowd/heatmap", "/api/crowd/alerts", "/api/predictions/day/2026-11-20?num_patrols=3"]:
        assert client.get(path).status_code == 200, path


def test_checkpoint_cannot_exceed_total():
    p = client.post("/api/patrols", json={"checkpoints": [{"id": 1}], "totalCheckpoints": 1}).json()
    assert client.post(f"/api/patrols/{p['id']}/checkpoint").status_code == 200
    assert client.post(f"/api/patrols/{p['id']}/checkpoint").status_code == 409


def test_health_reports_database():
    body = anon.get("/api/health").json()
    assert body["databaseReachable"] is True


# ─── Assistant ─────────────────────────────────────────

def _reset_assistant_limit():
    from routers.assistant import _chat_limiter
    _chat_limiter._events.clear()


@pytest.mark.parametrize("message,intent,lang", [
    ("emergency numbers", "emergency", "en"),
    ("मुझे आपातकालीन नंबर चाहिए", "emergency", "hi"),
    ("ఎఫ్ఐఆర్ ఎలా నమోదు చేయాలి", "fir_howto", "te"),
    ("அவசர எண்கள்", "emergency", "ta"),
    ("ಹೆಚ್ಚು ಅಪಾಯದ ಪ್ರದೇಶಗಳು", "risk", "kn"),
    ("ഉയർന്ന അപകട മേഖലകൾ", "risk", "ml"),
    ("ભીડનું સ્તર", "crowd", "gu"),
    ("ଖୋଲା ଆଲର୍ଟ", "alerts", "or"),
    ("ਐਮਰਜੈਂਸੀ ਨੰਬਰ", "emergency", "pa"),
    ("ایف آئی آر کیسے درج کریں", "fir_howto", "ur"),
    ("এফআইআৰ কেনেকৈ দাখিল কৰিব", "fir_howto", "as"),
    ("অভিযোগের পরিসংখ্যান", "complaints", "bn"),
    ("is it dangerous near gorai depot", "zone", "en"),
    ("this is which", "unknown", "en"),
])
def test_assistant_understands_languages(message, intent, lang):
    _reset_assistant_limit()
    j = client.post("/api/assistant/chat", json={"message": message, "lang": "auto"}).json()
    assert (j["intent"], j["lang"]) == (intent, lang)
    assert j["reply"]


def test_assistant_every_language_and_suggestion():
    from services.assistant_i18n import LANGUAGES, T
    for code in LANGUAGES:
        _reset_assistant_limit()
        for key in T[code]["s"]:
            j = client.post("/api/assistant/chat", json={"intent": key, "lang": code}).json()
            assert j["lang"] == code and j["reply"].strip(), (code, key)
            assert "{" not in j["reply"], (code, key)   # no unfilled placeholders


def test_assistant_public_mode_hides_police_data():
    _reset_assistant_limit()
    for msg in ["high risk zones", "open alerts", "complaint stats", "gorai depot"]:
        j = anon.post("/api/assistant/chat", json={"message": msg}).json()
        assert j["intent"] in ("risk", "alerts", "complaints", "unknown")
        assert "sign in" in j["reply"].lower() or j["intent"] == "unknown"
    j = anon.post("/api/assistant/chat", json={"message": "emergency"}).json()
    assert "112" in j["reply"]


def test_assistant_explicit_language_choice():
    _reset_assistant_limit()
    j = client.post("/api/assistant/chat", json={"message": "गर्दीची पातळी", "lang": "mr"}).json()
    assert j["lang"] == "mr"
    # typing in another script switches the reply language
    j = client.post("/api/assistant/chat", json={"message": "அவசர எண்கள்", "lang": "hi"}).json()
    assert j["lang"] == "ta"


def test_assistant_rate_limited_and_validated():
    _reset_assistant_limit()
    assert anon.post("/api/assistant/chat", json={"message": "x" * 2000}).status_code == 422
    codes = [anon.post("/api/assistant/chat", json={"message": "hi"}).status_code for _ in range(45)]
    assert 429 in codes
    _reset_assistant_limit()


def test_seeded_sessions_survive_a_fresh_serverless_instance():
    """Each serverless instance seeds its own temporary DB; a token issued by one
    instance must stay valid on another (same ids + same password hash)."""
    from database import SessionLocal
    from models import PoliceOfficer
    from security import hash_password, seeded_salt
    from seed import DEMO_ADMIN_EMAIL, demo_password

    db = SessionLocal()
    stored = db.query(PoliceOfficer).filter(PoliceOfficer.email == DEMO_ADMIN_EMAIL).first().password_hash
    db.close()
    # What a brand-new instance would compute when seeding
    assert stored == hash_password(demo_password(), seeded_salt(DEMO_ADMIN_EMAIL))


# ─── Assignment changes, zone linking, FIR evidence ─────

def test_admin_can_reassign_patrol_but_officer_cannot():
    officers = client.get("/api/officers").json()
    zone = client.get("/api/zones").json()[3]
    p = client.post("/api/patrols", json={}).json()
    r = client.patch(f"/api/patrols/{p['id']}", json={
        "zoneId": zone["zoneId"], "leadOfficerId": officers[0]["id"], "officerIds": [officers[0]["id"], officers[1]["id"]],
    })
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["zoneId"] == zone["id"] and body["leadOfficerId"] == officers[0]["id"] and len(body["officers"]) == 2
    # officers may update operational status, but not assignments
    assert officer.patch(f"/api/patrols/{p['id']}", json={"bodycamStatus": "RECORDING"}).status_code == 200
    assert officer.patch(f"/api/patrols/{p['id']}", json={"zoneId": zone["zoneId"]}).status_code == 403
    assert client.patch(f"/api/patrols/{p['id']}", json={"officerIds": ["missing"]}).status_code == 404


def test_link_complaint_to_zone():
    c = client.post("/api/complaints", json={"type": "Noise", "description": "Loud music", "location": "Market"}).json()
    zone = client.get("/api/zones").json()[0]
    r = client.patch(f"/api/complaints/{c['id']}", json={"zoneId": zone["zoneId"]})
    assert r.status_code == 200 and r.json()["zoneId"] == zone["id"]
    assert client.patch(f"/api/complaints/{c['id']}", json={"zoneId": "nowhere"}).status_code == 404


TINY_JPEG = "data:image/jpeg;base64," + "A" * 400


def test_fir_with_photo_evidence():
    r = client.post("/api/firs", json={
        "incidentType": "Theft", "incidentDate": "2026-11-01", "location": "Station Road", "complainantName": "A",
        "evidence": [{"name": "scene.jpg", "image": TINY_JPEG}],
    })
    assert r.status_code == 200, r.text
    assert r.json()["evidence"][0]["name"] == "scene.jpg"


@pytest.mark.parametrize("evidence", [
    [{"name": "x.svg", "image": "data:image/svg+xml;base64,AAAA"}],          # not an allowed image type
    [{"name": "x.jpg", "image": "javascript:alert(1)"}],                       # not a data URL
    [{"name": f"{i}.jpg", "image": TINY_JPEG} for i in range(4)],             # too many
    [{"name": "big.jpg", "image": "data:image/jpeg;base64," + "A" * 600_000}],  # too large
])
def test_fir_evidence_validation(evidence):
    r = client.post("/api/firs", json={
        "incidentType": "Theft", "incidentDate": "2026-11-01", "location": "L", "complainantName": "A", "evidence": evidence,
    })
    assert r.status_code == 422
