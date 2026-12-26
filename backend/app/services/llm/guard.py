"""Pagar teks LLM (BR-05, BR-24): angka harus berasal dari data yang dikirim, dan kode internal
(``LOC-...``, label rencana ``P1``) tidak boleh sampai ke pengelola."""

import json
import re
from collections.abc import Iterable

MAX_LENGTH = 600
# Bilangan hitung kecil ("2 titik") boleh; batas = jumlah titik antara maksimum.
_SMALL = {float(n) for n in range(0, 7)}
_INTERNAL = re.compile(r"\bLOC-|\bP\d+\b", re.IGNORECASE)
# Minus hanya dihitung bila bukan penghubung ("VEH-03", "2026-12-19").
_NUMBER = re.compile(r"(-\s?Rp\s?|Rp\s?-\s?|(?<![\w.-])-)?(\d+(?:[.,:]\d+)*)")
# Titik atau koma diikuti tiga digit = pemisah ribuan.
_THOUSANDS = re.compile(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+")


def _value(sign: str, token: str) -> float | str:
    if _THOUSANDS.fullmatch(token):
        if re.fullmatch(r"\d{1,3}(?:,\d{3})+", token):
            token = token.replace(",", "")
        token = token.replace(".", "")
    try:
        number = float(token.replace(",", ".").replace(":", "."))
    except ValueError:
        return f"{sign}{token}"
    return -number if sign and number else number


def _numbers(text: str) -> set[float | str]:
    return {_value(sign, token) for sign, token in _NUMBER.findall(text)}


def _rounded(node: object) -> set[float]:
    """Pembulatan nilai desimal data ("124,6 jam" boleh ditulis "125 jam")."""
    if isinstance(node, float):
        return {float(round(node))}
    children = node.values() if isinstance(node, dict) else node
    if not isinstance(node, dict | list | tuple):
        return set()
    return set().union(*(_rounded(child) for child in children))


def is_grounded(text: str, facts: Iterable[object]) -> bool:
    """True bila ``text`` terisi, tidak terlalu panjang, dan tidak memuat angka karangan."""
    if not text.strip() or len(text) > MAX_LENGTH or _INTERNAL.search(text):
        return False
    data = list(facts)
    allowed = _SMALL | _rounded(data) | _numbers(json.dumps(data, ensure_ascii=False))
    return _numbers(text) <= allowed
