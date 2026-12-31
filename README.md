# PNET 3D — 3D rack scene for PNETLab

A 3D network lab on top of [PNETLab](https://pnetlab.com): routers and switches sit in server racks, PCs (VPCS) are
laptops on a desk, cables are plugged and unplugged in 3D, and every device's console opens in its own window.
Everything you do in 3D changes the real PNETLab lab, using **your own PNETLab session**.

> Unofficial community project. Not affiliated with or endorsed by PNETLab.

*Bahasa Indonesia: lihat [di bawah](#bahasa-indonesia).*

| Room view | Isometric view |
|---|---|
| ![Room view](docs/img/room.png) | ![Isometric view with live CPU/RAM and clock monitors](docs/img/iso.png) |
| **Rack close-up** | **Exported topology diagram** |
| ![Realistic router, switch and firewall faceplates](docs/img/rack.png) | ![Topology diagram exported as PNG](docs/img/diagram.png) |


## Features

- Racks are filled from the lab's nodes; VPCS nodes are drawn as laptops on desks. Realistic 1U faceplates for
  switches and routers (IOL), firewalls (FortiGate, ASA, Palo Alto, pfSense, …) and Linux/Windows servers (QEMU).
- Cables come from the real topology. Click an empty port, then pick the target port from a list (or click near it)
  to plug a cable; click a cable to unplug it. Both can be undone for a few seconds.
- Power on/off, multiple console windows at once (xterm.js over WebSocket → telnet), device list with search and focus.
- Port LEDs follow the link and turn red on `shutdown`; hovering a port shows status, peer, VLAN/trunk and IP.
  Both are read from the console output (`%LINK` logs, `show ip int brief`, `show interfaces status`, `show vlan brief`).
- Ping packets animated along the cables, ⌁ Trace to highlight a whole path, cable colours per network or per function
  (trunk / access / routed / internet).
- ⤓ Export the cable list (CSV) or a layered topology diagram (PNG).
- ↗ 2D topology opens the standard PNETLab topology page in a new tab.
- Rack edit mode (drag devices between slots/racks), rack names, automatic cable labels, tidy cable routing.
- Design mode: create/open labs, add devices from the PNETLab template catalog, rename, change interface count, delete.
- Two views: lab room, or an isometric raised-floor island whose desk monitors show the PNETLab server's live CPU/RAM
  and a clock.
- English and Indonesian UI (ID / EN button; picked from the browser language, `?lang=en|id` forces one).
- Multi-user: each request uses the browser's PNETLab cookie, so accounts, permissions and active labs stay separate.
  The bridge stores **no passwords and no sessions**.

Full feature list and bridge API (Indonesian): [docs/FITUR.md](docs/FITUR.md).

## How it works

```
Browser (three.js) ──HTTPS + WebSocket──> Apache /3d/ ──> pnet3d (Node, 127.0.0.1:8090) ──> PNETLab API (loopback)
                                                                                    └─telnet──> node consoles
```

A small Node.js service runs **on the PNETLab server itself**, behind Apache under the `/3d/` path.
PNETLab files are not modified.

## Requirements

- A PNETLab server with root access (tested on Ubuntu 18.04.5, Apache 2.4.29, PNETLab with lab-session API).
- Apache modules `proxy`, `proxy_http`, `proxy_wstunnel`, `headers` (the installer enables them).
- Internet access from the server to download Node.js (unofficial glibc-217 build for Ubuntu 18.04) and npm packages.
- Not compatible with EVE-NG (different API).

## Install

1. Download `pnet3d.tar.gz` from the [Releases](../../releases) page and copy it to the server:
   ```bash
   scp pnet3d.tar.gz root@<pnetlab-server>:/tmp/
   ```
2. **Read `deploy/install.sh` first** (it runs as root, installs Node.js under `/usr/local/lib/nodejs`, creates a
   `pnet3d` system user and service, and adds an Apache config for `/3d/`). Then on the server:
   ```bash
   cd /tmp && tar -xzf pnet3d.tar.gz && bash pnet3d-bridge/deploy/install.sh
   ```
   The script runs `apache2ctl configtest` before reloading Apache and rolls the Apache change back if it fails.
   Do it outside lab hours.
3. Log in to PNETLab as usual, then open `https://<pnetlab-server>/3d/`.

**Update:** run the same steps with a newer release. **Uninstall:** `bash /root/pnet3d-uninstall.sh`
(add `--purge` to also remove Node.js, saved layouts and the `pnet3d` user). Details: [deploy/DEPLOY.md](deploy/DEPLOY.md).

## Try it without PNETLab

```bash
npm install
npm start
```
Open `http://127.0.0.1:8090/rack.html?demo` (fake lab, nothing is sent to PNETLab). Add `&iso` for the isometric view.

## Security notes

- Every change request needs the `X-Pnet3d: 1` header and a same-origin `Origin` (CSRF protection);
  console WebSockets check `Origin` too.
- Consoles only connect to ports of running nodes in the user's own lab.
- The service listens on `127.0.0.1` only and runs without root.
- `PNET_INSECURE_TLS=1` (default in prod) only skips TLS verification for the loopback call to PNETLab.

## License

[MIT](LICENSE). Bundled libraries (three.js, xterm.js, express, ws, undici) are MIT licensed.

---

## Bahasa Indonesia

Lab jaringan 3D di atas PNETLab: router dan switch di rak, PC (VPCS) berupa laptop di meja, kabel dicolok dan dicabut
di 3D, dan console tiap perangkat terbuka di jendela sendiri. Semua aksi mengubah lab PNETLab asli dengan **sesi
PNETLab Anda sendiri**. Proyek komunitas, bukan produk resmi PNETLab.

Antarmuka tersedia dalam bahasa Indonesia dan Inggris (tombol ID / EN, otomatis mengikuti bahasa browser).
Fitur lain: LED port ikut status link (merah saat `shutdown`), info port saat hover, animasi paket ping, ⌁ Trace,
warna kabel per fungsi, ekspor CSV/PNG, model firewall & server untuk node QEMU, serta monitor CPU/RAM server dan jam
di tampilan isometrik.

**Pasang:**
1. Unduh `pnet3d.tar.gz` dari halaman [Releases](../../releases), kirim ke server: `scp pnet3d.tar.gz root@<server>:/tmp/`
2. **Baca dulu `deploy/install.sh`** (berjalan sebagai root dan me-reload Apache), lalu di server:
   `cd /tmp && tar -xzf pnet3d.tar.gz && bash pnet3d-bridge/deploy/install.sh`. Lakukan di luar jam latihan.
3. Login PNETLab seperti biasa, lalu buka `https://<server>/3d/`.

**Update:** ulangi langkah di atas dengan rilis baru. **Hapus:** `bash /root/pnet3d-uninstall.sh` (tambah `--purge`
untuk ikut menghapus Node, layout, dan user `pnet3d`).

Teruji di Ubuntu 18.04.5 + Apache 2.4.29. Tidak untuk EVE-NG. Daftar fitur lengkap: [docs/FITUR.md](docs/FITUR.md),
panduan pasang manual: [deploy/DEPLOY.md](deploy/DEPLOY.md).
