#!/usr/bin/env bash
# Hapus PNET 3D dari server PNETLab. PNETLab kembali seperti semula.
# Pakai:  bash uninstall.sh            (hapus aplikasi & konfigurasi, simpan layout di /var/lib/pnet3d)
#         bash uninstall.sh --purge    (hapus juga data layout, user pnet3d, dan Node di /usr/local/lib/nodejs)
set -uo pipefail
[ "$(id -u)" = 0 ] || { echo "Jalankan sebagai root"; exit 1; }

if [ -f /etc/apache2/conf-enabled/pnet3d.conf ]; then
  a2disconf -q pnet3d
  apache2ctl configtest && systemctl reload apache2
fi
rm -f /etc/apache2/conf-available/pnet3d.conf

systemctl disable --now pnet3d 2>/dev/null
rm -f /etc/systemd/system/pnet3d.service
systemctl daemon-reload
rm -rf /opt/pnet3d /etc/pnet3d

if [ "${1:-}" = "--purge" ]; then
  rm -rf /var/lib/pnet3d
  userdel pnet3d 2>/dev/null
  for b in node npm npx corepack; do
    [ -L /usr/local/bin/$b ] && readlink /usr/local/bin/$b | grep -q '^/usr/local/lib/nodejs/' && rm -f /usr/local/bin/$b
  done
  rm -rf /usr/local/lib/nodejs
fi
echo "PNET 3D sudah dihapus."
