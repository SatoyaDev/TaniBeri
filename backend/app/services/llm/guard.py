"""Pagar teks LLM (BR-05, BR-24). ``clean`` merapikan kode internal yang punya padanan jelas
(label rencana, ID lokasi yang dikenal) sebelum diperiksa. Lalu: angka harus berasal dari data
yang dikirim, dan kode internal (``LOC-...``, label rencana ``P1``) tidak boleh sampai ke
pengelola."""

import json
import re
from collections.abc import Iterable

from app.core.params import load_route_matrix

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


REWRITE = (
    "Penjelasan ditolak karena memuat angka atau kode yang tidak ada di data. Tulis ulang "
    "paling panjang 500 karakter, tanpa menghitung atau menjumlahkan sendiri, dan tanpa kode "
    "lokasi atau label rencana."
)


def clean(text: str) -> str:
    """ "Rencana P2" menjadi "Rencana ini"; ID lokasi dikenal diganti nama atau dibuang."""
    text = re.sub(r"\b(rencana|opsi)\s+P\d+\b", r"\1 ini", text, flags=re.IGNORECASE)
    for location in load_route_matrix()["locations"]:
        code, name = re.escape(location["location_id"]), location["name"]
        text = re.sub(rf"\s*\(\s*{code}\s*\)", "", text)
        text = re.sub(rf"\b{code}\b", name, text)
    return text.strip()


def is_grounded(text: str, facts: Iterable[object]) -> bool:
    """True bila ``text`` terisi, tidak terlalu panjang, dan tidak memuat angka karangan."""
    if not text.strip() or len(text) > MAX_LENGTH or _INTERNAL.search(text):
        return False
    data = list(facts)
    allowed = _SMALL | _rounded(data) | _numbers(json.dumps(data, ensure_ascii=False))
    return _numbers(text) <= allowed
