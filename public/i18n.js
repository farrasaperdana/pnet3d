// Dua bahasa (Indonesia / English). Kunci = teks Indonesia; {nama} = variabel.
// Menambah bahasa: buat tabel seperti EN, daftarkan di TABLES.
const EN = {
  'DEMO (tanpa PNETLab)': 'DEMO (no PNETLab)',
  // --- toolbar & HUD
  '⟲ Kamera': '⟲ Camera',
  'Kembali ke sudut pandang awal': 'Back to the starting view',
  '◀ Kembali': '◀ Back',
  'Kembali ke sudut pandang sebelum fokus (Esc)': 'Back to the view before focusing (Esc)',
  '▣ Ruangan': '▣ Room',
  '◇ Isometrik': '◇ Isometric',
  'Ganti tampilan: ruangan / isometrik': 'Switch view: room / isometric',
  '☰ Perangkat': '☰ Devices',
  'Daftar perangkat: cari, fokus, power, console': 'Device list: search, focus, power, console',
  '✥ Edit rak': '✥ Edit racks',
  '✔ Selesai edit': '✔ Done editing',
  'Geser perangkat antar slot dan rak': 'Move devices between slots and racks',
  '✎ Desain': '✎ Design',
  '✔ Selesai desain': '✔ Done designing',
  'Buka/buat lab, tambah atau hapus perangkat': 'Open/create labs, add or remove devices',
  'Mode label kabel': 'Cable label mode',
  'Mode rute kabel': 'Cable routing mode',
  'Label: {m}': 'Labels: {m}',
  'ujung': 'ends', 'tengah': 'middle', 'mati': 'off',
  'Kabel: {m}': 'Cables: {m}',
  'rapi': 'tidy', 'bebas': 'loose',
  'Paket: {m}': 'Packets: {m}', 'nyala': 'on',
  '⌁ Trace': '⌁ Trace', 'Klik kabel atau port untuk menyorot seluruh jalurnya': 'Click a cable or port to highlight its whole path',
  'Mode Trace: klik kabel atau port untuk melihat jalurnya. Esc untuk keluar.': 'Trace mode: click a cable or port to see its path. Esc to exit.',
  '{d} {p} belum terhubung.': '{d} {p} is not connected.',
  // --- warna kabel, info port, ekspor
  'Warna kabel: per network atau per fungsi (trunk/access/routed/internet)': 'Cable colour: per network or per function (trunk/access/routed/internet)',
  'Warna: {m}': 'Colour: {m}', 'jaringan': 'network', 'fungsi': 'function',
  'Warna kabel per fungsi': 'Cable colour by function',
  'trunk (switch ↔ switch)': 'trunk (switch ↔ switch)', 'access (ke PC/server)': 'access (to PC/server)',
  'routed / uplink router': 'routed / router uplink', 'internet / cloud': 'internet / cloud',
  'VLAN/trunk dibaca dari console: show interfaces status, show vlan brief.': 'VLAN/trunk is read from the console: show interfaces status, show vlan brief.',
  'shutdown (admin down)': 'shutdown (admin down)', 'tanpa kabel': 'no cable', 'perangkat mati': 'device off',
  'status': 'status', 'ke': 'to', 'mode': 'mode', 'perangkat': 'devices', '{n} perangkat · {k} kabel · {d}': '{n} devices · {k} cables · {d}',
  'ketik "show ip" di console untuk melihat IP': 'type "show ip" in the console to see the IP',
  'ketik "show ip int brief" / "show interfaces status" di console untuk IP & VLAN': 'type "show ip int brief" / "show interfaces status" in the console for IP & VLAN',
  'klik untuk mulai colok': 'click to start plugging',
  '⤓ Ekspor': '⤓ Export', 'Unduh daftar kabel (CSV) atau diagram topologi (PNG)': 'Download the cable list (CSV) or a topology diagram (PNG)',
  'Daftar kabel (CSV)': 'Cable list (CSV)', 'Diagram topologi (PNG)': 'Topology diagram (PNG)',
  'jaringan bersama': 'shared network', 'Belum ada kabel untuk diekspor.': 'No cables to export yet.',
  'Belum ada perangkat untuk diekspor.': 'No devices to export yet.',
  '{n} kabel diekspor ke CSV': '{n} cables exported to CSV', 'Diagram diekspor ke PNG': 'Diagram exported to PNG',
  'server': 'server', 'Data server tidak tersedia': 'Server data unavailable', 'Memuat data server…': 'Loading server data…', '2 menit': '2 min',
  'Animasi paket saat ping di console': 'Animate packets when you ping in a console',
  'Tujuan {ip} belum dikenal. Ketik "show ip" di console perangkat tujuan agar paket digambar sampai tujuan.': 'Destination {ip} is not known yet. Type "show ip" in the destination device\'s console so the packet can be drawn all the way.',
  '↗ Topologi 2D': '↗ 2D topology', 'Buka topologi 2D PNETLab di tab baru': 'Open the PNETLab 2D topology in a new tab',
  'Muat ulang topologi dari PNETLab': 'Reload topology from PNETLab',
  'Bantuan': 'Help',
  'Panel uji': 'Test panel',
  'Lipat / buka toolbar': 'Collapse / expand toolbar',
  'Ganti bahasa': 'Change language',
  '▦ Susun console': '▦ Tile consoles',
  'Susun semua jendela console berdampingan': 'Arrange all console windows side by side',
  '✕ Console': '✕ Consoles',
  'Tutup semua jendela console': 'Close all console windows',
  '+ Tambah rak': '+ Add rack',
  '− Hapus rak terakhir': '− Remove last rack',
  'Reset layout': 'Reset layout',
  'layout tersimpan {t}': 'layout saved {t}',
  // --- bantuan
  'Tutup bantuan': 'Close help',
  '<b>Klik port kosong</b>, lalu pilih port tujuan di daftar kanan (atau klik di dekat port tujuan) untuk colok kabel · <b>Klik kabel</b> untuk cabut · <b>Klik tombol power</b> untuk start/stop · <b>Klik port CON</b> (biru) / layar laptop untuk console · <b>Klik dua kali</b> perangkat untuk fokus · <b>ping</b> di console = paket berjalan di kabel · <b>Esc</b> batal / kembali · drag = putar, scroll = zoom':
    '<b>Click an empty port</b>, then pick the target port in the list on the right (or click near the target port) to plug a cable · <b>Click a cable</b> to unplug · <b>Click the power button</b> to start/stop · <b>Click the CON port</b> (blue) / laptop screen for the console · <b>Double-click</b> a device to focus · <b>ping</b> in a console = packets travel along the cables · <b>Esc</b> cancel / back · drag = rotate, scroll = zoom',
  '<b>Mode edit rak:</b> drag perangkat ke slot lain atau ke rak lain · hijau = slot kosong, merah = terisi · layout tersimpan otomatis di bridge (tidak mengubah PNETLab)':
    '<b>Rack edit mode:</b> drag a device to another slot or rack · green = free slot, red = taken · the layout is saved automatically on the bridge (PNETLab is not changed)',
  '<b>Mode desain:</b> pilih template di panel kanan, lalu klik slot kosong di rak untuk memasang · klik perangkat untuk memilih/menghapus · setelah itu colok kabel di mode biasa · Esc batal':
    '<b>Design mode:</b> pick a template in the right panel, then click a free rack slot to install it · click a device to select/delete it · then plug cables in normal mode · Esc cancels',
  'menyala': 'running', 'sedang start/stop': 'starting/stopping',
  // --- daftar perangkat & pilih port
  'Perangkat': 'Devices',
  'Tutup': 'Close',
  'cari perangkat…': 'search devices…',
  '{n} · {on} menyala': '{n} · {on} running',
  'Belum ada perangkat.': 'No devices yet.',
  'Buka console': 'Open console',
  'Matikan': 'Power off', 'Nyalakan': 'Power on',
  'Klik untuk fokus kamera ke perangkat ini': 'Click to focus the camera on this device',
  'Sambungkan': 'Connect', 'ke:': 'to:',
  'Batal (Esc)': 'Cancel (Esc)',
  'Tidak ada port kosong.': 'No free ports.',
  'Colok dari {d} {p} — pilih port di daftar kanan, atau klik dekat port tujuan (Esc batal)': 'Plug from {d} {p} — pick a port in the list on the right, or click near the target port (Esc cancels)',
  // --- posisi
  'MEJA {d} · posisi {s}': 'DESK {d} · spot {s}',
  'MEJA {n}': 'DESK {n}',
  // --- mode desain
  'Mode desain': 'Design mode',
  'Lab aktif:': 'Active lab:',
  'Buka lab · folder': 'Open lab · folder',
  'Buka': 'Open',
  'Buat lab baru (kosong) di folder ini': 'Create a new (empty) lab in this folder',
  'NAMA_LAB_BARU': 'NEW_LAB_NAME',
  'Buat': 'Create',
  'Katalog perangkat': 'Device catalog',
  'cari template… (iol, vpcs, linux)': 'search templates… (iol, vpcs, linux)',
  'Nama perangkat (opsional)': 'Device name (optional)',
  'mis. R1, SW-CORE, PC1': 'e.g. R1, SW-CORE, PC1',
  'Pilih template, lalu klik slot kosong di rak.': 'Pick a template, then click a free rack slot.',
  'Pilih template, lalu klik slot kosong di rak (VPCS: di meja).': 'Pick a template, then click a free rack slot (VPCS: on a desk).',
  'Klik perangkat di rak untuk memilihnya.': 'Click a device in a rack to select it.',
  'tidak ada template': 'no templates',
  '📁 .. (folder induk)': '📁 .. (parent folder)',
  'VPCS jadi laptop: klik posisi kosong di meja. Esc batal.': 'VPCS becomes a laptop: click a free spot on a desk. Esc cancels.',
  'Klik slot kosong di rak untuk memasang {t}. Esc batal.': 'Click a free rack slot to install {t}. Esc cancels.',
  'Taruh laptop {t} — klik meja (Esc batal)': 'Place laptop {t} — click a desk (Esc cancels)',
  'Pasang {t} — klik slot kosong (Esc batal)': 'Install {t} — click a free slot (Esc cancels)',
  'Nama perangkat': 'Device name',
  'Ganti nama': 'Rename',
  'Terapkan': 'Apply',
  'Hapus perangkat': 'Delete device',
  'MENYALA': 'RUNNING',
  '{n} interface': '{n} interfaces',
  'Interface': 'Interfaces',
  'VPCS selalu 1 interface': 'VPCS always has 1 interface',
  'Jumlah grup port Ethernet (1 grup = 4 port e<grup>/0-3)': 'Ethernet port groups (1 group = 4 ports e<group>/0-3)',
  'Jumlah interface Ethernet': 'Number of Ethernet interfaces',
  '= {n} port': '= {n} ports',
  ' (meja baru)': ' (new desk)', ' (terisi)': ' (taken)',
  'klik untuk memilih': 'click to select',
  '{s} — drag untuk pindah': '{s} — drag to move',
  // --- tooltip
  'klik untuk ganti nama rak': 'click to rename the rack',
  'terhubung → {n}': 'connected → {n}',
  'kosong — klik untuk mulai colok': 'free — click to start plugging',
  'kabel': 'cable',
  'klik untuk cabut': 'click to unplug',
  'ON — klik untuk stop': 'ON — click to stop',
  'OFF — klik untuk start': 'OFF — click to start',
  ' (nyalakan dulu)': ' (power it on first)',
  // --- laptop & ruangan
  'klik layar untuk membuka console': 'click the screen to open the console',
  'mati · tekan tombol power': 'off · press the power button',
  'APAR': 'FIRE EXT.',
  // --- console
  'Sambung ulang': 'Reconnect', 'Kecilkan': 'Minimize',
  '[demo] console tiruan {n}': '[demo] simulated console {n}',
  '{n} belum menyala. Klik tombol power dulu.': '{n} is not running. Click the power button first.',
  // --- lab & login
  'Memuat lab…': 'Loading lab…',
  'Memuat lab dari PNETLab…': 'Loading lab from PNETLab…',
  'membaca node, network, dan interface (±10 detik)': 'reading nodes, networks and interfaces (±10 s)',
  'Belum ada lab': 'No lab yet',
  'Halo {u} — pilih atau buat lab': 'Hi {u} — choose or create a lab',
  'Gunakan panel "Mode desain" di kanan: buka lab yang ada atau buat lab baru.': 'Use the "Design mode" panel on the right: open an existing lab or create a new one.',
  'PNETLab session {s} · {n} perangkat · {k} network': 'PNETLab session {s} · {n} devices · {k} networks',
  'Belum login ke PNETLab': 'Not logged in to PNETLab',
  'Login dulu di panel uji (username, password, captcha), lalu kembali ke sini.': 'Log in first in the test panel (username, password, captcha), then come back here.',
  'Sesi PNETLab Anda belum ada atau sudah habis. Login di halaman PNETLab, Anda akan dikembalikan ke sini.': 'You have no PNETLab session or it has expired. Log in on the PNETLab page and you will be sent back here.',
  'Login PNETLab': 'Log in to PNETLab',
  'Saya sudah login': "I'm logged in",
  'Belum login': 'Not logged in',
  // --- toast & konfirmasi
  'Rak penuh: {n} tidak terpasang. Tambah rak di mode edit.': 'Racks are full: {n} was not installed. Add a rack in edit mode.',
  'Gagal simpan layout: {e}': 'Could not save layout: {e}',
  'Gagal memuat lab: {e}': 'Could not load lab: {e}',
  'Slot terisi, perangkat dikembalikan.': 'Slot taken, device moved back.',
  'Maksimal 8 rak.': 'At most 8 racks.',
  'Minimal 1 rak.': 'At least 1 rack.',
  'RACK {r} masih berisi perangkat. Pindahkan dulu.': 'RACK {r} still holds devices. Move them first.',
  'Kembalikan susunan rak ke posisi otomatis?': 'Reset the racks to the automatic layout?',
  'Daftar lab: {e}': 'Lab list: {e}',
  'Katalog: {e}': 'Catalog: {e}',
  'Nama: huruf, angka, _ . - (tanpa spasi, maks 40)': 'Name: letters, digits, _ . - (no spaces, max 40)',
  'Ganti nama {a} menjadi {b} di PNETLab?\n(Hostname di konfigurasi perangkat tidak ikut berubah.)': 'Rename {a} to {b} in PNETLab?\n(The hostname in the device configuration does not change.)',
  '{n} masih menyala. Matikan dulu untuk mengubah interface.': '{n} is still running. Power it off to change interfaces.',
  ' grup port': ' port groups', ' interface': ' interfaces',
  '\nInterface yang dikurangi beserta kabelnya akan hilang.': '\nRemoved interfaces and their cables will be lost.',
  'Ubah {n}: {a}{u} -> {b}{u}?{l}': 'Change {n}: {a}{u} -> {b}{u}?{l}',
  'Nama {n} diperbarui': 'Name {n} updated',
  'Interface {n} diperbarui': 'Interfaces of {n} updated',
  'Gagal edit: {e}': 'Edit failed: {e}',
  'Slot terisi, pilih slot lain.': 'Slot taken, pick another one.',
  'Nama perangkat: huruf, angka, _ . - (maks 40)': 'Device name: letters, digits, _ . - (max 40)',
  'Tambah {t}{n} ke lab {l} di PNETLab?\n({s})': 'Add {t}{n} to lab {l} in PNETLab?\n({s})',
  'Perangkat ditambahkan (id {id})': 'Device added (id {id})',
  'Gagal tambah perangkat: {e}': 'Could not add device: {e}',
  '{n} masih menyala. Matikan dulu.': '{n} is still running. Power it off first.',
  'HAPUS {n} dari lab {l} di PNETLab?\nKabel yang tersambung ikut lepas. Tidak bisa dibatalkan.': 'DELETE {n} from lab {l} in PNETLab?\nConnected cables are removed too. This cannot be undone.',
  '{n} dihapus': '{n} deleted',
  'Gagal hapus: {e}': 'Delete failed: {e}',
  'Buka lab {p}?': 'Open lab {p}?',
  'Lab dibuka: {p}': 'Lab opened: {p}',
  'Gagal buka lab: {e}': 'Could not open lab: {e}',
  'Nama lab: huruf, angka, _ atau - (maks 60)': 'Lab name: letters, digits, _ or - (max 60)',
  'Buat lab baru "{n}" di folder {f} PNETLab dan buka?': 'Create new lab "{n}" in PNETLab folder {f} and open it?',
  'Lab dibuat: {n}': 'Lab created: {n}',
  'Gagal buat lab: {e}': 'Could not create lab: {e}',
  'Nama rak {r} (kosongkan untuk nama bawaan):': 'Name of rack {r} (leave empty for the default):',
  'Rak {r}: {n}': 'Rack {r}: {n}',
  'Patch panel hanya tampilan di PoC ini.': 'The patch panel is display-only for now.',
  '{d} {p} sudah terpakai. Klik kabelnya untuk cabut.': '{d} {p} is already in use. Click its cable to unplug.',
  '{d} {p} sudah terpakai.': '{d} {p} is already in use.',
  'Tersambung: {l}': 'Connected: {l}',
  'Urungkan': 'Undo',
  'Dibatalkan: {l}': 'Undone: {l}',
  'Gagal membatalkan: {e}': 'Undo failed: {e}',
  'Gagal colok: {e}': 'Could not plug: {e}',
  'Cabut kabel di PNETLab?\n\n{n}\n{e}\n\nIni MENGUBAH topologi lab.': 'Unplug the cable in PNETLab?\n\n{n}\n{e}\n\nThis CHANGES the lab topology.',
  'Kabel dicabut: {e}': 'Cable unplugged: {e}',
  'Dipasang kembali: {e}': 'Plugged back in: {e}',
  'Gagal memasang kembali: {e}': 'Could not plug back in: {e}',
  'Gagal cabut: {e}': 'Could not unplug: {e}',
  'Nyalakan {n}?': 'Power on {n}?',
  'Matikan {n}?': 'Power off {n}?',
  '{n}: menyala': '{n}: running',
  '{n}: dimatikan': '{n}: powered off',
  'Topologi dimuat ulang': 'Topology reloaded',
};

