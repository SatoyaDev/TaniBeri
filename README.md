# ColdChain OS

Sistem rantai dingin stroberi untuk hub tani di Bedugul, Bali. Pengelola hub mencatat setoran,
memantau sisa umur simpan, menyetujui rencana pengiriman usulan agen AI, dan menjual lewat
e-katalog. **AI merekomendasikan, manusia memutuskan.**

Tim Halusinative, STIKOM Bali. Prototipe untuk Tech League 2026 (GDGoC IPB), jalur Software
Development. **Seluruh data dan parameter domain masih data contoh (dummy).**

## Fitur utama

- **Umur simpan berbasis suhu** (model Q10 dua fase), memengaruhi kategori, harga, dan kelayakan jual.
- **Harga dasar petani sebagai batas bawah mutlak**, dengan rekomendasi harga dan jadwal flash sale.
- **Rekomendasi alokasi** batch: cold storage, jual langsung, atau ekspor. Pengelola yang memutuskan.
- **Rencana pengiriman dua arah** dari perencana deterministik: rute, muatan, ETA, dan biaya.
- **Agen AI dengan tool calling** (Gemini): memilih di antara rencana hasil perencana dan menjelaskannya.
- **Human-in-the-loop:** setujui, tolak dengan alasan, atau susun ulang dengan instruksi.
- **E-katalog pembeli:** pesanan reguler dan pre-order, sampai konfirmasi terima.
- **Nota petani dan ringkasan dampak** (pencatatan saja, bukan pembayaran).
- **Mode cadangan:** tanpa LLM atau BMKG, sistem tetap jalan dengan aturan dan data statis.

### Batas peran AI

Angka rute dan biaya hanya berasal dari `backend/app/domain/routing.py`. LLM tidak boleh
mengubahnya; penjelasan yang memuat angka di luar data sistem (selain pembulatan dan bilangan
hitung kecil) ditolak. Agen tidak
menyetujui rencana atau memberangkatkan truk sendiri. Proyek ini **tidak** melatih model
machine learning sendiri.

## Tech stack

| Bagian | Teknologi |
|---|---|
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| Basis data | PostgreSQL (Neon); SQLite untuk tes dan coba lokal |
| AI | Gemini lewat `google-genai` (function calling) |
| Data cuaca | Prakiraan BMKG, dengan cadangan statis |
| Frontend | React 19, Vite 8, Tailwind CSS 4, React Router, Recharts |
| Alat | uv, ruff, pytest, ESLint, GitHub Actions (backend) |

```
frontend (React)  ->  app/api  ->  app/services  ->  app/repositories  ->  database
                                        |
                                        +-> app/domain (rumus murni, tanpa I/O)
                                        +-> app/services/llm (agen, pagar angka)
```

## Prasyarat

