# Fitur & arsitektur PNET 3D

Scene rak 3D untuk PNETLab, **multi-user**: setiap request memakai sesi PNETLab milik
pengguna yang membuka halaman (cookie diteruskan), jadi akun, hak akses, dan lab aktif terpisah per orang.
Bridge tidak menyimpan password maupun sesi.

```
Browser (3D) ──HTTP + WebSocket (cookie PNETLab pengguna)──> bridge ──HTTPS──> PNETLab /api/labs/session/*
                                                                   └─telnet──> console node milik lab pengguna
```

- **prod** — dipasang di server PNETLab di path `/3d/` (lihat [deploy/DEPLOY.md](../deploy/DEPLOY.md)). Login lewat halaman
  login PNETLab biasa.
- **dev** — di PC Anda (`PNET3D_MODE=dev`). Login lewat panel uji; cookie PNETLab disimpan browser untuk localhost.

## Jalankan
```powershell
cd pnet3d-bridge
npm install
copy .env.example .env   # isi PNET_URL dengan alamat PNETLab Anda
npm start
```
Buka http://127.0.0.1:8090, isi username, password, dan captcha, lalu buka scene 3D. Bila belum ada lab yang dibuka,
panel **Mode desain** muncul untuk memilih atau membuat lab. Butuh Node >= 20.18.

## Scene 3D — `http://127.0.0.1:8090/rack.html`
- Rak A berisi node IOL (router/switch), rak B berisi node VPCS (server/endpoint). Isi rak dibaca dari lab.
- Kabel digambar dari topologi asli. Warna mengikuti nama network: CORE biru, BORDER oranye, USER kuning,
  IOT hijau, ADMIN/SERVER ungu. Network dengan lebih dari 2 endpoint disambung lewat patch panel di rak B.
- Klik port kosong lalu port kosong lain untuk colok (`/api/links`). Klik kabel untuk cabut (eksperimental).
  Klik tombol power untuk start/stop. Klik port **CON** biru untuk membuka console di overlay laptop.
  Setiap aksi yang mengubah PNETLab meminta konfirmasi.
- LED power dan LED port diperbarui setiap 4 detik dari `/api/nodes`.
- `rack.html?demo` = data tiruan tanpa PNETLab, untuk mengembangkan tampilan 3D offline.
- **Mode kabel** (tombol "Kabel"): *rapi* (bawaan) = kabel dirutekan lewat cable manager vertikal di sisi kanan
  tiap rak dan ladder tray di atas rak untuk antar-rak, tiap kabel punya lajur sendiri. *bebas* = kabel menjuntai langsung
  dari port ke port. Pilihan diingat browser.
- **Label kabel otomatis** (tombol "Label kabel"): *ujung* = tag di dekat tiap konektor berisi tujuan kabel
  (`→ SW1 e0/1`) dan nama network, *tengah* = satu tag nama network di tengah kabel, *mati*. Label dibuat dari
  topologi, jadi ikut berubah saat kabel dicolok/dicabut atau perangkat dipindah. Pilihan mode diingat browser.
- **Mode edit rak** (tombol di HUD): drag perangkat ke slot U lain atau ke rak lain. Bayangan hijau berarti slot
  kosong, merah berarti terisi (perangkat dikembalikan). Kabel ikut bergerak. Ada juga tombol **+ Tambah rak**,
  **− Hapus rak terakhir** (hanya bila kosong), dan **Reset layout**. Esc membatalkan geser.
  Layout disimpan otomatis di `layouts/<lab-id>.json` (`GET`/`PUT /api/layout/:key`). **Hanya tampilan 3D**:
  posisi node di PNETLab tidak berubah.
- **Mode desain** (tombol di HUD) — merancang topologi dari nol. **Mengubah lab di PNETLab**, setiap aksi minta konfirmasi:
  buat lab baru (kosong) atau buka lab lain di folder yang sama, pilih template dari katalog PNETLab lalu klik slot kosong
  di rak untuk menambah perangkat, klik perangkat untuk memilih/menghapus (harus mati). Setelah itu colok kabel di mode biasa.
  Perangkat terpilih bisa **diganti nama** dan **diubah jumlah interface**-nya (IOL: jumlah grup port, 1 grup = 4 port
  `e<grup>/0-3`, maks 16; QEMU/Docker: jumlah NIC; VPCS tetap 1). Ubah interface hanya saat perangkat mati.
