"""Penolakan rencana: agen LLM dengan cadangan deterministik (BR-05, BR-08, BR-12, BR-25).

Bila LLM tersedia, agen mencari opsi yang mengangkut semua muatan dan berbeda dari rencana yang
ditolak. Bila tidak ada LLM atau agen gagal, alasan dipetakan lewat kata kunci ke satu tindakan:

* biaya: armada lain yang lebih murah (bertermal didahulukan);
* jadwal: geser berangkat ``dispatch_preparation_minutes`` lebih awal, atau lebih lambat bila
  sudah paling awal atau alasannya menyebut "pagi";
* urutan: urutan pemberhentian peringkat berikutnya;
* kapasitas/kendaraan: armada berkapasitas lebih besar.

Revisi harus mengangkut semua muatan yang sama. Bila tidak ada alternatif atau alasan tidak
dikenali, rencana ``DITOLAK`` dan muatannya ditahan sampai "Susun Ulang".
"""

import re
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core import clock
from app.core.params import load_domain_config
from app.domain import routing
from app.domain.errors import DomainRuleError
from app.domain.pricing import format_rupiah
from app.models import TripRecommendation
from app.models.enums import RecommendationStatus
from app.repositories import trip as trip_repo
from app.schemas.recommendation import RecommendationOut
from app.services import planning, recommendation_view
from app.services.approval import require_plan
from app.services.llm import adapter, agent, guard
from app.services.locking import serialized

_EDITABLE = (RecommendationStatus.MENUNGGU_PERSETUJUAN, RecommendationStatus.DIREVISI_AI)
# Diperiksa berurutan: "jadwal berangkat" harus kena jadwal sebelum kata lain.
_KEYWORDS = (
    ("cost", ("biaya", "mahal", "ongkos")),
    ("schedule", ("jadwal", "jam", "berangkat", "pagi", "siang", "sore", "malam")),
    ("sequence", ("urutan", "pemberhentian", "rute")),
    ("vehicle", ("kapasitas", "kendaraan", "armada", "truk", "mobil")),
)


def _topic(reason: str) -> str | None:
    words = set(re.findall(r"\w+", reason.lower()))
    return next((topic for topic, keys in _KEYWORDS if words & set(keys)), None)


class _Draft:
    """Muatan rencana lama yang masih bisa diangkut beserta alat untuk menghitung ulang."""

    def __init__(self, db: Session, rec: TripRecommendation, now: datetime) -> None:
        self.db, self.rec, self.now = db, rec, now
        stored = planning.stored_cargo(db, rec)
        candidates = planning.candidates_now(db, now)
        self.members = {k: candidates[k] for k in stored if k in candidates}
        self.complete = len(self.members) == len(stored) and all(
            c.job and planning.job_lots(c.job) == stored[k] for k, c in self.members.items()
        )
        self.day = max(rec.trip_date, now.date())
        self.vehicles = {v.vehicle_id: v for v in planning.available_vehicles(db, self.day)}
        self.booked = planning.booked_cold_kg(db, trip_repo.list_all(db))

    def plan(self, vehicle_ids: list[str], **options):
        """(rencana, jejak) bila semua muatan terangkut dengan armada itu, selain itu ``None``."""
        vehicles = [self.vehicles[i] for i in vehicle_ids if i in self.vehicles]
        if not (self.complete and vehicles):
            return None
        plan, logs = planning.build_plan(
            self.db, self.day, self.members, self.now, self.booked, vehicles=vehicles, **options
        )
        return (plan, logs) if plan.stops and not plan.unassigned else None

    def scenario(self) -> planning.Scenario:
        return planning.scenario(
            self.db, self.day, self.members, self.now, self.booked, list(self.vehicles.values())
        )

    def changes(self, plan: routing.Plan) -> str | None:
        """Alasan rencana ``plan`` tidak bisa menggantikan rencana yang ditolak."""
        if not (self.complete and plan.stops) or plan.unassigned:
            return "Revisi harus mengangkut semua muatan rencana lama."
        stops = trip_repo.stops_of(self.db, self.rec.recommendation_id)
        same = (
            plan.vehicle_id == self.rec.vehicle_id
            and plan.departure_time == clock.to_wita(self.rec.departure_time)
            and [s.location_id for s in plan.stops] == [s.location_id for s in stops]
        )
        return "Rencana itu sama dengan yang ditolak." if same else None


def _cheaper(draft: _Draft, reason: str):
    found = []
    for vehicle_id in draft.vehicles:
        if vehicle_id == draft.rec.vehicle_id:
            continue
        result = draft.plan([vehicle_id])
        if result and result[0].total_cost < draft.rec.total_cost:
            thermal = draft.vehicles[vehicle_id].has_thermal_box
            found.append(((not thermal, result[0].total_cost, vehicle_id), result))
    if not found:
        return None
    result = min(found)[1]
    saved = draft.rec.total_cost - result[0].total_cost
    return result, f"Armada diganti ke {result[0].vehicle_id}, hemat {format_rupiah(saved)}."


def _shifted(draft: _Draft, reason: str):
    step = timedelta(minutes=load_domain_config().planning.dispatch_preparation_minutes)
    current = clock.to_wita(draft.rec.departure_time)
    earliest = planning.earliest_departure(draft.day, draft.now)
    later = "pagi" in reason.lower() or current - step < earliest
    target = max(current + step if later else current - step, earliest)
    if target.time() < load_domain_config().planning.earliest_departure_time:
        return None  # bergeser melewati tengah malam
    result = draft.plan([draft.rec.vehicle_id], departure_at=target)
    if not result or target == current:
        return None
    return result, f"Jam berangkat digeser menjadi {target:%d/%m %H.%M}."


