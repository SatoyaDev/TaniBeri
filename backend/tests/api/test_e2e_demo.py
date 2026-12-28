"""Alur demo lomba dari ujung ke ujung, hanya lewat API (BR-05, BR-15, BR-24, BR-25, BR-27).

Urutan: reset demo, setoran, keputusan alokasi, pesanan pembeli, tolak rencana (revisi),
setujui, tandai siap, berangkatkan, maju waktu, konfirmasi terima, laporan dampak.
LLM diblokir (lihat ``conftest``), jadi yang diuji adalah jalur aturan.
"""

from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from fastapi.testclient import TestClient

from tests.api.conftest import batch_payload

BASE = "/api/ai/recommendations"
# BR-10: tidak satu pun boleh muncul di katalog pembeli.
SECRET_FIELDS = {
    "floor_price_per_kg",
    "upper_bound_price_per_kg",
    "production_cost_per_kg",
    "farmer_margin_per_kg",
}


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
    decided = call(client, "POST", "/api/batches/routing-decisions", decisions)[0]
    assert decided["storage_route"] == "COLD_STORAGE"
    assert decided["routing_decision_status"] != "MENUNGGU_KEPUTUSAN"

    # Katalog tidak membocorkan harga dasar (BR-10); pembeli memesan.
    catalog = call(client, "GET", "/api/catalog")
    assert catalog and not any(SECRET_FIELDS & item.keys() for item in catalog)
    product = next(i for i in catalog if i["tier"] == "PREMIUM" and i["available_stock_kg"] >= 2)
    locations = call(client, "GET", "/api/delivery-locations")
    location = next(x["location_id"] for x in locations if x["location_type"] == "PEMBELI")
    now = call(client, "GET", "/api/environment")["simulated_now"]
    delivery = (date.fromisoformat(now[:10]) + timedelta(days=2)).isoformat()  # H+2 (BR-17)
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
            "delivery_date": delivery,
            "items": [{"product_id": product["product_id"], "qty_kg": 2.0}],
        },
        status=201,
    )
    assert new_order["delivery_status"] == "SEDANG_DISIAPKAN"

    # Batch yang baru diputuskan masuk draf otomatis (BR-25). Pesanan H+2 di atas belum
    # punya draf karena tanggalnya masih di luar jangkauan perencanaan.
    drafts = call(client, "GET", BASE)
    assert any(
        batch["batch_id"] in p["batch_ids"] and p["status"] == "MENUNGGU_PERSETUJUAN"
        for p in drafts
    )

    # Sebelum ada trip selesai, biaya per kg belum bisa dihitung (bukan Rp0).
    assert call(client, "GET", "/api/impact-summary")["logistics_cost_per_kg"] is None

    # Manusia menolak; sistem merevisi; manusia menyetujui (BR-05).
    # Rencana hari ini dari seed (kontrak §7).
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

    # "Muatan HUB" = pesanan yang punya baris muat di stop HUB (BR-15).
    hub_orders = sorted({c["order_id"] for c in approved["stops"][0]["loads"] if c["order_id"]})
    assert hub_orders
    for order_id in hub_orders:
        ready = call(
            client,
            "PATCH",
            f"/api/orders/{order_id}/status",
            {"delivery_status": "SIAP_DIKIRIM"},
        )
        assert ready["delivery_status"] == "SIAP_DIKIRIM"
    assert call(client, "POST", f"{BASE}/{plan_id}/dispatch")["status"] == "BERJALAN"
    for order_id in hub_orders:
        assert find_order(client, order_id)["delivery_status"] == "SEDANG_DIKIRIM"
    before = call(client, "GET", "/api/impact-summary")

    # Jam simulasi maju sampai truk kembali. Pesanan tidak selesai sendiri: pembeli
    # yang mengonfirmasi terima.
    call(client, "POST", "/api/simulate/advance-time", {"hours": 8})
    done = find_plan(client, plan_id)
    assert done["status"] == "SELESAI"
    # Biaya per kg dibagi kg yang diangkut trip, jadi sudah benar sebelum pembeli
    # mengonfirmasi dan sama dengan angka di rencana (BR-14, BR-27).
    unconfirmed = call(client, "GET", "/api/impact-summary")
    assert unconfirmed["sold_kg"] == before["sold_kg"]
    assert unconfirmed["logistics_cost_per_kg"] == done["metrics"]["cost_per_kg"]

    floor_price = {
        b["batch_id"]: b["floor_price_per_kg"] for b in call(client, "GET", "/api/batches")
    }
    received_kg = Decimal("0")
    owed = Decimal("0")  # hak petani = kg alokasi x harga dasar batch asal
    for order_id in hub_orders:
        arrived = find_order(client, order_id)
        assert arrived["delivery_status"] == "SEDANG_DIKIRIM" and arrived["arrived_at"]
        received = call(client, "POST", f"/api/orders/{order_id}/confirm-receipt", {})
        assert received["delivery_status"] == "SELESAI"
        for row in (a for item in received["items"] for a in item["allocations"]):
            received_kg += Decimal(str(row["qty_kg"]))
            owed += Decimal(str(row["qty_kg"])) * floor_price[row["batch_id"]]

    summary = call(client, "GET", "/api/impact-summary")
    cost = summary["kas_kelompok_tani"]["logistics_cost_total"]
    assert cost == done["metrics"]["total_cost"] > 0
    sold = Decimal(str(summary["sold_kg"]))
    assert received_kg > 0 and sold == Decimal(str(before["sold_kg"])) + received_kg
    carried = sum(
        Decimal(str(c["qty_kg"] if c["actual_qty_kg"] is None else c["actual_qty_kg"]))
        for stop in done["stops"]
        for c in stop["loads"]
    )
    per_kg = (Decimal(cost) / carried).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    assert summary["logistics_cost_per_kg"] == per_kg
    # Seluruh setoran sudah dihitung sejak diterima; penjualan hanya memindahkan dari stok.
    assert summary["farmer_payable_total"] == before["farmer_payable_total"]
    assert summary["farmer_payable_unsold"] == before["farmer_payable_unsold"] - owed
