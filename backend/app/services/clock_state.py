"""Pemulihan jam simulasi setelah server restart (kontrak §1: "sekarang" = ``clock.now()``).

Rumus: ``jam = max(jam_awal, max(batches.updated_at))``.

``jam_awal`` = ``simulation.initial_simulated_now`` (YAML), atau bila env
``SIMULATION_START=auto``: 12.00 WITA terdekat yang belum lewat. Pada mode ``auto``, data yang
sudah ada menentukan jamnya sendiri (restart tidak melompat ke hari berikutnya). Semua
penulisan ``updated_at`` memakai jam simulasi (tidak pernah jam database), sehingga nilai
terbesarnya adalah jam simulasi terakhir. Hanya benar untuk satu worker.
"""

from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import get_settings
from app.core.params import load_domain_params
from app.repositories import batch as batch_repo


def _is_auto() -> bool:
    return get_settings().simulation_start.strip().lower() == "auto"


def initial_simulated_now() -> datetime:
    """Jam awal demo: YAML, atau 12.00 WITA terdekat yang belum lewat (mode ``auto``)."""
    if _is_auto():
        real = clock.real_now()
        noon = real.replace(hour=12, minute=0, second=0, microsecond=0)
        return noon if noon > real else noon + timedelta(days=1)
    raw = load_domain_params()["simulation"]["initial_simulated_now"]
    return clock.to_wita(datetime.fromisoformat(raw))


def ensure_clock(db: Session) -> None:
    """Menyetel jam simulasi sekali bila belum disetel."""
    if clock.is_simulated():
        return
    stored = [clock.to_wita(value) for value in batch_repo.all_updated_at(db)]
    if not (_is_auto() and stored):
        stored.append(initial_simulated_now())
    clock.set_simulated_now(max(stored))
