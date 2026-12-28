"""Menulis skema OpenAPI aplikasi ke ``docs/openapi.json``. Tanpa database atau jaringan.

Jalankan dari folder ``backend/``: ``uv run python -m scripts.export_openapi``.
Tidak menyangkut rumus atau nomor BR; bentuk respons mengikuti ``docs/API_CONTRACT.md``.
"""

import copy
import json
from pathlib import Path

from app.main import app

TARGET = Path(__file__).resolve().parents[2] / "docs" / "openapi.json"


def main() -> None:
    spec = copy.deepcopy(app.openapi())  # jangan ubah cache skema milik aplikasi
    spec["info"]["title"] = "ColdChain OS API"  # tidak ikut APP_NAME di .env laptop
    text = json.dumps(spec, indent=2, ensure_ascii=False) + "\n"
    TARGET.write_text(text, encoding="utf-8", newline="\n")
    print(f"Tersimpan: {TARGET}")


if __name__ == "__main__":
    main()
