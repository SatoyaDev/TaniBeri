"""Nota petani, kas kelompok, dan ringkasan dampak (BR-27). Hanya membaca.

Dasar uang: kg pada pesanan ``SELESAI`` (alokasi sudah dikurangi susut timbang ulang).
Penjualan offline tidak mencatat harga sehingga tidak masuk nilai uang.

* ``hak petani = sum ROUND_HALF_UP(kg_setoran x floor batch)``: seluruh setoran dibayar.
* Biaya petani yang sudah terpakai = floor x (terjual online + susut + terjual offline +
  diserahkan ekspor + stok busuk); sisanya masih stok (``farmer_payable_unsold``).
  Penjualan offline dan ekspor belum mencatat harga (``revenue_unrecorded_kg``), jadi kas
  dihitung konservatif.
* ``surplus bruto = pendapatan - biaya terpakai``; ``kas bersih = surplus - biaya trip SELESAI``.
* ``susut% = susut / setoran x 100``; ``susut terhindar = setoran x (baseline - susut%) / 100``.
* ``biaya logistik per kg = biaya trip SELESAI / kg yang dimuat trip itu`` (berat timbang ulang
  bila ada); ``null`` bila belum ada trip SELESAI atau kg yang dimuat 0 (biaya belum
  diketahui, bukan Rp0).
* ``harga baseline`` = rata-rata baseline per grade, ditimbang kg setoran.
"""

from collections import defaultdict
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core import clock
from app.core.params import load_domain_params
from app.domain.pricing import round_half_up
from app.models import Batch, TripRecommendation
from app.models.enums import BatchLocation, CargoAction, DeliveryStatus, RecommendationStatus
from app.repositories import batch as batch_repo
from app.repositories import order as order_repo
from app.repositories import trip as trip_repo
from app.schemas.report import FarmerStatementOut, ImpactSummaryOut, KasOut, StatementLineOut
from app.services.shelf_state import current_remaining
from app.services.stock import kg

_ZERO = Decimal("0.00")
_NOTE = "Estimasi berdasarkan data simulasi."


def _sold_per_batch(db: Session) -> dict[str, Decimal]:
    sold: dict[str, Decimal] = defaultdict(lambda: _ZERO)
    for order in order_repo.list_all(db, delivery_status=DeliveryStatus.SELESAI):
        for item in order_repo.items_of(db, order.order_id):
            for row in order_repo.allocations_of_item(db, item.id):
                sold[row.batch_id] += kg(row.qty_kg)
    return sold


def _total(values) -> Decimal:
    return sum((kg(v) for v in values), _ZERO)


def _line(batch: Batch, sold: Decimal) -> StatementLineOut:
    return StatementLineOut(
        batch_id=batch.batch_id,
        grade=batch.grade.value,
        intake_kg=kg(batch.weight_kg),
        sold_kg=sold,
        floor_price_per_kg=batch.floor_price_per_kg,
        amount=round_half_up(kg(batch.weight_kg) * batch.floor_price_per_kg),
    )


def _carried(db: Session, trips: list[TripRecommendation]) -> Decimal:
    """Kg yang dimuat trip: tiap muatan dihitung sekali, pada baris ``LOAD``."""
    return _total(
        c.qty_kg if c.actual_qty_kg is None else c.actual_qty_kg
        for trip in trips
        for stop in trip_repo.stops_of(db, trip.recommendation_id)
        for c in trip_repo.cargos_of(db, stop.id)
        if c.action == CargoAction.LOAD
    )


def farmer_statements(db: Session, farmer_name: str | None) -> list[FarmerStatementOut]:
    sold = _sold_per_batch(db)
    by_farmer: dict[int, list[Batch]] = defaultdict(list)
    for batch in sorted(batch_repo.list_all(db), key=lambda b: b.batch_id):
        by_farmer[batch.farmer_id].append(batch)
    result = []
    for batches in by_farmer.values():
        name = batches[0].farmer.name
        if farmer_name is not None and name != farmer_name:
            continue
        lines = [_line(b, sold.get(b.batch_id, _ZERO)) for b in batches]
        result.append(
            FarmerStatementOut(
                farmer_name=name,
                intake_kg=_total(b.weight_kg for b in batches),
                sold_kg=_total(line.sold_kg for line in lines),
                total_shrinkage_kg=_total(b.total_shrinkage_kg for b in batches),
                farmer_payable_amount=sum(line.amount for line in lines),
                lines=lines,
                note=f"{_NOTE} Harga dasar dibayar untuk seluruh setoran.",
            )
        )
    return sorted(result, key=lambda s: s.farmer_name)


