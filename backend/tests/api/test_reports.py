"""Tes nota petani dan ringkasan dampak (BR-27) pada data seed."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Batch, TripRecommendation, TripStop, TripStopCargo
from app.models.enums import BatchLocation, CargoAction, RecommendationStatus
from app.repositories import trip as trip_repo


def test_nota_petani(seeded: TestClient) -> None:
    rows = seeded.get("/api/farmer-statements").json()
    for line in [line for r in rows for line in r["lines"]]:
        assert line["amount"] == round(line["intake_kg"] * line["floor_price_per_kg"])
    sold = [r for r in rows if r["sold_kg"] > 0]
    assert len(sold) == 1
    assert sold[0]["sold_kg"] == 9.5
    assert sold[0]["farmer_payable_amount"] == sum(x["amount"] for x in sold[0]["lines"])
    assert sold[0]["lines"][0]["floor_price_per_kg"] == 35000
    one = seeded.get("/api/farmer-statements", params={"farmer_name": sold[0]["farmer_name"]})
    assert [r["farmer_name"] for r in one.json()] == [sold[0]["farmer_name"]]


def test_ringkasan_dampak(seeded: TestClient) -> None:
    body = seeded.get("/api/impact-summary").json()
    assert body["sold_kg"] == 9.5
    rows = seeded.get("/api/farmer-statements").json()
    payable = body["farmer_payable_total"]
    assert payable == sum(r["farmer_payable_amount"] for r in rows)
    used = payable - body["farmer_payable_unsold"]
    assert used >= 332500 and body["farmer_payable_unsold"] > 0
    kas = body["kas_kelompok_tani"]
    assert kas["gross_surplus"] == body["gross_revenue"] - used
    assert kas["logistics_cost_total"] == 0
    # Sudah ada penjualan tetapi belum ada trip selesai: biaya per kg belum diketahui.
    assert body["logistics_cost_per_kg"] is None
    intake = sum(x["intake_kg"] for r in rows for x in r["lines"])
    assert body["avg_farmer_price_per_kg"] == round(payable / intake)
    assert body["farmer_price_uplift_percent"] > 0
    assert body["savings_vs_separate_trips_percent"] is None


def test_tanpa_penjualan_nilai_null(client: TestClient) -> None:
    body = client.get("/api/impact-summary").json()
    assert body["sold_kg"] == 0
    assert body["avg_farmer_price_per_kg"] is None
    assert body["kas_per_kg_potential"] is None
    assert body["logistics_cost_per_kg"] is None


def per_kg(client: TestClient) -> int | None:
    return client.get("/api/impact-summary").json()["logistics_cost_per_kg"]


def finish_seed_trip(db: Session) -> tuple[TripRecommendation, list[TripStopCargo]]:
    """Menandai rencana seed ``SELESAI`` dan mengembalikan baris ``LOAD``-nya."""
    rec = db.get(TripRecommendation, "REC-AI-101")
    rec.status = RecommendationStatus.SELESAI
    loads = [
        cargo
        for stop in trip_repo.stops_of(db, rec.recommendation_id)
        for cargo in trip_repo.cargos_of(db, stop.id)
        if cargo.action == CargoAction.LOAD
    ]
    db.commit()
    return rec, loads


def copy_row(row: Any, **changes: Any) -> Any:
    values = {c.key: getattr(row, c.key) for c in row.__table__.columns if c.key != "id"}
    return type(row)(**{**values, **changes})


def test_biaya_per_kg_memakai_berat_timbang_ulang(seeded: TestClient, db_session: Session) -> None:
    rec, loads = finish_seed_trip(db_session)
    carried = sum(c.qty_kg for c in loads)
    assert per_kg(seeded) == round(rec.total_cost / float(carried))

    loads[0].actual_qty_kg = loads[0].qty_kg - 5
    db_session.commit()
    assert per_kg(seeded) == round(rec.total_cost / float(carried - 5))


def test_biaya_per_kg_null_bila_tidak_ada_kg_terangkut(
    seeded: TestClient, db_session: Session
) -> None:
    _, loads = finish_seed_trip(db_session)
    for cargo in loads:
        cargo.actual_qty_kg = 0
    db_session.commit()
    assert per_kg(seeded) is None


def test_biaya_per_kg_rata_rata_tertimbang_dua_trip(
    seeded: TestClient, db_session: Session
) -> None:
    rec, loads = finish_seed_trip(db_session)
    stop: TripStop = loads[0].trip_stop
    second = copy_row(rec, recommendation_id="REC-AI-999", total_cost=100_000)
    db_session.add(second)
    db_session.flush()
    second_stop = copy_row(stop, trip_recommendation_id=second.recommendation_id)
    db_session.add(second_stop)
    db_session.flush()
    db_session.add(copy_row(loads[0], trip_stop_id=second_stop.id, qty_kg=2))
    db_session.commit()

    carried = float(sum(c.qty_kg for c in loads)) + 2
    assert per_kg(seeded) == round((rec.total_cost + 100_000) / carried)


def test_stok_yang_sudah_keluar_tanpa_pendapatan_dihitung_sebagai_biaya(
    seeded: TestClient, make_batch
) -> None:
    before = seeded.get("/api/impact-summary").json()
    batch = make_batch("COLD_STORAGE", weight_kg=20.0)
    sold = seeded.post(f"/api/batches/{batch['batch_id']}/offline-sale", json={"qty_kg": 20.0})
    assert sold.status_code == 200, sold.text
    after = seeded.get("/api/impact-summary").json()
    owed = 20 * 35000
    assert after["farmer_payable_unsold"] == before["farmer_payable_unsold"]
    assert after["kas_kelompok_tani"]["net"] == before["kas_kelompok_tani"]["net"] - owed
    assert after["revenue_unrecorded_kg"] == before["revenue_unrecorded_kg"] + 20.0


def test_stok_busuk_di_hub_bukan_stok_lagi(seeded: TestClient, db_session: Session) -> None:
    before = seeded.get("/api/impact-summary").json()
    batch = db_session.get(Batch, "BATCH-BDG-001")
    owed = round(batch.available_kg * batch.floor_price_per_kg)
    batch.remaining_shelf_life_hours = 0.0
    db_session.commit()
    after = seeded.get("/api/impact-summary").json()
    assert after["farmer_payable_unsold"] == before["farmer_payable_unsold"] - owed


def test_stok_diserahkan_ekspor_dihitung_sebagai_biaya(
    seeded: TestClient, db_session: Session
) -> None:
    before = seeded.get("/api/impact-summary").json()
    batch = db_session.get(Batch, "BATCH-BDG-004")
    qty, owed = float(batch.available_kg), round(batch.available_kg * batch.floor_price_per_kg)
    batch.current_location = BatchLocation.ARMADA_EKSPOR
    db_session.commit()
    after = seeded.get("/api/impact-summary").json()
    assert qty > 0
    assert after["farmer_payable_unsold"] == before["farmer_payable_unsold"] - owed
    assert after["revenue_unrecorded_kg"] == before["revenue_unrecorded_kg"] + qty
