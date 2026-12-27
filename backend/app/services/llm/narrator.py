"""Pekerja latar belakang: penjelasan rencana dan ringkasan alokasi (BR-08, BR-24, BR-25).

Dipicu setelah permintaan yang menulis; request tidak menunggu. Yang tertunda:

* batch dengan ``analysis_status = MENUNGGU``: model memilih rute di antara
  ``tie_candidates`` (selisih skor <= ``tie_margin_percent``) dan menulis ``summary``;
* draf tanpa jejak ``explain_plan`` atau ``submit_plan`` sukses: model menulis penjelasan.

Data dibaca dan ditulis di bawah kunci tulis; panggilan model di luar kunci. Hasil dibuang bila
data berubah selama menunggu. Kegagalan dicatat dan tidak diulang (teks deterministik tetap).
"""

import json
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.core import clock
from app.core.database import get_session_factory
from app.domain.pricing import format_rupiah
from app.models import AiToolLog, Batch, TripRecommendation
from app.models.enums import (
    BatchStatus,
    RecommendationStatus,
    StorageRoute,
    ToolCallStatus,
)
from app.repositories import batch as batch_repo
from app.repositories import master as master_repo
from app.repositories import trip as trip_repo
from app.services import recommendation_view, routing_recommendation
from app.services.llm import adapter, guard
from app.services.locking import serialized
from app.services.weather import get_weather

logger = logging.getLogger(__name__)

_EDITABLE = (RecommendationStatus.MENUNGGU_PERSETUJUAN, RecommendationStatus.DIREVISI_AI)
_PLAN_SYSTEM = (
    "Jelaskan rencana pengiriman stroberi ini kepada pengelola hub dalam Bahasa Indonesia, "
    "maksimal tiga kalimat dan 500 karakter tanpa daftar: alasan urutan dan hal yang perlu "
    "diperhatikan. "
    "Kutip hanya angka yang ada di data; jangan menghitung sendiri. Jangan menulis kode lokasi "
    "(LOC-...) atau label internal."
)
_BATCH_SYSTEM = (
    "Bantu pengelola hub memilih rute setoran stroberi. Pilih satu rute HANYA dari "
    "kandidat_seri, lalu panggil submit_summary dengan ringkasan Bahasa Indonesia maksimal dua "
    "kalimat. Kutip hanya angka yang ada di data. Jangan menyarankan perubahan margin petani."
)
_SUBMIT = {
    "type": "function",
    "name": "submit_summary",
    "description": "Kirim rute terpilih dan ringkasannya.",
    "parameters": {
        "type": "object",
        "properties": {
            "recommended_route": {"type": "string", "enum": [r.value for r in StorageRoute]},
            "summary": {"type": "string"},
        },
        "required": ["recommended_route", "summary"],
    },
}


@dataclass(frozen=True)
class _Pending:
    kind: str  # "BATCH" | "PLAN"
    item_id: str
    facts: dict[str, Any]
    ties: tuple[str, ...] = ()


def _batch_facts(db: Session, batch: Batch) -> _Pending:
    result = routing_recommendation.compute(
        batch,
        master_repo.cold_storage(db),
        get_weather(clock.now()).temperature_c,
        clock.now(),
        batch_repo.booked_for_cold_storage(db),
    )
    options = batch.routing_recommendation["options"]
    feasible = {o["route"] for o in options if o["feasible"]}
    ties = tuple(r.value for r in result.tie_candidates if r.value in feasible)  # BR-24
    facts = {
        "grade": batch.grade.value,
        "kematangan": batch.maturity_level.value,
        "berat_kg": float(batch.available_kg),
        "opsi": options,
        "kandidat_seri": list(ties),
        "margin_bersih": {
            o["route"]: format_rupiah(o["estimated_net_margin_per_kg"])
            for o in options
            if o["estimated_net_margin_per_kg"] is not None
        },
    }
    return _Pending("BATCH", batch.batch_id, facts, ties)


