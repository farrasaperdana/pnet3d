// pnet3d-bridge — backend kecil untuk scene rak 3D PNETLab (multi-user).
//
// Setiap request memakai SESI PNETLAB MILIK PENGGUNA ITU SENDIRI (cookie browser diteruskan ke PNETLab),
// jadi hak akses, lab session, dan lab aktif terpisah per orang. Bridge tidak menyimpan password atau sesi.
//
// Mode:
//   prod : dipasang di server PNETLab di balik Apache (mis. https://pnetlab.example/3d/). Browser sudah membawa
//          cookie PNETLab (domain sama). Login lewat halaman login PNETLab biasa.
//   dev  : dijalankan di PC (http://127.0.0.1:8090). Login lewat panel uji; cookie PNETLab diteruskan ke browser
//          untuk localhost (Domain/Secure dibuang). Alur API sama persis dengan prod.
//
//   REST : /api/*      -> PNETLab /api/labs/session/* dengan cookie pengguna
//   WS   : /console    -> telnet ke console node milik lab pengguna

import express from 'express';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { fetch, Agent } from 'undici';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CFG = {
  mode: process.env.PNET3D_MODE === 'prod' ? 'prod' : 'dev',
  url: (process.env.PNET_URL || 'https://127.0.0.1').replace(/\/+$/, ''),
  consoleHost: process.env.PNET_CONSOLE_HOST || '',
  insecureTls: process.env.PNET_INSECURE_TLS === '1',
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 8090),
  defaultFolder: process.env.PNET_DEFAULT_FOLDER || '/',
  layoutDir: process.env.PNET3D_LAYOUT_DIR || path.join(__dirname, 'layouts'),
};
if (!CFG.consoleHost) CFG.consoleHost = new URL(CFG.url).hostname;

// Dispatcher khusus PNETLab; verifikasi TLS hanya dimatikan untuk host ini bila diminta.
const dispatcher = new Agent({ connect: { rejectUnauthorized: !CFG.insecureTls } });

const LAB_COOKIE = 'pnet3d_lab';
const httpErr = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

// ---------------------------------------------------------------- PNETLab client per request
function parseCookies(header = '') {
  const m = new Map();
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) m.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return m;
}

class PnetSession {
  constructor(cookieHeader) {
    this.cookies = parseCookies(cookieHeader);
    for (const k of [...this.cookies.keys()]) if (k.startsWith('pnet3d_')) this.cookies.delete(k); // cookie milik bridge
    this.setCookies = []; // Set-Cookie dari PNETLab, diteruskan ke browser
  }

