"""Tests for explainable predictions, patrol plans, crowd estimates and assistant answers."""

import os
import sys
from datetime import datetime, timedelta

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tests.test_api import client, officer  # noqa: E402  (shares the seeded test database)


def _zones():
    return client.get("/api/zones").json()


def test_zone_timeline_explains_every_hour():
    zone = _zones()[0]
    r = client.get(f"/api/predictions/zone/{zone['id']}/timeline?date_str=2026-11-14")
    assert r.status_code == 200, r.text
    for hour in r.json()["timeline"]:
        assert hour["drivers"], "every prediction must say why"
        for d in hour["drivers"]:
            assert d["effect"] in ("up", "down") and d["detail"] and 0 <= d["weight"] <= 1
        parts = hour["components"]
        assert abs(sum(parts.values()) - hour["combined_risk"]) < 0.01, "components add up to the score"
        assert hour["history"]["incidentsAtHour"] >= 0
        assert hour["basis"]
        shares = [c["share"] for c in hour["likely_crimes"]]
        assert shares == sorted(shares, reverse=True) and all(0 < s <= 1 for s in shares)


def test_patrol_plan_uses_real_hotspots_and_says_why():
    r = client.get("/api/predictions/day/2026-11-14?num_patrols=3")
    assert r.status_code == 200, r.text
    plans = r.json()["patrol_recommendations"]
    assert plans
    for p in plans:
        assert len(p["reasons"]) >= 3
        assert any("officer" in reason for reason in p["reasons"])
        assert p["route_km"] >= 0
        assert p["checkpoints"], "every plan has stops"
        assert any(cp["incidents"] > 0 for cp in p["checkpoints"]), "stops sit on past incident clusters"
        for cp in p["checkpoints"]:
            assert cp["detail"] and "Point" not in cp["name"]
        assert len(p["route_coords"]) == len(p["checkpoints"])
    # Same input, same plan (no randomness)
    again = client.get("/api/predictions/day/2026-11-14?num_patrols=3").json()["patrol_recommendations"]
    assert [c["lat"] for c in again[0]["checkpoints"]] == [c["lat"] for c in plans[0]["checkpoints"]]


def test_generated_patrol_keeps_its_reasons():
    r = client.post("/api/predictions/generate-patrols?date_str=2026-11-15&num_patrols=1")
    assert r.status_code == 200, r.text
    pid = r.json()["patrols"][0]["id"]
    patrol = client.get(f"/api/patrols/{pid}").json()
    assert patrol["routeData"]["reasons"]
    assert patrol["checkpoints"][0].get("detail")


def test_crowd_estimate_is_explained_and_deterministic():
    a = client.get("/api/crowd/zones/current").json()
    b = client.get("/api/crowd/zones/current").json()
    assert [(x["zoneId"], x["density"]) for x in a] == [(x["zoneId"], x["density"]) for x in b]
    top = a[0]
    assert top["capacity"] > 0 and top["areaHectares"] > 0
    assert top["estimatedCount"] == pytest.approx(top["density"] * top["capacity"], rel=0.05, abs=50)
    assert top["drivers"] and top["basisText"]
    assert top["basis"] in ("model", "event", "field")


def test_planned_event_raises_the_forecast_and_admin_only():
    zone = _zones()[5]
    day = (datetime.now() + timedelta(days=3)).date().isoformat()
    before = client.get(f"/api/crowd/zone/{zone['id']}/forecast?date_str={day}").json()["forecast"][19]["density"]
    body = {"name": "Test procession", "zoneId": zone["id"], "startTime": f"{day}T18:00", "endTime": f"{day}T21:00",
            "expectedAttendance": 20000}
    assert officer.post("/api/crowd/events", json=body).status_code == 403
    r = client.post("/api/crowd/events", json=body)
    assert r.status_code == 200, r.text
    event_id = r.json()["id"]
    f = client.get(f"/api/crowd/zone/{zone['id']}/forecast?date_str={day}").json()
    after = f["forecast"][19]
    assert after["density"] > before
    assert after["basis"] == "event" and "Test procession" in after["events"]
    assert any(d["key"] == "event" for d in after["drivers"])
    assert any(e["id"] == event_id for e in client.get("/api/crowd/events").json())
    bad = {**body, "endTime": f"{day}T17:00"}
    assert client.post("/api/crowd/events", json=bad).status_code == 422
    assert client.delete(f"/api/crowd/events/{event_id}").json()["success"] is True


def test_field_report_overrides_the_model():
    zone = _zones()[7]
    r = officer.post(f"/api/crowd/zone/{zone['id']}/reading?density_level=0.95&source=manual")
    assert r.status_code == 200, r.text
    row = next(x for x in client.get("/api/crowd/zones/current").json() if x["zoneId"] == zone["id"])
    assert row["basis"] == "field" and row["confidence"] >= 0.8
    assert row["drivers"][0]["key"] == "field"
    assert row["density"] >= 0.6
    assert officer.post(f"/api/crowd/zone/{zone['id']}/reading?density_level=0.5&source=prediction").status_code == 422


@pytest.mark.parametrize("message,intent", [
    ("shift briefing", "briefing"), ("give me a summary", "briefing"), ("ब्रीफिंग", "briefing"),
    ("coverage gaps", "coverage"), ("which zones have no patrol", "coverage"),
])
def test_assistant_briefing_and_coverage(message, intent):
    r = client.post("/api/assistant/chat", json={"message": message, "lang": "auto"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["intent"] == intent
    assert j["actions"] and all(a["href"].startswith("/admin") for a in j["actions"])
    assert j["generatedAt"]


def test_assistant_briefing_requires_sign_in():
    from tests.test_api import anon

    j = anon.post("/api/assistant/chat", json={"message": "shift briefing"}).json()
    assert j["actions"] == []
    assert "sign in" in j["reply"].lower()


def test_assistant_officer_links_stay_in_patrol_app():
    j = officer.post("/api/assistant/chat", json={"message": "my patrol"}).json()
    assert j["actions"] and all(a["href"].startswith("/patrol") for a in j["actions"])


def test_new_phrases_exist_in_every_language():
    from services.assistant_i18n import LANGUAGES, T

    keys = ["briefing_title", "brief_risk", "brief_gap", "brief_nogap", "brief_open", "brief_crowd", "zone_more",
            "past_incidents", "next_cp", "latest_firs", "oldest_complaints", "days_old", "crowd_people"]
    for lang in LANGUAGES:
        for k in keys:
            assert k in T[lang], f"{lang} missing {k}"
        assert {"briefing", "coverage"} <= set(T[lang]["s"])
