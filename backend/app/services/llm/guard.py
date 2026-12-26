"""Pagar teks LLM (BR-05, BR-24): angka harus berasal dari data yang dikirim, dan kode internal
(``LOC-...``, label rencana ``P1``) tidak boleh sampai ke pengelola."""

import json
import re
from collections.abc import Iterable

MAX_LENGTH = 600
# Bilangan hitung kecil ("2 titik") boleh; batas = jumlah titik antara maksimum.
_SMALL = {float(n) for n in range(1, 7)}
_NUMBER = re.compile(r"\d+(?:[.,:]\d+)*")
_INTERNAL = re.compile(r"\bLOC-|\bP\d+\b")
_THOUSANDS = re.compile(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?")


def _value(token: str) -> float | str:
    if _THOUSANDS.fullmatch(token):
        token = token.replace(".", "")
    try:
        return float(token.replace(",", ".").replace(":", "."))
    except ValueError:
        return token


def _numbers(text: str) -> set[float | str]:
    return {_value(token) for token in _NUMBER.findall(text)}


def is_grounded(text: str, facts: Iterable[object]) -> bool:
    """True bila ``text`` terisi, tidak terlalu panjang, dan tidak memuat angka karangan."""
    if not text.strip() or len(text) > MAX_LENGTH or _INTERNAL.search(text):
        return False
    allowed = _SMALL | _numbers(json.dumps(list(facts), ensure_ascii=False))
    return _numbers(text) <= allowed
