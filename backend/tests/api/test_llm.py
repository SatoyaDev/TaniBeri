"""Lapisan LLM dengan klien tiruan: agen, penjelasan latar belakang, tolak (BR-05, BR-08, BR-24)."""

import json
from datetime import UTC, date
from decimal import Decimal

import httpx2
import pytest

from app.core import clock
from app.domain import routing
from app.services import recommendation_view
from app.services.llm import adapter, agent, guard, narrator
from tests.api.conftest import batch_payload

REC = "/api/ai/recommendations/"


def call(name: str, **arguments):
    return adapter.Turn((adapter.FunctionCall(f"c-{name}", name, arguments),), "", ())


def say(text: str):
    return adapter.Turn((), text, ())


class FakeLlm:
    """Memutar naskah; tiap langkah boleh berupa ``Turn``, fungsi(history), atau galat."""

    def __init__(self, *script):
        self.script, self.seen = list(script), []

    def turn(self, system, history, tools, timeout):
        self.seen.append(json.dumps(history, ensure_ascii=False))
        step = self.script.pop(0) if self.script else adapter.LlmError("naskah habis")
        if callable(step) and not isinstance(step, adapter.Turn):
            step = step(history)
        if isinstance(step, Exception):
            raise step
        return step


@pytest.fixture
def use(monkeypatch):
    def _use(*script) -> FakeLlm:
        fake = FakeLlm(*script)
        monkeypatch.setattr(adapter, "get_llm", lambda: fake)
        return fake

    return _use


@pytest.fixture
def demo(client):
    assert client.post("/api/demo/reset").status_code == 200
    return client


def plan(client, rec_id):
    return next(
        r for r in client.get("/api/ai/recommendations").json() if r["recommendation_id"] == rec_id
    )


def last_result(history) -> dict:
    return json.loads(history[-1]["result"][0]["text"])


def submit(text):
    return lambda history: call(
        "submit_plan", plan_id=last_result(history)["plan_id"], explanation=text
    )