// pesan error dari bridge (dikirim dalam bahasa Indonesia) -> diterjemahkan di browser
const EN_MSG = [
  [/^Belum login ke PNETLab \(atau sesi habis\)$/, 'Not logged in to PNETLab (or the session expired)'],
  [/^Belum login ke PNETLab$/, 'Not logged in to PNETLab'],
  [/^Belum ada lab yang dibuka$/, 'No lab is open'],
  [/^Node (\S+) tidak ada di lab Anda$/, 'Node $1 is not in your lab'],
  [/^(.+) tidak valid$/, '$1 is invalid'],
  [/^Request ditolak \(CSRF\)$/, 'Request rejected (CSRF)'],
  [/^Tidak tersedia$/, 'Not available'],
  [/^Tidak ada$/, 'Not found'],
  [/^Captcha gagal$/, 'Captcha failed'],
  [/^username & password wajib$/, 'username & password are required'],
  [/^Login ditolak$/, 'Login rejected'],
  [/^Nama lab hanya huruf, angka, _ atau - \(maks 60\)$/, 'Lab name: letters, digits, _ or - only (max 60)'],
  [/^Nama: huruf, angka, _ \. - \(maks 40, tanpa spasi\)$/, 'Name: letters, digits, _ . - (max 40, no spaces)'],
  [/^VPCS hanya punya 1 interface$/, 'VPCS has only 1 interface'],
  [/^Jumlah grup port harus 1–(\d+)$/, 'Number of port groups must be 1–$1'],
  [/^Jumlah interface harus 1–(\d+)$/, 'Number of interfaces must be 1–$1'],
  [/^(.+) masih menyala\. Matikan dulu untuk mengubah interface\.$/, '$1 is still running. Power it off to change interfaces.'],
  [/^Tidak ada yang diubah$/, 'Nothing to change'],
  [/^Console node ini tipe (\S+), saat ini hanya telnet$/, 'This node uses a $1 console; only telnet is supported'],
  [/^(.+) belum dinyalakan$/, '$1 is not running'],
];

