"""Jam awal demo otomatis (``SIMULATION_START=auto``): 12.00 WITA terdekat yang belum lewat."""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.core import clock
from app.core.config import get_settings
from app.services import clock_state


@pytest.fixture
def auto_start(monkeypatch: pytest.MonkeyPatch):
    def _set(real: str) -> None:
        monkeypatch.setenv("SIMULATION_START", "auto")
        get_settings.cache_clear()
        monkeypatch.setattr(clock, "real_now", lambda: datetime.fromisoformat(real))

    yield _set
    monkeypatch.undo()
    get_settings.cache_clear()


@pytest.mark.parametrize(
    ("real", "expected"),
    [
        ("2027-01-02T04:23:00+08:00", "2027-01-02T12:00:00+08:00"),
        ("2027-01-02T12:00:00+08:00", "2027-01-03T12:00:00+08:00"),
        ("2026-12-31T22:00:00+08:00", "2027-01-01T12:00:00+08:00"),
    ],
)
def test_next_noon(auto_start, real: str, expected: str) -> None:
    auto_start(real)
    assert clock_state.initial_simulated_now().isoformat() == expected


def test_default_uses_yaml() -> None:
    assert clock_state.initial_simulated_now().isoformat() == "2026-12-19T12:00:00+08:00"


def test_reset_moves_dummy_data_and_restart_keeps_day(seeded: TestClient, auto_start) -> None:
    auto_start("2027-01-02T08:00:00+08:00")
    assert seeded.post("/api/demo/reset").status_code == 200
    assert clock.to_iso() == "2027-01-02T12:00:00+08:00"
    trips = seeded.get("/api/ai/recommendations").json()
    assert min(t["trip_date"] for t in trips) == "2027-01-02"

    # Restart sesudah jam 12 tidak boleh melompat ke besok selama data masih ada.
    auto_start("2027-01-02T15:00:00+08:00")
    clock.reset()
    seeded.get("/api/batches")
    assert clock.to_iso() == "2027-01-02T12:00:00+08:00"