def _kg(cargo) -> float:
    return float(cargo.qty_kg if cargo.actual_qty_kg is None else cargo.actual_qty_kg)


def _when(moment: datetime) -> str:
    """Selalu WITA: PostgreSQL mengembalikan waktu dalam UTC."""
    return f"{clock.to_wita(moment):%d/%m %H.%M}"


def _plan_facts(db: Session, rec: TripRecommendation) -> _Pending:
    view = recommendation_view.to_out(db, rec)
    metrics = view.metrics
    loaded = sum(_kg(c) for s in view.stops for c in s.loads)
    facts = {
        "total_muatan_kg": round(loaded, 2),
        "tanggal": view.trip_date.isoformat(),
        "armada": view.vehicle.vehicle_id,
        "berangkat": _when(view.departure_time),
        "kembali": _when(view.estimated_return_time),
        "titik": [
            {
                "nama": s.location_name,
                "tiba": _when(s.eta),
                "muat": [
                    {
                        "batch": c.batch_id,
                        "kg": _kg(c),
                    }
                    for c in s.loads
                ],
                "bongkar": [
                    {
                        "batch": c.batch_id,
                        "kg": _kg(c),
                    }
                    for c in s.unloads
                ],
            }
            for s in view.stops
        ],
        "jarak_km": metrics.total_distance_km,
        "total_biaya": format_rupiah(metrics.total_cost),
        "biaya_per_kg": format_rupiah(metrics.cost_per_kg),
        "peringatan": view.warnings,
        "tidak_terangkut": view.unassigned_items,
    }
    return _Pending("PLAN", rec.recommendation_id, facts)


def _explained(db: Session, rec_id: str) -> bool:
    return any(
        t.tool_name == "explain_plan"
        or (t.tool_name == "submit_plan" and t.status == ToolCallStatus.OK)
        for t in trip_repo.tool_logs_of(db, rec_id)
    )


@serialized
def _next(db: Session, done: set[tuple[str, str]]) -> _Pending | None:
    """Batch didahulukan: pengelola sedang menunggunya di layar setoran."""
    found = None
    for batch in batch_repo.list_all(db):
        stored = batch.routing_recommendation or {}
        if (
            batch.status == BatchStatus.MENUNGGU_KEPUTUSAN_ALOKASI
            and stored.get("analysis_status") == "MENUNGGU"
            and ("BATCH", batch.batch_id) not in done
        ):
            found = _batch_facts(db, batch)
            break
    if found is None:
        for rec in trip_repo.list_all(db):
            if (
                rec.status in _EDITABLE
                and ("PLAN", rec.recommendation_id) not in done
                and not _explained(db, rec.recommendation_id)
            ):
                found = _plan_facts(db, rec)
                break
    db.rollback()  # hanya membaca; jangan menahan transaksi selama menunggu model
    return found


def _ask(llm: adapter.LlmClient, item: _Pending) -> tuple[str, str | None, str | None]:
    """(teks, rute pilihan, galat). Teks yang ditolak diberi satu kesempatan ditulis ulang."""
    text = json.dumps(item.facts, ensure_ascii=False)
    history = [{"type": "user_input", "content": [{"type": "text", "text": text}]}]
    batch = item.kind == "BATCH"
    for _ in range(2):
        try:
            turn = llm.turn(
                _BATCH_SYSTEM if batch else _PLAN_SYSTEM,
                history,
                [_SUBMIT] if batch else [],
                float(adapter.limits()["timeout_seconds"]),
            )
        except adapter.LlmError as exc:
            return "", None, f"Panggilan LLM gagal ({exc})."
        if batch:
            args = next((c.arguments for c in turn.calls if c.name == "submit_summary"), {})
            summary, route = args.get("summary"), args.get("recommended_route")
            answer = summary.strip() if isinstance(summary, str) else ""
            if route not in item.ties:
                return "", None, "Rute pilihan LLM di luar kandidat yang diizinkan."
        else:
            answer, route = turn.text, None
        answer = guard.clean(answer)
        if guard.is_grounded(answer, [item.facts]):
            return answer, route, None
        logger.warning(
            "Teks LLM untuk %s ditolak (%d karakter): %s", item.item_id, len(answer), answer
        )
        note = f"{guard.REWRITE} Teks sebelumnya: {answer[:300]}"
        history = [*history, {"type": "user_input", "content": [{"type": "text", "text": note}]}]
    return "", None, "Teks LLM kosong atau memuat angka di luar data."


