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

client = TestClient(app)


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
    assert client.post("/api/public/contact", json={
        "name": "A", "email": "a@example.com", "subject": "Hi", "message": "Hello",
    }).json()["success"] is True
    assert client.post("/api/public/request", json={
        "name": "A", "email": "a@example.com", "organization": "Org", "role": "Analyst", "reason": "Research",
    }).json()["success"] is True
    assert client.post("/api/public/contact", json={"name": "A"}).status_code == 422
