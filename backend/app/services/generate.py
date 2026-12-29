"""``generate`` / "Susun Ulang": draf buatan pengelola (BR-12, BR-13, BR-20, BR-25).

Muatan: daftar yang diminta, atau batch menunggu angkut dan pesanan bertanggal kirim sama
dengan ``trip_date`` ditambah isi rencana yang diganti; muatan draf lain tidak ikut diambil saat
mengganti. Muatan yang ditahan ikut terpilih
(tindakan pengelola melepas tahanan). Hasilnya draf beku sampai disetujui atau ditolak.
Bila LLM tersedia, agen memilih opsi perencana dari ``instruction``; panggilan model berjalan di
luar kunci tulis dan hasilnya dihitung ulang saat disimpan. Tanpa LLM atau bila agen gagal:
rencana standar (``is_fallback_mode: true``).
"""

from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core import clock
from app.domain import routing
from app.domain.errors import DomainRuleError
from app.models import Batch, Order, TripRecommendation, Vehicle
from app.models.enums import (
    RecommendationCreatedBy,
    RecommendationStatus,
    RecommendationTrigger,
)
from app.repositories import trip as trip_repo
from app.schemas.recommendation import GenerateIn, RecommendationOut
from app.services import planning, recommendation_view
from app.services.errors import NotFoundError
from app.services.llm import adapter, agent
from app.services.locking import serialized

_EDITABLE = (RecommendationStatus.MENUNGGU_PERSETUJUAN, RecommendationStatus.DIREVISI_AI)
_COMMITTED = (RecommendationStatus.DISETUJUI, RecommendationStatus.BERJALAN)
_EMPTY = "Tidak ada muatan yang perlu diangkut untuk tanggal tersebut."


def _replaced(db: Session, rec_id: str | None) -> TripRecommendation | None:
    if rec_id is None:
        return None
    rec = db.get(TripRecommendation, rec_id)
    if rec is None:
        raise NotFoundError(f"Rencana {rec_id} tidak ditemukan.")
    if rec.status not in _EDITABLE and not rec.holds_cargo:
        raise DomainRuleError("Hanya draf atau rencana yang muatannya ditahan yang bisa diganti.")
    return rec


def _active(db: Session, skip: TripRecommendation | None) -> dict[planning.Key, str]:
    """Muatan yang dipegang rencana disetujui, berjalan, atau draf beku lain."""
    found: dict[planning.Key, str] = {}
    for rec in trip_repo.list_all(db):
        if rec is not skip and (rec.status in _COMMITTED or planning.is_frozen(rec)):
            found |= {k: rec.recommendation_id for k in planning.stored_cargo(db, rec)}
    return found


def _in_other_drafts(db: Session, old: TripRecommendation) -> set[planning.Key]:
    """Muatan draf sistem lain: tetap di sana saat satu rencana disusun ulang."""
    return {
        k
        for rec in trip_repo.list_all(db)
        if rec is not old and rec.status in _EDITABLE
        for k in planning.stored_cargo(db, rec)
    }


def _requested(db: Session, data: GenerateIn) -> list[planning.Key]:
    keys = []
    for kind, model, ids in (("BATCH", Batch, data.batch_ids), ("ORDER", Order, data.order_ids)):
        for item_id in ids:
            if db.get(model, item_id) is None:
                raise NotFoundError(f"{item_id} tidak ditemukan.")
            keys.append((kind, item_id))
    return keys


def _day(
    db: Session,
    data: GenerateIn,
    old: TripRecommendation | None,
    today: date,
    taken: dict[planning.Key, str],
) -> date:
    if data.trip_date:
        if data.trip_date < today:
            raise DomainRuleError("trip_date tidak boleh sebelum hari ini.")
        return data.trip_date
    if old is not None:
        return max(old.trip_date, today)
    dates = [
        db.get(Order, key[1]).delivery_date
        for key in planning.candidates_now(db, clock.now())
        if key[0] == "ORDER" and key not in taken
    ]
    return min((d for d in dates if d and d >= today), default=today)


@dataclass
class _Inputs:
    old: TripRecommendation | None
    day: date
    members: dict[planning.Key, planning.Candidate]
    vehicles: list[routing.VehicleSpec]
    booked: Decimal


