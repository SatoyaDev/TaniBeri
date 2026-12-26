"""Adapter Gemini Interactions API, satu-satunya modul yang mengimpor ``google.genai`` (BR-08).

Tanpa status di server (``store=False``): riwayat langkah dikirim ulang tiap giliran.
``temperature``, ``top_p``, dan ``top_k`` tidak dikirim. Model dan key dari env
``GEMINI_MODEL`` dan ``GEMINI_API_KEY``; percobaan ulang = ``max_retries`` dari YAML.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Protocol

from app.core.config import get_settings
from app.core.params import load_domain_params

logger = logging.getLogger(__name__)


class LlmError(Exception):
    """Panggilan LLM gagal; pemanggil memakai aturan deterministik."""


@dataclass(frozen=True)
class FunctionCall:
    call_id: str
    name: str
    arguments: dict[str, Any]


@dataclass(frozen=True)
class Turn:
    calls: tuple[FunctionCall, ...]
    text: str
    steps: tuple[dict[str, Any], ...]  # ditambahkan ke riwayat apa adanya


class LlmClient(Protocol):
    def turn(self, system: str, history: list[dict], tools: list[dict], timeout: float) -> Turn: ...


class GeminiClient:
    def __init__(self, api_key: str, model: str, max_retries: int, http_client: Any = None) -> None:
        from google import genai
        from google.genai import types

        self.model = model
        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                retry_options=types.HttpRetryOptions(attempts=max_retries + 1),
                httpx_client=http_client,
            ),
        )

    def turn(self, system: str, history: list[dict], tools: list[dict], timeout: float) -> Turn:
        request: dict[str, Any] = {
            "model": self.model,
            "system_instruction": system,
            "input": history,
            "store": False,
        }
        if tools:
            request["tools"] = tools
        try:
            response = self._client.interactions.create(timeout=timeout, **request)
            steps = tuple(s.model_dump(mode="json", exclude_none=True) for s in response.steps)
            calls = tuple(
                FunctionCall(s.id, s.name, dict(s.arguments or {}))
                for s in response.steps
                if s.type == "function_call"
            )
            return Turn(calls, (response.output_text or "").strip(), steps)
        except Exception as exc:
            # Pesan galat SDK tidak disimpan: bisa memuat isi permintaan.
            logger.warning("Panggilan Gemini gagal: %s", type(exc).__name__)
            raise LlmError(type(exc).__name__) from exc


@lru_cache
def _client(api_key: str, model: str, max_retries: int) -> GeminiClient:
    return GeminiClient(api_key, model, max_retries)


def limits() -> dict[str, Any]:
    return load_domain_params()["external_services"]["llm"]


def get_llm() -> LlmClient | None:
    """``None`` bila key atau model belum diisi: semua fitur memakai aturan deterministik."""
    settings = get_settings()
    key, model = settings.gemini_api_key.strip(), settings.gemini_model.strip()
    if not (key and model):
        return None
    try:
        return _client(key, model, int(limits()["max_retries"]))
    except Exception as exc:  # salah konfigurasi tidak boleh menggagalkan request
        logger.warning("Klien Gemini gagal disiapkan: %s", type(exc).__name__)
        return None
