# Pasang PNET 3D di server PNETLab (opsi A)

Hasil akhir: `https://<server-pnetlab-anda>/3d/` — scene rak 3D yang memakai **sesi PNETLab milik tiap pengguna**
(login lewat halaman login PNETLab biasa; hak akses mengikuti akun masing-masing).

```
Browser ──https──> Apache PNETLab ──/3d/──> pnet3d (Node, 127.0.0.1:8090) ──https://127.0.0.1──> PNETLab API
                                  └─/3d/console (WebSocket)──> pnet3d ──telnet 127.0.0.1:<port node>
```

Yang ditambahkan ke server, semuanya terpisah dan bisa dihapus:

| Apa | Lokasi |
|---|---|
| Kode aplikasi | `/opt/pnet3d` |
| Konfigurasi | `/etc/pnet3d/pnet3d.env` |
| Data layout rak | `/var/lib/pnet3d/layouts` |
| Service | `/etc/systemd/system/pnet3d.service` (user `pnet3d`, tanpa root, RAM maks 256 MB) |
| Apache | `/etc/apache2/conf-available/pnet3d.conf` (hanya path `/3d/`) |

> Lakukan dengan izin admin server dan di luar jam latihan. Langkah 0 hanya membaca.

## Cara cepat (skrip)

Teruji pada: Ubuntu 18.04.5, glibc 2.27, Apache 2.4.29 dengan `proxy`, `proxy_http`, `proxy_wstunnel`, `rewrite`
aktif; tidak ada RewriteRule di vhost (hanya `.htaccess`). Server perlu akses ke `unofficial-builds.nodejs.org`
(atau `nodejs.org`) dan `registry.npmjs.org`.

```powershell
# di PC: kirim paket rilis (unduh dari GitHub Releases) ke server
scp pnet3d.tar.gz root@<ip-server-pnetlab>:/tmp/
```
```bash
# di server (root)
cd /tmp && tar -xzf pnet3d.tar.gz && bash pnet3d-bridge/deploy/install.sh
# batalkan: bash /root/pnet3d-uninstall.sh        (tambahkan --purge untuk hapus Node, data, user)
```

`install.sh` memasang Node LTS build **glibc-217** (terverifikasi SHA256) di `/usr/local/lib/nodejs`, lalu langkah
2–3 di bawah secara otomatis, menjalankan `apache2ctl configtest` sebelum reload (dibatalkan bila gagal), dan
memverifikasi `https://127.0.0.1/3d/api/status`. Langkah manual di bawah tetap berlaku sebagai referensi.

---

## 0. Cek awal (read-only)

```bash
lsb_release -ds; ldd --version | head -1      # versi Ubuntu & glibc
apache2 -v; apache2ctl -M 2>/dev/null | grep -E 'proxy|headers|rewrite'
which node && node -v                          # sudah ada Node?
ss -ltnp | grep -E ':8090\b' || echo "port 8090 bebas"
df -h /opt; free -m
curl -sk -o /dev/null -w '%{http_code}\n' https://127.0.0.1/api/auth   # API PNETLab lewat loopback (harap 401/412/200)
```

**Kebutuhan Node: >= 20.18.** Pilih sesuai glibc:

| glibc (`ldd --version`) | Cara pasang Node |
|---|---|
| >= 2.28 (Ubuntu 20.04+) | binary resmi `node-v22.x-linux-x64.tar.xz` dari nodejs.org |
| 2.27 (Ubuntu 18.04) | **jangan upgrade glibc.** Pakai build `linux-x64-glibc-217` dari `unofficial-builds.nodejs.org`, atau jalankan lewat Docker |

Node dipasang terpisah di `/usr/local/lib/nodejs`, tidak mengganti paket sistem apa pun.

## 1. Pasang Node (contoh Ubuntu 20.04+)

```bash
NODE=v22.12.0   # sesuaikan versi LTS terbaru
cd /tmp && curl -fsSLO https://nodejs.org/dist/$NODE/node-$NODE-linux-x64.tar.xz
curl -fsSL https://nodejs.org/dist/$NODE/SHASUMS256.txt | grep "node-$NODE-linux-x64.tar.xz" | sha256sum -c -
sudo mkdir -p /usr/local/lib/nodejs && sudo tar -xJf node-$NODE-linux-x64.tar.xz -C /usr/local/lib/nodejs
sudo ln -sf /usr/local/lib/nodejs/node-$NODE-linux-x64/bin/node /usr/local/bin/node
sudo ln -sf /usr/local/lib/nodejs/node-$NODE-linux-x64/bin/npm  /usr/local/bin/npm
node -v
```