- **Rak 32U** (±1,5 m): perangkat baru otomatis dipasang dari slot paling atas ke bawah.
- **Ruangan & meja kerja**: rak berada di ruang lab (dinding, AC, jam, layar NOC, tanaman). Meja lebar tanpa kursi supaya port laptop mudah diklik. **VPCS digambar sebagai laptop**
  di meja kerja (3 laptop per meja; meja baru otomatis ditambahkan berbaris ke depan): tombol power di pojok keyboard, **klik layar = console**,
  port ethernet di sisi kiri. Kabel laptop turun lewat belakang meja dan menyusuri lantai ke cable manager rak.
  Di Mode edit rak laptop bisa digeser antar-posisi meja.
- **Dua bahasa** (tombol ID / EN): Indonesia dan Inggris, bahasa awal mengikuti browser, `?lang=en|id` memaksa salah satu. Kamus di `public/i18n.js`; pesan error bridge diterjemahkan di browser.
- **Dua tampilan** (tombol ▣ Ruangan / ◇ Isometrik): ruangan lab dengan dinding, atau pulau lantai isometrik dengan kandang kaca, deret server dekoratif, ladder tray, dan monitor dasbor. Pilihan diingat browser; `?iso` di URL memaksa isometrik.
- **Toolbar ringkas**: tombol berikon, bisa dilipat (▾); bantuan dan legenda LED lewat tombol **?** (tampil otomatis sekali).
- **Daftar perangkat** (☰ Perangkat): cari, klik nama untuk fokus kamera, tombol power dan console per perangkat.
  Fokus ke perangkat (juga klik dua kali) menyorot & menyusun label kabel perangkat itu; **◀ Kembali** / Esc kembali ke sudut sebelumnya.
- **Urungkan**: colok dan cabut kabel (2 ujung) langsung dijalankan tanpa dialog; toast menampilkan tombol **Urungkan** selama ±9 detik.
- **Colok kabel mudah**: setelah klik port asal, muncul **daftar port kosong** di kanan (per perangkat, bisa dicari);
  arahkan kursor ke tombol port untuk pratinjau kabel, klik untuk menyambung. Atau klik **di dekat** port tujuan di 3D:
  ujung kabel menempel (magnet) ke port kosong terdekat dari kursor, port itu disorot biru.
- **Animasi**: kamera meluncur masuk saat dibuka, tombol "Reset kamera" terbang mulus, **klik dua kali perangkat = kamera
  fokus ke perangkat itu**. Kabel baru "tumbuh" dari port asal, kabel yang dicabut menyusut, perangkat meluncur ke slot
  baru saat digeser, LED berkedip kuning selama start/stop, layar laptop memudar saat boot, jendela console & toast
  beranimasi. Bayangan hanya dihitung ulang saat scene berubah supaya tetap ringan.
- **Animasi paket ping** (tombol **Paket: nyala/mati**): saat `ping` dijalankan di console, bola cahaya berjalan di kabel 3D
  mengikuti jalur terpendek ke tujuan. Biru = echo request, hijau = reply kembali, merah + kabel berkedip = gagal
  (timeout / unreachable). Output VPCS, IOS (`!!!!!`) dan Linux dikenali. Tujuan dikenali dari IP yang pernah terlihat di
  console (`show ip`, `ip 10.0.0.1/24`, `ip address …`, `show ip int brief`) atau dari nama node; peta IP disimpan di browser
  per lab. Bila tujuan belum dikenal, paket hanya berjalan sampai perangkat tetangga dan muncul petunjuk. Logika di `public/packets.js`.
- **Nama rak**: klik papan nama di atas rak (mode biasa atau Mode edit rak), isi nama baru; kosongkan untuk nama bawaan.
  Disimpan di layout per lab (tampilan 3D saja, tidak mengubah PNETLab).
- **Tampilan realistis**: muka perangkat seperti aslinya. **Switch** (image IOL `L2`) = 24/48 port RJ45 berpasangan
  atas/bawah per grup 6 + 4 slot SFP; **router** (image `L3`, atau nama seperti `R1`/`rtr`/`edge`) = kisi kipas, port GE,
  slot modul NIM, USB. Interface PNETLab menempati port pertama; sisanya port kosong. Kabel tebal dengan konektor RJ45
  (kepala bening + boot berwarna), rak berpanel kaca, LED port berkedip saat link up (cepat saat ada paket ping) dengan
  cahaya pendar, meja gelap dengan lubang kabel (grommet). Rak hanya berisi perangkat dari lab.