  cookieHeader() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }

  storeCookies(res) {
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      this.setCookies.push(sc);
      const [pair] = sc.split(';');
      const i = pair.indexOf('=');
      if (i > 0) {
        const k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
        if (v === 'deleted' || v === '') this.cookies.delete(k); else this.cookies.set(k, v);
      }
    }
  }

  async req(method, p, body) {
    const headers = { Accept: 'application/json, text/plain, */*', 'X-Requested-With': 'XMLHttpRequest' };
    if (this.cookies.size) headers.Cookie = this.cookieHeader();
    // Laravel CSRF: UI asli mengirim cookie XSRF-TOKEN sebagai header (tanpa ini -> HTTP 419)
    const xsrf = this.cookies.get('XSRF-TOKEN');
    if (xsrf) headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrf);
    if (body !== undefined) headers['Content-Type'] = 'application/json'; // PNETLab menolak form-urlencoded
    const res = await fetch(CFG.url + p, {
      method, headers, dispatcher, redirect: 'manual',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    this.storeCookies(res);
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
    return { status: res.status, data };
  }

  ok(r) { return r.status < 300 && (r.data.status === 'success' || r.data.result === true || r.data.code === 200); }

  async must(method, p, body) {
    const r = await this.req(method, p, body);
    if (this.ok(r)) return r.data;
    const msg = String(r.data.message || '');
    // PNETLab tanpa sesi: HTTP 412 "User is not authenticated or session timed out (90001)"
    if ([301, 302, 401, 412, 419].includes(r.status) || /unauthori[sz]ed|not authenticated|session timed out|\(90001\)|login/i.test(msg))
      throw httpErr(401, 'Belum login ke PNETLab (atau sesi habis)');
    if (/NO_LAB_SESSION/i.test(msg) || /NO_LAB_SESSION/i.test(JSON.stringify(r.data)))
      throw httpErr(409, 'Belum ada lab yang dibuka', { code: 'NO_LAB_SESSION' });
    throw httpErr(r.status >= 400 ? r.status : 502, msg || `PNETLab ${method} ${p} -> HTTP ${r.status}`, { pnet: r.data });
  }

  async whoami() {
    const r = await this.req('GET', '/api/auth');
    if (!this.ok(r)) return null;
    return r.data.data?.username ?? r.data.data?.name ?? 'user';
  }

  // --- lab data
  async lab(labPath) {
    const [info, nodes, networks] = await Promise.all([
      this.must('GET', '/api/labs/session/info'),
      this.must('GET', '/api/labs/session/nodes'),
      this.must('GET', '/api/labs/session/networks'),
    ]);
    const list = Object.values(nodes.data ?? {});
    const ifaces = await Promise.all(list.map(n =>
      this.req('GET', `/api/labs/session/interfaces?node_id=${n.id}`).then(r => r.data?.data ?? {})));
    return {
      lab: {
        id: info.data?.id, name: info.data?.name, session: info.data?.session,
        file: info.data?.path || info.data?.filename || labPath || null,
      },
      nodes: list.map((n, i) => ({
        id: Number(n.id), name: n.name, type: n.type, template: n.template,
        status: Number(n.status), running: Number(n.status) === 2,
        console: n.console || 'telnet', port: Number(n.port), icon: n.icon,
        left: Number(n.left), top: Number(n.top),
        ethernet: Number(n.ethernet) || 0, serial: Number(n.serial) || 0, image: n.image || '',
        interfaces: Object.entries(ifaces[i].ethernet ?? {}).map(([idx, e]) => ({
          id: Number(idx), name: e.name, network_id: Number(e.network_id) || 0,
        })),
      })),
      networks: Object.values(networks.data ?? {}).map(n => ({ id: Number(n.id), name: n.name, type: n.type })),
    };
  }

  async nodePort(id) {
    const nodes = await this.must('GET', '/api/labs/session/nodes');
    const n = nodes.data?.[String(id)];
    if (!n) throw httpErr(404, `Node ${id} tidak ada di lab Anda`);
    return { port: Number(n.port), running: Number(n.status) === 2, name: n.name, console: n.console || 'telnet' };
  }
}

function captchaToSrc(html) {
  const m = /src\s*=\s*["']([^"']+)["']/i.exec(html);
  if (m) return m[1];
  if (/^\s*<svg/i.test(html)) return 'data:image/svg+xml;base64,' + Buffer.from(html).toString('base64');
  if (/^data:image\//.test(html)) return html;
  return '';
}

// Set-Cookie dari PNETLab -> browser. Domain dibuang (cookie milik host yang dibuka browser);
// di mode dev (http://localhost) Secure juga dibuang supaya browser mau menyimpannya.
function relayCookie(sc) {
  let parts = sc.split(';').map(s => s.trim()).filter(p => !/^domain=/i.test(p));
  if (CFG.mode === 'dev') parts = parts.filter(p => !/^secure$/i.test(p)).map(p => /^samesite=none$/i.test(p) ? 'SameSite=Lax' : p);
  return parts.join('; ');
}

function labCookie(value) {
  const attrs = ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=2592000'];
  if (CFG.mode === 'prod') attrs.push('Secure');
  return `${LAB_COOKIE}=${encodeURIComponent(value)}; ${attrs.join('; ')}`;
}

// Origin harus sama dengan host yang dibuka (mencegah situs lain memakai cookie pengguna lewat bridge)
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // request non-browser / same-origin GET lama
  const host = req.headers['x-forwarded-host']?.split(',')[0].trim() || req.headers.host;
  try { return new URL(origin).host === host; } catch { return false; }
}

// ---------------------------------------------------------------- REST API
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '64kb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Di prod tidak ada panel login sendiri: buka langsung scene 3D
app.get('/', (req, res, next) => CFG.mode === 'prod' ? res.redirect('rack.html') : next());
app.get('/index.html', (req, res, next) => CFG.mode === 'prod' ? res.redirect('rack.html') : next());

