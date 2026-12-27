"""Alur demo lomba dari ujung ke ujung, hanya lewat API (BR-05, BR-15, BR-24, BR-25, BR-27).

Urutan: reset demo, setoran, keputusan alokasi, pesanan pembeli, tolak rencana (revisi),
setujui, tandai siap, berangkatkan, maju waktu, konfirmasi terima, laporan dampak.
LLM diblokir (lihat ``conftest``), jadi yang diuji adalah jalur aturan.
"""

from typing import Any

from fastapi.testclient import TestClient

from tests.api.conftest import batch_payload

BASE = "/api/ai/recommendations"


def call(client: TestClient, method: str, path: str, body: Any = None, status: int = 200) -> Any:
    response = client.request(method, path, json=body)
    assert response.status_code == status, f"{method} {path}: {response.text}"
    return response.json()


def find_plan(client: TestClient, plan_id: str) -> dict[str, Any]:
    return next(p for p in call(client, "GET", BASE) if p["recommendation_id"] == plan_id)


def find_order(client: TestClient, order_id: str) -> dict[str, Any]:
    return next(o for o in call(client, "GET", "/api/orders") if o["order_id"] == order_id)


def test_alur_demo_utuh(client: TestClient) -> None:
    call(client, "POST", "/api/demo/reset")

    # Setoran petani lalu keputusan alokasi oleh pengelola.
    batch = call(client, "POST", "/api/batches", batch_payload(), status=201)
    assert batch["routing_decision_status"] == "MENUNGGU_KEPUTUSAN"
    decisions = {"decisions": [{"batch_id": batch["batch_id"], "route": "COLD_STORAGE"}]}
    call(client, "POST", "/api/batches/routing-decisions", decisions)

    # Katalog tidak membocorkan harga dasar (BR-10); pembeli memesan.
    catalog = call(client, "GET", "/api/catalog")
    assert catalog and all("floor_price_per_kg" not in item for item in catalog)
    product = next(i for i in catalog if i["tier"] == "PREMIUM" and i["available_stock_kg"] >= 2)
    locations = call(client, "GET", "/api/delivery-locations")
    location = next(x["location_id"] for x in locations if x["location_type"] == "PEMBELI")
    new_order = call(
        client,
        "POST",
        "/api/orders",
        {
            "buyer_name": "Hotel Uji",
            "buyer_type": "HOTEL_RITEL",
            "recipient_name": "Penerima Uji",
            "recipient_phone": "081200000999",
            "delivery_location_id": location,
            "delivery_date": "2026-12-21",  # H+2 untuk PREMIUM (BR-17)
            "items": [{"product_id": product["product_id"], "qty_kg": 2.0}],
        },
        status=201,
    )
    assert new_order["delivery_status"] == "SEDANG_DISIAPKAN"

    # Sebelum ada trip selesai, biaya per kg belum bisa dihitung (bukan Rp0).
    assert call(client, "GET", "/api/impact-summary")["logistics_cost_per_kg"] is None

    # Manusia menolak; sistem merevisi; manusia menyetujui (BR-05).
    # Rencana hari ini dari seed; pesanan H+2 di atas punya draf sendiri (BR-25).
    first = find_plan(client, "REC-AI-101")
    revised = call(
        client,
        "POST",
        f"{BASE}/{first['recommendation_id']}/reject",
        {"reason": "Kapasitas atau jenis kendaraan kurang sesuai"},
    )
    assert revised["status"] == "DIREVISI_AI"
    assert revised["vehicle"]["vehicle_id"] != first["vehicle"]["vehicle_id"]
    plan_id = revised["recommendation_id"]
    approved = call(client, "POST", f"{BASE}/{plan_id}/approve")
    assert approved["status"] == "DISETUJUI"

    outbound = [
        o["order_id"]
        for o in call(client, "GET", "/api/orders")
        if o["trip_recommendation_id"] == plan_id and o["delivery_leg"] == "OUTBOUND"
    ]
    assert outbound
    for order_id in outbound:
        call(
            client,
            "PATCH",
            f"/api/orders/{order_id}/status",
            {"delivery_status": "SIAP_DIKIRIM"},
        )
    assert call(client, "POST", f"{BASE}/{plan_id}/dispatch")["status"] == "BERJALAN"

    # Jam simulasi maju sampai truk kembali, lalu pembeli mengonfirmasi terima.
    call(client, "POST", "/api/simulate/advance-time", {"hours": 8})
    done = find_plan(client, plan_id)
    assert done["status"] == "SELESAI"
    for order_id in outbound:
        assert find_order(client, order_id)["arrived_at"] is not None
        received = call(client, "POST", f"/api/orders/{order_id}/confirm-receipt", {})
        assert received["delivery_status"] == "SELESAI"

    summary = call(client, "GET", "/api/impact-summary")
    cost = summary["kas_kelompok_tani"]["logistics_cost_total"]
    assert cost == done["metrics"]["total_cost"]
    assert summary["logistics_cost_per_kg"] is not None
    assert call(client, "GET", "/api/farmer-statements")