## 2. Pasang aplikasi

Salin folder `pnet3d-bridge` (tanpa `node_modules`, `.env`, `layouts`) ke server, misalnya ke `/tmp/pnet3d-bridge`.

```bash
sudo useradd --system --no-create-home --shell /usr/sbin/nologin pnet3d
sudo mkdir -p /opt/pnet3d /etc/pnet3d /var/lib/pnet3d/layouts
sudo cp -r /tmp/pnet3d-bridge/{server.js,package.json,package-lock.json,public} /opt/pnet3d/
cd /opt/pnet3d && sudo npm ci --omit=dev
sudo chown -R root:root /opt/pnet3d && sudo chown -R pnet3d:pnet3d /var/lib/pnet3d

sudo cp /tmp/pnet3d-bridge/deploy/pnet3d.env.example /etc/pnet3d/pnet3d.env
sudo chown root:pnet3d /etc/pnet3d/pnet3d.env && sudo chmod 640 /etc/pnet3d/pnet3d.env
sudo cp /tmp/pnet3d-bridge/deploy/pnet3d.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now pnet3d
systemctl status pnet3d --no-pager
curl -s http://127.0.0.1:8090/api/status      # harap {"loggedIn":false,...,"mode":"prod"}
```

## 3. Sambungkan ke Apache

```bash
sudo cp /tmp/pnet3d-bridge/deploy/apache-pnet3d.conf /etc/apache2/conf-available/pnet3d.conf
sudo a2enmod proxy proxy_http proxy_wstunnel headers
sudo a2enconf pnet3d
sudo apache2ctl configtest          # WAJIB "Syntax OK" sebelum reload
sudo systemctl reload apache2
curl -sk https://127.0.0.1/3d/api/status   # harus JSON dari pnet3d (bukan halaman PNETLab)
```

Bila langkah terakhir mengembalikan halaman PNETLab, berarti aturan `RewriteRule` di vhost PNETLab menangkap `/3d/`
lebih dulu. Tambahkan pengecualian di vhost SSL PNETLab, sebelum aturan rewrite lain:

```apache
RewriteRule ^/3d(/|$) - [L]
```

lalu ulangi `configtest` dan `reload`.

## 4. Uji

1. Login PNETLab seperti biasa di browser.
2. Buka `https://<server-pnetlab-anda>/3d/` → scene 3D, pilih/buat lab di panel **Mode desain**.
3. Pengguna lain login dengan akunnya sendiri → lab & hak aksesnya terpisah.
4. Log: `journalctl -u pnet3d -f`

## Update aplikasi

```bash
sudo cp -r /tmp/pnet3d-bridge/{server.js,package.json,package-lock.json,public} /opt/pnet3d/
cd /opt/pnet3d && sudo npm ci --omit=dev && sudo systemctl restart pnet3d
```

Setelah PNETLab di-update/reinstall: cek `a2query -c pnet3d` dan modul proxy masih aktif; ulangi langkah 3 bila hilang.

## Batalkan (rollback total)

```bash
sudo a2disconf pnet3d && sudo apache2ctl configtest && sudo systemctl reload apache2
sudo systemctl disable --now pnet3d
sudo rm -f /etc/systemd/system/pnet3d.service /etc/apache2/conf-available/pnet3d.conf && sudo systemctl daemon-reload
sudo rm -rf /opt/pnet3d /etc/pnet3d /var/lib/pnet3d && sudo userdel pnet3d
# opsional: hapus Node di /usr/local/lib/nodejs dan symlink /usr/local/bin/{node,npm}
```

Modul Apache `proxy*`/`headers` boleh dibiarkan aktif (tidak berpengaruh tanpa konfigurasi) atau dimatikan dengan
`a2dismod` bila sebelumnya memang tidak aktif (lihat hasil langkah 0).

## Keamanan

- Bridge **tidak menyimpan password atau sesi**. Setiap request memakai cookie PNETLab pengguna, jadi bridge tidak
  bisa melakukan apa pun yang tidak boleh dilakukan pengguna itu sendiri di PNETLab.
- Request yang mengubah sesuatu wajib header `X-Pnet3d: 1` dan `Origin` yang sama (proteksi CSRF); WebSocket console
  juga dicek `Origin`-nya.
- Console hanya bisa membuka port milik node di lab pengguna yang sedang login, dan hanya bila node menyala.
- Bridge hanya listen di `127.0.0.1`; service berjalan tanpa root dengan filesystem read-only kecuali folder layout.
- Semua library frontend disajikan lokal (tanpa CDN).