def load_inputs(db: Session, data: GenerateIn, now: datetime) -> _Inputs:
    old = _replaced(db, data.replace_recommendation_id)
    requested = _requested(db, data)
    active = _active(db, old)
    for key in requested:
        if key in active:
            raise DomainRuleError(f"{key[1]} sudah termasuk dalam rencana {active[key]}.")
    day = _day(db, data, old, now.date(), active)
    candidates = {k: c for k, c in planning.candidates_now(db, now).items() if k not in active}
    if requested:
        missing = [k[1] for k in requested if k not in candidates]
        if missing:
            raise DomainRuleError(f"{', '.join(missing)} belum bisa diangkut.")
        members = {k: candidates[k] for k in requested}
    else:
        kept = set(planning.stored_cargo(db, old)) if old else set()
        elsewhere = _in_other_drafts(db, old) if old else set()
        members = {
            k: c
            for k, c in candidates.items()
            if k in kept
            or (
                k not in elsewhere and (k[0] == "BATCH" or db.get(Order, k[1]).delivery_date == day)
            )
        }
    vehicles = planning.available_vehicles(db, day)
    if data.vehicle_id:
        if db.get(Vehicle, data.vehicle_id) is None:
            raise NotFoundError(f"Armada {data.vehicle_id} tidak ditemukan.")
        vehicles = [v for v in vehicles if v.vehicle_id == data.vehicle_id]
        if not vehicles:
            raise DomainRuleError(f"Armada {data.vehicle_id} tidak tersedia pada tanggal itu.")
    booked = planning.booked_cold_kg(db, trip_repo.list_all(db))
    return _Inputs(old, day, members, vehicles, booked)


def _scenario(db: Session, found: _Inputs, now: datetime) -> planning.Scenario:
    return planning.scenario(db, found.day, found.members, now, found.booked, found.vehicles)


@serialized
def _brief(db: Session, data: GenerateIn) -> tuple[planning.Scenario, date]:
    now = clock.now()
    found = load_inputs(db, data, now)
    scenario = _scenario(db, found, now)
    db.rollback()  # hanya membaca; jangan menahan transaksi selama menunggu model
    return scenario, found.day


def _consult(db: Session, data: GenerateIn) -> agent.Choice | None:
    llm = adapter.get_llm()
    if llm is None:
        return None
    scenario, day = _brief(db, data)
    if not scenario.jobs:
        return None
    left_out = len(scenario.plan().unassigned)

    def accept(plan: routing.Plan) -> str | None:
        if len(plan.unassigned) > left_out:
            return "Pilihan itu meninggalkan lebih banyak muatan daripada rencana standar."
        return None

    task = f"Susun rencana pengiriman untuk {day.isoformat()}."
    if data.instruction:
        task += f" Permintaan pengelola: <permintaan>{data.instruction}</permintaan>"
    return agent.run(llm, task, scenario, day, accept)


def generate(db: Session, data: GenerateIn) -> RecommendationOut:
    return _save(db, data, _consult(db, data))


def _chosen(db: Session, found: _Inputs, now: datetime, choice: agent.Choice):
    """Menghitung ulang pilihan agen dengan data terbaru; ``None`` bila tidak sah lagi."""
    if choice.options is None:
        return None
    scenario = _scenario(db, found, now)
    options = dict(choice.options)
    if "departure_at" in options:
        options["departure_at"] = max(options["departure_at"], scenario.context.earliest_departure)
    plan = scenario.plan(**options)
    baseline = scenario.plan()
    if not plan.stops or len(plan.unassigned) > len(baseline.unassigned):
        return None
    return plan


@serialized
def _save(db: Session, data: GenerateIn, choice: agent.Choice | None) -> RecommendationOut:
    now = clock.now()
    found = load_inputs(db, data, now)
    old, day, members = found.old, found.day, found.members
    agent_plan = _chosen(db, found, now, choice) if choice and members else None
    plan = logs = None
    if agent_plan:
        plan, logs = agent_plan, choice.logs
    elif members:
        plan, logs = planning.build_plan(
            db, day, members, now, found.booked, vehicles=found.vehicles
        )
        logs = (choice.logs if choice else []) + logs
    if plan is None or not plan.stops:
        reasons = " ".join(u.reason for u in plan.unassigned) if plan else ""
        raise DomainRuleError(f"{_EMPTY} {reasons}".strip())
    rec = planning.new_record(db, RecommendationCreatedBy.PENGELOLA, now)
    rec.trigger = RecommendationTrigger.MANUAL
    rec.trip_date = day
    if data.instruction:
        planning.add_note(rec, "HUB", data.instruction, now)
        if not agent_plan:
            why = "mode tanpa LLM" if choice is None else "asisten AI gagal; rencana standar"
            note = f"Instruksi dicatat, belum ditafsirkan ({why})."
            planning.add_note(rec, "AI", note, now)
    db.add(rec)
    cold = any(
        c.cargo_type == routing.CargoType.KE_COLD_STORAGE for s in plan.stops for c in s.cargos
    )
    if old is not None:
        old.status = RecommendationStatus.DITOLAK
        old.holds_cargo = False
        old.updated_at = now
        planning.add_note(old, "AI", "Disusun ulang.", now)
    planning.write_plan(db, rec, plan, logs, cold, now)
    if agent_plan:
        rec.is_fallback_mode = False
        rec.ai_explanation = agent.explanation_for(choice, plan, day) or rec.ai_explanation
    used = set(planning.stored_cargo(db, rec))
    for other in trip_repo.list_all(db):
        if other.holds_cargo and set(planning.stored_cargo(db, other)) <= used:
            other.holds_cargo = False
    db.flush()
    planning.request_auto_plan(db, "MANUAL")
    db.commit()
    return recommendation_view.to_out(db, rec)
