#!/usr/bin/env bash
# Tujuan : menaikkan versi terbaru branch main di VPS (ambil kode, migrasi, build, restart).
# Rumus/BR: tidak ada (skrip infrastruktur).
# Pakai  : sebagai root -> bash /opt/taniberi/app/deploy/update.sh
set -euo pipefail

DOMAIN="${DOMAIN:-taniberi.my.id}"
APP=/opt/taniberi/app

[ "$(id -u)" -eq 0 ] || { echo "Jalankan sebagai root (atau pakai sudo)."; exit 1; }

as_app() { runuser -u taniberi -- env HOME=/var/lib/taniberi bash -c "cd '$APP/$1' && $2"; }

echo "==> Ambil main terbaru"
as_app . "git pull --ff-only"

echo "==> Dependensi dan migrasi database"
as_app backend "uv sync --locked --no-dev && uv run --no-dev alembic upgrade head"

echo "==> Build frontend"
as_app frontend "npm ci && VITE_API_BASE_URL='https://$DOMAIN' npm run build"

echo "==> Restart"
systemctl restart taniberi
for _ in $(seq 1 30); do
  curl -fsS http://127.0.0.1:8000/api/health && { echo; exit 0; }
  sleep 2
done
echo "Backend belum menjawab. Lihat: journalctl -u taniberi -n 50 --no-pager"
exit 1