app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/xterm', express.static(path.join(__dirname, 'node_modules/@xterm/xterm')));
app.use('/vendor/xterm-fit', express.static(path.join(__dirname, 'node_modules/@xterm/addon-fit')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three')));

// Semua /api memakai sesi PNETLab milik pemanggil
app.use('/api', (req, res, next) => {
  // CSRF: request yang mengubah sesuatu wajib membawa header khusus (memaksa preflight lintas situs) & Origin sama
  if (req.method !== 'GET' && (req.get('x-pnet3d') !== '1' || !sameOrigin(req)))
    return res.status(403).json({ error: 'Request ditolak (CSRF)' });
  res.locals.pnet = new PnetSession(req.headers.cookie);
  res.locals.labPath = (() => { try { return decodeURIComponent(parseCookies(req.headers.cookie).get(LAB_COOKIE) ?? ''); } catch { return ''; } })();
  next();
});

const wrap = fn => async (req, res) => {
  const pnet = res.locals.pnet;
  const flush = () => { for (const sc of pnet?.setCookies ?? []) res.append('Set-Cookie', relayCookie(sc)); };
  try {
    const out = await fn(req, res, pnet);
    flush();
    res.json(out);
  } catch (e) {
    flush();
    if (e.status !== 401 && e.status !== 409) console.error('[api]', req.method, req.path, '->', e.message);
    res.status(e.status && e.status >= 400 ? e.status : 500).json({ error: e.message, code: e.code, pnet: e.pnet });
  }
};
const intParam = (v, name) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw httpErr(400, `${name} tidak valid`);
  return n;
};
const LAB_PATH = /^\/[A-Za-z0-9_\-/. ]+\.unl$/;
const FOLDER_PATH = /^\/[A-Za-z0-9_\-/. ]*$/;
const checkLabPath = p => { if (!LAB_PATH.test(p) || p.includes('..')) throw httpErr(400, 'path lab tidak valid'); return p; };
const checkFolder = p => { if (!FOLDER_PATH.test(p) || p.includes('..')) throw httpErr(400, 'folder tidak valid'); return p.replace(/(.)\/+$/, '$1'); };

// Status login (sesi pengguna)
app.get('/api/status', wrap(async (req, res, pnet) => {
  const user = await pnet.whoami();
  // prod: halaman login PNETLab asli, lalu kembali ke halaman 3D yang memanggil (Referer)
  const back = req.get('referer') || `${req.protocol}://${req.get('x-forwarded-host') || req.get('host')}/`;
  return {
    loggedIn: !!user, user, mode: CFG.mode, lab: res.locals.labPath || null,
    topoUrl: `${CFG.mode === 'prod' ? '' : CFG.url}/legacy/topology`,   // tampilan topologi 2D bawaan PNETLab
    loginUrl: CFG.mode === 'prod' ? `/store/public/auth/login/offline?link=${encodeURIComponent(back)}` : './',
  };
}));

// Keepalive seperti UI asli, supaya sesi PNETLab tidak habis saat simulasi idle (dipanggil browser)
app.post('/api/keepalive', wrap(async (req, res, pnet) => {
  await pnet.req('GET', '/store/public/admin/default/refreshToken');
  return { ok: true };
}));

// --- login khusus mode dev (prod memakai halaman login PNETLab)
const devOnly = (req, res, next) => CFG.mode === 'dev' ? next() : res.status(404).json({ error: 'Tidak tersedia' });
app.post('/api/login/captcha', devOnly, wrap(async (req, res, pnet) => {
  if (!pnet.cookies.size) await pnet.req('GET', '/store/public/auth/login/offline'); // captcha terikat ke sesi
  const r = await pnet.req('POST', '/captcha', { id: 'login_captcha' });
  if (!r.data.result) throw httpErr(502, r.data.message || 'Captcha gagal');
  return { img: captchaToSrc(r.data.data?.img ?? '') };
}));
app.post('/api/login', devOnly, wrap(async (req, res, pnet) => {
  const { username, password, captcha } = req.body ?? {};
  if (!username || !password) throw httpErr(400, 'username & password wajib');
  const r = await pnet.req('POST', '/store/public/auth/login/login', {
    username: String(username), password: String(password), html: '0', captcha: { login_captcha: String(captcha ?? '') },
  });
  if (!r.data.result) throw httpErr(401, r.data.message || 'Login ditolak');
  return { user: await pnet.whoami() ?? String(username) };
}));
app.post('/api/logout', devOnly, wrap(async (req, res, pnet) => {
  await pnet.req('GET', '/api/auth/logout');
  res.append('Set-Cookie', `${LAB_COOKIE}=; Path=/; Max-Age=0`);
  return { ok: true };
}));

// --- lab
app.get('/api/lab', wrap((req, res, pnet) => pnet.lab(res.locals.labPath)));

app.get('/api/nodes', wrap(async (req, res, pnet) => {
  const r = await pnet.must('GET', '/api/labs/session/nodes');
  return Object.values(r.data ?? {}).map(n => ({ id: Number(n.id), status: Number(n.status), running: Number(n.status) === 2 }));
}));

app.post('/api/nodes/:id/:action', (req, res, next) => ['start', 'stop'].includes(req.params.action) ? next() : next('route'), wrap(async (req, res, pnet) => {
  const id = intParam(req.params.id, 'id');
  const r = await pnet.must('POST', `/api/labs/session/nodes/${req.params.action}`, { id });
  return { ok: true, message: r.message };
}));

// Colok kabel: point-to-point antara dua interface
app.post('/api/links', wrap(async (req, res, pnet) => {
  const b = req.body ?? {};
  const body = {
    name: String(b.name || `3D-${b.src_id}-${b.src_if}-${b.dst_id}-${b.dst_if}`).slice(0, 60),
    src_id: intParam(b.src_id, 'src_id'), src_if: intParam(b.src_if, 'src_if'),
    dest_id: intParam(b.dst_id, 'dst_id'), dest_if: intParam(b.dst_if, 'dst_if'),
  };
  const r = await pnet.must('POST', '/api/labs/session/networks/p2p', body);
  return { ok: true, message: r.message };
}));

// Lepas satu interface (cara UI PNETLab: network_id string kosong; nilai 0 ditolak dengan 20033)
app.post('/api/unplug', wrap(async (req, res, pnet) => {
  const node_id = intParam(req.body?.node_id, 'node_id');
  const if_id = intParam(req.body?.if_id, 'if_id');
  const r = await pnet.must('POST', '/api/labs/session/interfaces/edit', { node_id, data: { [if_id]: '' } });
  return { ok: true, message: r.message };
}));

// Cabut kabel point-to-point: hapus network-nya (cara UI PNETLab) -> kedua ujung lepas
app.post('/api/networks/:id/delete', wrap(async (req, res, pnet) => {
  const id = intParam(req.params.id, 'id');
  const r = await pnet.must('POST', '/api/labs/session/networks/delete', { id });
  return { ok: true, message: r.message };
}));

// --- mode desain
app.get('/api/labs', wrap(async (req, res, pnet) => {
  const folder = checkFolder(String(req.query.folder || (res.locals.labPath ? path.posix.dirname(res.locals.labPath) : CFG.defaultFolder)));
  const r = await pnet.must('GET', `/api/folders?path=${encodeURIComponent(folder)}`);
  return {
    folder, current: res.locals.labPath || null,
    folders: (r.data?.folders ?? []).filter(f => f.name !== '..').map(f => ({ name: f.name, path: f.path })),
    labs: (r.data?.labs ?? []).map(l => ({ file: l.file, path: l.path, mtime: l.mtime })),
  };
}));

app.post('/api/labs/open', wrap(async (req, res, pnet) => {
  const p = checkLabPath(String(req.body?.path ?? ''));
  await pnet.must('POST', '/api/labs/session/factory/create', { path: p });
  res.append('Set-Cookie', labCookie(p));
  return { ok: true, lab: p };
}));

const LAB_NAME = /^[A-Za-z0-9_-]{1,60}$/;
app.post('/api/labs/create', wrap(async (req, res, pnet) => {
  const name = String(req.body?.name ?? '');
  if (!LAB_NAME.test(name)) throw httpErr(400, 'Nama lab hanya huruf, angka, _ atau - (maks 60)');
  const folder = checkFolder(String(req.body?.folder || (res.locals.labPath ? path.posix.dirname(res.locals.labPath) : CFG.defaultFolder)));
  const user = await pnet.whoami();
  if (!user) throw httpErr(401, 'Belum login ke PNETLab');
  await pnet.must('POST', '/api/labs', {
    name, path: folder === '/' ? '/' : folder + '/', version: '1', author: user, description: 'Dibuat dari PNET 3D', body: '',
  });
  const p = `${folder === '/' ? '' : folder}/${name}.unl`;
  await pnet.must('POST', '/api/labs/session/factory/create', { path: p });
  res.append('Set-Cookie', labCookie(p));
  return { ok: true, lab: p };
}));

app.get('/api/templates', wrap(async (req, res, pnet) => {
  const r = await pnet.must('GET', '/api/list/templates/');
  const d = r.data ?? {};
  const list = Array.isArray(d) ? d.map(x => [x.id ?? x.name ?? x, x.name ?? x]) : Object.entries(d);
  return list.map(([id, label]) => ({ id: String(id), label: typeof label === 'string' ? label : (label?.name ?? String(id)) }))
    .filter(t => !/missing/i.test(t.id) && !/missing/i.test(t.label));
}));

// Tambah node dari template (sama seperti form Add node UI PNETLab: lab.js saveNode)
app.post('/api/nodes/add', wrap(async (req, res, pnet) => {
  const t = String(req.body?.template ?? '');
  if (!/^[A-Za-z0-9_.-]+$/.test(t)) throw httpErr(400, 'template tidak valid');
  const tpl = (await pnet.must('GET', `/api/list/templates/${t}`)).data ?? {};
  const body = { template: t, type: tpl.options?.type?.value ?? tpl.type, count: 1, postfix: 0 };
  for (const [k, o] of Object.entries(tpl.options ?? {})) if (o && 'value' in o) body[k] = o.value;
  if (req.body?.name) body.name = String(req.body.name).slice(0, 40);
  body.left = Number(req.body?.left ?? 100) || 100; body.top = Number(req.body?.top ?? 100) || 100;
  const before = new Set(Object.keys((await pnet.must('GET', '/api/labs/session/nodes')).data ?? {}));
  const r = await pnet.must('POST', '/api/labs/session/nodes/add', body);
  const after = Object.keys((await pnet.must('GET', '/api/labs/session/nodes')).data ?? {});
  return { ok: true, id: Number(r.data?.id ?? after.find(k => !before.has(k))), message: r.message };
}));

// Edit node: ganti nama dan/atau jumlah interface (sama seperti form Edit node UI PNETLab: nodes/edit {id, ...})
//   IOL: ethernet = jumlah grup port (1 grup = 4 interface e<grup>/0-3). QEMU/Docker: ethernet = jumlah NIC.
const NODE_NAME = /^[A-Za-z0-9_.-]{1,40}$/;
app.post('/api/nodes/:id/edit', wrap(async (req, res, pnet) => {
  const id = intParam(req.params.id, 'id');
  const cur = (await pnet.must('GET', '/api/labs/session/nodes')).data?.[String(id)];
  if (!cur) throw httpErr(404, `Node ${id} tidak ada di lab Anda`);
  const body = { id };
  if (req.body?.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!NODE_NAME.test(name)) throw httpErr(400, 'Nama: huruf, angka, _ . - (maks 40, tanpa spasi)');
    body.name = name;
  }
  if (req.body?.ethernet !== undefined) {
    if (cur.type === 'vpcs') throw httpErr(400, 'VPCS hanya punya 1 interface');
    const eth = intParam(req.body.ethernet, 'ethernet');
    const max = cur.type === 'iol' ? 16 - (Number(cur.serial) || 0) : 32;
    if (eth < 1 || eth > max) throw httpErr(400, `Jumlah ${cur.type === 'iol' ? 'grup port' : 'interface'} harus 1–${max}`);
    if (eth !== Number(cur.ethernet) && Number(cur.status) !== 0) throw httpErr(409, `${cur.name} masih menyala. Matikan dulu untuk mengubah interface.`);
    body.ethernet = eth;
  }
  if (Object.keys(body).length === 1) throw httpErr(400, 'Tidak ada yang diubah');
  // sama seperti UI PNETLab (setNodeData): kirim data node lengkap + perubahan
  const full = { ...cur, ...body, count: 1, postfix: 0 };
  const r = await pnet.must('POST', '/api/labs/session/nodes/edit', full);
  return { ok: true, message: r.message };
}));

