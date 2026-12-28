"""``docs/openapi.json`` harus sama dengan skema aplikasi (dipakai tim frontend dan juri)."""

import json
from pathlib import Path

from app.main import app

SPEC = Path(__file__).resolve().parents[3] / "docs" / "openapi.json"


def test_openapi_json_tidak_basi() -> None:
    saved = json.loads(SPEC.read_text(encoding="utf-8"))
    current = json.loads(json.dumps(app.openapi()))
    message = "Jalankan: uv run python -m scripts.export_openapi"
    assert saved["paths"] == current["paths"], message
    assert saved["components"] == current["components"], message