- **⌁ Trace**: klik tombol lalu klik kabel atau port (cukup di dekat kabel) → seluruh jalur network itu menyala berdenyut,
  kabel lain meredup, dan label jalur tampil di atas (mis. `USER-PC2 · demo-access-user e0/2 ⇄ demo-pc-2 eth0`). Esc keluar.

- **LED port ikut status link**: hijau = up, padam = tanpa kabel / perangkat atau lawan mati, **merah = shutdown**.
  Dibaca dari output console (log `%LINK`/`%LINEPROTO`, `show ip int brief`, `show interfaces status`, perintah `shutdown` / `no shutdown`).
- **Info port saat hover**: status link, perangkat & port lawan, VLAN / trunk / routed, dan IP bila sudah terlihat di console.
- **Warna: fungsi**: kabel diwarnai per fungsi (trunk biru, access kuning, routed oranye, internet/cloud merah) dengan legenda.
  Mode trunk/access/VLAN diambil dari console; bila belum ada, ditebak dari jenis perangkat di kedua ujung.
- **⤓ Ekspor**: daftar kabel (CSV, bisa dibuka di Excel) dan diagram topologi 2D (PNG) berlapis router → switch → PC/server.
- **Model 3D node QEMU**: firewall (FortiGate, ASA, Palo Alto, pfSense, dll.) tampil sebagai firewall 1U beraksen merah,
  server Linux/Windows sebagai server 1U dengan drive bay; router QEMU (CSR, vIOS, VyOS, MikroTik, Junos) memakai muka router.

- **Monitor di tampilan isometrik**: layar kiri menampilkan CPU & RAM server PNETLab secara live (grafik 2 menit, core, load, GB terpakai;
  endpoint `/api/sysinfo`, hanya untuk pengguna yang sudah login), layar kanan menampilkan jam, tanggal, dan zona waktu.

## Catatan
- **Password dan sesi tidak disimpan di bridge.** Sesi PNETLab ada di cookie browser masing-masing pengguna; restart
  bridge tidak membuat pengguna logout. Lab aktif tiap pengguna diingat di cookie `pnet3d_lab`.
- Request yang mengubah sesuatu wajib header `X-Pnet3d: 1` + `Origin` sama (CSRF); WebSocket console dicek `Origin`.
- Bridge hanya listen di `127.0.0.1` (prod: di balik Apache).
- Sertifikat HTTPS PNETLab kedaluwarsa → `PNET_INSECURE_TLS=1` mematikan verifikasi TLS **hanya** untuk request ke PNETLab.
  Lebih baik minta admin memperbarui sertifikatnya, lalu set ke `0`.
- PNETLab = Laravel: setiap request wajib header `X-XSRF-TOKEN` (dari cookie `XSRF-TOKEN`) dan body **JSON**.
- Console WebSocket hanya mau menyambung ke port milik node di lab (bukan proxy port bebas), dan hanya bila node running.

## API bridge (untuk frontend 3D)
| Method | Path | Body | Fungsi |
|---|---|---|---|
| GET | `/api/status` | – | sudah login? lab apa |
| POST | `/api/login/captcha` | – | `{img}` captcha (**dev saja**) |
| POST | `/api/login` | `{username,password,captcha}` | login (**dev saja**) |
| POST | `/api/logout` | – | logout (**dev saja**) |
| POST | `/api/keepalive` | – | perpanjang sesi PNETLab |
| GET | `/api/lab` | – | node (status, port, interfaces), network |
| POST | `/api/nodes/:id/start` / `stop` | – | power |
| POST | `/api/links` | `{src_id,src_if,dst_id,dst_if,name?}` | colok kabel (p2p) |
| POST | `/api/unplug` | `{node_id,if_id}` | lepas satu interface (network `""`, cara UI PNETLab) |
| POST | `/api/networks/:id/delete` | – | cabut kabel p2p (hapus network) |
| GET | `/api/labs?folder=` | – | daftar folder & lab |
| POST | `/api/labs/create` | `{name,folder?}` | buat lab kosong lalu buka |
| POST | `/api/labs/open` | `{path}` | ganti lab aktif |
| GET | `/api/templates` | – | katalog template perangkat |
| POST | `/api/nodes/add` | `{template,name?,left?,top?}` | tambah node (`nodes/add`, terverifikasi) |
| POST | `/api/nodes/:id/edit` | `{name?, ethernet?}` | ganti nama / jumlah interface (ethernet hanya saat mati) |
| POST | `/api/nodes/:id/delete` | – | hapus node (harus mati) |
| WS | `/console?node=<id>` | byte terminal | console telnet node |