app.post('/api/nodes/:id/delete', wrap(async (req, res, pnet) => {
  const id = intParam(req.params.id, 'id');
  const r = await pnet.must('POST', '/api/labs/session/nodes/delete', { id });
  return { ok: true, message: r.message };
}));

// --- layout rak 3D (posisi perangkat) per lab, dibagi semua pengguna lab itu. Hanya tampilan 3D.
const layoutFile = key => {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(key)) throw httpErr(400, 'labKey tidak valid');
  return path.join(CFG.layoutDir, key + '.json');
};
app.get('/api/layout/:key', wrap(async (req, res, pnet) => {
  if (!await pnet.whoami()) throw httpErr(401, 'Belum login ke PNETLab');
  try { return JSON.parse(await fs.readFile(layoutFile(req.params.key), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { racks: null, devices: {} }; throw e; }
}));
app.put('/api/layout/:key', wrap(async (req, res, pnet) => {
  const user = await pnet.whoami();
  if (!user) throw httpErr(401, 'Belum login ke PNETLab');
  const b = req.body ?? {};
  const racks = Array.isArray(b.racks) ? b.racks.slice(0, 12).map(r => ({ title: String(r?.title ?? '').slice(0, 60) })) : null;
  const devices = {};
  for (const [id, p] of Object.entries(b.devices ?? {}).slice(0, 500)) {
    const rack = Number(p?.rack), u = Number(p?.u);
    if (/^\d+$/.test(id) && Number.isInteger(rack) && rack >= 0 && rack < 12 && Number.isInteger(u) && u >= 0 && u < 48) devices[id] = { rack, u };
  }
  await fs.mkdir(CFG.layoutDir, { recursive: true });
  await fs.writeFile(layoutFile(req.params.key), JSON.stringify({ racks, devices, savedBy: user, savedAt: new Date().toISOString() }, null, 2));
  return { ok: true };
}));

// CPU & RAM server tempat bridge berjalan (= server PNETLab saat dipasang di /3d/), untuk layar monitor di scene 3D.
// Sampel tiap 2 detik, riwayat 2 menit. Hanya untuk pengguna yang sudah login PNETLab (whoami di-cache 60 detik).
const SYS = { hist: [], last: null };
function cpuTimes() { let idle = 0, total = 0; for (const c of os.cpus()) { for (const v of Object.values(c.times)) total += v; idle += c.times.idle; } return { idle, total }; }
async function memInfo() {
  try {
    const t = await fs.readFile('/proc/meminfo', 'utf8'), kb = k => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(t)?.[1] || 0) * 1024;
    const total = kb('MemTotal'), avail = kb('MemAvailable') || kb('MemFree');
    if (total) return { total, used: total - avail };
  } catch { /* bukan Linux */ }
  return { total: os.totalmem(), used: os.totalmem() - os.freemem() };
}
async function sampleSys() {
  const now = cpuTimes(), prev = SYS.last; SYS.last = now;
  if (!prev) return;
  const dt = now.total - prev.total, cpu = dt > 0 ? Math.round((1 - (now.idle - prev.idle) / dt) * 1000) / 10 : 0;
  const m = await memInfo();
  SYS.hist.push({ t: Date.now(), cpu, mem: Math.round(m.used / m.total * 1000) / 10 });
  if (SYS.hist.length > 60) SYS.hist.shift();
  SYS.mem = m;
}
sampleSys(); setInterval(sampleSys, 2000).unref();
const whoCache = new Map();   // cookie -> berlaku sampai
app.get('/api/sysinfo', wrap(async (req, res, pnet) => {
  const key = req.headers.cookie || '';
  if (!(whoCache.get(key) > Date.now())) {
    if (!await pnet.whoami()) throw httpErr(401, 'Belum login');
    whoCache.set(key, Date.now() + 60_000);
    if (whoCache.size > 500) whoCache.clear();
  }
  const cur = SYS.hist.at(-1) || { cpu: 0, mem: 0 };
  return { host: os.hostname(), cores: os.cpus().length, load: os.loadavg().map(v => Math.round(v * 100) / 100), uptime: Math.round(os.uptime()),
    cpu: cur.cpu, mem: cur.mem, memUsed: SYS.mem?.used ?? 0, memTotal: SYS.mem?.total ?? os.totalmem(), hist: SYS.hist };
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Tidak ada' }));

// ---------------------------------------------------------------- Console WebSocket <-> telnet
const server = http.createServer(app);
const wss = new WebSocketServer({
  server, path: '/console', maxPayload: 64 * 1024,
  verifyClient: ({ req }) => sameOrigin(req), // cegah situs lain membuka console memakai cookie pengguna
});

const IAC = 255, DONT = 254, DO = 253, WONT = 252, WILL = 251, SB = 250, SE = 240;
const ECHO = 1, SGA = 3;

// Parser telnet minimal: buang negosiasi, jawab agar server echo & suppress-go-ahead.
function makeTelnetFilter(sock) {
  let state = 'data';
  return chunk => {
    const out = [];
    for (const b of chunk) {
      switch (state) {
        case 'data': if (b === IAC) state = 'iac'; else out.push(b); break;
        case 'iac':
          if (b === IAC) { out.push(IAC); state = 'data'; }
          else if (b === DO || b === DONT || b === WILL || b === WONT) state = b;
          else if (b === SB) state = 'sb';
          else state = 'data';
          break;
        case WILL: sock.write(Buffer.from([IAC, b === ECHO || b === SGA ? DO : DONT, b])); state = 'data'; break;
        case DO: sock.write(Buffer.from([IAC, b === SGA ? WILL : WONT, b])); state = 'data'; break;
        case WONT: case DONT: state = 'data'; break;
        case 'sb': if (b === IAC) state = 'sbiac'; break;
        case 'sbiac': state = b === SE ? 'data' : 'sb'; break;
      }
    }
    return Buffer.from(out);
  };
}

wss.on('connection', async (ws, req) => {
  const send = msg => ws.readyState === ws.OPEN && ws.send(msg);
  let sock;
  try {
    const pnet = new PnetSession(req.headers.cookie); // sesi PNETLab pengguna yang membuka console
    const id = intParam(new URL(req.url, 'http://x').searchParams.get('node'), 'node');
    const n = await pnet.nodePort(id); // port hanya dari node di lab pengguna -> bukan proxy port bebas
    if (n.console !== 'telnet') throw new Error(`Console node ini tipe ${n.console}, saat ini hanya telnet`);
    if (!n.running) throw new Error(`${n.name} belum dinyalakan`);

    sock = net.connect({ host: CFG.consoleHost, port: n.port });
    const filter = makeTelnetFilter(sock);
    sock.on('connect', () => send(`\r\n\x1b[32m[bridge] tersambung ke ${n.name}\x1b[0m\r\n`));
    sock.on('data', d => { const clean = filter(d); if (clean.length) send(clean); });
    sock.on('error', e => { send(`\r\n\x1b[31m[bridge] ${e.message}\x1b[0m\r\n`); ws.close(); });
    sock.on('close', () => { send('\r\n\x1b[33m[bridge] console ditutup\x1b[0m\r\n'); ws.close(); });

    ws.on('message', data => {
      if (!sock.writable) return;
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const out = []; for (const b of buf) { out.push(b); if (b === IAC) out.push(IAC); } // escape 0xFF (telnet)
      sock.write(Buffer.from(out));
    });
    ws.on('close', () => sock.destroy());
  } catch (e) {
    send(`\r\n\x1b[31m[bridge] ${e.message}\x1b[0m\r\n`);
    ws.close();
    sock?.destroy();
  }
});

server.listen(CFG.port, CFG.host, () => {
  console.log(`pnet3d-bridge [${CFG.mode}]  http://${CFG.host}:${CFG.port}`);
  console.log(`  PNETLab: ${CFG.url}  console host: ${CFG.consoleHost}` + (CFG.insecureTls ? '  (TLS verify OFF untuk PNETLab)' : ''));
});