- [uv](https://docs.astral.sh/uv/) (memasang Python 3.12 bila belum ada)
- Node.js 22.12 atau lebih baru, beserta npm
- Git
- Opsional: API key Gemini, database PostgreSQL

## Variabel lingkungan

Backend: salin `backend/.env.example` menjadi `backend/.env`. Jangan commit `.env`.

| Nama | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | ya | PostgreSQL, atau `sqlite:///./local.db` untuk coba lokal |
| `CORS_ORIGINS` | bila frontend di-deploy | Origin dipisah koma; `http://localhost:5173` selalu diizinkan |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | tidak | Kosong berarti mode cadangan (tanpa LLM) |
| `BMKG_URL_TEMPLATE`, `BMKG_CACHE_TTL_SECONDS` | tidak | Sumber dan masa simpan cuaca |
| `SIMULATION_START` | tidak | `auto` = jam demo mengikuti hari ini (12.00 WITA terdekat) agar cuaca BMKG tersambung |
| `ENABLE_DEMO_RESET` | tidak | `false` menonaktifkan reset data demo |

Frontend (opsional, `frontend/.env`):

| Nama | Default | Keterangan |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Alamat backend |
| `VITE_USE_MOCK` | `false` | `true` memakai data tiruan tanpa backend |

## Menjalankan

**1. Backend** (terminal pertama):

```bash
git clone https://github.com/SatoyaDev/coldchain-os.git
cd coldchain-os/backend
cp .env.example .env          # lalu ubah DATABASE_URL, mis. sqlite:///./local.db
uv sync --locked
uv run alembic upgrade head
uv run python -m app.seed     # hanya untuk database kosong
uv run uvicorn app.main:app --port 8000 --workers 1
```

Perintah di atas juga berjalan di PowerShell. Jalankan dengan **satu worker**: jam simulasi disimpan di memori.

**2. Frontend** (terminal kedua):

```bash
cd coldchain-os/frontend      # dari folder tempat git clone dijalankan
npm ci
npm run dev
```

Buka `http://localhost:5173`. Cek backend di `http://localhost:8000/api/health`, dokumentasi
interaktif di `http://localhost:8000/docs`.

**Tes dan pemeriksaan:**

```bash
cd backend                    # mulai dari folder root repo
uv run pytest
uv run ruff check .
uv run ruff format --check .
cd ../frontend
npm run lint
npm run build
```

## Contoh pemakaian

Jam aplikasi adalah jam simulasi, mulai 19 Desember 2026 12.00 WITA.

1. Di halaman awal pilih **Pengelola Hub**. Buka menu **Rencana**; sudah ada draf rencana hari ini.
2. **Tolak** rencana dengan alasan *"Kapasitas atau jenis kendaraan kurang sesuai"*. Rencana
   direvisi dengan armada lain.
3. **Setujui Rencana**, lalu di **Operasional** tandai pesanan muatan hub **Siap Dikirim**.
4. Kembali ke **Rencana** dan tekan **Berangkat**.
5. Buka **Mode Demo**, tekan **+4 jam** dua kali sampai truk kembali.
6. Keluar, pilih **Pembeli**, buka **Pesanan Saya**, tekan **Konfirmasi Diterima**.
7. Lihat **Kas & Dampak**: biaya logistik per kg terisi (sebelumnya kosong) dan nota petani
   bertambah.

Alur utama yang serupa diuji otomatis lewat API di `backend/tests/api/test_e2e_demo.py`.

Contoh panggilan API:

```bash
curl http://localhost:8000/api/ai/recommendations
curl -X POST http://localhost:8000/api/demo/reset    # menghapus lalu mengisi ulang data
```

Di Windows PowerShell 5.1, ketik `curl.exe`, bukan `curl`.

Spesifikasi lengkap: [kontrak API](docs/API_CONTRACT.md) dan [openapi.json](docs/openapi.json).
Panduan deploy: [docs/DEPLOY.md](docs/DEPLOY.md).

## Akun demo

**Tidak ada login atau kata sandi.** Pilih peran (Pengelola atau Pembeli) di halaman awal.
Karena belum ada autentikasi, siapa pun yang tahu alamatnya bisa mengubah data.

## Keterbatasan

- Parameter domain (`backend/config/*.yaml`) masih dummy dan menunggu riset lapangan; angka
  dampak adalah estimasi simulasi, bukan hasil pengukuran.
- Tidak ada sensor IoT, payment gateway, atau WhatsApp Business API. Suhu disimulasikan;
  pre-order memakai tautan `wa.me`.
- Umur simpan memakai rumus Q10, belum dikalibrasi dengan data stroberi setempat.

## Lisensi dan penghargaan

Lisensi MIT, lihat [LICENSE](LICENSE). Hak cipta 2026 Tim Halusinative Stikom Bali
(Parama Arya, Ary Setyawan, Yogiartawan, Lananda Cinta).

- Prakiraan cuaca: [BMKG](https://www.bmkg.go.id/) (Badan Meteorologi, Klimatologi, dan Geofisika).
- **Penggunaan AI:** alat AI (Claude dan Gemini) dipakai untuk menyusun dokumen, menulis dan
  meninjau kode, serta menguji. Rinciannya di [docs/AI_USAGE_LOG.md](docs/AI_USAGE_LOG.md).
