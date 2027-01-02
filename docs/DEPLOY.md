# Deploy backend TaniBeri (netral terhadap penyedia)

Semua perintah dijalankan dari folder `backend/`.

## Build dan start
```bash
uv sync --locked --no-dev
uv run --no-dev uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1
```
**Wajib `--workers 1`** (dan satu instance saja). Jam simulasi dan cache BMKG disimpan di memori proses; dua proses akan punya jam berbeda.

## Variabel lingkungan
| Nama | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | ya | PostgreSQL (Neon). `postgres://` dan `postgresql://` dinormalisasi otomatis |
| `CORS_ORIGINS` | ya untuk frontend ter-deploy | Daftar origin dipisah koma |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | tidak | Kosong berarti jalur aturan (`is_fallback_mode: true`). Isi lewat panel rahasia penyedia, jangan di repo |
| `BMKG_URL_TEMPLATE` | tidak | Default `https://www.bmkg.go.id/publik/cuaca/{adm4}` |
| `BMKG_CACHE_TTL_SECONDS` | tidak | Default 3600, tidak boleh negatif |
| `SIMULATION_START` | tidak | `auto` = Reset Data Demo memakai 12.00 WITA terdekat (cuaca BMKG tersambung); kosong = 19 Des 2026 |
| `ENABLE_DEMO_RESET` | tidak | Default `true`. Isi `false` agar `POST /api/demo/reset` ditolak 403 |

## Urutan pertama kali
1. `uv run alembic upgrade head` (skema awal sampai revisi terbaru, `a7c3e19b4d02`).
2. Basis data kosong: `uv run python -m app.seed`. Seed **hanya untuk basis data segar**.

## Basis data yang sudah ada
**Jalankan `uv run alembic upgrade head` sebelum menjalankan kode baru.** Tanpa revisi terbaru, ada kolom yang belum tersedia (misalnya `trip_recommendations.holds_cargo`) dan request gagal.
Untuk mengganti data lama dengan data seed terbaru, panggil `POST /api/demo/reset` sesudah server jalan. **Perintah ini menghapus seluruh isi tabel** lalu mengisi ulang.

## Cek sesudah deploy
1. `GET /api/health` → `database: ok`.
2. `GET /api/environment` → lihat `is_fallback_static`. `false` berarti BMKG terjangkau dari server.
3. `GET /api/health` lagi → `bmkg` mengikuti hasil percobaan terakhir.
4. Bila memakai Gemini: `llm` menjadi `ok`. Itu hanya berarti key terisi, bukan bahwa panggilan berhasil atau `GEMINI_MODEL` benar. Uji panggilan asli di laptop dengan `uv run python -m scripts.llm_smoke` (dari `backend/`).

## Frontend
Dari folder `frontend/`: `npm ci`, lalu `npm run build`; hasil statis ada di `dist/`. Set `VITE_API_BASE_URL` ke alamat backend **saat build**, biarkan `VITE_USE_MOCK` kosong, dan tambahkan origin frontend ke `CORS_ORIGINS` backend. Aplikasi memakai React Router, jadi penyedia harus mengarahkan semua path ke `index.html`.

## Keterbatasan
- `POST /api/demo/reset` tanpa autentikasi: siapa pun yang tahu URL bisa mereset data, kecuali `ENABLE_DEMO_RESET=false`.
- Setelah restart, jam simulasi dipulihkan dari `batches.updated_at` terbaru; cache BMKG kosong lagi. Suhu cold storage tersimpan di database, jadi tidak hilang.
- Bila BMKG tidak terjangkau, satu request tiap menit menunggu sampai 3 x 5 detik; request lain tidak ikut menunggu dan langsung memakai cache lama atau, bila belum ada, data statis.
- Prakiraan BMKG hanya dipakai bila ada slot ≤ 3 jam dari jam aplikasi. Dengan jam simulasi demo (19 Des) dan tanggal nyata sesudahnya, hasilnya data statis (`is_fallback_static: true`).
- `notes` pada penjualan offline tidak disimpan.

## VPS Ubuntu (Caddy + systemd)
Sekali di awal, sebagai root (A record domain sudah mengarah ke IP server):
```bash
curl -fsSLO https://raw.githubusercontent.com/SatoyaDev/TaniBeri/main/deploy/setup.sh
bash setup.sh taniberi.my.id
```
Skrip meminta `DATABASE_URL` dan `GEMINI_API_KEY` di terminal dan menyimpannya di `/opt/taniberi/app/backend/.env` (tidak masuk repo).

Menaikkan versi baru sesudah merge ke `main`:
```bash
bash /opt/taniberi/app/deploy/update.sh
```