@serialized
def _save_batch(db: Session, item: _Pending, text: str, route: str | None, error: str | None):
    batch = batch_repo.get(db, item.item_id)
    stored = dict(batch.routing_recommendation or {}) if batch else {}
    if (
        batch is None
        or batch.status != BatchStatus.MENUNGGU_KEPUTUSAN_ALOKASI
        or stored.get("analysis_status") != "MENUNGGU"
        # Data berubah selama menunggu model (mis. demo/reset membuat batch ber-ID sama).
        or (item.facts and item.facts["opsi"] != stored.get("options"))
    ):
        db.rollback()
        return
    if error:
        stored["analysis_status"] = "FALLBACK"
    else:
        stored["analysis_status"], stored["summary"] = "SELESAI", text
        stored["recommended_route"] = route
    batch.routing_recommendation = stored
    db.commit()


@serialized
def _save_plan(db: Session, item: _Pending, text: str, error: str | None, duration: int):
    rec = db.get(TripRecommendation, item.item_id)
    if rec is None or rec.status not in _EDITABLE or _plan_facts(db, rec).facts != item.facts:
        db.rollback()
        return
    logs = trip_repo.tool_logs_of(db, rec.recommendation_id)
    db.add(
        AiToolLog(
            trip_recommendation_id=rec.recommendation_id,
            step=max((t.step or 0 for t in logs), default=0) + 1,
            tool_name="explain_plan",
            summary=error or "Penjelasan rencana ditulis LLM.",
            status=ToolCallStatus.ERROR if error else ToolCallStatus.OK,
            duration_ms=duration,
            created_at=clock.now(),
        )
    )
    if not error:
        rec.ai_explanation = text
        # Rute hasil jalur cadangan tetap ditandai fallback.
        if not any(t.status == ToolCallStatus.FALLBACK for t in logs):
            rec.is_fallback_mode = False
    db.commit()


def _handle(db: Session, llm: adapter.LlmClient, item: _Pending) -> None:
    started = time.monotonic()
    if item.kind == "BATCH" and not item.ties:  # tidak ada rute layak untuk dipilih
        _save_batch(db, item, "", None, "Tidak ada rute layak.")
        return
    try:
        text, route, error = _ask(llm, item)
    except Exception as exc:  # satu item rusak tidak boleh menyumbat antrean
        logger.exception("Penjelasan %s gagal diproses.", item.item_id)
        text, route, error = "", None, f"Gagal diproses ({type(exc).__name__})."
    duration = round((time.monotonic() - started) * 1000)
    if item.kind == "BATCH":
        _save_batch(db, item, text, route, error)
    else:
        _save_plan(db, item, text, error, duration)


def sweep(db: Session) -> None:
    """Mengerjakan semua yang tertunda, satu per satu."""
    llm = adapter.get_llm()
    if llm is None:
        return
    done: set[tuple[str, str]] = set()
    while item := _next(db, done):
        done.add((item.kind, item.item_id))
        _handle(db, llm, item)


_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="narrator")
_queued = threading.Event()


def _job() -> None:
    _queued.clear()
    try:
        with get_session_factory()() as db:
            sweep(db)
    except Exception:
        logger.exception("Pekerja penjelasan LLM gagal.")


def schedule() -> None:
    """Menjadwalkan satu sapuan; paling banyak satu yang mengantre."""
    if adapter.get_llm() is None or _queued.is_set():
        return
    _queued.set()
    _executor.submit(_job)