def generate(client, **body):
    response = client.post(
        REC + "generate", json={"replace_recommendation_id": "REC-AI-101", **body}
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_agen_memilih_armada_dan_setiap_panggilan_dicatat(demo, use) -> None:
    fake = use(
        call("get_pending_cargo"),
        call("list_vehicles"),
        call("plan_route", vehicle_id="VEH-03"),
        submit("Armada lebih besar dipilih sesuai permintaan."),
    )
    body = generate(demo, instruction="Pakai truk yang besar")
    assert body["vehicle"]["vehicle_id"] == "VEH-03"
    assert body["is_fallback_mode"] is False
    assert body["ai_explanation"] == "Armada lebih besar dipilih sesuai permintaan."
    assert [t["tool_name"] for t in body["tool_calls"]] == [
        "get_pending_cargo",
        "list_vehicles",
        "plan_route",
        "submit_plan",
    ]
    assert {t["status"] for t in body["tool_calls"]} == {"OK"}
    assert "Pakai truk yang besar" in fake.seen[0]


def test_nama_dan_telepon_tidak_dikirim(demo, use) -> None:
    fake = use(call("get_pending_cargo"), call("list_vehicles"), say("selesai"))
    generate(demo)
    sent = " ".join(fake.seen)
    assert "0812" not in sent
    for word in ("Sudarma", "farmer", "phone", "recipient"):
        assert word not in sent


def test_angka_karangan_diganti_penjelasan_deterministik(demo, use) -> None:
    use(call("plan_route"), submit("Biaya hanya Rp12.345, sangat hemat."))
    body = generate(demo)
    assert "12.345" not in body["ai_explanation"]
    assert body["ai_explanation"].startswith("Rute dihitung otomatis")


def test_llm_gagal_memakai_aturan_dan_dicatat(demo, use) -> None:
    use(adapter.LlmError("timeout"))
    body = generate(demo, instruction="apa saja")
    assert body["is_fallback_mode"] is True
    assert body["tool_calls"][0]["status"] == "ERROR"
    assert {t["status"] for t in body["tool_calls"][1:]} == {"FALLBACK"}


def test_tool_salah_dicatat_error_lalu_agen_memperbaiki(demo, use) -> None:
    use(
        call("plan_route", vehicle_id="VEH-99"),
        call("plan_route", departure_time="bukan jam"),
        call("plan_route"),
        submit("Rencana standar."),
    )
    body = generate(demo)
    assert [t["status"] for t in body["tool_calls"]] == ["ERROR", "ERROR", "OK", "OK"]
    assert body["is_fallback_mode"] is False


@pytest.mark.parametrize("jam", ["14:00", "14.00", "14.00 WITA", "14:00 wita"])
def test_variasi_penulisan_jam_berangkat_diterima(demo, use, jam) -> None:
    use(call("plan_route", departure_time=jam), submit("Berangkat siang."))
    body = generate(demo, instruction="berangkat jam 2 sore")
    assert [t["status"] for t in body["tool_calls"]] == ["OK", "OK"]
    assert body["departure_time"][11:16] == "14:00"
    assert body["is_fallback_mode"] is False


def test_jam_terlalu_awal_menyebut_jam_yang_diminta(demo, use) -> None:
    use(call("plan_route", departure_time="02:00"), call("plan_route"), submit("Standar."))
    body = generate(demo)
    assert body["tool_calls"][0]["status"] == "ERROR"
    assert body["tool_calls"][0]["summary"].startswith("Jam 02.00 terlalu awal, paling awal")


def test_batas_giliran_agen(demo, use) -> None:
    fake = use(*[call("list_vehicles") for _ in range(20)])
    body = generate(demo)
    assert len(fake.seen) == 5 and body["is_fallback_mode"] is True


def test_tolak_dengan_llm(demo, use) -> None:
    before = plan(demo, "REC-AI-101")
    use(call("plan_route", vehicle_id="VEH-03"), submit("Diganti ke armada yang lebih besar."))
    body = demo.post(REC + "REC-AI-101/reject", json={"reason": "Sopir minta truk lain"}).json()
    assert body["status"] == "DIREVISI_AI" and body["vehicle"]["vehicle_id"] == "VEH-03"
    assert body["is_fallback_mode"] is False
    assert sorted(body["batch_ids"]) == sorted(before["batch_ids"])
    assert body["discussion_history"][-1]["message"] == "Diganti ke armada yang lebih besar."


def test_tolak_llm_tanpa_perubahan_memakai_aturan(demo, use) -> None:
    use(call("plan_route"), submit("Tidak diubah."), say("menyerah"))
    body = demo.post(REC + "REC-AI-101/reject", json={"reason": "Biaya terlalu mahal"}).json()
    assert body["status"] == "DIREVISI_AI" and body["vehicle"]["vehicle_id"] == "VEH-01"
    assert body["is_fallback_mode"] is True


def test_penjelasan_latar_belakang(demo, db_session, use) -> None:
    use(say("Truk bertermal dipakai agar stroberi tetap dingin."), say("Draf hari berikutnya."))
    narrator.sweep(db_session)
    first = plan(demo, "REC-AI-101")
    assert first["ai_explanation"] == "Truk bertermal dipakai agar stroberi tetap dingin."
    assert first["is_fallback_mode"] is False
    assert first["tool_calls"][-1]["tool_name"] == "explain_plan"
    fake = use()
    narrator.sweep(db_session)  # sudah dijelaskan: tidak memanggil lagi
    assert fake.seen == []


def test_penjelasan_gagal_tidak_diulang(demo, db_session, use) -> None:
    use(adapter.LlmError("mati"), adapter.LlmError("mati"))
    narrator.sweep(db_session)
    body = plan(demo, "REC-AI-101")
    assert body["is_fallback_mode"] is True and body["tool_calls"][-1]["status"] == "ERROR"
    fake = use()
    narrator.sweep(db_session)
    assert fake.seen == []


def new_batch(client):
    response = client.post("/api/batches", json=batch_payload())
    assert response.status_code == 201, response.text
    return response.json()


def stored(client, batch_id):
    batch = next(b for b in client.get("/api/batches").json() if b["batch_id"] == batch_id)
    return batch["routing_recommendation"]


def test_ringkasan_alokasi(seeded, db_session, use) -> None:
    use()
    batch = new_batch(seeded)
    assert batch["routing_recommendation"]["analysis_status"] == "MENUNGGU"
    original = batch["routing_recommendation"]["recommended_route"]
    use(call("submit_summary", recommended_route=original, summary="Simpan dingin agar awet."))
    narrator.sweep(db_session)
    result = stored(seeded, batch["batch_id"])
    assert result["analysis_status"] == "SELESAI"
    assert result["summary"] == "Simpan dingin agar awet."
    assert result["recommended_route"] == original


def test_ringkasan_alokasi_gagal_menjadi_fallback(seeded, db_session, use) -> None:
    use()
    batch = new_batch(seeded)
    use(adapter.LlmError("mati"))
    narrator.sweep(db_session)
    result = stored(seeded, batch["batch_id"])
    assert result["analysis_status"] == "FALLBACK"
    assert result["summary"] == batch["routing_recommendation"]["summary"]


@pytest.mark.parametrize(
    ("text", "ok"),
    [
        ("Total Rp430.000 berangkat 07.30, jarak 142 km.", True),
        ("Total Rp431.000.", False),
        ("Berangkat 08.15.", False),
        ("Ada 2 titik.", True),
        ("", False),
        ("Prioritas lokasi LOC-PBL-01.", False),
        ("Rencana P2 dipilih.", False),
    ],
)
def test_pagar_angka(text, ok) -> None:
    facts = {"total": "Rp430.000", "berangkat": "19/12 07.30", "jarak_km": 142}
    assert guard.is_grounded(text, [facts]) is ok


def test_adapter_mengirim_riwayat_tanpa_parameter_sampling() -> None:
    """SDK asli dengan transport tiruan: bentuk permintaan dan pembacaan langkah."""
    sent: list[dict] = []

    def handler(request):
        sent.append(json.loads(request.content))
        steps = [
            {"type": "thought", "signature": "abc"},
            {"type": "function_call", "id": "a", "name": "list_vehicles", "arguments": {}},
        ]
        body = {"id": "i", "object": "interaction", "status": "requires_action", "steps": steps}
        body |= {"created": "2026-01-01T00:00:00Z", "updated": "2026-01-01T00:00:00Z"}
        return httpx2.Response(200, json=body)

    http = httpx2.Client(transport=httpx2.MockTransport(handler))
    client = adapter.GeminiClient("kunci-uji", "model-uji", 0, http_client=http)
    history = [{"type": "user_input", "content": [{"type": "text", "text": "halo"}]}]
    turn = client.turn("sistem", history, agent.TOOLS, 5)
    assert [(c.name, c.call_id) for c in turn.calls] == [("list_vehicles", "a")]
    history += list(turn.steps)
    result = {"type": "function_result", "name": "list_vehicles", "call_id": "a"}
    history.append(result | {"result": [{"type": "text", "text": "[]"}]})
    client.turn("sistem", history, agent.TOOLS, 5)
    assert [s["type"] for s in sent[1]["input"]] == [
        "user_input",
        "thought",
        "function_call",
        "function_result",
    ]
    assert sent[1]["input"][1]["signature"] == "abc" and sent[1]["store"] is False
    assert not {"temperature", "top_p", "top_k", "generation_config"} & set(sent[0])


def test_adapter_membungkus_galat_sdk() -> None:
    def handler(request):
        return httpx2.Response(400, json={"error": {"message": "buruk"}})

    http = httpx2.Client(transport=httpx2.MockTransport(handler))
    client = adapter.GeminiClient("kunci-uji", "model-uji", 0, http_client=http)
    with pytest.raises(adapter.LlmError):
        client.turn("s", [], [], 5)


# --- tindak lanjut tinjauan S8b --------------------------------------------


@pytest.mark.parametrize(
    "bad",
    [
        call("options"),
        call("plan_route", vehicle_id=["VEH-01"]),
        call("plan_route", priority_location_ids=[["LOC-PBL-01"]]),
        call("submit_plan", plan_id=["P1"], explanation="x"),
    ],
)
def test_argumen_tool_rusak_tidak_menjadi_500(demo, use, bad) -> None:
    use(bad, call("plan_route"), submit("Rencana standar."))
    body = generate(demo)
    assert body["tool_calls"][0]["status"] == "ERROR" and body["is_fallback_mode"] is False


def test_penjelasan_kosong_tidak_menjadi_tulisan_none(demo, use) -> None:
    use(call("plan_route"), submit(None))
    assert generate(demo)["ai_explanation"].startswith("Rute dihitung otomatis")


def test_penjelasan_berdasarkan_hasil_tool_lain_tidak_dibuang(demo, use) -> None:
    text = "Armada terbesar berkapasitas 150 kg tidak diperlukan."
    use(call("list_vehicles"), call("plan_route"), submit(text))
    assert generate(demo)["ai_explanation"] == text


def test_catatan_instruksi_saat_agen_gagal(demo, use) -> None:
    use(adapter.LlmError("mati"))
    body = generate(demo, instruction="apa saja")
    assert "tanpa LLM" not in body["discussion_history"][-1]["message"]


@pytest.mark.parametrize(
    "answer",
    [
        {"recommended_route": "EKSPOR", "summary": "Pilih ekspor."},
        {"recommended_route": "COLD_STORAGE", "summary": None},
    ],
)
def test_ringkasan_tidak_sah_menjadi_fallback(seeded, db_session, use, answer) -> None:
    use()
    batch = new_batch(seeded)
    use(call("submit_summary", **answer))
    narrator.sweep(db_session)
    result = stored(seeded, batch["batch_id"])
    assert result["analysis_status"] == "FALLBACK"
    assert result["summary"] == batch["routing_recommendation"]["summary"]


def test_satu_item_rusak_tidak_menyumbat_antrean(seeded, db_session, use, monkeypatch) -> None:
    use()
    batch = new_batch(seeded)
    monkeypatch.setattr(narrator, "_ask", lambda *a: 1 / 0)
    narrator.sweep(db_session)
    assert stored(seeded, batch["batch_id"])["analysis_status"] == "FALLBACK"


def test_gagal_menyiapkan_klien_tidak_menggagalkan(monkeypatch) -> None:
    monkeypatch.undo()
    settings = adapter.get_settings()
    monkeypatch.setattr(settings, "gemini_api_key", "k")
    monkeypatch.setattr(settings, "gemini_model", "m")
    monkeypatch.setattr(adapter, "_client", lambda *a: 1 / 0)
    assert adapter.get_llm() is None


@pytest.mark.parametrize(
    ("text", "facts", "ok"),
    [
        ("Biaya Rp5,000.", {}, False),
        ("Total Rp40,000.", {"kg": 40}, False),
        ("Margin Rp5.000 per kg.", {"m": "Rp-5.000"}, False),
        ("Rugi Rp-5.000 per kg.", {"m": "Rp-5.000"}, True),
        ("Tanggal 2026-12-19, VEH-03.", {"d": "2026-12-19", "v": "VEH-03"}, True),
        ("0 muatan tertinggal.", {}, True),
        ("Sisa umur 125 jam.", {"jam": 124.6}, True),
        ("Lewat loc-pbl-01.", {}, False),
    ],
)
def test_pagar_angka_tambahan(text, facts, ok) -> None:
    assert guard.is_grounded(text, [facts]) is ok


def test_penjelasan_dibuang_bila_rencana_berubah() -> None:
    plan = routing.Plan(None, None, None, (), 0, 0, 0, Decimal("0"), 0, 0, None, (), ())
    day = date(2026, 12, 19)
    described = agent.describe(plan, day)
    same = agent.Choice({}, "Tanpa peringatan.", described=described)
    assert agent.explanation_for(same, plan, day) == "Tanpa peringatan."
    changed = agent.Choice({}, "Tanpa peringatan.", described=described | {"vehicle_id": "VEH-01"})
    assert agent.explanation_for(changed, plan, day) is None


# --- penjelasan ditolak: diberi satu kesempatan menulis ulang ---------------


def test_agen_menulis_ulang_penjelasan_yang_ditolak(demo, use) -> None:
    use(
        call("plan_route"),
        submit("Hemat Rp12.345."),
        lambda history: call(
            "submit_plan", plan_id="P1", explanation="Urutan ini memenuhi tenggat."
        ),
    )
    body = generate(demo)
    assert body["ai_explanation"] == "Urutan ini memenuhi tenggat."
    assert [t["status"] for t in body["tool_calls"]] == ["OK", "ERROR", "OK"]


def test_tulis_ulang_tetap_salah_rencana_tetap_dipakai(demo, use) -> None:
    fake = use(
        call("plan_route", vehicle_id="VEH-03"),
        submit("Hemat Rp12.345."),
        call("submit_plan", plan_id="P1", explanation="Hemat Rp99.999."),
    )
    body = generate(demo)
    assert body["vehicle"]["vehicle_id"] == "VEH-03" and body["is_fallback_mode"] is False
    assert body["ai_explanation"].startswith("Rute dihitung otomatis")
    assert len(fake.seen) == 3


def test_kode_internal_dibersihkan_bukan_ditolak(demo, use) -> None:
    use(call("plan_route"), submit("Rencana P1 mendahulukan Hotel (LOC-PBL-01)."))
    text = generate(demo)["ai_explanation"]
    assert text.startswith("Rencana ini mendahulukan Hotel")
    assert "LOC-" not in text and "P1" not in text


def test_penjelasan_latar_belakang_diulang_sekali(demo, db_session, use) -> None:
    fake = use(say("Total muatan 999 kg."), say("Armada bertermal menjaga mutu."), say("Aman."))
    narrator.sweep(db_session)
    body = plan(demo, "REC-AI-101")
    assert body["ai_explanation"] == "Armada bertermal menjaga mutu."
    assert body["is_fallback_mode"] is False
    assert "999" in fake.seen[1]  # model diberi tahu teks mana yang ditolak


def test_total_muatan_ikut_dikirim(demo, db_session, use) -> None:
    use(say("Total muatan 58 kg."), say("Aman."))
    narrator.sweep(db_session)
    assert plan(demo, "REC-AI-101")["ai_explanation"] == "Total muatan 58 kg."


def test_jam_narator_wita_walau_database_mengembalikan_utc(demo, db_session, use, monkeypatch):
    """PostgreSQL mengembalikan timestamptz dalam UTC; SQLite tidak, jadi ditiru di sini."""
    real = recommendation_view.to_out

    def utc(moment):
        return clock.to_wita(moment).astimezone(UTC)

    def as_utc(db, rec):
        view = real(db, rec)
        stops = [s.model_copy(update={"eta": utc(s.eta)}) for s in view.stops]
        return view.model_copy(
            update={
                "departure_time": utc(view.departure_time),
                "estimated_return_time": utc(view.estimated_return_time),
                "stops": stops,
            }
        )

    monkeypatch.setattr(recommendation_view, "to_out", as_utc)
    fake = use(say("Aman."), say("Aman."))
    narrator.sweep(db_session)
    sent = fake.seen[0]
    assert "19/12 13.25" in sent and "19/12 17.27" in sent
    assert "05.25" not in sent
