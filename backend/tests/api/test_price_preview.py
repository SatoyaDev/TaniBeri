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


RIPE = {"grade": "B", "production_cost_per_kg": 22000, "farmer_margin_per_kg": 8000}


def test_sangat_matang_starts_in_flash_sale(client: TestClient) -> None:
    body = client.post(
        URL, json={**RIPE, "final_price_per_kg": 47000, "maturity_levels": ["SANGAT_MATANG"]}
    ).json()
    assert body["starts_in_flash_sale"] is True
    # 0,9 x (47.000 x 80% - 6.500) - 30.000; terburuk memakai diskon 30%.
    assert body["expected_margin_per_kg"] == -2010
    assert body["worst_margin_per_kg"] == -6240
    assert body["minimum_safe_price_per_kg"] == 56905  # (30.000 + 5.850) / 0,63
    assert body["breakdown"]["p_premium"] == 0
    assert body["breakdown"]["c_cold_storage_per_kg"] == 0
    assert any("langsung masuk flash sale" in w for w in body["warnings"])


def test_mixed_maturity_keeps_premium_numbers_and_warns(client: TestClient) -> None:
    fresh = client.post(URL, json={**RIPE, "final_price_per_kg": 47000}).json()
    mixed = client.post(
        URL,
        json={
            **RIPE,
            "final_price_per_kg": 47000,
            "maturity_levels": ["CUKUP_MATANG", "SANGAT_MATANG"],
        },
    ).json()
    assert mixed["starts_in_flash_sale"] is False
    assert mixed["expected_margin_per_kg"] == fresh["expected_margin_per_kg"]
    assert mixed["minimum_safe_price_per_kg"] == fresh["minimum_safe_price_per_kg"]
    ripe = [w for w in mixed["warnings"] if "sangat matang" in w]
    assert len(ripe) == 1 and "-Rp2.010" in ripe[0] and "Rp56.905" in ripe[0]


def test_stock_margin_of_flash_batch_uses_current_price(client: TestClient, make_batch) -> None:
    ripe = make_batch(
        "LANGSUNG_JUAL", **RIPE, maturity_level="SANGAT_MATANG", normal_price_per_kg=47000
    )
    assert ripe["category"] == "FLASH_SALE"
    assert ripe["hub_net_margin_per_kg"] == -2010