def _exported_kg(batch: Batch) -> Decimal:
    handed = batch.current_location == BatchLocation.ARMADA_EKSPOR
    return kg(batch.available_kg) if handed else _ZERO


def _gone_kg(batch: Batch) -> Decimal:
    """Kg di luar penjualan online yang bukan stok lagi: susut, offline, ekspor, busuk."""
    expired = current_remaining(batch) <= 0 and not _exported_kg(batch)
    return (
        kg(batch.total_shrinkage_kg)
        + kg(batch.total_offline_sold_kg)
        + _exported_kg(batch)
        + (kg(batch.available_kg) if expired else _ZERO)
    )


def impact_summary(db: Session) -> ImpactSummaryOut:
    impact = load_domain_params()["impact"]
    batches = batch_repo.list_all(db)
    statements = farmer_statements(db, None)
    intake = _total(b.weight_kg for b in batches)
    sold = _total(s.sold_kg for s in statements)
    shrink = _total(b.total_shrinkage_kg for b in batches)
    payable = sum(s.farmer_payable_amount for s in statements)
    revenue = sum(
        o.total_amount for o in order_repo.list_all(db, delivery_status=DeliveryStatus.SELESAI)
    )
    trips = trip_repo.list_all(db, status=RecommendationStatus.SELESAI)
    logistics = sum(t.total_cost for t in trips)
    carried = _carried(db, trips)
    savings = [
        t.savings_vs_separate_trips_percent
        for t in trips
        if t.savings_vs_separate_trips_percent is not None
    ]

    baseline_loss = Decimal(str(impact["baseline_food_loss_rate_percent"]["value"]))
    loss_rate = shrink / intake * 100 if intake else _ZERO
    avoided = max(intake * (baseline_loss - loss_rate) / 100, _ZERO)

    weights: dict[str, Decimal] = defaultdict(lambda: _ZERO)
    for batch in batches:
        weights[batch.grade.value] += kg(batch.weight_kg)
    prices = {g: v["value"] for g, v in impact["baseline_farmer_price_per_kg"].items()}
    total_weight = sum(weights.values(), _ZERO)
    baseline_price = (
        round_half_up(sum(prices[g] * w for g, w in weights.items()) / total_weight)
        if total_weight
        else prices["A"]
    )

    sold_by_batch = _sold_per_batch(db)
    used = sum(
        round_half_up((sold_by_batch.get(b.batch_id, _ZERO) + _gone_kg(b)) * b.floor_price_per_kg)
        for b in batches
    )
    surplus = revenue - used
    net = surplus - logistics
    average = round_half_up(payable / intake) if intake else None
    return ImpactSummaryOut(
        as_of=clock.now(),
        intake_kg=intake,
        sold_kg=sold,
        total_shrinkage_kg=shrink,
        total_offline_sold_kg=_total(b.total_offline_sold_kg for b in batches),
        food_loss_rate_percent=round(float(loss_rate), 1),
        baseline_food_loss_rate_percent=float(baseline_loss),
        food_loss_avoided_kg=kg(avoided),
        gross_revenue=revenue,
        farmer_payable_total=payable,
        farmer_payable_unsold=payable - used,
        revenue_unrecorded_kg=_total(
            kg(b.total_offline_sold_kg) + _exported_kg(b) for b in batches
        ),
        kas_kelompok_tani=KasOut(gross_surplus=surplus, logistics_cost_total=logistics, net=net),
        kas_per_kg_potential=round_half_up(net / sold) if sold else None,
        avg_farmer_price_per_kg=average,
        baseline_farmer_price_per_kg=baseline_price,
        farmer_price_uplift_percent=(
            round((average / baseline_price - 1) * 100, 1) if average else None
        ),
        logistics_cost_per_kg=round_half_up(logistics / carried) if carried else None,
        savings_vs_separate_trips_percent=(
            round_half_up(Decimal(sum(savings)) / len(savings)) if savings else None
        ),
        note=_NOTE,
    )
