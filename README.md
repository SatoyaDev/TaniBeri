# TaniBeri

Sistem rantai dingin stroberi untuk hub tani. Pengelola hub mencatat setoran, memantau sisa
umur simpan, menyetujui rencana pengiriman usulan agen AI, dan menjual lewat e-katalog.
**AI merekomendasikan, manusia memutuskan.**

Prototipe untuk **Tech League 2026** (GDGoC IPB University), jalur **Software Development**,
dengan tema *Agentic Era: Human-AI Collaboration in the Digital Economy*. Dibuat oleh Tim
Halusinative, STIKOM Bali.

> **Seluruh data dan parameter domain masih data contoh (dummy)** dan menunggu validasi riset.

| Tautan | Alamat |
|---|---|
| Aplikasi live (tanpa login) | https://taniberi.my.id |
| Repositori publik | https://github.com/SatoyaDev/TaniBeri |
| Video demo | [isi tautan video: YouTube unlisted atau Google Drive] |

## Fitur Utama

- **Umur simpan berbasis suhu** (model Q10 dua fase) memengaruhi kategori, harga, dan kelayakan jual.
- **Harga dasar petani sebagai batas bawah mutlak**, dengan rekomendasi harga dan jadwal flash sale.
- **Rekomendasi alokasi batch**: cold storage, jual langsung, atau ekspor. Pengelola yang memutuskan.
- **Rencana pengiriman dua arah** dari perencana rute deterministik: rute, muatan, ETA, dan biaya.
- **Agen AI dengan tool calling** (Gemini): memilih di antara rencana hasil perencana dan menjelaskannya.
- **Human-in-the-loop**: setujui, tolak dengan alasan, atau susun ulang dengan instruksi.
- **E-katalog pembeli**: pesanan reguler dan pre-order, sampai konfirmasi terima.
- **Nota petani dan ringkasan dampak** (pencatatan saja, bukan pembayaran).
- **Mode cadangan**: tanpa LLM atau BMKG, sistem tetap berjalan dengan aturan dan data statis.

### Kesesuaian dengan tema Agentic Era

Tema mensyaratkan empat kemampuan agen. Berikut cara TaniBeri memenuhinya.

| Syarat tema | Cara TaniBeri memenuhinya | Lokasi di kode |
|---|---|---|
| Bukan sekadar model/chatbot teks | Agen menghasilkan rencana dan memanggil tool, bukan hanya membalas teks | `backend/app/services/llm/agent.py`, `POST /api/recommendations/generate` |
| Tool calling / eksekusi aksi | Agen memanggil `get_pending_cargo`, `list_vehicles`, `plan_route`, dan `submit_plan` | `backend/app/services/llm/agent.py` |
| Perencanaan dan dekomposisi tugas | Muatan dipecah menjadi titik berangkat, cold storage, pembeli, dan kembali ke hub | `backend/app/domain/routing.py` |
| Kendali manusia (human-in-the-loop) | Rencana tidak berjalan sebelum disetujui: `approve`, `reject`, atau `generate` ulang dengan instruksi; keputusan alokasi dicatat pengelola | `POST /api/recommendations/{id}/approve`, `.../reject`, `POST /api/batches/routing-decisions` |

### Batas peran AI

Angka rute dan biaya dihitung oleh `backend/app/domain/` dari parameter di `backend/config/*.yaml`.
LLM tidak menghasilkan angka baru: penjelasannya melewati pagar angka
(`backend/app/services/llm/guard.py`) dan ditolak bila memuat angka yang tidak ada di data.
Agen tidak menyetujui rencana atau memberangkatkan truk sendiri. Proyek ini **tidak** melatih
model machine learning sendiri; model Gemini dipakai lewat API.

## Tech Stack

| Bagian | Teknologi |
|---|---|
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| Basis data | PostgreSQL (Neon); SQLite untuk coba lokal |
| AI | Gemini lewat `google-genai` (function calling) |
| Data cuaca | Prakiraan BMKG, dengan cadangan statis |
| Frontend | React 19, Vite 8, Tailwind CSS 4, React Router 7, Recharts 3 |
| Alat | uv, ruff, pytest, ESLint, GitHub Actions (CI backend) |

### Arsitektur

```
frontend (React)  ->  app/api  ->  app/services  ->  app/repositories  ->  database
                                        |
                                        +-> app/domain (rumus murni, tanpa I/O)
                                        +-> app/services/llm (agen, pagar angka)
```

## System Prerequisites