const TABLES = { id: null, en: EN };
const MSG = { id: [], en: EN_MSG };
const pick = () => {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && q in TABLES) return q;
  const saved = localStorage.getItem('pnet3d.lang');
  if (saved && saved in TABLES) return saved;
  return (navigator.language || '').toLowerCase().startsWith('id') ? 'id' : 'en';
};
let LANG = pick();
document.documentElement.lang = LANG;

export const getLang = () => LANG;
export function t(key, vars) {
  let s = TABLES[LANG]?.[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return s;
}
export function trMsg(msg) {
  if (!msg) return msg;
  for (const [re, out] of MSG[LANG] || []) if (re.test(msg)) return msg.replace(re, out);
  return msg;
}
// Elemen HTML: data-i18n (teks), data-i18n-html (HTML), data-i18n-title, data-i18n-ph (placeholder).
// Teks asli (Indonesia) disimpan sebagai kunci saat pertama kali diterapkan.
export function applyHtml(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) { el.dataset.k ??= el.textContent.trim(); el.textContent = t(el.dataset.k); }
  for (const el of root.querySelectorAll('[data-i18n-html]')) { el.dataset.kh ??= el.innerHTML.trim().replace(/\s+/g, ' '); el.innerHTML = t(el.dataset.kh); }
  for (const el of root.querySelectorAll('[data-i18n-title]')) { el.dataset.kt ??= el.title; el.title = t(el.dataset.kt); }
  for (const el of root.querySelectorAll('[data-i18n-ph]')) { el.dataset.kp ??= el.placeholder; el.placeholder = t(el.dataset.kp); }
}
const listeners = [];
export const onLang = fn => listeners.push(fn);
export function setLang(l) {
  if (!(l in TABLES) || l === LANG) return;
  LANG = l; localStorage.setItem('pnet3d.lang', l); document.documentElement.lang = l;
  applyHtml();
  for (const fn of listeners) fn(l);
}
