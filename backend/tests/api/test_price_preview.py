"""POST /api/batches/price-preview (BR-01, BR-18, BR-21); tidak menyimpan apa pun."""

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Batch, Farmer

URL = "/api/batches/price-preview"
BASE = {"grade": "A", "production_cost_per_kg": 28000, "farmer_margin_per_kg": 7000}


def test_contract_example(client: TestClient) -> None:
    body = client.post(URL, json={**BASE, "final_price_per_kg": 55000}).json()
    assert body["floor_price_per_kg"] == 35000
    assert body["market_reference_price_per_kg"] == 55000
    assert body["recommended_price_per_kg"] == 52701
    assert body["minimum_safe_price_per_kg"] == 52701
    assert body["final_price_per_kg"] == 55000
    assert body["is_feasible"] is True
    assert body["expected_margin_per_kg"] == 1860
    assert body["worst_margin_per_kg"] == -8000
    assert body["breakdown"] == {
        "forecast_method": "SIMPLE_EXPONENTIAL_SMOOTHING",
        "p_premium": 0.5976,
        "p_flash": 0.3024,
        "p_susut": 0.1,
        "adjusted_market_price_per_kg": 55000,
        "p_flash_price_per_kg": 38500,
        "c_logistik_per_kg": 5000,
        "c_operasional_per_kg": 1500,
        "c_cold_storage_per_kg": 2000,
        "average_storage_days": 1.0,
        "escalation_steps": 0,
        "break_even_price_per_kg": 52701,
        "discount_safe_price_per_kg": 50000,
        "premium_share_history": [0.55, 0.62, 0.58, 0.65, 0.6],
        "susut_share_history": [0.1, 0.1, 0.1, 0.1, 0.1],
    }
    assert [t["price_per_kg"] for t in body["flash_sale_schedule"]] == [38500, 44000]
    assert body["warnings"] == []
    assert body["farmer_whatsapp_draft_message"] is None
    assert body["farmer_whatsapp_url"] is None


def test_fractions_are_json_numbers(client: TestClient) -> None:
    breakdown = client.post(URL, json=BASE).json()["breakdown"]
    for key in ("p_premium", "p_flash", "p_susut"):
        assert isinstance(breakdown[key], float)


def test_safe_price_above_market_warns(client: TestClient) -> None:
    body = client.post(
        URL, json={"grade": "B", "production_cost_per_kg": 26000, "farmer_margin_per_kg": 6000}
    ).json()
    assert body["recommended_price_per_kg"] == body["final_price_per_kg"] == 48994
    assert body["is_feasible"] is False
    assert len(body["warnings"]) == 1


def test_below_floor_is_400_and_non_positive_is_422(client: TestClient) -> None:
    low = client.post(URL, json={**BASE, "final_price_per_kg": 34999})
    assert low.status_code == 400
    assert low.json() == {
        "detail": "Harga jual tidak boleh di bawah harga dasar petani (Rp35.000)."
    }
    for field, value in (
        ("final_price_per_kg", 0),
        ("production_cost_per_kg", 0),
        ("farmer_margin_per_kg", -1),
        ("grade", "C"),
    ):
        assert client.post(URL, json={**BASE, field: value}).status_code == 422


def test_whatsapp_draft_when_phone_given(client: TestClient) -> None:
    body = client.post(
        URL,
        json={**BASE, "farmer_name": "I Wayan Sudarma", "farmer_phone": "081200000101"},
    ).json()
    assert body["farmer_whatsapp_url"].startswith("https://wa.me/6281200000101?text=")
    message = body["farmer_whatsapp_draft_message"]
    assert "I Wayan Sudarma" in message
    assert "20% / 30%" in message and "40%" not in message
    assert "seluruh setoran" in message


def test_preview_saves_nothing(client: TestClient, db_session: Session) -> None:
    client.post(URL, json={**BASE, "farmer_name": "X", "farmer_phone": "081200000199"})
    assert db_session.scalar(select(func.count()).select_from(Batch)) == 0
    assert db_session.scalar(select(func.count()).select_from(Farmer)) == 0