- [uv](https://docs.astral.sh/uv/) (memasang Python 3.12 bila belum ada)
- Node.js 22.12 atau lebih baru, beserta npm
- Git
- Opsional: API key Gemini, database PostgreSQL

## Environment Variables

**Backend**: salin `backend/.env.example` menjadi `backend/.env`. Jangan commit `.env`.

| Nama | Wajib | Default | Keterangan |
|---|---|---|---|
| `DATABASE_URL` | ya | `postgresql+psycopg://...localhost...` | PostgreSQL, atau `sqlite:///./local.db` untuk coba lokal |
| `CORS_ORIGINS` | bila frontend di-deploy | kosong | Origin frontend, dipisah koma |
| `GEMINI_API_KEY` | tidak | kosong | Kosong berarti mode cadangan tanpa LLM |
| `GEMINI_MODEL` | tidak | kosong | Contoh: `gemini-3.5-flash-lite` |
| `DOMAIN_PARAMS_PATH` | tidak | `config/domain_params.yaml` | Parameter domain, relatif terhadap `backend/` |
| `ROUTE_MATRIX_PATH` | tidak | `config/route_matrix.yaml` | Matriks jarak dan waktu tempuh |
| `BMKG_URL_TEMPLATE` | tidak | `https://www.bmkg.go.id/publik/cuaca/{adm4}` | Sumber prakiraan cuaca |
| `BMKG_CACHE_TTL_SECONDS` | tidak | `3600` | Masa simpan cache cuaca (detik) |
| `SIMULATION_START` | tidak | kosong | Kosong = 19 Des 2026; `auto` = 12.00 WITA terdekat agar cuaca BMKG tersambung |
| `ENABLE_DEMO_RESET` | tidak | `true` | `false` menonaktifkan reset data demo |

**Frontend** (opsional, `frontend/.env`):

| Nama | Default | Keterangan |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Alamat backend |
| `VITE_USE_MOCK` | `false` | `true` memakai data tiruan tanpa backend |

## Getting Started

**1. Backend** (terminal pertama):

```bash
git clone https://github.com/SatoyaDev/TaniBeri.git
cd TaniBeri/backend
cp .env.example .env          # lalu ubah DATABASE_URL, mis. sqlite:///./local.db
uv sync --locked
uv run alembic upgrade head
uv run python -m app.seed     # hanya untuk basis data kosong
uv run uvicorn app.main:app --port 8000 --workers 1
```

Jalankan dengan **satu worker**: jam simulasi dan cache cuaca disimpan di memori proses.
Perintah di atas juga berjalan di PowerShell.

**2. Frontend** (terminal kedua):

```bash
cd TaniBeri/frontend
npm ci
npm run dev
```

Buka `http://localhost:5173`. Cek backend di `http://localhost:8000/api/health`, dokumentasi
interaktif di `http://localhost:8000/docs`.

### Pengujian dan pemeriksaan

```bash
cd backend
uv run pytest
uv run ruff check .
uv run ruff format --check .

cd ../frontend
npm run lint
npm run build
```

Tes e2e alur demo ada di `backend/tests/api/test_e2e_demo.py`.

## Usage Example

Jam aplikasi adalah jam simulasi. [konfirmasi: jam mulai demo di situs live, 19 Des 2026 atau `auto`]

1. Di halaman awal pilih **Pengelola Hub**. Buka menu **Rencana**; sudah ada draf rencana hari ini.
2. **Tolak** rencana dengan alasan *"Kapasitas atau jenis kendaraan kurang sesuai"*. Rencana
   disusun ulang dengan armada lain.
3. **Setujui Rencana**, lalu di **Operasional** tandai pesanan muatan hub **Siap Dikirim**.
4. Kembali ke **Rencana** dan tekan **Berangkat**.
5. Buka **Mode Demo**, tekan **+4 jam** dua kali sampai truk kembali.
6. Keluar, pilih **Pembeli**, buka **Pesanan Saya**, tekan **Konfirmasi Diterima**.
7. Lihat **Kas & Dampak**: biaya logistik per kg terisi dan nota petani bertambah.

Contoh panggilan API:

```bash
curl http://localhost:8000/api/ai/recommendations
curl -X POST http://localhost:8000/api/demo/reset    # menghapus lalu mengisi ulang data
```

Di Windows PowerShell 5.1, ketik `curl.exe`, bukan `curl`.

Spesifikasi lengkap ada di [kontrak API](docs/API_CONTRACT.md) dan [openapi.json](docs/openapi.json).
Panduan deploy ada di [docs/DEPLOY.md](docs/DEPLOY.md).

## Demo Credentials

**Tidak ada login atau kata sandi.** Pilih peran (Pengelola Hub atau Pembeli) di halaman awal.
Karena belum ada autentikasi, siapa pun yang mengakses aplikasi dapat mengubah data demo.
`POST /api/demo/reset` juga tanpa autentikasi; matikan dengan `ENABLE_DEMO_RESET=false`.

## Keterbatasan

- Parameter domain (`backend/config/*.yaml`) masih dummy dan menunggu riset lapangan. Angka
  dampak adalah estimasi simulasi, bukan hasil pengukuran.
- Tidak ada sensor IoT, payment gateway, atau WhatsApp Business API. Suhu disimulasikan, dan
  pre-order memakai tautan `wa.me`.
- Umur simpan memakai rumus Q10 dan belum dikalibrasi dengan data stroberi setempat.
- Prakiraan penjualan premium masih data contoh, belum belajar dari penjualan nyata.

## License & Acknowledgments

**Lisensi:** MIT, lihat [LICENSE](LICENSE). Hak cipta 2026 Tim Halusinative Stikom Bali
(Parama Arya, Ary Setyawan, Yogiartawan, Lananda Cinta).

**Sumber dan pustaka:**

- Prakiraan cuaca: [BMKG](https://www.bmkg.go.id/) (Badan Meteorologi, Klimatologi, dan Geofisika).
- Model AI: [Gemini](https://ai.google.dev/) lewat Google GenAI SDK.
- Pustaka utama: FastAPI, SQLAlchemy, Alembic, Pydantic, React, Vite, Tailwind CSS, React Router,
  Recharts. Daftar lengkap ada di `backend/pyproject.toml` dan `frontend/package.json`.
- [konfirmasi: sumber aset gambar katalog `frontend/src/assets/catalog/` dan ilustrasi beranda]

**Data:** seluruh data contoh bersifat sintetis atau dummy. [verifikasi: nama "Hotel Grand Seminyak Resort" dan "Dapur MBG Denpasar Barat" perlu diganti nama fiktif bila menyerupai usaha nyata sebelum klaim ini dipertahankan]

**Penggunaan AI:** alat AI (Claude dan Gemini) dipakai untuk menyusun dokumen, menulis dan
meninjau kode, serta menguji. Rinciannya dicatat di [docs/AI_USAGE_LOG.md](docs/AI_USAGE_LOG.md).
