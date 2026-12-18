#!/usr/bin/env bash
# Pasang / update PNET 3D di server PNETLab (Ubuntu 18.04, glibc 2.27, Apache 2.4).
# Jalankan sebagai root dari folder hasil ekstrak paket:  bash deploy/install.sh
# Aman diulang (idempotent). Tidak mengubah glibc/paket sistem; Node dipasang terpisah di /usr/local/lib/nodejs.
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP=/opt/pnet3d
DATA=/var/lib/pnet3d
ETC=/etc/pnet3d
NODE_ROOT=/usr/local/lib/nodejs
STEP() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Jalankan sebagai root"; exit 1; }
[ -f "$SRC/server.js" ] && [ -f "$SRC/package-lock.json" ] || { echo "Paket tidak lengkap di $SRC"; exit 1; }

# ---------------------------------------------------------------- 1. Node (build glibc-217 untuk glibc lama)
need_node=1
if command -v node >/dev/null && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||(a===20&&b>=18)?0:1)' 2>/dev/null; then
  need_node=0; STEP "Node sudah ada: $(node -v)"
fi
if [ $need_node = 1 ]; then
  STEP "Mencari Node LTS terbaru (linux-x64-glibc-217) di unofficial-builds.nodejs.org"
  BASE=https://unofficial-builds.nodejs.org/download/release
  VER=$(curl -fsSL "$BASE/index.json" | python3 -c '
import json,sys
for r in json.load(sys.stdin):
    if r.get("lts") and "linux-x64-glibc-217" in r.get("files",[]) and int(r["version"][1:].split(".")[0])>=20:
        print(r["version"]); break')
  [ -n "$VER" ] || { echo "Tidak menemukan build glibc-217"; exit 1; }
  TGZ="node-$VER-linux-x64-glibc-217.tar.xz"
  STEP "Unduh $TGZ dan verifikasi SHA256"
  TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
  curl -fsSL -o "$TMP/$TGZ" "$BASE/$VER/$TGZ"
  curl -fsSL "$BASE/$VER/SHASUMS256.txt" | grep " $TGZ\$" > "$TMP/sum"
  (cd "$TMP" && sha256sum -c sum)
  mkdir -p "$NODE_ROOT"
  tar -xJf "$TMP/$TGZ" -C "$NODE_ROOT"
  ln -sf "$NODE_ROOT/node-$VER-linux-x64-glibc-217/bin/node" /usr/local/bin/node
  ln -sf "$NODE_ROOT/node-$VER-linux-x64-glibc-217/bin/npm"  /usr/local/bin/npm
  hash -r
  STEP "Node terpasang: $(/usr/local/bin/node -v)"
fi
NODE_BIN=$(command -v node)

# ---------------------------------------------------------------- 2. User & folder
STEP "User pnet3d dan folder"
id pnet3d >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin pnet3d
mkdir -p "$APP" "$DATA/layouts" "$ETC"
chown -R pnet3d:pnet3d "$DATA"

# ---------------------------------------------------------------- 3. Aplikasi
STEP "Salin aplikasi ke $APP dan pasang dependensi (npm ci)"
rm -rf "$APP/public"
cp -r "$SRC/server.js" "$SRC/package.json" "$SRC/package-lock.json" "$SRC/public" "$APP/"
(cd "$APP" && "$(dirname "$NODE_BIN")/npm" ci --omit=dev --no-audit --no-fund)
chown -R root:root "$APP"

if [ ! -f "$ETC/pnet3d.env" ]; then
  cp "$SRC/deploy/pnet3d.env.example" "$ETC/pnet3d.env"
fi
chown root:pnet3d "$ETC/pnet3d.env"; chmod 640 "$ETC/pnet3d.env"
install -m 700 "$SRC/deploy/uninstall.sh" /root/pnet3d-uninstall.sh   # untuk rollback

# ---------------------------------------------------------------- 4. Service
STEP "Service systemd pnet3d"
sed "s#/usr/local/bin/node#$NODE_BIN#" "$SRC/deploy/pnet3d.service" > /etc/systemd/system/pnet3d.service
systemctl daemon-reload
systemctl enable pnet3d >/dev/null 2>&1
systemctl restart pnet3d
sleep 2
systemctl --no-pager --lines=5 status pnet3d || true
curl -fsS http://127.0.0.1:8090/api/status && echo || { echo "pnet3d tidak merespons, lihat: journalctl -u pnet3d -n 50"; exit 1; }

# ---------------------------------------------------------------- 5. Apache (path /3d/ saja)
STEP "Apache: tambah konfigurasi /3d/"
cp "$SRC/deploy/apache-pnet3d.conf" /etc/apache2/conf-available/pnet3d.conf
for m in proxy proxy_http proxy_wstunnel; do
  apache2ctl -M 2>/dev/null | grep -q "${m}_module" || a2enmod -q "$m"
done
a2enconf -q pnet3d
if ! apache2ctl configtest; then
  echo "configtest GAGAL -> konfigurasi pnet3d dimatikan lagi, Apache tidak di-reload"
  a2disconf -q pnet3d; exit 1
fi
systemctl reload apache2
sleep 1

STEP "Verifikasi lewat Apache"
OUT=$(curl -sk https://127.0.0.1/3d/api/status || true)
echo "$OUT"
case "$OUT" in *'"mode":"prod"'*) echo -e "\nOK: https://<server>/3d/ siap dipakai";;
  *) echo -e "\nPERINGATAN: /3d/ belum diteruskan ke pnet3d. Cek: apache2ctl -S; tail /opt/unetlab/data/Logs/ssl-error.log"; exit 1;;
esac
