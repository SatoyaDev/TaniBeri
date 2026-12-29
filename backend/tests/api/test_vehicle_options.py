"""``GET /api/ai/recommendations/{id}/vehicle-options``: perbandingan armada (BR-12, BR-14).

Data seed: draf ``REC-AI-101`` memakai VEH-02; tanpa LLM.
"""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Vehicle

URL = "/api/ai/recommendations/REC-AI-101/vehicle-options"


def options(client: TestClient) -> dict[str, dict[str, Any]]:
    response = client.get(URL)
    assert response.status_code == 200, response.text
    return {o["vehicle"]["vehicle_id"]: o for o in response.json()}


def test_semua_armada_dibandingkan(seeded: TestClient) -> None:
    found = options(seeded)
    assert set(found) == {"VEH-01", "VEH-02", "VEH-03"}
    assert found["VEH-02"]["is_current"] and found["VEH-02"]["is_recommended"]
    assert found["VEH-01"]["total_cost"] < found["VEH-02"]["total_cost"]
    assert found["VEH-02"]["total_cost"] < found["VEH-03"]["total_cost"]
    assert any("termal" in w.lower() for w in found["VEH-01"]["warnings"])
    for option in found.values():
        assert option["is_available"] is True
        assert option["carried_kg"] > 0
        assert option["cost_per_kg"] > 0


def test_hanya_membaca(seeded: TestClient) -> None:
    before = seeded.get("/api/ai/recommendations").json()
    options(seeded)
    assert seeded.get("/api/ai/recommendations").json() == before


def test_perkiraan_sama_dengan_susun_ulang(seeded: TestClient) -> None:
    estimate = options(seeded)["VEH-03"]
    made = seeded.post(
        "/api/ai/recommendations/generate",
        json={"vehicle_id": "VEH-03", "replace_recommendation_id": "REC-AI-101"},
    ).json()
    assert made["vehicle"]["vehicle_id"] == "VEH-03"
    assert made["metrics"]["total_cost"] == estimate["total_cost"]
    assert made["metrics"]["total_distance_km"] == estimate["total_distance_km"]


def test_armada_tidak_tersedia_tanpa_angka(seeded: TestClient, db_session: Session) -> None:
    db_session.get(Vehicle, "VEH-03").is_available = False
    db_session.commit()
    option = options(seeded)["VEH-03"]
    assert option["is_available"] is False
    assert option["total_cost"] is None and option["departure_time"] is None
    assert option["carried_kg"] == 0


def test_kapasitas_kurang_dicatat(seeded: TestClient, db_session: Session) -> None:
    db_session.get(Vehicle, "VEH-01").capacity_kg = 1
    db_session.commit()
    option = options(seeded)["VEH-01"]
    assert option["unassigned_items"]


def test_rencana_tidak_ada_atau_tidak_bisa_diganti(seeded: TestClient) -> None:
    missing = seeded.get("/api/ai/recommendations/REC-X/vehicle-options")
    assert missing.status_code == 404
    seeded.post("/api/ai/recommendations/REC-AI-101/approve")
    assert seeded.get(URL).status_code == 400
