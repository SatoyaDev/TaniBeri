"""Uji coba Gemini asli di laptop; bukan bagian dari pytest (BR-05, BR-08, BR-24).

Jalankan dari folder ``backend``::

    uv run python -m scripts.llm_smoke

Memakai ``GEMINI_API_KEY`` dan ``GEMINI_MODEL`` dari ``.env``, database SQLite sementara di
memori (Neon tidak disentuh), dan data demo. Key tidak pernah dicetak.
"""

import os

os.environ["DATABASE_URL"] = "sqlite://"  # harus sebelum mengimpor app

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import models  # noqa: E402, F401
from app.core.config import get_settings  # noqa: E402
from app.core.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.llm import adapter, narrator  # noqa: E402

BATCH = {
    "farmer_name": "Petani Uji",
    "farmer_phone": "080000000000",
    "weight_kg": 40.0,
    "grade": "A",
    "maturity_level": "CUKUP_MATANG",
    "production_cost_per_kg": 28000,
    "farmer_margin_per_kg": 7000,
    "normal_price_per_kg": 55000,
    "farmer_price_confirmed": True,
}


def _ping(llm: adapter.LlmClient, key: str) -> bool:
    history = [{"type": "user_input", "content": [{"type": "text", "text": "Jawab: siap."}]}]
    try:
        print("Jawaban model :", llm.turn("Jawab singkat.", history, [], 20).text)
        return True
    except adapter.LlmError as exc:
        print("GAGAL         :", str(exc.__cause__ or exc).replace(key, "***")[:800])
        return False


def _show(title: str, plan: dict) -> None:
    print(f"\n== {title}: {plan['recommendation_id']} {plan['status']}")
    print("fallback      :", plan["is_fallback_mode"])
    print("armada/biaya  :", plan["vehicle"]["vehicle_id"], plan["metrics"]["total_cost"])
    print("penjelasan    :", plan["ai_explanation"])
    for tool in plan["tool_calls"]:
        print(f"  {tool['step']}. {tool['tool_name']} [{tool['status']}] {tool['summary']}")


def main() -> None:
    llm = adapter.get_llm()
    if llm is None:
        raise SystemExit("GEMINI_API_KEY dan GEMINI_MODEL harus diisi di backend/.env.")
    settings = get_settings()
    print("Model         :", settings.gemini_model)
    if not _ping(llm, settings.gemini_api_key.strip()):
        raise SystemExit(1)

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, autoflush=False)()
    app.dependency_overrides[get_db] = lambda: db
    narrator.schedule = lambda: None  # sapuan dipanggil langsung di bawah
    client = TestClient(app)

    def send(method: str, url: str, **kwargs):
        response = client.request(method, url, **kwargs)
        if response.status_code >= 300:
            raise SystemExit(f"{method} {url} -> {response.status_code} {response.text}")
        return response.json()

    send("POST", "/api/demo/reset")
    batch = send("POST", "/api/batches", json=BATCH)
    narrator.sweep(db)
    stored = next(b for b in send("GET", "/api/batches") if b["batch_id"] == batch["batch_id"])[
        "routing_recommendation"
    ]
    print("\n== Ringkasan alokasi:", stored["analysis_status"], stored["recommended_route"])
    print(stored["summary"])
    plans = send("GET", "/api/ai/recommendations")
    for plan in plans:
        _show("Penjelasan latar belakang", plan)
    first = plans[0]["recommendation_id"]
    url = f"/api/ai/recommendations/{first}/reject"
    _show("Tolak", send("POST", url, json={"reason": "Sopir minta truk yang lebih besar"}))
    body = {"replace_recommendation_id": first, "instruction": "Utamakan pesanan hotel"}
    _show("Susun Ulang", send("POST", "/api/ai/recommendations/generate", json=body))


if __name__ == "__main__":
    main()