def _next_sequence(draft: _Draft, reason: str):
    stops = trip_repo.stops_of(draft.db, draft.rec.recommendation_id)
    current = [s.location_id for s in stops[1:-1]]
    result = draft.plan([draft.rec.vehicle_id], after_sequence=current)
    if not result or [s.location_id for s in result[0].stops[1:-1]] == current:
        return None
    return result, "Urutan pemberhentian diganti dengan urutan terbaik berikutnya."


def _bigger(draft: _Draft, reason: str):
    current = draft.vehicles.get(draft.rec.vehicle_id)
    if current is None:
        return None
    larger = [i for i, v in draft.vehicles.items() if v.capacity_kg > current.capacity_kg]
    result = draft.plan(larger)
    if not result:
        return None
    return result, f"Armada diganti ke {result[0].vehicle_id} yang lebih besar."


_ACTIONS = {
    "cost": _cheaper,
    "schedule": _shifted,
    "sequence": _next_sequence,
    "vehicle": _bigger,
}


def _editable(db: Session, rec_id: str) -> TripRecommendation:
    rec = require_plan(db, rec_id)
    if rec.status == RecommendationStatus.DITOLAK:
        raise DomainRuleError("Rencana ini sudah ditolak.")
    if rec.status not in _EDITABLE:
        raise DomainRuleError("Rencana yang sudah disetujui tidak bisa ditolak.")
    return rec


@serialized
def _brief(db: Session, rec_id: str):
    """Salinan data untuk agen: (skenario, tanggal, ringkasan rencana lama, pemeriksa)."""
    rec = _editable(db, rec_id)
    draft = _Draft(db, rec, clock.now())
    if not (draft.complete and draft.members):
        return None
    scenario = draft.scenario()
    stops = trip_repo.stops_of(db, rec.recommendation_id)
    # Disalin sekarang agar pemeriksa agen tidak menyentuh database di luar kunci.
    current = (
        rec.vehicle_id,
        clock.to_wita(rec.departure_time),
        [s.location_id for s in stops],
    )
    before = (
        f"armada {current[0]}, berangkat {current[1]:%d/%m %H.%M}, "
        f"urutan {', '.join(current[2][1:-1])}"
    )
    day = draft.day
    db.rollback()
    return scenario, day, before, current


def _consult(db: Session, rec_id: str, reason: str) -> agent.Choice | None:
    llm = adapter.get_llm()
    if llm is None:
        return None
    brief = _brief(db, rec_id)
    if brief is None:
        return None
    scenario, day, before, current = brief

    def accept(plan: routing.Plan) -> str | None:
        if not plan.stops or plan.unassigned:
            return "Revisi harus mengangkut semua muatan rencana lama."
        found = (plan.vehicle_id, plan.departure_time, [s.location_id for s in plan.stops])
        return "Rencana itu sama dengan yang ditolak." if found == current else None

    task = (
        f"Pengelola menolak rencana {day.isoformat()} ({before}). Alasannya: {reason}. "
        "Cari revisi yang menjawab alasan itu."
    )
    return agent.run(llm, task, scenario, day, accept)


def reject(db: Session, rec_id: str, reason: str) -> RecommendationOut:
    return _save(db, rec_id, reason, _consult(db, rec_id, reason))


@serialized
def _save(db: Session, rec_id: str, reason: str, choice: agent.Choice | None) -> RecommendationOut:
    rec = _editable(db, rec_id)
    now = clock.now()
    draft = _Draft(db, rec, now)
    outcome = None
    by_agent = False
    if choice and choice.options is not None and draft.complete and draft.members:
        scenario = draft.scenario()
        options = dict(choice.options)
        if "departure_at" in options:
            earliest = scenario.context.earliest_departure
            options["departure_at"] = max(options["departure_at"], earliest)
        plan = scenario.plan(**options)
        if draft.changes(plan) is None:
            by_agent = True
            grounded = guard.is_grounded(choice.explanation, [agent.describe(plan, draft.day)])
            message = choice.explanation if grounded else "Rencana direvisi sesuai alasan."
            outcome = (plan, choice.logs), message
    if outcome is None:
        topic = _topic(reason)
        outcome = _ACTIONS[topic](draft, reason) if topic else None
        if outcome and choice:
            (plan, logs), message = outcome
            outcome = (plan, choice.logs + logs), message
    planning.add_note(rec, "HUB", reason, now)
    rec.updated_at = now
    if outcome:
        (plan, logs), message = outcome
        rec.status = RecommendationStatus.DIREVISI_AI
        rec.trip_date = max(rec.trip_date, now.date())
        cold = any(
            c.cargo_type == routing.CargoType.KE_COLD_STORAGE for s in plan.stops for c in s.cargos
        )
        planning.write_plan(db, rec, plan, logs, cold, now)
        if by_agent:
            rec.is_fallback_mode = False
            if message == choice.explanation:
                rec.ai_explanation = message
        planning.add_note(rec, "AI", message, now)
    else:
        rec.status = RecommendationStatus.DITOLAK
        rec.holds_cargo = True
        if choice:
            planning.append_logs(db, rec, choice.logs, now)
        planning.add_note(
            rec,
            "AI",
            (
                "Tidak ada alternatif otomatis untuk alasan ini."
                if draft.complete
                else "Isi rencana sudah berubah sejak draf dibuat."
            )
            + ' Muatan ditahan sampai pengelola menekan "Susun Ulang".',
            now,
        )
    db.flush()
    planning.request_auto_plan(db, "MANUAL")
    db.commit()
    return recommendation_view.to_out(db, rec)
