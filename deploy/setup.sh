#!/usr/bin/env bash
# Tujuan : memasang TaniBeri di VPS Ubuntu yang masih kosong (sekali jalan, aman diulang).
# Susunan: Caddy (HTTPS) -> /api/* ke uvicorn (1 worker), sisanya berkas statis frontend.
# Rumus/BR: tidak ada (skrip infrastruktur).
# Pakai  : sebagai root -> bash setup.sh [domain]
set -euo pipefail

DOMAIN="${1:-taniberi.my.id}"
REPO="https://github.com/SatoyaDev/TaniBeri.git"
BASE=/opt/taniberi
APP="$BASE/app"
ENV_FILE="$APP/backend/.env"

[ "$(id -u)" -eq 0 ] || { echo "Jalankan sebagai root (atau pakai sudo)."; exit 1; }

echo "==> Paket dasar"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y git curl ca-certificates gnupg

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "==> Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if [ ! -x /usr/local/bin/uv ]; then
  echo "==> uv"
  curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/usr/local/bin UV_NO_MODIFY_PATH=1 sh
fi

if ! command -v caddy >/dev/null; then
  echo "==> Caddy"
  apt-get install -y caddy
fi

echo "==> Akun layanan dan kode"
id taniberi >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/taniberi --shell /usr/sbin/nologin taniberi
install -d -m 755 -o taniberi -g taniberi "$BASE"
[ -d "$APP/.git" ] || runuser -u taniberi -- git clone --branch main "$REPO" "$APP"

if [ ! -f "$ENV_FILE" ]; then
  echo
  echo "==> Rahasia (ketikan tidak terlihat; tempel dengan klik kanan, lalu Enter)"
  read -rsp "DATABASE_URL Neon : " DB_URL; echo
  read -rsp "GEMINI_API_KEY    : " GEM_KEY; echo
  [ -n "$DB_URL" ] || { echo "DATABASE_URL wajib diisi."; exit 1; }
  # Buang tanda kutip bila ikut tersalin.
  DB_URL="${DB_URL//[\"\']/}"; GEM_KEY="${GEM_KEY//[\"\']/}"
  (umask 077; cat > "$ENV_FILE" <<ENV
DATABASE_URL='$DB_URL'
GEMINI_API_KEY='$GEM_KEY'
GEMINI_MODEL='gemini-3.5-flash-lite'
CORS_ORIGINS='https://$DOMAIN'
SIMULATION_START=auto
BMKG_URL_TEMPLATE='https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={adm4}'
ENABLE_DEMO_RESET=true
ENV
  )
  chown taniberi:taniberi "$ENV_FILE"
fi

echo "==> Layanan backend"
cat > /etc/systemd/system/taniberi.service <<UNIT
[Unit]
Description=TaniBeri API
After=network-online.target
Wants=network-online.target

[Service]
User=taniberi
WorkingDirectory=$APP/backend
# Wajib 1 worker: jam simulasi disimpan di memori proses.
ExecStart=$APP/backend/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable taniberi

echo "==> Web server"
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	encode gzip

	handle /api/* {
		reverse_proxy 127.0.0.1:8000
	}

	handle {
		root * $APP/frontend/dist
		try_files {path} /index.html
		file_server
	}
}
CADDY

# Firewall hanya disentuh bila memang sudah aktif, supaya SSH tidak terkunci.
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp
  ufw allow 443/tcp
fi

DOMAIN="$DOMAIN" bash "$APP/deploy/update.sh"

systemctl enable caddy
systemctl restart caddy || {
  echo "Caddy gagal jalan. Cek apakah port 80 dipakai program lain: ss -ltnp | grep ':80 '"
  exit 1
}

echo
echo "Selesai. Buka https://$DOMAIN"
echo "Bila belum terbuka: pastikan A record domain sudah mengarah ke IP publik server ini."
