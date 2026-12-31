// Scene 3D rak lab PNETLab — Three.js
// Satuan: meter. 1U = 44.45 mm, lebar rack-mount 19" = 482.6 mm.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { t, trMsg, applyHtml, getLang, setLang, onLang } from './i18n.js';
import { createPackets } from './packets.js';
import { createIfState } from './ifstate.js';
applyHtml();

const U = 0.04445;
const EAR_W = 0.4826, BODY_W = 0.44, DEV_D = 0.36;
const RACK_U = 32, RACK_W = 0.6, RACK_D = 0.8, RACK_H = RACK_U * U + 0.12;   // rak 32U (±1,5 m)
const FRONT_Z = RACK_D / 2 - 0.03;           // muka depan perangkat (relatif rak)

const $ = s => document.querySelector(s);

// ------------------------------------------------------------------ util UI
function toast(msg, kind = '', action = null) {
  const d = document.createElement('div');
  d.className = 'toast ' + kind; d.textContent = msg;
  const close = () => { d.classList.add('out'); setTimeout(() => d.remove(), 250); };
  if (action) {
    const b = document.createElement('button'); b.className = 'act'; b.textContent = action.label;
    b.onclick = () => { b.disabled = true; close(); action.fn(); };
    d.append(b);
  }
  $('#toasts').append(d);
  setTimeout(close, action ? 9000 : kind === 'err' ? 7000 : 4000);
}
// ---- mode demo (?demo): data tiruan, tanpa PNETLab, untuk mengembangkan scene 3D offline
const DEMO = new URLSearchParams(location.search).has('demo');
const demo = DEMO ? makeDemoLab() : null;
function makeDemoLab() {
  const iol = (id, name, n) => ({ id, name, type: 'iol', image: /core/.test(name) ? 'i86bi_LinuxL3-AdvEnterpriseK9-M2_157_3.bin' : 'i86bi_LinuxL2-AdvEnterpriseK9-M_152.bin', status: 0, running: false, port: 30319 + id,
    interfaces: Array.from({ length: n }, (_, i) => ({ id: (i % 4) * 16 + Math.floor(i / 4), name: `e${Math.floor(i / 4)}/${i % 4}`, network_id: 0 })) });
  const pc = (id, name) => ({ id, name, type: 'vpcs', status: 0, running: false, port: 30319 + id, interfaces: [{ id: 0, name: 'eth0', network_id: 0 }] });
  const qemu = (id, name, template, ifn) => ({ id, name, type: 'qemu', template, status: 0, running: false, port: 30319 + id, interfaces: ifn.map((nm, i) => ({ id: i, name: nm, network_id: 0 })) });
  const nodes = [iol(1, 'demo-core-a', 4), iol(2, 'demo-core-b', 4), iol(3, 'demo-dist-a', 4), iol(4, 'demo-dist-b', 4),
    iol(5, 'demo-access-user', 8), iol(6, 'demo-access-srv', 8), pc(10, 'demo-pc-1'), pc(11, 'demo-pc-2'), pc(14, 'demo-server'),
    qemu(20, 'demo-fw', 'fortinet', ['port1', 'port2', 'port3', 'port4']), qemu(21, 'demo-web', 'linux', ['e0', 'e1'])];
  const networks = []; let nid = 0;
  const link = (a, ai, b, bi, name) => { const id = ++nid; networks.push({ id, name, type: 'bridge' });
    nodes.find(n => n.id === a).interfaces[ai].network_id = id; nodes.find(n => n.id === b).interfaces[bi].network_id = id; };
  link(1, 0, 2, 0, 'CORE-INTERCONNECT'); link(1, 1, 3, 0, 'CORE-A-TO-DIST-A'); link(2, 1, 4, 0, 'CORE-B-TO-DIST-B');
  link(3, 1, 5, 0, 'DIST-A-TO-USER'); link(4, 1, 6, 0, 'DIST-B-TO-SRV');
  link(5, 1, 10, 0, 'USER-PC1'); link(5, 2, 11, 0, 'USER-PC2'); link(6, 1, 14, 0, 'SHARED-SERVER');
  link(20, 1, 1, 2, 'FW-TO-CORE-A'); link(6, 2, 21, 0, 'WEB-SERVER');
  networks.push({ id: 99, name: 'INTERNET', type: 'pnet0' });
  nodes.find(n => n.id === 20).interfaces[0].network_id = 99;
  return { lab: { name: t('DEMO (tanpa PNETLab)'), session: '-', file: '-' }, nodes, networks };
}
const demoSys = { hist: [] };
const demoPoint = k => ({ k, cpu: Math.round((22 + 14 * Math.sin(k / 5) + 8 * Math.sin(k / 1.7) + Math.random() * 6) * 10) / 10, mem: Math.round((58 + 4 * Math.sin(k / 13) + Math.random()) * 10) / 10 });
async function demoApi(method, url, body) {
  const L = demo;
  if (url === '/api/status') return { loggedIn: true, user: 'demo', mode: 'dev' };
  if (url === '/api/lab') return structuredClone(L);
  if (url === '/api/nodes') return L.nodes.map(n => ({ id: n.id, status: n.status, running: n.running }));
  let m;
  if ((m = url.match(/^\/api\/nodes\/(\d+)\/(start|stop)$/))) {
    const n = L.nodes.find(x => x.id == m[1]); n.running = m[2] === 'start'; n.status = n.running ? 2 : 0; return { ok: true };
  }
  if (url === '/api/links') {
    const id = Math.max(0, ...L.networks.map(n => n.id)) + 1;
    L.networks.push({ id, name: `3D-${body.src_id}-${body.dst_id}`, type: 'bridge' });
    for (const [n, i] of [[body.src_id, body.src_if], [body.dst_id, body.dst_if]]) L.nodes.find(x => x.id == n).interfaces.find(x => x.id == i).network_id = id;
    return { ok: true };
  }
  if (url === '/api/templates') return [{ id: 'iol', label: 'Cisco IOL (router/switch)' }, { id: 'vpcs', label: 'Virtual PC (VPCS)' }, { id: 'linux', label: 'Linux server' }];
  if (url === '/api/labs' || url.startsWith('/api/labs?')) return { folder: '/DEMO', current: '/DEMO/demo.unl', folders: [], labs: [{ file: 'demo.unl', path: '/DEMO/demo.unl' }] };
  if (url === '/api/labs/open') return { ok: true };
  if (url === '/api/labs/create') { L.nodes.length = 0; L.networks.length = 0; L.lab.name = `DEMO ${body.name} (kosong)`; return { ok: true }; }
  if (url === '/api/nodes/add') {
    const id = Math.max(0, ...L.nodes.map(n => n.id)) + 1;
    const n = body.template === 'iol'
      ? { type: 'iol', interfaces: Array.from({ length: 4 }, (_, i) => ({ id: i * 16, name: `e0/${i}`, network_id: 0 })) }
      : { type: body.template === 'vpcs' ? 'vpcs' : 'qemu', interfaces: [{ id: 0, name: 'eth0', network_id: 0 }] };
    L.nodes.push({ id, name: body.name || `${body.template.toUpperCase()}${id}`, template: body.template, status: 0, running: false, port: 30319 + id, ...n });
    return { ok: true, id };
  }
  if ((m = url.match(/^\/api\/nodes\/(\d+)\/delete$/))) {
    const id = Number(m[1]);
    for (const n of L.nodes) if (n.id === id) for (const i of n.interfaces) i.network_id = 0;
    L.nodes.splice(L.nodes.findIndex(n => n.id === id), 1); return { ok: true };
  }
  if ((m = url.match(/^\/api\/networks\/(\d+)\/delete$/))) {
    for (const n of L.nodes) for (const i of n.interfaces) if (i.network_id == m[1]) i.network_id = 0;
    L.networks = L.networks.filter(x => x.id != m[1]); return { ok: true };
  }
  if ((m = url.match(/^\/api\/nodes\/(\d+)\/edit$/))) {
    const n = L.nodes.find(x => x.id == m[1]);
    if (body.name) n.name = body.name;
    if (body.ethernet) {
      const keep = new Map(n.interfaces.map(i => [i.id, i.network_id]));
      n.ethernet = body.ethernet;
      n.interfaces = n.type === 'iol'
        ? Array.from({ length: body.ethernet * 4 }, (_, k) => { const id = (k % 4) * 16 + Math.floor(k / 4); return { id, name: `e${Math.floor(k / 4)}/${k % 4}`, network_id: keep.get(id) || 0 }; })
        : Array.from({ length: body.ethernet }, (_, k) => ({ id: k, name: `eth${k}`, network_id: keep.get(k) || 0 }));
    }
    return { ok: true };
  }
  if (url === '/api/sysinfo') {   // demo: angka tiruan yang bergerak pelan
    const hist = demoSys.hist;
    if (!hist.length) for (let i = 0; i < 59; i++) hist.push(demoPoint(i));
    hist.push(demoPoint(hist.at(-1).k + 1)); while (hist.length > 60) hist.shift();
    const c = hist.at(-1), total = 32 * 1073741824;
    return { host: 'pnetlab-demo', cores: 8, load: [+(c.cpu / 12).toFixed(2), 1.1, 0.9], uptime: 86400, cpu: c.cpu, mem: c.mem, memUsed: total * c.mem / 100, memTotal: total, hist };
  }
  if (url === '/api/unplug') { L.nodes.find(x => x.id == body.node_id).interfaces.find(x => x.id == body.if_id).network_id = 0; return { ok: true }; }
  throw new Error('demo: ' + url);
}

// URL relatif terhadap halaman ini -> sama saja dibuka di http://127.0.0.1:8090/ atau https://pnetlab…/3d/
const rel = u => u.replace(/^\//, '');
async function api(method, url, body) {
  if (DEMO) {
    if (!url.startsWith('/api/layout/')) return demoApi(method, url, body);
    // demo: layout disimpan di browser saja (tanpa login PNETLab)
    const key = 'pnet3d.demoLayout.' + url.split('/').pop();
    if (method === 'PUT') { localStorage.setItem(key, JSON.stringify(body)); return { ok: true }; }
    return JSON.parse(localStorage.getItem(key) || '{"racks":null,"devices":{}}');
  }
  const headers = { 'X-Pnet3d': '1' }; // wajib untuk request yang mengubah (proteksi CSRF di bridge)
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(rel(url), { method, headers, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { showLogin(true); throw new Error(trMsg(j.error) || t('Belum login')); }
  if (!r.ok) throw Object.assign(new Error(trMsg(j.error) || ('HTTP ' + r.status)), { code: j.code, status: r.status });
  return j;
}
let STATUS = null;
function showLogin(v) {
  $('#login').style.display = v ? 'block' : 'none';
  if (v && STATUS?.mode === 'prod') { $('#loginMsg').dataset.k = 'Sesi PNETLab Anda belum ada atau sudah habis. Login di halaman PNETLab, Anda akan dikembalikan ke sini.'; $('#loginMsg').textContent = t($('#loginMsg').dataset.k); }
  $('#loginLink').href = STATUS?.loginUrl || './';
  $('#loginLink').target = STATUS?.mode === 'prod' ? '_self' : '_blank';
}
// Keepalive sesi PNETLab selama halaman terbuka (seperti UI asli)
setInterval(() => { if (!DEMO && STATUS?.loggedIn && !document.hidden) api('POST', '/api/keepalive').catch(() => {}); }, 5 * 60 * 1000);

// ------------------------------------------------------------------ renderer & scene
const host = $('#scene');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;              // bayangan dihitung ulang hanya saat scene berubah (lebih ringan)
const shadowsDirty = () => { renderer.shadowMap.needsUpdate = true; };
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
host.append(renderer.domElement);

const scene = new THREE.Scene();
// ?iso = preview gaya isometrik (pulau lantai, tanpa dinding, deret server dekoratif)
// tampilan: 'room' (ruangan) atau 'iso' (isometrik); ?iso di URL memaksa isometrik
let ISO = new URLSearchParams(location.search).has('iso') || localStorage.getItem('pnet3d.view') === 'iso';
const ROOM_FOG = new THREE.Fog(0xc7cfd8, 7, 16);
// gaya realistis (satu-satunya gaya): muka router/switch seperti aslinya, kabel tebal + RJ45, rak kaca, LED berkedip
const PRO = true;
scene.background = new THREE.Color(ISO ? 0xf5f7fa : 0xc7cfd8);
scene.fog = ISO ? null : ROOM_FOG;
// pantulan ruangan: tanpa ini material logam tampak hitam
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6; }

const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.07;
controls.zoomToCursor = true; controls.zoomSpeed = 0.9; controls.rotateSpeed = 0.7; controls.panSpeed = 0.8;
controls.minDistance = 0.18; controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.55;
const HOME = { pos: new THREE.Vector3(0.15, 1.15, 2.15), target: new THREE.Vector3(0, 0.68, 0) };
// ------------------------------------------------------------------ animasi (tween ringan)
const tweens = new Set();
const ease = { inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out: t => 1 - Math.pow(1 - t, 3), outBack: t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) };
function tween(ms, step, { easing = ease.inOut, done } = {}) {
  const tw = { t0: performance.now(), ms, step, easing, done };
  tweens.add(tw); return tw;
}
function runTweens(now) {
  if (!tweens.size) return;
  for (const tw of [...tweens]) {
    const k = Math.min(1, (now - tw.t0) / tw.ms);
    tw.step(tw.easing(k), k);
    if (k >= 1) { tweens.delete(tw); tw.done?.(); }
  }
  shadowsDirty();
}
let camTween = null;
function flyTo(pos, target, ms = 950) {
  if (camTween) tweens.delete(camTween);
  const p0 = camera.position.clone(), t0 = controls.target.clone();
  camTween = tween(ms, e => { camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); }, { done: () => { camTween = null; } });
}
let camBack = null;   // sudut pandang sebelum fokus ke perangkat
function setBack(v) { camBack = v; const b = document.getElementById('btnBack'); if (b) b.style.display = v ? '' : 'none'; }
function goBack() { if (!camBack) return false; flyTo(camBack.pos, camBack.target); setBack(null); setFocusDev(null); return true; }
function resetCamera(smooth = false) {
  setBack(null);
  if (smooth) { setFocusDev(null); return flyTo(HOME.pos.clone(), HOME.target.clone()); }
  camera.position.copy(HOME.pos); controls.target.copy(HOME.target); controls.update();
}
let introDone = false;
function introCamera() {   // pertama kali dibuka: kamera meluncur masuk ke ruangan
  if (introDone) return resetCamera(true);
  introDone = true;
  camera.position.copy(HOME.pos).add(new THREE.Vector3(1.4, 1.3, 2.4)); controls.target.copy(HOME.target).add(new THREE.Vector3(0, 0.3, 0));
  flyTo(HOME.pos.clone(), HOME.target.clone(), 1800);
}
// fokus ke perangkat (klik dua kali)
function focusDevice(dev) {
  if (!camBack) setBack({ pos: camera.position.clone(), target: controls.target.clone() });
  setFocusDev(dev);
  const p = dev.group.getWorldPosition(new THREE.Vector3());
  if (dev.laptop) flyTo(p.clone().add(new THREE.Vector3(0.05, 0.42, 0.62)), p.clone().add(new THREE.Vector3(0, 0.1, -0.05)));
  else flyTo(p.clone().add(new THREE.Vector3(0.12, 0.1, 0.75)), p.clone().add(new THREE.Vector3(0.05, 0, 0)));
}
resetCamera();

const hemi = new THREE.HemisphereLight(0xffffff, 0x8a929c, 1.0); scene.add(hemi);
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(1.5, 3, 2.5); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -3.5, right: 5, top: 3, bottom: -2, near: 0.5, far: 10 });
key.position.set(2.2, 3.4, 2.8);
scene.add(key);
const fill = new THREE.PointLight(0xe8f1ff, 1.2, 8); fill.position.set(-1.5, 1.2, 1.5); scene.add(fill);

// lantai raised-floor
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#b4bcc5'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#9aa3ad'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 252);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(16, 16); tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  floor.visible = !ISO; floor.name = 'roomFloor';
}

// ------------------------------------------------------------------ material & helper
const M = {
  rack: new THREE.MeshStandardMaterial({ color: 0x3a414a, roughness: 0.5, metalness: 0.6 }),
  rackSide: new THREE.MeshStandardMaterial({ color: 0x4a525c, roughness: 0.6, metalness: 0.4 }),
  router: new THREE.MeshStandardMaterial({ color: 0x4d6680, roughness: 0.4, metalness: 0.6 }),
  routerFace: new THREE.MeshStandardMaterial({ color: 0x35506b, roughness: 0.45, metalness: 0.3 }),
  server: new THREE.MeshStandardMaterial({ color: 0xc3cad2, roughness: 0.3, metalness: 0.8 }),
  serverFace: new THREE.MeshStandardMaterial({ color: 0x3b424b, roughness: 0.5, metalness: 0.3 }),
  patch: new THREE.MeshStandardMaterial({ color: 0x3a414a, roughness: 0.5, metalness: 0.5 }),
  ear: new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.4, metalness: 0.85 }),
  socket: new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.9 }),
  socketRim: new THREE.MeshStandardMaterial({ color: 0xa9b1b9, roughness: 0.3, metalness: 0.9 }),
  con: new THREE.MeshStandardMaterial({ color: 0x2f6fd6, roughness: 0.5, emissive: 0x0a1f40 }),
  ledOff: new THREE.MeshStandardMaterial({ color: 0x1d2a20, roughness: 0.4 }),
  ledOn: new THREE.MeshStandardMaterial({ color: 0x3fff6a, emissive: 0x2bff55, emissiveIntensity: 2.2 }),
  ledAmber: new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff9a1f, emissiveIntensity: 1.8 }),
  ledRed: new THREE.MeshStandardMaterial({ color: 0xff4d4d, emissive: 0xff2020, emissiveIntensity: 2 }),
  btn: new THREE.MeshStandardMaterial({ color: 0x0f1216, roughness: 0.4, metalness: 0.6 }),
  proBody: new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.45, metalness: 0.7 }),
  proPost: new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.5, metalness: 0.6 }),
  ledBlink: new THREE.MeshStandardMaterial({ color: 0x1d5a2c, emissive: 0x0b3316, emissiveIntensity: 0.6 }),
  proBlank: new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.75, metalness: 0.3 }),
  proGlass: new THREE.MeshStandardMaterial({ color: 0x9cc8e6, transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
};
const box = (w, h, d, m) => { const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); x.castShadow = x.receiveShadow = true; return x; };

function labelMesh(text, w, h, { color = '#dfe7ef', bg = null, font = 'bold', align = 'left' } = {}) {
  const S = 512, c = document.createElement('canvas');
  c.width = S; c.height = Math.round(S * h / w);
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = align;
  let fs = c.height * 0.62; g.font = `${font} ${fs}px Segoe UI, system-ui, sans-serif`;
  while (g.measureText(text).width > c.width * 0.96 && fs > 8) { fs -= 2; g.font = `${font} ${fs}px Segoe UI, system-ui, sans-serif`; }
  g.fillText(text, align === 'left' ? c.width * 0.02 : c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

const NET_COLORS = [0x2f80ed, 0xf2994a, 0xf2c94c, 0x27ae60, 0xbb6bd9, 0xeb5757, 0x56ccf2, 0x9b51e0, 0x6fcf97, 0xe0e0e0];
function netColor(name = '') {
  if (/^CORE/i.test(name)) return 0x2f80ed;
  if (/^BORDER/i.test(name)) return 0xf2994a;
  if (/^USER/i.test(name)) return 0xf2c94c;
  if (/^IOT/i.test(name)) return 0x27ae60;
  if (/ADMIN|SERVER/i.test(name)) return 0xbb6bd9;
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return NET_COLORS[h % NET_COLORS.length];
}

// ------------------------------------------------------------------ rak
function buildRack(title) {
  const g = new THREE.Group();
  const post = 0.04, x = RACK_W / 2 - post / 2, z = RACK_D / 2 - post / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = box(post, RACK_H, post, PRO ? M.proPost : M.rack); p.position.set(sx * x, RACK_H / 2, sz * z); g.add(p); }
  for (const y of [0.03, RACK_H - 0.03]) { const t = box(RACK_W, 0.06, RACK_D, PRO ? M.proPost : M.rack); t.position.y = y; g.add(t); }
  for (const sx of [-1, 1]) {
    const s = box(0.008, RACK_H - 0.12, RACK_D - 0.08, PRO ? M.proGlass : M.rackSide); if (PRO) s.castShadow = false; s.position.set(sx * (RACK_W / 2 - 0.004), RACK_H / 2, 0); g.add(s);
    // rel depan dengan lubang
    const c = document.createElement('canvas'); c.width = 32; c.height = 64;
    const cg = c.getContext('2d'); cg.fillStyle = '#9aa2aa'; cg.fillRect(0, 0, 32, 64); cg.fillStyle = '#111';
    for (const yy of [8, 30, 52]) cg.fillRect(11, yy - 4, 10, 8);
    const tex = new THREE.CanvasTexture(c); tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, RACK_U); tex.colorSpace = THREE.SRGBColorSpace;
    const rail = new THREE.Mesh(new THREE.PlaneGeometry(0.018, RACK_U * U), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.8, roughness: 0.4 }));
    rail.position.set(sx * (EAR_W / 2 - 0.009), 0.06 + RACK_U * U / 2, FRONT_Z - 0.002); g.add(rail);
  }
  const lbl = labelMesh(title, 0.4, 0.045, { align: 'center', color: '#cfe3ff' });
  lbl.position.set(0, RACK_H - 0.03, RACK_D / 2 + 0.001); g.add(lbl);
  g.userData.title = lbl;
  return g;
}
const uY = u => 0.06 + (u + 0.5) * U;          // u = 0 paling bawah

// ------------------------------------------------------------------ perangkat
const pickables = [];
const portIndex = new Map();      // `${nodeId}:${ifId}` -> port object
const deviceIndex = new Map();    // nodeId -> device object

function addPick(mesh, data) { mesh.userData = data; pickables.push(mesh); return mesh; }

// cahaya pendar LED (sprite additive) — terasa di ruang gelap gaya realistis
const HALO_MAT = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return new THREE.SpriteMaterial({ map: t, color: 0x3fff6a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 });
})();
const HALO_RED = (() => { const m = HALO_MAT.clone(); m.color.setHex(0xff3030); return m; })();
function buildPort(parent, x, y, data, color = null) {
  const g = new THREE.Group(); g.position.set(x, y, 0);
  const rim = box(0.0145, 0.0125, 0.004, M.socketRim); rim.position.z = 0.002; g.add(rim);
  const hole = new THREE.Mesh(new THREE.BoxGeometry(0.0118, 0.0098, 0.003), M.socket); hole.position.z = 0.0035; g.add(hole);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0016, 0.001), M.ledOff); led.position.set(-0.004, 0.0078, 0.0042); g.add(led);
  // area klik sedikit lebih besar dari soket
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.016, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.z = 0.004; g.add(hit);
  parent.add(g);
  let halo = null;
  if (PRO) { halo = new THREE.Sprite(HALO_MAT); halo.scale.setScalar(0.011); halo.position.set(-0.004, 0.0078, 0.0055); halo.visible = false; g.add(halo); }
  const port = { ...data, group: g, led, rim, hit, plug: null, color, halo, blinkAt: 0, blinkOn: true, up: false };
  addPick(hit, { kind: 'port', port });
  return port;
}

// --- gaya realistis: muka switch 1U seperti aslinya (port RJ45 berpasangan atas/bawah, grup 6, SFP di kanan)
// Port yang dipetakan ke interface PNETLab = port 3D yang bisa diklik; sisanya hanya gambar (port kosong).
function proLayout(n) {
  const cols = Math.max(12, Math.ceil(Math.ceil(n / 2) / 6) * 6), groups = cols / 6;
  const span = 0.163, gap = 0.005;
  const pitch = Math.min(0.0142, (span - (groups - 1) * gap) / (cols - 1));
  const x0 = -0.012;
  const pos = i => { const c = Math.floor(i / 2), r = i % 2; return [x0 + c * pitch + Math.floor(c / 6) * gap, r === 0 ? 0.0078 : -0.0078]; };
  return { cols, slots: cols * 2, pitch, pos, end: pos(cols * 2 - 1)[0] };
}
const proTexCache = new Map();
function proRouterLayout(n) {
  const rows = n > 6 ? 2 : 1, cols = Math.ceil(n / rows), pitch = Math.min(0.021, 0.15 / Math.max(1, cols - 1));
  const x0 = -0.008;
  const pos = i => rows === 1 ? [x0 + i * pitch, 0] : [x0 + Math.floor(i / 2) * pitch, i % 2 === 0 ? 0.0078 : -0.0078];
  return { pitch, pos, end: x0 + (cols - 1) * pitch, slots: n };
}
function proFaceMaterial(node, h) {
  if (isFirewall(node)) return proFirewallFace(node, h);
  if (isRouter(node)) return proRouterFace(node, h);
  const ifs = node.interfaces.length, key = `sw:${ifs}:${node.interfaces.map(i => i.name).join(',')}`;
  if (proTexCache.has(key)) return proTexCache.get(key);
  const PX = 5000, W = Math.round(BODY_W * PX), H = Math.round(h * PX);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = x => (x + BODY_W / 2) * PX, Y = y => (h / 2 - y) * PX;
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#2a2f36'); grd.addColorStop(0.5, '#1f2329'); grd.addColorStop(1, '#181b20');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`; g.fillRect(Math.random() * W, Math.random() * H, 30 + Math.random() * 80, 1); }
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, W, 2); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, H - 3, W, 3);
  const L = proLayout(ifs), sw = 0.0122 * PX * (L.pitch / 0.0142), sh = 0.0104 * PX;
  // panel port sedikit lebih gelap
  g.fillStyle = '#121519'; g.fillRect(X(-0.012) - sw * 0.75, 6, X(L.end) - X(-0.012) + sw * 1.5, H - 12);
  g.font = `${Math.round(0.0034 * PX)}px Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const names = [...node.interfaces].map(i => i.name).sort((a, b) => { const k = s => { const m = /(\d+)\/(\d+)$/.exec(s); return m ? +m[1] * 1000 + +m[2] : 0; }; return k(a) - k(b); });
  for (let i = 0; i < L.slots; i++) {
    const [x, y] = L.pos(i), cx = X(x), cy = Y(y);
    if (i >= ifs) {   // port kosong: bingkai logam + lubang + pin
      g.fillStyle = '#7d858d'; g.fillRect(cx - sw / 2, cy - sh / 2, sw, sh);
      g.fillStyle = '#050607'; g.fillRect(cx - sw / 2 + 4, cy - sh / 2 + 4, sw - 8, sh - 8);
      g.fillStyle = '#9a7f2c'; for (let k = 0; k < 8; k++) g.fillRect(cx - sw * 0.32 + k * sw * 0.09, cy - sh / 2 + 6, 2, sh * 0.22);
      g.fillStyle = '#050607'; g.fillRect(cx - sw * 0.18, cy + sh / 2 - 6, sw * 0.36, 8);
    }
    g.fillStyle = i < ifs ? '#b9c6d2' : '#5d6670';
    g.fillText(i < ifs ? names[i] : String(i + 1), cx, i % 2 === 0 ? cy - sh / 2 - 0.0026 * PX : cy + sh / 2 + 0.0026 * PX);
  }
  // 4 slot SFP
  for (let k = 0; k < 4; k++) {
    const x = L.end + 0.0105 + Math.floor(k / 2) * 0.0158, y = k % 2 === 0 ? 0.0078 : -0.0078, cx = X(x), cy = Y(y);
    g.fillStyle = '#a3abb3'; g.fillRect(cx - 0.0068 * PX, cy - 0.0045 * PX, 0.0136 * PX, 0.009 * PX);
    g.fillStyle = '#0a0c0e'; g.fillRect(cx - 0.0058 * PX, cy - 0.0028 * PX, 0.0116 * PX, 0.0056 * PX);
    g.fillStyle = '#5d6670'; g.fillText(`SFP${k + 1}`, cx, k % 2 === 0 ? cy - 0.0068 * PX : cy + 0.0068 * PX);
  }
  // garis pemisah area kiri + ventilasi kecil
  g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(X(-0.046), 10, 2, H - 20);
  for (let i = 0; i < 10; i++) { g.fillStyle = '#0d0f12'; g.fillRect(X(-0.185) + i * 16, Y(-0.014), 8, 0.003 * PX); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.35 });
  proTexCache.set(key, m); return m;
}
const sortIf = names => names.sort((a, b) => { const k = s => { const m = /(\d+)\/(\d+)$/.exec(s); return m ? +m[1] * 1000 + +m[2] : 0; }; return k(a) - k(b); });
function proRouterFace(node, h) {
  const ifs = node.interfaces.length, key = `rt:${ifs}:${node.interfaces.map(i => i.name).join(',')}`;
  if (proTexCache.has(key)) return proTexCache.get(key);
  const PX = 5000, W = Math.round(BODY_W * PX), H = Math.round(h * PX);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = x => (x + BODY_W / 2) * PX, Y = y => (h / 2 - y) * PX;
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#3a4048'); grd.addColorStop(0.5, '#2c3138'); grd.addColorStop(1, '#22262c');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(0, 0, W, 2); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, H - 3, W, 3);
  // kisi kipas kiri (lubang heksagonal kecil)
  g.fillStyle = '#121418';
  for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(X(-0.212) + k * 15 + (r % 2) * 7, Y(0.016) + r * 30, 4.5, 0, 7); g.fill(); }
  const L = proRouterLayout(ifs), sw = 0.0135 * PX, sh = 0.0112 * PX;
  g.fillStyle = '#16191d'; g.fillRect(X(-0.008) - sw * 0.8, 8, X(L.end) - X(-0.008) + sw * 1.6, H - 16);
  g.font = `${Math.round(0.0034 * PX)}px Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c6d0da';
  const names = sortIf(node.interfaces.map(i => i.name));
  for (let i = 0; i < ifs; i++) { const [x, y] = L.pos(i), cy = Y(y); g.fillText(names[i], X(x), (ifs > 6 ? (i % 2 === 0 ? cy - sh / 2 - 0.0026 * PX : cy + sh / 2 + 0.0026 * PX) : cy + sh / 2 + 0.0034 * PX)); }
  // slot modul (NIM) kosong + USB
  let nx = Math.max(L.end + 0.026, 0.11);
  for (let k = 0; k < 2 && nx + 0.042 < 0.212; k++, nx += 0.048) {
    g.fillStyle = '#4b525b'; g.fillRect(X(nx), Y(0.016), 0.042 * PX, 0.032 * PX);
    g.fillStyle = '#2a2f35'; g.fillRect(X(nx) + 6, Y(0.016) + 6, 0.042 * PX - 12, 0.032 * PX - 12);
    g.fillStyle = '#8a929b'; for (const sx of [0.004, 0.038]) { g.beginPath(); g.arc(X(nx + sx), Y(0), 7, 0, 7); g.fill(); }
    g.fillStyle = '#7d8790'; g.fillText(`NIM ${k}`, X(nx + 0.021), Y(-0.011));
  }
  g.fillStyle = '#0b0d10'; g.fillRect(X(-0.05), Y(-0.009), 0.007 * PX, 0.003 * PX);
  g.fillStyle = '#7d8790'; g.fillText('USB', X(-0.0465), Y(-0.0135));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.4 });
  proTexCache.set(key, m); return m;
}
// --- firewall 1U: aksen merah, LED status, port berderet seperti router
function proFirewallFace(node, h) {
  const ifs = node.interfaces.length, key = `fw:${ifs}:${node.interfaces.map(i => i.name).join(',')}`;
  if (proTexCache.has(key)) return proTexCache.get(key);
  const PX = 5000, W = Math.round(BODY_W * PX), H = Math.round(h * PX);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = x => (x + BODY_W / 2) * PX, Y = y => (h / 2 - y) * PX;
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#2b2f35'); grd.addColorStop(0.5, '#202328'); grd.addColorStop(1, '#191b1f');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.fillStyle = '#b3261e'; g.fillRect(0, 0, W, 0.0028 * PX);                       // strip merah di atas
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, H - 3, W, 3);
  g.fillStyle = '#c9372c'; g.font = `bold ${Math.round(0.0062 * PX)}px Segoe UI, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('FIREWALL', X(-0.212), Y(-0.0125));
  g.font = `${Math.round(0.0032 * PX)}px Consolas, monospace`; g.fillStyle = '#8a939c';
  [['PWR', '#3fb950'], ['HA', '#3fb950'], ['ALM', '#4a2020']].forEach(([l, col], k) => {
    const cx = X(-0.06 + k * 0.009), cy = Y(0.009);
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy, 0.0013 * PX, 0, 7); g.fill();
    g.fillStyle = '#8a939c'; g.textAlign = 'center'; g.fillText(l, cx, cy + 0.0042 * PX);
  });
  const L = proRouterLayout(ifs), sw = 0.0135 * PX, sh = 0.0112 * PX;
  g.fillStyle = '#121418'; g.fillRect(X(-0.008) - sw * 0.8, 8, X(L.end) - X(-0.008) + sw * 1.6, H - 16);
  g.font = `${Math.round(0.0034 * PX)}px Consolas, monospace`; g.textAlign = 'center'; g.fillStyle = '#c6d0da';
  const names = sortIf(node.interfaces.map(i => i.name));
  for (let i = 0; i < ifs; i++) { const [x, y] = L.pos(i), cy = Y(y); g.fillText(names[i], X(x), (ifs > 6 ? (i % 2 === 0 ? cy - sh / 2 - 0.0026 * PX : cy + sh / 2 + 0.0026 * PX) : cy + sh / 2 + 0.0034 * PX)); }
  // port MGMT + HA (gambar saja)
  const mx = Math.max(L.end + 0.03, 0.15);
  for (const [k, l] of [[0, 'MGMT'], [1, 'HA']]) {
    const cx = X(mx + k * 0.022), cy = Y(0.001);
    if (cx + sw > W - 30) break;
    g.fillStyle = '#7d858d'; g.fillRect(cx - sw / 2, cy - sh / 2, sw, sh);
    g.fillStyle = '#050607'; g.fillRect(cx - sw / 2 + 4, cy - sh / 2 + 4, sw - 8, sh - 8);
    g.fillStyle = '#8a939c'; g.fillText(l, cx, cy + sh / 2 + 0.0034 * PX);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.4 });
  proTexCache.set(key, m); return m;
}
// --- server 1U: deretan drive bay 2.5" dengan LED, area port di kanan
function proServerFace(node, h, portX0) {
  const win = /win/i.test(node.template || node.image || ''), key = `sv:${win}:${portX0.toFixed(3)}`;
  if (proTexCache.has(key)) return proTexCache.get(key);
  const PX = 5000, W = Math.round(BODY_W * PX), H = Math.round(h * PX);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = x => (x + BODY_W / 2) * PX, Y = y => (h / 2 - y) * PX;
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#d5dbe1'); grd.addColorStop(0.5, '#c3cad1'); grd.addColorStop(1, '#aab2ba');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, H - 3, W, 3);
  // kisi ventilasi di kiri
  g.fillStyle = '#5f676f';
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(X(-0.212) + k * 14 + (r % 2) * 7, Y(0.0145) + r * 26, 4, 0, 7); g.fill(); }
  // drive bay
  const x0 = -0.022, x1 = portX0 - 0.016, bw = 0.0158, n = Math.max(2, Math.floor((x1 - x0) / bw));
  for (let i = 0; i < n; i++) {
    const bx = X(x0 + i * bw), by = Y(0.0165), w = bw * PX - 6, hh = 0.033 * PX;
    g.fillStyle = '#2b3036'; g.fillRect(bx, by, w, hh);
    g.fillStyle = '#3a4047'; for (let k = 0; k < 7; k++) g.fillRect(bx + 8, by + 18 + k * 18, w - 16, 7);
    g.fillStyle = i % 3 === 2 ? '#2f80ed' : '#3fb950'; g.fillRect(bx + w - 22, by + 8, 12, 6);
    g.fillStyle = '#b9c0c7'; g.fillRect(bx + 4, by + hh - 14, w - 8, 8);
  }
  g.fillStyle = '#4a525a'; g.font = `bold ${Math.round(0.0034 * PX)}px Segoe UI, sans-serif`; g.textAlign = 'right'; g.textBaseline = 'middle';
  g.fillText(win ? 'WINDOWS SERVER' : 'LINUX SERVER', X(portX0 - 0.018), Y(-0.0175));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.5 });
  proTexCache.set(key, m); return m;
}
function proPorts(g, node, dev, ifs) {
  if (isRouter(node) || isFirewall(node)) {
    const L = proRouterLayout(ifs.length);
    ifs.forEach((itf, i) => { const [x, y] = L.pos(i);
      const p = buildPort(g, x, y, { kind: 'dev', nodeId: node.id, ifId: itf.id, ifName: itf.name, networkId: itf.network_id, dev });
      p.group.scale.set(0.95, 0.95, 1); dev.ports.push(p); portIndex.set(`${node.id}:${itf.id}`, p); });
    return;
  }
  const L = proLayout(ifs.length), sc = 0.86 * L.pitch / 0.0142;
  ifs.forEach((itf, i) => {
    const [x, y] = L.pos(i);
    const p = buildPort(g, x, y, { kind: 'dev', nodeId: node.id, ifId: itf.id, ifName: itf.name, networkId: itf.network_id, dev });
    p.group.scale.set(sc, sc, 1);
    dev.ports.push(p); portIndex.set(`${node.id}:${itf.id}`, p);
  });
}

function buildDevice(node, rackGroup, u, role) {
  const g = new THREE.Group();
  g.position.set(0, uY(u), FRONT_Z);
  rackGroup.add(g);
  const isNet = role === 'net';
  const h = U - 0.002;
  const pro = PRO && isNet;
  const body = box(BODY_W, h, DEV_D, pro ? M.proBody : isNet ? M.router : M.server); body.position.z = -DEV_D / 2; g.add(body);
  const face = box(BODY_W, h, 0.004, pro ? proFaceMaterial(node, h) : isNet ? M.routerFace : M.serverFace); face.position.z = 0.002; g.add(face);
  for (const sx of [-1, 1]) { const e = box((EAR_W - BODY_W) / 2, h, 0.003, M.ear); e.position.set(sx * (BODY_W / 2 + (EAR_W - BODY_W) / 4), 0, 0.0015); g.add(e); }
  if (!isNet && PRO) {   // server: drive bay di muka (posisi port dihitung sama seperti di bawah)
    const n = node.interfaces.length, rows = n > 4 ? 2 : 1, perRow = Math.ceil(n / rows);
    const pitch = Math.min(0.0185, 0.225 / Math.max(1, perRow - 1));
    face.material = proServerFace(node, h, 0.205 - (perRow - 1) * pitch);
  } else if (!isNet) { // server: grill ventilasi
    for (let i = 0; i < 14; i++) { const v = box(0.0025, h * 0.6, 0.001, M.btn); v.position.set(-0.03 + i * 0.006, 0, 0.0045); g.add(v); }
  }

  const lightFace = !isNet && PRO;   // muka server perak -> tulisan gelap
  const lbl = labelMesh(node.name, 0.13, 0.016, lightFace ? { color: '#1f2933' } : {}); lbl.position.set(-0.112, 0.008, 0.0042); g.add(lbl);
  const sub = labelMesh(`${node.type.toUpperCase()} · id ${node.id} · :${node.port}`, 0.13, 0.011, { color: lightFace ? '#4a5560' : '#8fa3b8', font: '' });
  sub.position.set(-0.112, -0.008, 0.0042); g.add(sub);

  // tombol power + LED
  const pbtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 24), M.btn);
  pbtn.rotation.x = Math.PI / 2; pbtn.position.set(-0.198, 0, 0.005); g.add(pbtn);
  const pring = new THREE.Mesh(new THREE.TorusGeometry(0.0068, 0.0011, 8, 24), M.ledOff);
  pring.position.set(-0.198, 0, 0.0076); g.add(pring);
  const phit = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.012), new THREE.MeshBasicMaterial({ visible: false }));
  phit.position.set(-0.198, 0, 0.006); g.add(phit);

  // port console
  const con = box(0.0145, 0.0125, 0.005, M.con); con.position.set(-0.035, 0, 0.0035); g.add(con);
  const conL = labelMesh('CON', 0.016, 0.006, { align: 'center', color: '#9cc3ff' }); conL.position.set(-0.035, -0.0105, 0.0042); g.add(conL);
  const chit = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.01), new THREE.MeshBasicMaterial({ visible: false }));
  chit.position.set(-0.035, 0, 0.004); g.add(chit);

  const dev = { node, group: g, pring, pbtn, ports: [], rack: 0, u: 0 };
  addPick(phit, { kind: 'power', dev });
  addPick(chit, { kind: 'console', dev });
  addPick(face, { kind: 'device', dev });   // pegangan untuk geser di mode edit

  // port data
  // urutkan e0/0, e0/1 … e1/0 (id IOL = port*16 + grup, jadi urut id akan mencampur grup)
  const ifKey = i => { const m = /(\d+)\/(\d+)$/.exec(i.name || ''); return m ? +m[1] * 1000 + +m[2] : i.id; };
  const ifs = [...node.interfaces].sort((a, b) => ifKey(a) - ifKey(b));
  if (pro) { proPorts(g, node, dev, ifs); deviceIndex.set(node.id, dev); return dev; }
  const rows = ifs.length > 4 ? 2 : 1, perRow = Math.ceil(ifs.length / rows);
  const pitch = Math.min(0.0185, 0.225 / Math.max(1, perRow - 1)), x0 = 0.205 - (perRow - 1) * pitch;
  const pScale = pitch / 0.0185;
  ifs.forEach((itf, i) => {
    const r = Math.floor(i / perRow), c = i % perRow;
    const y = rows === 1 ? 0 : (r === 0 ? 0.0085 : -0.0085);
    const p = buildPort(g, x0 + c * pitch, y, { kind: 'dev', nodeId: node.id, ifId: itf.id, ifName: itf.name, networkId: itf.network_id, dev });
    if (pScale < 1) p.group.scale.set(pScale, pScale, 1);
    dev.ports.push(p); portIndex.set(`${node.id}:${itf.id}`, p);
    const pl = labelMesh(itf.name, 0.016 * pScale, 0.005 * pScale, { align: 'center', color: '#7f93a6', font: '' });
    pl.position.set(x0 + c * pitch, y + (rows === 1 ? -0.0105 : (r === 0 ? 0.0095 : -0.0095)), 0.0042);
    if (rows === 1 || r === 1) g.add(pl); else { pl.position.y = y + 0.0098; g.add(pl); }
  });

  deviceIndex.set(node.id, dev);
  return dev;
}

function buildPatchPanel(rackGroup, u, nets) {
  const g = new THREE.Group(); g.position.set(0, uY(u), FRONT_Z); rackGroup.add(g);
  const h = U - 0.002;
  const face = box(EAR_W, h, 0.006, M.patch); face.position.z = 0.003; g.add(face);
  const lbl = labelMesh('PATCH / SWITCH BRIDGE', 0.11, 0.012, { color: '#9fb0c0' }); lbl.position.set(-0.17, 0, 0.0062); g.add(lbl);
  const out = new Map();
  nets.forEach((net, i) => {
    const x = -0.09 + i * 0.022;
    const p = buildPort(g, x, 0, { kind: 'patch', networkId: net.id, ifName: net.name, net });
    p.group.position.z = 0.004;
    out.set(net.id, p);
  });
  return out;
}

// ------------------------------------------------------------------ kabel
const cableGroup = new THREE.Group(); scene.add(cableGroup);
const tmpV = new THREE.Vector3();

function portDir(port) {
  port.group.updateWorldMatrix(true, false);
  return new THREE.Vector3(0, 0, 1).applyQuaternion(port.group.getWorldQuaternion(new THREE.Quaternion()));
}
function portWorld(port) {
  return port.group.getWorldPosition(new THREE.Vector3()).add(portDir(port).multiplyScalar(0.006));
}
function cableCurve(a, b, da = new THREE.Vector3(0, 0, 1), db = new THREE.Vector3(0, 0, 1)) {
  const out = 0.05;
  const d = a.distanceTo(b);
  const sag = 0.04 + d * 0.22;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = Math.max(0.03, mid.y - sag); mid.z += out + d * 0.12;
  const off = (p, dir, k, dy = 0) => p.clone().add(dir.clone().multiplyScalar(k)).add(new THREE.Vector3(0, dy, 0));
  return new THREE.CatmullRomCurve3([
    a, off(a, da, 0.02), off(a, da, out, -0.005),
    mid,
    off(b, db, out, -0.005), off(b, db, 0.02), b,
  ], false, 'centripetal');
}
const M_PLUG_HEAD = new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.55 });
function makePlug(port, color) {
  if (PRO) {   // RJ45: kepala bening + boot berwarna mengikuti kabel
    const grp = new THREE.Group();
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.0112, 0.0088, 0.012), M_PLUG_HEAD); head.position.z = 0.004;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0056, 0.016, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    boot.rotation.x = Math.PI / 2; boot.position.z = 0.017;
    grp.add(head, boot); grp.position.z = 0.002; grp.traverse(o => { o.castShadow = true; });
    port.group.add(grp); port.plug = grp; return;
  }
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, transparent: true, opacity: 0.92 });
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.0115, 0.0092, 0.022), m);
  p.position.z = 0.012; p.castShadow = true;
  port.group.add(p); port.plug = p;
}
// --- label kabel otomatis: tag seperti label patch-cord asli
// mode 'ends' = tag di tiap ujung berisi tujuan kabel; 'mid' = nama network di tengah kabel; 'off'
const labelGroup = new THREE.Group(); scene.add(labelGroup);
let labelMode = localStorage.getItem('pnet3d.labelMode') || 'ends';
const tagCache = new Map();
function tagTexture(line1, line2, color) {
  const key = `${line1}|${line2}|${color}`;
  if (tagCache.has(key)) return tagCache.get(key);
  const W = 320, H = 80, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f7f2'; g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 10); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillRect(2, 2, 16, H - 4);  // strip warna kabel
  g.fillStyle = '#111'; g.textBaseline = 'middle';
  const fit = (t, size, weight, y) => {
    let fs = size; g.font = `${weight} ${fs}px Consolas, ui-monospace, monospace`;
    while (g.measureText(t).width > W - 36 && fs > 10) { fs--; g.font = `${weight} ${fs}px Consolas, ui-monospace, monospace`; }
    g.fillText(t, 26, y);
  };
  if (line2) { fit(line1, 30, 'bold', 28); g.fillStyle = '#555'; fit(line2, 22, '', 58); }
  else fit(line1, 30, 'bold', H / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  tagCache.set(key, t);
  return t;
}
function addTag(pos, line1, line2, color, scale = 1, nodes = []) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(line1, line2, color), depthWrite: false, transparent: true }));
  s.scale.set(0.072 * scale, 0.018 * scale, 1);
  s.userData = { nodes, base: s.scale.clone(), pos: pos.clone() };
  styleTag(s, (hoverDev ?? focusDev)?.node.id ?? null);
  s.center.set(-0.04, 0.5);            // menggantung di samping kabel seperti bendera, tidak tertutup kabel
  s.position.copy(pos);
  labelGroup.add(s);
}
const endName = p => p.kind === 'patch' ? `PATCH ${p.net.name}` : `${p.dev.node.name} ${p.ifName}`;
const endNode = p => p.kind === 'dev' ? p.dev.node.id : null;
// sorot label kabel milik satu perangkat (di-hover atau difokus); label lain diredupkan & tidak menutupi
let focusDev = null, hoverDev = null, labelFocusId = undefined;
function setFocusDev(d) { focusDev = d; applyLabelFocus(); }
function setHoverDev(d) { if (hoverDev === d) return; hoverDev = d; applyLabelFocus(); }
function applyLabelFocus(force = false) {
  const id = (hoverDev ?? focusDev)?.node.id ?? null;
  if (id === labelFocusId && !force) return;
  labelFocusId = id;
  for (const t of labelGroup.children) styleTag(t, id);
  // label perangkat yang disorot disusun bertingkat supaya tidak saling tumpuk
  const mine = labelGroup.children.filter(t => id !== null && t.userData.nodes?.includes(id)).sort((a, b) => a.userData.pos.x - b.userData.pos.x);
  mine.forEach((t, i) => t.position.copy(t.userData.pos).add(new THREE.Vector3(0, i * 0.03, 0.03)));
}
function styleTag(t, id) {
  const mine = id !== null && t.userData.nodes?.includes(id);
  t.material.opacity = id === null || mine ? 1 : 0.12;
  t.renderOrder = mine ? 10 : 0;
  t.material.depthTest = !mine;            // label yang disorot selalu tampil di depan
  t.scale.copy(t.userData.base).multiplyScalar(mine ? 1.45 : 1);
  if (!mine && t.userData.pos) t.position.copy(t.userData.pos);
}
function addCableLabels(curve, pa, pb, net, color) {
  if (labelMode === 'off') return;
  if (labelMode === 'mid') {
    addTag(curve.getPointAt(0.5).add(new THREE.Vector3(0.004, 0, 0.01)), net?.name ?? 'kabel', `${endName(pa)} ⇄ ${endName(pb)}`, color, 1.25, [endNode(pa), endNode(pb)]);
    return;
  }
  // tag 6 / 11 cm dari konektor (selang-seling per port agar tidak menumpuk), berisi tujuan ujung lainnya
  const len = curve.getLength();
  const dist = p => (p.kind === 'dev' && p.dev.ports.indexOf(p) % 2 === 1) ? 0.11 : 0.06;
  const ta = Math.min(0.3, dist(pa) / len), tb = Math.min(0.3, dist(pb) / len);
  addTag(curve.getPointAt(ta).add(new THREE.Vector3(0.004, 0, 0.006)), `→ ${endName(pb)}`, net?.name ?? '', color, 1, [endNode(pa)]);
  addTag(curve.getPointAt(1 - tb).add(new THREE.Vector3(0.004, 0, 0.006)), `→ ${endName(pa)}`, net?.name ?? '', color, 1, [endNode(pb)]);
}
function setLabelMode(m) {
  labelMode = m; localStorage.setItem('pnet3d.labelMode', m);
  $('#btnLabels').textContent = t('Label: {m}', { m: t(({ ends: 'ujung', mid: 'tengah', off: 'mati' })[m]) });
  if (LAB) drawCables();
}

function clearCables() {
  for (const s of [...labelGroup.children]) { s.material.dispose(); labelGroup.remove(s); }
  for (const c of [...cableGroup.children]) { c.geometry.dispose(); c.material.dispose(); cableGroup.remove(c); }
  for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.kind === 'cable') pickables.splice(i, 1);
  for (const p of portIndex.values()) if (p.plug) { p.group.remove(p.plug); p.plug.traverse(o => o.geometry?.dispose()); p.plug = null; }
  for (const p of patchIndex.values()) if (p.plug) { p.group.remove(p.plug); p.plug = null; }
}
// --- mode kabel rapi: port -> maju sedikit -> horizontal ke cable manager vertikal (kanan rak)
//     -> naik/turun di manager -> (beda rak) lewat ladder tray di atas rak -> turun di rak tujuan -> ke port.
//     Tiap kabel dapat "lajur" sendiri supaya tidak saling menembus.
let cableMode = localStorage.getItem('pnet3d.cableMode') || 'tidy';
let laneCounter = 0, patchRackIdx = 1;
const CH_X = 0.268;                      // posisi manager vertikal relatif tengah rak
const CH_Z = FRONT_Z + 0.05;             // bidang depan tempat kabel lewat
const TRAY_Y = RACK_H + 0.07;            // tinggi ladder tray
function rackOfPort(p) { return p.kind === 'patch' ? patchRackIdx : (p.dev.laptop ? null : p.dev.rack); }
function roundedPath(raw, r = 0.014) {
  const pts = raw.filter((p, i) => i === 0 || p.distanceTo(raw[i - 1]) > 1e-5);
  const path = new THREE.CurvePath();
  let prev = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], n = pts[i + 1];
    const d1 = p.clone().sub(prev), d2 = n.clone().sub(p);
    const rr = Math.min(r, d1.length() / 2, d2.length() / 2);
    const a = p.clone().sub(d1.normalize().multiplyScalar(rr));
    const b = p.clone().add(d2.normalize().multiplyScalar(rr));
    if (a.distanceTo(prev) > 1e-5) path.add(new THREE.LineCurve3(prev.clone(), a));
    path.add(new THREE.QuadraticBezierCurve3(a, p.clone(), b));
    prev = b;
  }
  path.add(new THREE.LineCurve3(prev.clone(), pts[pts.length - 1].clone()));
  return path;
}
function tidyRoute(pa, pb, lane) {
  const V = THREE.Vector3;
  const A = portWorld(pa), B = portWorld(pb);
  const ra = rackOfPort(pa), rb = rackOfPort(pb);
  const lx = ((lane % 4) - 1.5) * 0.0062, lz = (Math.floor(lane / 4) % 4) * 0.0062;
  const z = CH_Z + lz;
  const chX = i => racks[i].position.x + CH_X + lx;
  if (ra === null || rb === null) return roundedPath(floorRoute(pa, pb, A, B, ra, rb, lane, z, chX));
  const pts = [A, new V(A.x, A.y, z), new V(chX(ra), A.y, z)];
  if (ra === rb) pts.push(new V(chX(ra), B.y, z));
  else { const y = TRAY_Y + lz; pts.push(new V(chX(ra), y, z), new V(chX(rb), y, z), new V(chX(rb), B.y, z)); }
  pts.push(new V(B.x, B.y, z), B);
  return roundedPath(pts);
}

// kabel laptop: keluar port -> turun lewat belakang meja (tray kabel) -> menyusuri lantai -> naik di cable manager rak
function floorRoute(pa, pb, A, B, ra, rb, lane, z, chX) {
  const V = THREE.Vector3;
  const fy = 0.012 + (lane % 3) * 0.006, fz = z + (lane % 5) * 0.008;
  const laptopLeg = (p, P) => {          // dari port laptop sampai titik lantai di belakang meja
    const o = P.clone().add(portDir(p).multiplyScalar(0.04));
    const gz = deskZ(p.dev.desk) + GROM_Z + ((lane % 3) - 1) * 0.007;     // turun lewat grommet di meja
    const x = deskX(p.dev.desk) + slotX(p.dev.s) + GROM_DX + ((lane % 4) - 1.5) * 0.006;
    return [P, o, new V(o.x, DESK_H + 0.006, o.z), new V(x, DESK_H + 0.006, gz + 0.03), new V(x, DESK_H + 0.004, gz), new V(x, DESK_H - 0.12, gz), new V(x, fy, gz)];
  };
  const toTrunk = (legEnd) => [new V(legEnd.x, fy, fz)];
  let first, last;
  if (ra === null) first = laptopLeg(pa, A); else first = [A, new V(A.x, A.y, z), new V(chX(ra), A.y, z), new V(chX(ra), fy, z)];
  if (rb === null) last = laptopLeg(pb, B).reverse(); else last = [new V(chX(rb), fy, z), new V(chX(rb), B.y, z), new V(B.x, B.y, z), B];
  const mid = [];
  if (ra === null) mid.push(...toTrunk(first.at(-1)));
  if (rb === null) mid.push(new V(last[0].x, fy, fz));
  if (ra !== null && rb === null) mid.unshift(new V(chX(ra), fy, fz));
  if (rb !== null && ra === null) mid.push(new V(chX(rb), fy, fz));
  return [...first, ...mid, ...last];
}

// visual cable manager vertikal (tiap rak) + ladder tray di atas rak
const managerGroup = new THREE.Group(); scene.add(managerGroup);
const M_MGR = new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.6, metalness: 0.4 });
const M_TRAY = new THREE.MeshStandardMaterial({ color: 0x8f98a2, roughness: 0.4, metalness: 0.8 });
function buildManagers() {
  for (const c of [...managerGroup.children]) managerGroup.remove(c);
  racks.forEach(g => {
    const x = g.position.x + CH_X, h = RACK_U * U, y0 = 0.06;
    const back = box(0.034, h, 0.004, M_MGR); back.position.set(x, y0 + h / 2, CH_Z - 0.008); managerGroup.add(back);
    for (const sx of [-1, 1]) { const side = box(0.003, h, 0.04, M_MGR); side.position.set(x + sx * 0.0175, y0 + h / 2, CH_Z + 0.01); managerGroup.add(side); }
    for (let u = 0; u <= RACK_U; u += 2) {   // jari-jari pengarah kabel
      const f = box(0.012, 0.006, 0.004, M_MGR); f.position.set(x - 0.0125, y0 + u * U, CH_Z + 0.03); managerGroup.add(f);
    }
    // naik dari manager ke tray
    const riser = box(0.034, TRAY_Y - (y0 + h) + 0.02, 0.004, M_MGR); riser.position.set(x, (y0 + h + TRAY_Y) / 2, CH_Z - 0.008); managerGroup.add(riser);
  });
  if (racks.length > 1) {
    const x0 = racks[0].position.x + CH_X - 0.03, x1 = racks.at(-1).position.x + CH_X + 0.03, len = x1 - x0, cx = (x0 + x1) / 2;
    const yb = TRAY_Y - 0.008;
    for (const dz of [-0.012, 0.035]) { const rail = box(len, 0.012, 0.003, M_TRAY); rail.position.set(cx, yb + 0.004, CH_Z + dz); managerGroup.add(rail); }
    for (let x = x0; x <= x1 + 1e-6; x += 0.05) { const rung = box(0.006, 0.003, 0.047, M_TRAY); rung.position.set(x, yb - 0.001, CH_Z + 0.0115); managerGroup.add(rung); }
  }
  managerGroup.visible = cableMode === 'tidy';
}
function setCableMode(m) {
  cableMode = m; localStorage.setItem('pnet3d.cableMode', m);
  $('#btnCables').textContent = t('Kabel: {m}', { m: t(m === 'tidy' ? 'rapi' : 'bebas') });
  managerGroup.visible = m === 'tidy';
  if (LAB) drawCables();
}

// --- warna kabel: per network (bawaan) atau per fungsi (trunk / access / routed / WAN)
let colorMode = localStorage.getItem('pnet3d.colorMode') || 'net';
const FUNC = {
  trunk: { c: 0x2f80ed, l: 'trunk (switch ↔ switch)' },
  access: { c: 0xf2c94c, l: 'access (ke PC/server)' },
  routed: { c: 0xf2994a, l: 'routed / uplink router' },
  wan: { c: 0xeb5757, l: 'internet / cloud' },
};
function cableFunc(net) {
  if (!net || !LAB) return 'access';
  if (/pnet|cloud|nat|internet/i.test(net.type || '') || /internet|wan|isp|cloud/i.test(net.name || '')) return 'wan';
  const eps = [];
  for (const n of LAB.nodes) for (const i of n.interfaces) if (i.network_id === net.id) eps.push({ n, info: ifState.get(n.id, i.name) });
  if (eps.some(e => e.info?.mode === 'trunk')) return 'trunk';
  if (eps.some(e => e.info?.mode === 'routed')) return 'routed';
  if (eps.some(e => e.info?.mode === 'access' && e.info.vlan)) return 'access';
  if (eps.some(e => isHost(e.n))) return 'access';
  if (eps.some(e => isRouter(e.n) || isFirewall(e.n))) return 'routed';
  return 'trunk';
}
const cableColor = net => colorMode === 'func' ? FUNC[cableFunc(net)].c : netColor(net?.name);
let funcSig = '';
const funcSignature = () => (LAB?.networks || []).map(n => n.id + cableFunc(n)).join(',');
function recolorIfChanged() { const s = funcSignature(); if (s !== funcSig) { funcSig = s; scheduleCables(); } }
function setColorMode(m) {
  colorMode = m; localStorage.setItem('pnet3d.colorMode', m);
  $('#btnColor').textContent = t('Warna: {m}', { m: t(m === 'func' ? 'fungsi' : 'jaringan') });
  renderCableLegend();
  if (LAB) { funcSig = funcSignature(); drawCables(); }
}
function renderCableLegend() {
  const el = $('#cableLegend');
  el.style.display = colorMode === 'func' ? 'block' : 'none';
  el.innerHTML = `<b>${t('Warna kabel per fungsi')}</b>` + Object.values(FUNC).map(f => `<div><i style="background:#${f.c.toString(16).padStart(6, '0')}"></i>${t(f.l)}</div>`).join('')
    + `<div class="meta">${t('VLAN/trunk dibaca dari console: show interfaces status, show vlan brief.')}</div>`;
}

function addCable(pa, pb, net, endpoints) {
  const color = cableColor(net);
  const tidy = cableMode === 'tidy';
  const curve = tidy ? tidyRoute(pa, pb, laneCounter++) : cableCurve(portWorld(pa), portWorld(pb), portDir(pa), portDir(pb));
  const segs = Math.round(Math.min(220, Math.max(48, curve.getLength() * (tidy ? 90 : 60))));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, PRO ? 0.0036 : 0.0028, PRO ? 10 : 8, false),
    new THREE.MeshStandardMaterial({ color, roughness: PRO ? 0.72 : 0.6, metalness: 0, envMapIntensity: 0.3 }));
  mesh.castShadow = true;
  cableGroup.add(mesh);
  addPick(mesh, { kind: 'cable', net, endpoints, color });
  mesh.userData.pkt = { curve, a: pa.nodeId, b: pb.kind === 'patch' ? null : pb.nodeId, net: net?.id };   // jalur animasi paket ping
  const grow = net && growNets.has(net.id);
  const before = labelGroup.children.length;
  addCableLabels(curve, pa, pb, net, color);
  if (!pa.plug) makePlug(pa, color);
  if (!pb.plug) makePlug(pb, color);
  if (grow) {   // kabel "ditarik" dari port asal ke tujuan, label muncul setelahnya
    const g = mesh.geometry, total = g.index.count, tags = labelGroup.children.slice(before);
    for (const t of tags) t.visible = false;
    g.setDrawRange(0, 0);
    if (pb.plug) pb.plug.visible = false;
    tween(750, e => g.setDrawRange(0, Math.floor(total * e / 6) * 6), { easing: ease.out, done: () => {
      g.setDrawRange(0, Infinity);
      if (pb.plug) { pb.plug.visible = true; const p = pb.plug, z = p.position.z; tween(220, e => { p.position.z = z + 0.012 * (1 - e); }, { easing: ease.outBack }); }
      for (const t of tags) t.visible = true;
    } });
  }
}

// ------------------------------------------------------------------ state lab & layout
let LAB = null, patchIndex = new Map(), racks = [];
// layout: racks = [{title}], devices = { nodeId: {rack, u} }  (u = slot dari bawah, 0..RACK_U-1)
let layout = { racks: null, devices: {} };
const occupancy = new Map();      // `${rack}:${u}` -> nodeId | 'patch'
const RACK_PITCH = 0.68;
const DEFAULT_RACKS = [{ title: 'RACK A · NETWORK' }, { title: 'RACK B · SERVER / ENDPOINT' }];
const rackLetter = i => String.fromCharCode(65 + i);
const slotKey = (r, u) => `${r}:${u}`;
const layoutKey = () => DEMO ? 'demo' : String(LAB?.lab?.id || 'default').replace(/[^A-Za-z0-9_-]/g, '_');
const packets = createPackets({ THREE, scene, camera, cableGroup, getLab: () => LAB, getKey: layoutKey, toast, t });
// status interface (shutdown, up/down, VLAN, IP) dibaca dari output console
const ifState = createIfState({ getKey: layoutKey, onChange: () => { if (!LAB) return; refreshPortLeds(); if (colorMode === 'func') recolorIfChanged(); } });
const ifInfo = p => p?.kind === 'dev' ? ifState.get(p.nodeId, p.ifName) : null;

// perangkat 'host' (server/PC) vs 'net' (router/switch) -> menentukan rak default & tampilan
// router vs switch: image IOL 'L2' = switch, 'L3' = router; tanpa image -> tebak dari nama
const FW_RX = /asa|forti|palo|panos|pfsense|opnsense|checkpoint|sophos|firepower|ftd|srx/i;
const isFirewall = n => FW_RX.test(`${n.template || ''} ${n.image || ''}`) || /(^|[-_ ])(fw|firewall)([-_ ]|\d|$)/i.test(n.name || '');
const isRouter = n => { if (isFirewall(n)) return false; const im = `${n.template || ''} ${n.image || ''}`; if (/l2|viosl2|nxos|veos|cumulus/i.test(im)) return false;
  if (/l3|router|csr|vios|xr|vyos|mikrotik|vmx|junos|c8000|isr/i.test(im)) return true;
  return /(^|[-_ ])(r\d+|rtr|router|isp|edge|wan|gw)([-_ ]|\d|$)/i.test(n.name || ''); };
const isHost = n => n.type === 'vpcs' || /linux|win|server|vpcs|docker|ubuntu|centos/i.test(n.template || '');
function rackX(i, n = racks.length) { return (i - (n - 1) / 2) * RACK_PITCH; }

function placeDevice(dev, rack, u) {
  racks[rack].add(dev.group);
  dev.group.position.set(0, uY(u), FRONT_Z);
  dev.rack = rack; dev.u = u;
}

// urutan slot: dari paling atas ke bawah (U teratas dulu, seperti rak sungguhan)
function slotOrder(step) {
  const out = [];
  for (let u = RACK_U - 1; u >= 0; u -= step) out.push(u);
  return out;
}
function findFreeSlot(prefRack) {
  const order = [prefRack, ...racks.map((_, i) => i).filter(i => i !== prefRack)];
  for (const step of [2, 1]) for (const r of order) // utamakan jarak 1U untuk manajemen kabel
    for (const u of slotOrder(step)) if (!occupancy.has(slotKey(r, u))) return { rack: r, u };
  return null;
}

function buildWorld(lab) {
  buildWorldInner(lab);
  if (typeof renderDevList === 'function') renderDevList(true);
}
function buildWorldInner(lab) {
  for (const r of racks) scene.remove(r);
  racks = []; pickables.length = 0; portIndex.clear(); deviceIndex.clear(); occupancy.clear();
  focusDev = hoverDev = null; setBack(null);   // perangkat lama dibuang

  const rackDefs = layout.racks?.length ? layout.racks : DEFAULT_RACKS;
  layout.racks = rackDefs.map(r => ({ ...r }));
  rackDefs.forEach((def, i) => {
    const g = buildRack(def.title || `RACK ${rackLetter(i)}`);
    g.position.x = rackX(i, rackDefs.length); scene.add(g); racks.push(g);
    addPick(g.userData.title, { kind: 'rackTitle', rack: i });   // klik papan nama = ganti nama rak
  });

  // network dengan != 2 endpoint -> lewat patch panel (rak ke-2, slot teratas)
  const ends = endpointsByNet(lab);
  const multi = lab.networks.filter(n => (ends.get(n.id)?.length ?? 0) !== 2 && (ends.get(n.id)?.length ?? 0) > 0);
  const patchRack = patchRackIdx = Math.min(1, racks.length - 1);
  buildManagers();
  if (multi.length) { occupancy.set(slotKey(patchRack, RACK_U - 1), 'patch'); patchIndex = buildPatchPanel(racks[patchRack], RACK_U - 1, multi); }
  else patchIndex = new Map();

  // 1) posisi tersimpan yang masih valid, 2) sisanya otomatis.  VPCS -> laptop di meja kerja
  const pending = [], pendingLap = [];
  let nDesks = 1;
  for (const n of lab.nodes) if (isLaptop(n)) {
    const p = layout.devices[n.id];
    if (p && p.desk !== undefined && p.desk >= 0 && p.desk < 12 && p.s >= 0 && p.s < DESK_SLOTS && !occupancy.has(deskKey(p.desk, p.s))) {
      occupancy.set(deskKey(p.desk, p.s), n.id); nDesks = Math.max(nDesks, p.desk + 1);
    } else pendingLap.push(n);
  }
  for (const n of pendingLap) { const s = findFreeDeskSlot(nDesks); occupancy.set(deskKey(s.desk, s.s), n.id); layout.devices[n.id] = s; nDesks = Math.max(nDesks, s.desk + 1); }
  buildDesks(nDesks);
  for (const n of lab.nodes) {
    if (isLaptop(n)) continue;
    const p = layout.devices[n.id];
    if (p && p.rack < racks.length && p.u >= 0 && p.u < RACK_U && !occupancy.has(slotKey(p.rack, p.u))) occupancy.set(slotKey(p.rack, p.u), n.id);
    else pending.push(n);
  }
  for (const n of pending) {
    const s = findFreeSlot(isHost(n) ? Math.min(1, racks.length - 1) : 0);
    if (!s) { toast(t('Rak penuh: {n} tidak terpasang. Tambah rak di mode edit.', { n: n.name }), 'err'); continue; }
    occupancy.set(slotKey(s.rack, s.u), n.id); layout.devices[n.id] = s;
  }
  for (const n of lab.nodes) {
    const p = layout.devices[n.id]; if (!p || occupancy.get(keyOf(p)) !== n.id) continue;
    if (isLaptop(n)) { placeLaptop(buildLaptop(n), p.desk, p.s); continue; }
    const dev = buildDevice(n, racks[p.rack], p.u, isHost(n) ? 'host' : 'net');
    placeDevice(dev, p.rack, p.u);
  }
  // kamera awal: rak + meja kerja terlihat semua
  const x0 = rackX(0) - 0.45, x1 = deskX() + DESK_W / 2 + 0.2, cx = (x0 + x1) / 2, rows = desks.length - 1;
  HOME.target.set(cx, 0.85, 0.1 + rows * 0.6);
  HOME.pos.set(cx + 0.1, 1.85 + rows * 0.35, 1.2 + (x1 - x0) * 0.75 + rows * DESK_ROW);
  if (ISO) buildIso(); else clearIso();
  drawCables();
  updateStatus(lab.nodes);
  shadowsDirty();
}

// --- simpan layout ke bridge (debounce)
let saveTimer = null;
function saveLayout() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const devices = {};
      for (const [id, d] of deviceIndex) devices[id] = posOf(d);
      layout.devices = devices;
      await api('PUT', `/api/layout/${layoutKey()}`, { racks: layout.racks, devices });
      $('#saveState').textContent = t('layout tersimpan {t}', { t: new Date().toLocaleTimeString() });
    } catch (e) { toast(t('Gagal simpan layout: {e}', { e: e.message }), 'err'); }
  }, 400);
}
async function loadLayout() {
  try {
    const l = await api('GET', `/api/layout/${layoutKey()}`);
    layout = { racks: l.racks ?? null, devices: l.devices ?? {} };
  } catch { layout = { racks: null, devices: {} }; }
}

function endpointsByNet(lab) {
  const m = new Map();
  for (const n of lab.nodes) for (const i of n.interfaces) if (i.network_id > 0) {
    if (!m.has(i.network_id)) m.set(i.network_id, []);
    m.get(i.network_id).push({ nodeId: n.id, ifId: i.id });
  }
  return m;
}

let cablesQueued = false;
function scheduleCables() {   // gambar ulang kabel maksimal sekali per frame
  if (cablesQueued) return;
  cablesQueued = true;
  requestAnimationFrame(() => { cablesQueued = false; drawCables(); });
}
let growNets = new Set();      // network yang baru dicolok -> kabel dianimasikan "tumbuh"
function drawCables() {
  clearCables();
  laneCounter = 0;
  scene.updateMatrixWorld(true);
  const ends = endpointsByNet(LAB);
  for (const [netId, eps] of ends) {
    const net = LAB.networks.find(n => n.id === netId);
    const ports = eps.map(e => portIndex.get(`${e.nodeId}:${e.ifId}`)).filter(Boolean);
    if (ports.length === 2) addCable(ports[0], ports[1], net, eps);
    else {
      const pp = patchIndex.get(netId);
      if (pp) ports.forEach((p, i) => addCable(p, pp, net, [eps[i]]));
    }
  }
  // tandai port terpakai
  for (const p of portIndex.values()) p.networkId = 0;
  for (const [netId, eps] of ends) for (const e of eps) { const p = portIndex.get(`${e.nodeId}:${e.ifId}`); if (p) p.networkId = netId; }
  refreshPortLeds();
  growNets = new Set();
  shadowsDirty();
  labelFocusId = undefined; applyLabelFocus();
  if (traced != null) applyTrace();
}

function updateStatus(nodes) {
  for (const s of nodes) {
    const d = deviceIndex.get(s.id); if (!d) continue;
    const running = s.status === 2;
    d.node.status = s.status; d.node.running = running;
    if (booting.has(d) && (running === d.wantRunning)) booting.delete(d);
    if (!booting.has(d)) d.pring.material = running ? M.ledOn : (s.status === 0 ? M.ledOff : M.ledAmber);
    if (d.laptop && d.screen.running !== running) drawLaptopScreen(d);
  }
  refreshPortLeds();
  if (typeof renderDevList === 'function') renderDevList();
}
// LED port: hijau = link up, padam = tanpa kabel / perangkat mati / lawan down, merah = shutdown (admin down)
function refreshPortLeds() {
  const byNet = new Map();
  for (const p of portIndex.values()) if (p.networkId > 0) { if (!byNet.has(p.networkId)) byNet.set(p.networkId, []); byNet.get(p.networkId).push(p); }
  const down = q => !q.dev.node.running || ['admin', 'down'].includes(ifInfo(q)?.state);
  for (const p of portIndex.values()) {
    const run = p.dev.node.running, st = ifInfo(p);
    const admin = run && st?.state === 'admin';
    let up = p.networkId > 0 && run && !admin && st?.state !== 'down';
    const peers = byNet.get(p.networkId) || [];
    if (up && peers.length === 2 && down(peers.find(q => q !== p))) up = false;
    p.up = up; p.admin = admin; p.blinkOn = true;
    p.led.material = admin ? M.ledRed : up ? M.ledOn : M.ledOff;
    if (p.halo) { p.halo.visible = up || admin; p.halo.material = admin ? HALO_RED : HALO_MAT; }
  }
}

// LED port berkedip seperti switch asli: sesekali saat diam, cepat saat ada paket ping berjalan
function blinkPortLeds(now) {
  const busy = packets.busy;
  for (const p of portIndex.values()) {
    if (!p.up || now < p.blinkAt) continue;
    p.blinkOn = !p.blinkOn;
    p.led.material = p.blinkOn ? M.ledOn : M.ledBlink;
    if (p.halo) p.halo.visible = p.blinkOn;
    p.blinkAt = now + (busy ? 25 + Math.random() * 70 : p.blinkOn ? 300 + Math.random() * 2600 : 35 + Math.random() * 80);
  }
}

function labMetaText() { return t('PNETLab session {s} · {n} perangkat · {k} network', { s: LAB.lab.session, n: LAB.nodes.length, k: LAB.networks.length }); }
$('#labName').textContent = t('Memuat lab…');
async function loadLab() {
  try {
    STATUS = await api('GET', '/api/status');
    $('#lnkPanel').style.display = STATUS.mode === 'prod' ? 'none' : '';
    $('#lnkTopo').style.display = STATUS.topoUrl ? '' : 'none';   // demo tidak punya PNETLab
    if (STATUS.topoUrl) $('#lnkTopo').href = STATUS.topoUrl;
    if (!STATUS.loggedIn) { showLogin(true); return; }
    showLogin(false);
    $('#labName').textContent = t('Memuat lab dari PNETLab…');
    $('#labMeta').textContent = t('membaca node, network, dan interface (±10 detik)');
    try { LAB = await api('GET', '/api/lab'); }
    catch (e) {
      if (e.code !== 'NO_LAB_SESSION') throw e;
      // pengguna belum membuka lab: tampilkan pemilih lab
      LAB = { lab: { name: t('Belum ada lab'), session: '-' }, nodes: [], networks: [] };
      $('#labName').textContent = t('Halo {u} — pilih atau buat lab', { u: STATUS.user });
      $('#labMeta').textContent = t('Gunakan panel "Mode desain" di kanan: buka lab yang ada atau buat lab baru.');
      buildWorld(LAB); introCamera();
      setDesignMode(true);
      return;
    }
    $('#labName').textContent = LAB.lab.name;
    $('#labMeta').textContent = labMetaText();
    await loadLayout();
    buildWorld(LAB);
    introCamera();
  } catch (e) { toast(t('Gagal memuat lab: {e}', { e: e.message }), 'err'); }
}
async function reloadTopology() {
  const old = new Set((LAB?.networks || []).map(n => n.id));
  LAB = await api('GET', '/api/lab');
  growNets = new Set(LAB.networks.filter(n => !old.has(n.id)).map(n => n.id));
  for (const n of LAB.nodes) { const d = deviceIndex.get(n.id); if (d) d.node.interfaces = n.interfaces; }
  drawCables(); updateStatus(LAB.nodes);
}
setInterval(async () => {
  if (!LAB || document.hidden) return;
  try { updateStatus(await api('GET', '/api/nodes')); } catch { /* login overlay sudah ditangani */ }
}, 4000);

// ------------------------------------------------------------------ preview gaya isometrik (?iso)
const isoGroup = new THREE.Group(); scene.add(isoGroup);
const IM = {
  side: new THREE.MeshStandardMaterial({ color: 0x6f9fd6, roughness: 0.6 }),
  under: new THREE.MeshStandardMaterial({ color: 0x4f7fb8, roughness: 0.7 }),
  rack: new THREE.MeshStandardMaterial({ color: 0x2c333c, roughness: 0.5, metalness: 0.5 }),
  rackTop: new THREE.MeshStandardMaterial({ color: 0x3a434e, roughness: 0.5, metalness: 0.4 }),
  frame: new THREE.MeshStandardMaterial({ color: 0xc9d3dd, roughness: 0.35, metalness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  vent: new THREE.MeshStandardMaterial({ color: 0x8ea9c6, roughness: 0.8 }),
  tray: new THREE.MeshStandardMaterial({ color: 0xb8c2cc, roughness: 0.4, metalness: 0.7 }),
  mon: new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.5 }),
};
function clearIso() {   // kembali ke tampilan ruangan: batas kamera & bayangan semula
  for (const o of [...isoGroup.children]) isoGroup.remove(o);
  controls.maxDistance = 7; controls.maxPolarAngle = Math.PI * 0.55;
  Object.assign(key.shadow.camera, { left: -3.5, right: 5, top: 3, bottom: -2, near: 0.5, far: 10 });
  key.position.set(2.2, 3.4, 2.8); key.target.position.set(0, 0, 0); key.shadow.camera.updateProjectionMatrix();
}
// --- gaya realistis: ruang gelap (dinding disembunyikan), lantai gelap, cahaya dingin
let floorTex = null;
function darkFloorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1a1f26'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#2a323c'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 252);
  for (let i = 0; i < 40; i++) { g.fillStyle = '#10141a'; g.fillRect(40 + (i % 8) * 22, 40 + Math.floor(i / 8) * 40, 6, 6); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(16, 16); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function applyStyleEnv() {
  const floor = scene.getObjectByName('roomFloor');
  floorTex ??= { light: floor.material.map, dark: darkFloorTexture() };
  const dark = false;   // gaya realistis tetap memakai ruangan terang (tema gelap disimpan bila nanti dibutuhkan)
  floor.material.map = dark ? floorTex.dark : floorTex.light; floor.material.needsUpdate = true;
  if (!ISO) { scene.background.setHex(dark ? 0x0b0f15 : 0xc7cfd8); ROOM_FOG.color.setHex(dark ? 0x0b0f15 : 0xc7cfd8); ROOM_FOG.near = dark ? 5 : 7; ROOM_FOG.far = dark ? 11 : 16; }
  roomGroup.visible = !ISO && !dark;
  hemi.intensity = dark ? 0.55 : 1.0; hemi.groundColor.setHex(dark ? 0x10151c : 0x8a929c);
  key.intensity = dark ? 2.6 : 2.2;
  fill.color.setHex(dark ? 0x7fb4ff : 0xe8f1ff); fill.intensity = dark ? 2.2 : 1.2;
  renderer.toneMappingExposure = dark ? 1.05 : 0.95;
}

// --- trace kabel: klik kabel/port di mode Trace → seluruh jalur network menyala, kabel lain redup
let traceMode = false, traced = null;
function tracedMeshes() { return cableGroup.children.filter(m => m.userData?.net?.id === traced); }
function applyTrace() {
  for (const m of cableGroup.children) {
    const on = traced == null || m.userData?.net?.id === traced;
    if (m.material.transparent === on) m.material.needsUpdate = true;
    m.material.transparent = !on; m.material.opacity = on ? 1 : 0.08; m.material.depthWrite = on;
    if (on) m.material.emissive.setHex(0x000000);
  }
  labelGroup.visible = traced == null;
  if (traced == null) { $('#mode').style.display = 'none'; return; }
  const net = LAB.networks.find(n => n.id === traced);
  const eps = endpointsByNet(LAB).get(traced) || [];
  $('#mode').innerHTML = `⌁ <b>${net?.name ?? ''}</b> · ${eps.map(e => `${nodeName(e.nodeId)} ${ifName(e.nodeId, e.ifId)}`).join(' ⇄ ')}`;
  $('#mode').style.display = 'block';
}
// kabel terdekat dari kursor di layar (kabel tipis sulit diklik dari jauh)
function cableNear(ev, maxPx = 14) {
  const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
  let best = null, bd = maxPx;
  for (const m of cableGroup.children) {
    const c = m.userData?.pkt?.curve; if (!c) continue;
    for (let i = 0; i <= 60; i++) {
      c.getPointAt(i / 60, v).project(camera);
      if (v.z > 1) continue;
      const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - ev.clientX, r.top + (1 - v.y) / 2 * r.height - ev.clientY);
      if (d < bd) { bd = d; best = m; }
    }
  }
  return best;
}
function traceNet(id) { traced = id ?? null; applyTrace(); }
function setTraceMode(on) {
  traceMode = on; $('#btnTrace').classList.toggle('on', on);
  if (on) toast(t('Mode Trace: klik kabel atau port untuk melihat jalurnya. Esc untuk keluar.'));
  else traceNet(null);
}
function pulseTrace(now) {
  if (traced == null) return;
  const k = 0.35 + 0.3 * Math.sin(now / 160);
  for (const m of tracedMeshes()) { m.material.emissive.copy(m.material.color).multiplyScalar(k); }
}

function setView(iso) {
  ISO = iso; localStorage.setItem('pnet3d.view', iso ? 'iso' : 'room');
  scene.background.setHex(iso ? 0xf5f7fa : 0xc7cfd8);
  scene.fog = iso ? null : ROOM_FOG;
  scene.getObjectByName('roomFloor').visible = !iso;
  roomGroup.visible = !iso;
  applyStyleEnv();
  $('#btnView').textContent = t(iso ? '◇ Isometrik' : '▣ Ruangan');
  $('#btnView').classList.toggle('on', iso);
  resize();
  if (LAB) { buildWorld(LAB); resetCamera(true); }
}
function tileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d6e6f5'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#b3cce6'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 125, 125);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function serverFaceTexture() {   // muka server: deretan unit dengan LED hijau
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#1d232a'; g.fillRect(0, 0, 128, 512);
  for (let y = 14; y < 500; y += 36) {
    g.fillStyle = '#2b333d'; g.fillRect(10, y, 108, 28);
    g.fillStyle = '#39434f'; g.fillRect(10, y, 108, 3);
    for (let i = 0; i < 6; i++) { g.fillStyle = Math.random() < 0.8 ? '#45e07a' : '#1f6b3a'; g.fillRect(70 + i * 7, y + 10, 4, 4); }
    g.fillStyle = '#5bc0ff'; g.fillRect(18, y + 11, 6, 6);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// --- 2 monitor di meja (tampilan isometrik): kiri = CPU/RAM server PNETLab (live), kanan = jam & tanggal
function makeScreen() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 294;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return { c, g: c.getContext('2d'), tex };
}
const SYSV = { data: null, err: null, at: 0, busy: false };
function drawSysScreen(sc) {
  const { g } = sc, W = 512, H = 294, d = SYSV.data;
  g.fillStyle = '#0b1422'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#6f8bad'; g.font = 'bold 17px Segoe UI, sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillText(`PNETLab · ${d?.host ?? t('server')}`, 16, 28);
  if (!d) {
    g.fillStyle = '#8aa0b8'; g.font = '18px Segoe UI, sans-serif';
    g.fillText(SYSV.err ? t('Data server tidak tersedia') : t('Memuat data server…'), 16, 150);
    if (SYSV.err) { g.font = '14px Consolas, monospace'; g.fillStyle = '#5d7088'; g.fillText(String(SYSV.err).slice(0, 52), 16, 178); }
    sc.tex.needsUpdate = true; return;
  }
  // grafik 2 menit terakhir
  const cx = 16, cy = 44, cw = 300, ch = 200;
  g.strokeStyle = '#1b2a3e'; g.lineWidth = 1;
  for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(cx, cy + ch * k / 4); g.lineTo(cx + cw, cy + ch * k / 4); g.stroke(); }
  const line = (key, col) => {
    const h = d.hist; if (h.length < 2) return;
    g.strokeStyle = col; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
    h.forEach((p, k) => { const x = cx + cw * (k + 60 - h.length) / 59, y = cy + ch * (1 - Math.min(100, p[key]) / 100); k ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  };
  line('mem', '#4aa3ff'); line('cpu', '#3fd07a');
  g.fillStyle = '#4f6480'; g.font = '12px Consolas, monospace'; g.fillText('100%', cx + 2, cy + 12); g.fillText(t('2 menit'), cx + 2, cy + ch + 18);
  // angka besar
  const gb = v => (v / 1073741824).toFixed(1);
  const stat = (y, label, val, col, sub) => {
    g.fillStyle = col; g.font = 'bold 15px Segoe UI, sans-serif'; g.fillText(label, 336, y);
    g.font = 'bold 40px Segoe UI, sans-serif'; g.fillText(`${Math.round(val)}%`, 336, y + 40);
    g.fillStyle = '#1b2a3e'; g.fillRect(336, y + 50, 160, 8); g.fillStyle = col; g.fillRect(336, y + 50, 160 * Math.min(100, val) / 100, 8);
    g.fillStyle = '#8aa0b8'; g.font = '13px Segoe UI, sans-serif'; g.fillText(sub, 336, y + 76);
  };
  stat(62, 'CPU', d.cpu, '#3fd07a', `${d.cores} core · load ${d.load[0]}`);
  stat(170, 'RAM', d.mem, '#4aa3ff', `${gb(d.memUsed)} / ${gb(d.memTotal)} GB`);
  sc.tex.needsUpdate = true;
}
function drawClockScreen(sc) {
  const { g } = sc, W = 512, H = 294, now = new Date(), loc = getLang() === 'id' ? 'id-ID' : 'en-GB';
  g.fillStyle = '#0b1422'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#e6f1ff'; g.font = 'bold 92px Consolas, monospace';
  g.fillText(now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':'), W / 2, 150);
  g.fillStyle = '#4aa3ff'; g.font = 'bold 34px Consolas, monospace';
  g.fillText(String(now.getSeconds()).padStart(2, '0'), W / 2, 196);
  g.fillStyle = '#9fb3c8'; g.font = '24px Segoe UI, sans-serif';
  g.fillText(now.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), W / 2, 248);
  const tz = new Intl.DateTimeFormat(loc, { timeZoneName: 'short' }).formatToParts(now).find(p => p.type === 'timeZoneName')?.value;
  if (tz) { g.fillStyle = '#4f6480'; g.font = '15px Segoe UI, sans-serif'; g.fillText(tz, W / 2, 276); }
  g.textAlign = 'left';
  sc.tex.needsUpdate = true;
}
async function pollSys() {
  if (SYSV.busy) return; SYSV.busy = true;
  try { SYSV.data = await api('GET', '/api/sysinfo'); SYSV.err = null; }
  catch (e) { SYSV.err = e.message; if (/404|Tidak ada/i.test(e.message)) SYSV.data = null; }
  finally { SYSV.busy = false; SYSV.at = Date.now(); }
}
setInterval(() => {   // jam tiap detik; data server tiap 3 detik — hanya saat tampilan isometrik terlihat
  if (!ISO || !isoTex || document.hidden) return;
  drawClockScreen(isoTex.dash[1]);
  if (Date.now() - SYSV.at > 3000) pollSys().then(() => isoTex && drawSysScreen(isoTex.dash[0]));
}, 1000);
let isoTex = null;
function buildIso() {
  for (const o of [...isoGroup.children]) isoGroup.remove(o);
  isoTex ??= { tile: tileTexture(), face: serverFaceTexture(), dash: [makeScreen(), makeScreen()] };
  drawSysScreen(isoTex.dash[0]); drawClockScreen(isoTex.dash[1]);
  const nr = racks.length, lastDesk = deskZ(desks.length - 1);
  const ex0 = rackX(0) - 0.5, ex1 = rackX(nr - 1) + 0.5;           // kandang kaca rak jaringan
  const sx0 = deskX() - DESK_W / 2, srvN = 4, SP = 0.64;             // deret server di belakang meja
  const srvZ = deskZ(0) - 1.45;
  const x0 = ex0 - 0.55, x1 = Math.max(deskX() + DESK_W / 2, sx0 + srvN * SP) + 0.55;
  const z0 = srvZ - 0.75, z1 = lastDesk + DESK_D / 2 + 0.9;
  // pulau lantai raised-floor
  const W = x1 - x0, D = z1 - z0, T = 0.14;
  const tile = isoTex.tile.clone(); tile.needsUpdate = true; tile.repeat.set(W / 0.6, D / 0.6);
  const top = new THREE.MeshStandardMaterial({ map: tile, roughness: 0.75 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), [IM.side, IM.side, top, IM.under, IM.side, IM.side]);
  slab.position.set((x0 + x1) / 2, -T / 2 - 0.001, (z0 + z1) / 2); slab.receiveShadow = true; isoGroup.add(slab);
  const lip = box(W + 0.06, 0.04, D + 0.06, IM.under); lip.position.set(slab.position.x, -T - 0.02, slab.position.z); isoGroup.add(lip);
  // kisi ventilasi lantai
  for (const [vx, vz] of [[ex0 + 0.1, 1.0], [ex0 + 0.75, 1.0], [deskX() - 0.4, srvZ + 0.75]]) {
    const v = box(0.55, 0.004, 0.55, IM.vent); v.position.set(vx, 0.002, vz); v.castShadow = false; isoGroup.add(v);
  }
  // kandang kaca: rangka + panel kaca, pintu depan terbuka
  const eh = RACK_H + 0.35, ez0 = -0.55, ez1 = 0.75, ew = ex1 - ex0, ed = ez1 - ez0;
  const post = (x, z) => { const p = box(0.035, eh, 0.035, IM.frame); p.position.set(x, eh / 2, z); isoGroup.add(p); };
  for (const x of [ex0, ex1]) for (const z of [ez0, ez1]) post(x, z);
  for (const y of [0.02, eh]) {
    for (const z of [ez0, ez1]) { const b = box(ew, 0.035, 0.035, IM.frame); b.position.set((ex0 + ex1) / 2, y, z); isoGroup.add(b); }
    for (const x of [ex0, ex1]) { const b = box(0.035, 0.035, ed, IM.frame); b.position.set(x, y, (ez0 + ez1) / 2); isoGroup.add(b); }
  }
  const pane = (w, h, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), IM.glass); m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 5; isoGroup.add(m); return m; };
  pane(ew, eh, (ex0 + ex1) / 2, eh / 2, ez0);                       // belakang
  pane(ed, eh, ex0, eh / 2, (ez0 + ez1) / 2, Math.PI / 2);          // kiri
  pane(ed, eh, ex1, eh / 2, (ez0 + ez1) / 2, Math.PI / 2);          // kanan
  const roof = pane(ew, ed, (ex0 + ex1) / 2, eh, (ez0 + ez1) / 2); roof.rotation.x = -Math.PI / 2;
  const door = new THREE.Group(); door.position.set(ex0, 0, ez1); isoGroup.add(door);   // pintu kaca terbuka ke kiri
  const dp = new THREE.Mesh(new THREE.PlaneGeometry(ew * 0.5, eh - 0.06), IM.glass); dp.position.set(ew * 0.25, eh / 2, 0); dp.renderOrder = 5; door.add(dp);
  const df = box(ew * 0.5, 0.03, 0.03, IM.frame); df.position.set(ew * 0.25, eh - 0.03, 0); door.add(df);
  const df2 = df.clone(); df2.position.y = 0.03; door.add(df2);
  const dh = box(0.02, 0.25, 0.04, IM.frame); dh.position.set(ew * 0.48, 1.0, 0.02); door.add(dh);
  door.rotation.y = -Math.PI * 0.42;
  const sign = labelMesh('NETWORK LAB', 0.5, 0.08, { color: '#fff', bg: '#2a6fd0', align: 'center' });
  sign.position.set((ex0 + ex1) / 2 + ew * 0.22, eh - 0.1, ez1 + 0.02); isoGroup.add(sign);
  // deret server dekoratif dengan LED hijau
  const faceMat = new THREE.MeshStandardMaterial({ map: isoTex.face, emissiveMap: isoTex.face, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.5 });
  for (let i = 0; i < srvN; i++) {
    const g = new THREE.Group(); g.position.set(sx0 + SP / 2 + i * SP, 0, srvZ); isoGroup.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, RACK_H + 0.25, 1.0), [IM.rack, IM.rack, IM.rackTop, IM.rack, faceMat, IM.rack]);
    body.position.y = (RACK_H + 0.25) / 2; body.castShadow = body.receiveShadow = true; g.add(body);
    const lbl = labelMesh(`SRV-${String(i + 1).padStart(2, '0')}`, 0.22, 0.045, { color: '#9fd3ff', align: 'center' });
    lbl.position.set(0, RACK_H + 0.18, 0.502); g.add(lbl);
  }
  // ladder tray: kandang kaca -> deret server
  const ty = eh + 0.2, tz = (srvZ + ez0) / 2 + 0.1, tx0 = (ex0 + ex1) / 2, tx1 = sx0 + srvN * SP - 0.2;
  for (const dz of [-0.12, 0.12]) { const r = box(tx1 - tx0, 0.03, 0.02, IM.tray); r.position.set((tx0 + tx1) / 2, ty, tz + dz); isoGroup.add(r); }
  for (let x = tx0; x <= tx1; x += 0.2) { const r = box(0.02, 0.015, 0.24, IM.tray); r.position.set(x, ty, tz); isoGroup.add(r); }
  for (const x of [tx0, tx1]) { const h = box(0.015, 0.2, 0.015, IM.tray); h.position.set(x, ty + 0.1, tz); isoGroup.add(h); }
  // 2 monitor dasbor di belakang meja pertama
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Group(); m.position.set(deskX() + (i - 0.5) * 0.55, DESK_H, deskZ(0) - DESK_D / 2 + 0.1); isoGroup.add(m);
    const stand = box(0.04, 0.22, 0.04, IM.mon); stand.position.y = 0.11; m.add(stand);
    const base = box(0.18, 0.012, 0.12, IM.mon); base.position.y = 0.006; m.add(base);
    const frame = box(0.5, 0.3, 0.025, IM.mon); frame.position.y = 0.38; m.add(frame);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.27), new THREE.MeshBasicMaterial({ map: isoTex.dash[i].tex }));
    scr.position.set(0, 0.38, 0.0135); m.add(scr);
  }
  // kamera isometrik
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, span = Math.max(W, D);
  HOME.target.set(cx, 0.45, cz);
  HOME.pos.copy(HOME.target).add(new THREE.Vector3(0.62, 0.66, 0.78).normalize().multiplyScalar(span * 2.05));
  controls.maxDistance = span * 4; controls.maxPolarAngle = Math.PI * 0.48;
  Object.assign(key.shadow.camera, { left: x0 - cx - 1, right: x1 - cx + 1, top: D, bottom: -D, far: 20 });
  key.position.set(cx + 2.5, 5, cz + 3.5); key.target.position.set(cx, 0, cz); scene.add(key.target); key.shadow.camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------ interaksi
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
// Zoom ke benda di bawah kursor: pusat orbit dipindah ke kedalaman benda itu (arah pandang tetap, tanpa lompatan).
// Tanpa ini, pusat orbit tertinggal di depan rak (makin jauh saat meja bertambah) dan zoom berhenti sebelum sampai rak.
{
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  let lastAt = 0;
  renderer.domElement.addEventListener('wheel', ev => {
    if (!controls.enabled || camTween || ev.timeStamp - lastAt < 90) return;
    lastAt = ev.timeStamp;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && shown(h.object));
    if (!hit) return;
    camera.getWorldDirection(fwd);
    const depth = tmp.copy(hit.point).sub(camera.position).dot(fwd);
    const cur = tmp.copy(controls.target).sub(camera.position).dot(fwd);
    if (depth < 0.05 || Math.abs(depth - cur) < 0.02) return;
    controls.target.copy(camera.position).addScaledVector(fwd, depth);
  }, { capture: true, passive: true });
}
let hovered = null, drag = null, downAt = null;
const HILITE = new THREE.Color(0x4aa3ff);

function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  return ray.intersectObjects(pickables, false)[0] ?? null;
}
function setHover(obj) {
  if (hovered === obj) return;
  if (hovered?.userData.kind === 'cable') hovered.material.emissive?.setHex(0x000000);
  if (hovered?.userData.kind === 'port' && hovered.userData.port !== drag?.snap) hovered.userData.port.rim.material = M.socketRim;
  hovered = obj;
  setHoverDev(devOf(obj?.userData) ?? null);
  if (obj?.userData.kind === 'cable') obj.material.emissive.copy(HILITE).multiplyScalar(0.5);
  if (obj?.userData.kind === 'port') obj.userData.port.rim.material = hiliteRim;
  renderer.domElement.style.cursor = obj ? 'pointer' : '';
}
const hiliteRim = new THREE.MeshStandardMaterial({ color: 0x4aa3ff, emissive: 0x2a6fd0, emissiveIntensity: 1.2 });

function nodeName(id) { return deviceIndex.get(id)?.node.name ?? `node ${id}`; }
function ifName(nodeId, ifId) { return portIndex.get(`${nodeId}:${ifId}`)?.ifName ?? `if ${ifId}`; }

// info port saat kursor di atasnya: status link, lawan, VLAN/mode, IP
function portTip(p) {
  const net = LAB.networks.find(n => n.id === p.networkId), st = ifInfo(p), run = p.dev.node.running;
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const rows = [];
  const status = p.admin ? `<span style="color:#ff6b6b">${t('shutdown (admin down)')}</span>`
    : !net ? t('tanpa kabel') : !run ? t('perangkat mati') : p.up ? `<span style="color:#3fb950">up</span>` : `<span style="color:#d29922">down</span>`;
  rows.push(`${t('status')}: ${status}`);
  if (net) {
    const eps = endpointsByNet(LAB).get(net.id) || [];
    const peer = eps.length === 2 ? eps.find(e => !(e.nodeId === p.nodeId && e.ifId === p.ifId)) : null;
    rows.push(peer ? `${t('ke')}: ${esc(nodeName(peer.nodeId))} ${esc(ifName(peer.nodeId, peer.ifId))}` : `${t('ke')}: ${esc(net.name)} (${eps.length} ${t('perangkat')})`);
  }
  if (st?.mode === 'trunk') rows.push(`${t('mode')}: trunk`);
  else if (st?.vlan) rows.push(`VLAN: ${st.vlan} (access)`);
  else if (st?.mode === 'routed') rows.push(`${t('mode')}: routed`);
  if (st?.ip) rows.push(`IP: ${st.ip}${st.prefix != null ? '/' + st.prefix : ''}`);
  if (!st && run) rows.push(`<i>${t(p.dev.laptop || p.dev.node.type === 'vpcs' ? 'ketik "show ip" di console untuk melihat IP' : 'ketik "show ip int brief" / "show interfaces status" di console untuk IP & VLAN')}</i>`);
  if (!net) rows.push(t('klik untuk mulai colok'));
  return `<b>${esc(p.dev.node.name)}</b> ${esc(p.ifName)}<br><span class="k">${rows.join('<br>')}</span>`;
}
function tipFor(ud) {
  if (ud.kind === 'rackTitle') return `<b>${layout.racks[ud.rack]?.title || 'RACK ' + rackLetter(ud.rack)}</b><br><span class="k">${t('klik untuk ganti nama rak')}</span>`;
  if (ud.kind === 'port') {
    const p = ud.port;
    if (p.kind === 'patch') return `<b>Patch</b> ${p.net.name}`;
    return portTip(p);
  }
  if (ud.kind === 'cable') {
    const e = ud.endpoints.map(x => `${nodeName(x.nodeId)} ${ifName(x.nodeId, x.ifId)}`).join(' ⇄ ');
    return `<b>${ud.net?.name ?? t('kabel')}</b><br><span class="k">${e}<br>${t('klik untuk cabut')}</span>`;
  }
  if (ud.kind === 'power') return `<b>${ud.dev.node.name}</b><br><span class="k">power: ${t(ud.dev.node.running ? 'ON — klik untuk stop' : 'OFF — klik untuk start')}</span>`;
  if (ud.kind === 'console') return `<b>${ud.dev.node.name}</b> console<br><span class="k">telnet :${ud.dev.node.port}${ud.dev.node.running ? '' : t(' (nyalakan dulu)')}</span>`;
  return '';
}

// ------------------------------------------------------------------ ekspor topologi (CSV daftar kabel, PNG diagram 2D)
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileBase = () => (LAB?.lab?.name || 'lab').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'lab';
const funcName = net => ({ trunk: 'trunk', access: 'access', routed: 'routed', wan: 'internet/cloud' }[cableFunc(net)]);
function cableRows() {
  const rows = [], ends = endpointsByNet(LAB);
  const nm = id => LAB.nodes.find(n => n.id === id)?.name ?? `node ${id}`;
  const ifn = (nid, iid) => LAB.nodes.find(n => n.id === nid)?.interfaces.find(i => i.id === iid)?.name ?? `if ${iid}`;
  const info = e => { const s = ifState.get(e.nodeId, ifn(e.nodeId, e.ifId)); return s ? [s.mode === 'trunk' ? 'trunk' : s.vlan ? `vlan ${s.vlan}` : s.mode || '', s.ip ? s.ip + (s.prefix != null ? '/' + s.prefix : '') : ''] : ['', '']; };
  for (const net of LAB.networks) {
    const eps = ends.get(net.id) || []; if (!eps.length) continue;
    const pairs = eps.length === 2 ? [[eps[0], eps[1]]] : eps.map(e => [e, null]);
    for (const [a, b] of pairs) rows.push({
      net: net.name, func: funcName(net),
      aDev: nm(a.nodeId), aIf: ifn(a.nodeId, a.ifId), aMode: info(a)[0], aIp: info(a)[1],
      bDev: b ? nm(b.nodeId) : `(${t('jaringan bersama')}: ${net.name})`, bIf: b ? ifn(b.nodeId, b.ifId) : '', bMode: b ? info(b)[0] : '', bIp: b ? info(b)[1] : '',
    });
  }
  return rows;
}
function exportCsv() {
  if (!LAB) return;
  const rows = cableRows();
  if (!rows.length) return toast(t('Belum ada kabel untuk diekspor.'));
  const head = ['network', 'fungsi', 'perangkat_a', 'port_a', 'mode_a', 'ip_a', 'perangkat_b', 'port_b', 'mode_b', 'ip_b'];
  const q = v => /[",;\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const body = rows.map(r => [r.net, r.func, r.aDev, r.aIf, r.aMode, r.aIp, r.bDev, r.bIf, r.bMode, r.bIp].map(q).join(','));
  download(`${fileBase()}-kabel.csv`, new Blob(['\ufeff' + [head.join(','), ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  toast(t('{n} kabel diekspor ke CSV', { n: rows.length }), 'ok');
}
// diagram berlapis: router/firewall di atas, switch di tengah (urut jarak dari atas), PC/server di bawah
function exportPng() {
  if (!LAB || !LAB.nodes.length) return toast(t('Belum ada perangkat untuk diekspor.'));
  const ends = endpointsByNet(LAB);
  const nodes = LAB.nodes.map(n => ({ id: 'n' + n.id, n, label: n.name, kind: isFirewall(n) ? 'fw' : isRouter(n) ? 'rt' : isHost(n) ? (n.type === 'vpcs' ? 'pc' : 'srv') : 'sw' }));
  const byId = new Map(nodes.map(x => [x.id, x]));
  const edges = [];
  for (const net of LAB.networks) {
    const eps = ends.get(net.id) || []; if (!eps.length) continue;
    const ifn = e => LAB.nodes.find(n => n.id === e.nodeId)?.interfaces.find(i => i.id === e.ifId)?.name ?? '';
    if (eps.length === 2) edges.push({ a: 'n' + eps[0].nodeId, b: 'n' + eps[1].nodeId, ai: ifn(eps[0]), bi: ifn(eps[1]), net });
    else { const hub = { id: 'x' + net.id, label: net.name, kind: 'net' }; nodes.push(hub); byId.set(hub.id, hub); for (const e of eps) edges.push({ a: 'n' + e.nodeId, b: hub.id, ai: ifn(e), bi: '', net }); }
  }
  const adj = new Map(nodes.map(x => [x.id, []]));
  for (const e of edges) { adj.get(e.a)?.push(e.b); adj.get(e.b)?.push(e.a); }
  // lapisan: BFS dari router/firewall (kalau tidak ada: switch dengan tetangga terbanyak)
  const isEnd = x => x.kind === 'pc' || x.kind === 'srv';
  let roots = nodes.filter(x => x.kind === 'rt' || x.kind === 'fw');
  if (!roots.length) { const sw = nodes.filter(x => !isEnd(x)).sort((a, b) => adj.get(b.id).length - adj.get(a.id).length); roots = sw.slice(0, 1); }
  const depth = new Map(roots.map(x => [x.id, 0])), q = roots.map(x => x.id);
  while (q.length) { const id = q.shift(); for (const y of adj.get(id)) if (!depth.has(y) && !isEnd(byId.get(y))) { depth.set(y, depth.get(id) + 1); q.push(y); } }
  const maxNet = Math.max(0, ...[...depth.values()]);
  for (const x of nodes) if (!depth.has(x.id)) depth.set(x.id, isEnd(x) ? maxNet + 1 : 0);
  for (const x of nodes) if (isEnd(x)) depth.set(x.id, maxNet + 1);
  const layers = []; for (const x of nodes) (layers[depth.get(x.id)] ??= []).push(x);
  const L = layers.filter(Boolean);
  // urutkan tiap lapisan mengikuti posisi tetangga di lapisan atasnya
  const pos = new Map();
  L.forEach((row, li) => {
    if (li > 0) row.sort((a, b) => { const bc = x => { const ps = adj.get(x.id).map(y => pos.get(y)).filter(v => v != null); return ps.length ? ps.reduce((s, v) => s + v, 0) / ps.length : 1e9; }; return bc(a) - bc(b); });
    row.forEach((x, i) => pos.set(x.id, (i + 0.5) / row.length));
  });
  const NW = 150, NH = 54, GX = 60, GY = 110, PAD = 60;
  const sameTop = edges.some(e => depth.get(e.a) === 0 && depth.get(e.b) === 0), TOP = sameTop ? 170 : 96;
  const W = Math.max(900, Math.max(...L.map(r => r.length)) * (NW + GX) + PAD * 2), H = TOP + L.length * (NH + GY) - GY + PAD + 70;
  const c = document.createElement('canvas'), S = 2; c.width = W * S; c.height = H * S;
  const g = c.getContext('2d'); g.scale(S, S);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#111827'; g.font = 'bold 22px Segoe UI, sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(LAB.lab.name, PAD, 44);
  g.fillStyle = '#6b7280'; g.font = '13px Segoe UI, sans-serif';
  g.fillText(t('{n} perangkat · {k} kabel · {d}', { n: LAB.nodes.length, k: edges.length, d: new Date().toLocaleString() }), PAD, 66);
  const xy = new Map();
  L.forEach((row, li) => { const span = row.length * (NW + GX) - GX, x0 = (W - span) / 2; row.forEach((x, i) => xy.set(x.id, [x0 + i * (NW + GX) + NW / 2, TOP + li * (NH + GY) + NH / 2])); });
  const hex = v => '#' + v.toString(16).padStart(6, '0');
  // kabel + nama port di dekat ujung
  // kabel antar perangkat di lapisan yang sama digambar melengkung di atas kotak, supaya tidak menembus perangkat lain
  // titik keluar lengkung disebar di sisi atas kotak: yang ke kiri di kiri, yang ke kanan di kanan, yang jauh di dalam (bersarang)
  const arcOff = new Map();
  for (const x of nodes) {
    const [px] = xy.get(x.id);
    const mine = edges.filter(e => (e.a === x.id || e.b === x.id) && Math.abs(xy.get(e.a)[1] - xy.get(e.b)[1]) < 1)
      .map(e => ({ e, dx: xy.get(e.a === x.id ? e.b : e.a)[0] - px }));
    const order = [...mine.filter(m => m.dx < 0).sort((a, b) => b.dx - a.dx), ...mine.filter(m => m.dx > 0).sort((a, b) => b.dx - a.dx)];
    order.forEach((m, i) => arcOff.set(`${x.id}|${edges.indexOf(m.e)}`, order.length === 1 ? 0 : (-0.36 + 0.72 * i / (order.length - 1)) * NW));
  }
  for (const [ei, e] of edges.entries()) {
    let [x1, y1] = xy.get(e.a), [x2, y2] = xy.get(e.b);
    const arc = Math.abs(y1 - y2) < 1;
    if (arc) { x1 += arcOff.get(`${e.a}|${ei}`) || 0; x2 += arcOff.get(`${e.b}|${ei}`) || 0; }
    const dx = Math.abs(x2 - x1);
    const P = arc
      ? (() => { const ya = y1 - NH / 2, h = Math.min(75, 24 + dx * 0.12), cx = (x1 + x2) / 2, cy = ya - h * 2;
          return u => [(1 - u) ** 2 * x1 + 2 * (1 - u) * u * cx + u * u * x2, (1 - u) ** 2 * ya + 2 * (1 - u) * u * cy + u * u * ya]; })()
      : u => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u];
    g.strokeStyle = hex(cableColor(e.net)); g.lineWidth = 3; g.beginPath();
    for (let k = 0; k <= 40; k++) { const [x, y] = P(k / 40); k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.font = '11px Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const d = Math.hypot(x2 - x1, y2 - y1) || 1, k = arc ? Math.min(0.3, 34 / dx) : Math.min(0.42, (NH / 2 + 16) / d * 1.25);
    for (const [lbl, u] of [[e.ai, k], [e.bi, 1 - k]]) {
      if (!lbl) continue;
      const [lx, ly] = P(u), w = g.measureText(lbl).width + 8;
      g.fillStyle = '#ffffff'; g.fillRect(lx - w / 2, ly - 8, w, 16); g.fillStyle = '#374151'; g.fillText(lbl, lx, ly);
    }
  }
  const STY = { rt: ['#e8f1fd', '#2f80ed', 'ROUTER'], fw: ['#fdecea', '#c9372c', 'FIREWALL'], sw: ['#eef7ee', '#2e8b57', 'SWITCH'], pc: ['#fff8e1', '#b7791f', 'PC'], srv: ['#f3eefc', '#7e57c2', 'SERVER'], net: ['#f3f4f6', '#6b7280', 'NETWORK'] };
  for (const x of nodes) {
    const [cx, cy] = xy.get(x.id), [bg, fg, tag] = STY[x.kind];
    g.fillStyle = bg; g.strokeStyle = fg; g.lineWidth = 2;
    g.beginPath(); g.roundRect(cx - NW / 2, cy - NH / 2, NW, NH, x.kind === 'net' ? NH / 2 : 8); g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fg; g.font = 'bold 10px Segoe UI, sans-serif'; g.fillText(tag, cx, cy - 12);
    g.fillStyle = '#111827'; g.font = 'bold 14px Segoe UI, sans-serif';
    let lbl = x.label; while (g.measureText(lbl).width > NW - 14 && lbl.length > 4) lbl = lbl.slice(0, -2) + '…';
    g.fillText(lbl, cx, cy + 8);
  }
  // legenda warna
  g.textAlign = 'left'; g.font = '12px Segoe UI, sans-serif';
  const legend = colorMode === 'func' ? Object.values(FUNC).map(f => [f.c, t(f.l)]) : [];
  let lx = PAD; const ly = H - 34;
  for (const [col, l] of legend) { g.fillStyle = hex(col); g.fillRect(lx, ly - 4, 22, 5); g.fillStyle = '#374151'; g.fillText(l, lx + 28, ly); lx += g.measureText(l).width + 64; }
  g.fillStyle = '#9ca3af'; g.textAlign = 'right'; g.fillText('PNET 3D', W - PAD, H - 30);
  c.toBlob(b => { download(`${fileBase()}-diagram.png`, b); toast(t('Diagram diekspor ke PNG'), 'ok'); }, 'image/png');
}

// ------------------------------------------------------------------ mode edit rak (geser perangkat)
let editMode = false, moving = null;
const devOf = ud => ud?.dev ?? (ud?.port?.kind === 'dev' ? ud.port.dev : null);
const movePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -FRONT_Z);
const ghostMat = { ok: new THREE.MeshBasicMaterial({ color: 0x3fb950, transparent: true, opacity: 0.35, depthWrite: false }),
                   bad: new THREE.MeshBasicMaterial({ color: 0xf85149, transparent: true, opacity: 0.4, depthWrite: false }) };
const ghost = new THREE.Mesh(new THREE.BoxGeometry(EAR_W + 0.01, U, 0.03), ghostMat.ok);
ghost.visible = false; scene.add(ghost);

// ------------------------------------------------------------------ ruangan, meja kerja, laptop (VPCS)
const DESK_W = 2.0, DESK_D = 0.75, DESK_H = 0.75, DESK_SLOTS = 3, DESK_ROW = 1.5, DESK_Z = 0.15, SLOT_PITCH = 0.62;
const isLaptop = n => n.type === 'vpcs';
const deskKey = (k, s) => `D${k}:${s}`;
const keyOf = p => p.desk !== undefined ? deskKey(p.desk, p.s) : slotKey(p.rack, p.u);
const posOf = d => d.laptop ? { desk: d.desk, s: d.s } : { rack: d.rack, u: d.u };
const slotName = p => p.desk !== undefined ? t('MEJA {d} · posisi {s}', { d: p.desk + 1, s: p.s + 1 }) : `RACK ${rackLetter(p.rack)} U${p.u + 1}`;
let desks = [];
// meja berbaris ke depan (ke arah kamera): x sama, z bertambah per meja
function deskX() { return rackX(racks.length - 1) + 0.3 + 0.45 + DESK_W / 2; }
function deskZ(k) { return DESK_Z + k * DESK_ROW; }
const slotX = s => (s - (DESK_SLOTS - 1) / 2) * SLOT_PITCH;

const MO = {
  wood: new THREE.MeshStandardMaterial({ color: 0xa07850, roughness: 0.55, metalness: 0.05 }),
  woodEdge: new THREE.MeshStandardMaterial({ color: 0x6e4f33, roughness: 0.6 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.6, metalness: 0.2 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x2c4a6e, roughness: 0.95 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.95 }),
  wallStripe: new THREE.MeshStandardMaterial({ color: 0x2f6fb3, roughness: 0.8 }),
  skirting: new THREE.MeshStandardMaterial({ color: 0x5b636c, roughness: 0.7 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.5 }),
  pot: new THREE.MeshStandardMaterial({ color: 0xd7d2c8, roughness: 0.8 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3f8f4a, roughness: 0.8 }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x2f7a3c, roughness: 0.8 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc8262b, roughness: 0.4, metalness: 0.2 }),
  rug: new THREE.MeshStandardMaterial({ color: 0x5f6f82, roughness: 1 }),
  laptop: new THREE.MeshStandardMaterial({ color: 0xb9c0c7, roughness: 0.35, metalness: 0.8 }),
  keys: new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.7 }),
};
const cyl = (rt, rb, h, m, seg = 20) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); x.castShadow = x.receiveShadow = true; return x; };

// --- ruangan (statis): dinding, AC, jam, layar NOC, tanaman, APAR, karpet area kerja
const roomGroup = new THREE.Group(); scene.add(roomGroup);
let clockTex = null, clockCtx = null;
function drawClock() {
  if (!clockCtx) return;
  const g = clockCtx, S = 256, c = S / 2, now = new Date();
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#fbfbfa'; g.beginPath(); g.arc(c, c, 120, 0, 7); g.fill();
  g.lineWidth = 10; g.strokeStyle = '#2b2f34'; g.stroke();
  g.fillStyle = '#2b2f34';
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(c + Math.sin(a) * 98 - 3, c - Math.cos(a) * 98 - 8, 6, 16); }
  const hand = (a, len, w) => { g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len); g.stroke(); };
  const h = now.getHours() % 12, m = now.getMinutes();
  hand((h + m / 60) / 12 * Math.PI * 2, 60, 9); hand(m / 60 * Math.PI * 2, 92, 6);
  clockTex.needsUpdate = true;
}
function buildRoom() {
  const backZ = -1.3, W = 9.6;
  const wall = box(W, 3, 0.1, MO.wall); wall.position.set(0, 1.5, backZ - 0.05); roomGroup.add(wall);
  for (const sx of [-1, 1]) { const w = box(0.1, 3, 6, MO.wall); w.position.set(sx * 4.8, 1.5, backZ + 3); roomGroup.add(w); }
  const skirt = box(W, 0.1, 0.02, MO.skirting); skirt.position.set(0, 0.05, backZ + 0.01); roomGroup.add(skirt);
  const stripe = box(W, 0.08, 0.012, MO.wallStripe); stripe.position.set(0, 1.0, backZ + 0.006); roomGroup.add(stripe);

  // papan nama ruangan
  const sign = labelMesh('NETWORK LAB · DATA CENTER', 1.3, 0.13, { color: '#ffffff', bg: '#1f4f86', align: 'center' });
  sign.position.set(-0.05, 2.5, backZ + 0.012); roomGroup.add(sign);

  // AC split di dinding
  const ac = new THREE.Group(); ac.position.set(-1.8, 2.45, backZ + 0.13); roomGroup.add(ac);
  const acBody = box(0.9, 0.28, 0.22, MO.white); ac.add(acBody);
  const vent = box(0.8, 0.03, 0.01, MO.skirting); vent.position.set(0, -0.1, 0.112); ac.add(vent);
  const acLed = box(0.012, 0.006, 0.004, M.ledOn); acLed.position.set(0.36, 0.06, 0.112); ac.add(acLed);

  // jam dinding
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; clockCtx = cv.getContext('2d');
  clockTex = new THREE.CanvasTexture(cv); clockTex.colorSpace = THREE.SRGBColorSpace;
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.17, 40), new THREE.MeshBasicMaterial({ map: clockTex, transparent: true }));
  clock.position.set(1.05, 2.5, backZ + 0.012); roomGroup.add(clock);
  drawClock(); setInterval(drawClock, 30000);

  // layar NOC di dinding
  const nc = document.createElement('canvas'); nc.width = 640; nc.height = 360; const ng = nc.getContext('2d');
  ng.fillStyle = '#0b1420'; ng.fillRect(0, 0, 640, 360);
  ng.fillStyle = '#4aa3ff'; ng.font = 'bold 30px Segoe UI, sans-serif'; ng.fillText('NOC · PNETLab', 24, 46);
  ng.font = '20px Consolas, monospace';
  const rows = [['CORE', '#3fb950'], ['DISTRIBUTION', '#3fb950'], ['ACCESS', '#d29922'], ['FIREWALL', '#3fb950'], ['WAN', '#3fb950']];
  rows.forEach(([t, c], i) => { ng.fillStyle = c; ng.beginPath(); ng.arc(36, 92 + i * 40, 8, 0, 7); ng.fill(); ng.fillStyle = '#c9d6e2'; ng.fillText(t, 56, 99 + i * 40); });
  ng.strokeStyle = '#4aa3ff'; ng.lineWidth = 3; ng.beginPath();
  for (let x = 0; x <= 260; x += 10) ng.lineTo(340 + x, 250 - Math.abs(Math.sin(x / 23)) * 90 - (x % 30));
  ng.stroke(); ng.strokeStyle = '#26384d'; ng.strokeRect(330, 120, 280, 160);
  const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace;
  const tv = new THREE.Group(); tv.position.set(2.3, 1.75, backZ + 0.04); roomGroup.add(tv);
  tv.add(box(1.14, 0.66, 0.05, MO.dark));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.6), new THREE.MeshBasicMaterial({ map: nt })); scr.position.z = 0.026; tv.add(scr);

  // tanaman pot
  const plant = (x, z, s = 1) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); roomGroup.add(g);
    const pot = cyl(0.16, 0.12, 0.34, MO.pot); pot.position.y = 0.17; g.add(pot);
    const soil = cyl(0.15, 0.15, 0.01, MO.dark); soil.position.y = 0.335; g.add(soil);
    for (let i = 0; i < 9; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.55, 6), i % 2 ? MO.leaf : MO.leaf2);
      const a = i / 9 * Math.PI * 2; leaf.castShadow = true;
      leaf.position.set(Math.sin(a) * 0.06, 0.58, Math.cos(a) * 0.06);
      leaf.rotation.set(Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45); g.add(leaf);
    }
  };
  plant(-1.25, -0.9); plant(4.2, -0.9, 1.15); plant(-3.6, 0.8, 0.9);

  // APAR (alat pemadam) + tanda
  const ext = new THREE.Group(); ext.position.set(-0.95, 0, -1.12); roomGroup.add(ext);
  const tank = cyl(0.07, 0.07, 0.5, MO.red); tank.position.y = 0.3; ext.add(tank);
  const top = cyl(0.03, 0.05, 0.08, MO.dark); top.position.y = 0.59; ext.add(top);
  const es = labelMesh(t('APAR'), 0.16, 0.06, { color: '#fff', bg: '#c8262b', align: 'center' }); es.name = 'apar'; es.position.set(-0.95, 0.9, backZ + 0.012); roomGroup.add(es);

  // karpet area kerja
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MO.rug); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.002; rug.receiveShadow = true;
  rug.name = 'rug'; roomGroup.add(rug);
}
buildRoom();
roomGroup.visible = !ISO;

// --- meja kerja (lebar, tanpa kursi supaya port laptop mudah diklik)
const M_DESK_PRO = { top: new THREE.MeshStandardMaterial({ color: 0x2b3037, roughness: 0.55, metalness: 0.1 }),
  edge: new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.5 }), leg: new THREE.MeshStandardMaterial({ color: 0x3b424b, roughness: 0.4, metalness: 0.7 }) };
const M_GROMMET = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.6 });
const M_GROMMET_RIM = new THREE.MeshStandardMaterial({ color: 0x5a616a, roughness: 0.35, metalness: 0.8 });
const GROM_DX = -0.205, GROM_Z = -DESK_D / 2 + 0.07;   // lubang kabel di belakang kiri tiap posisi laptop
function buildDesk(k) {
  const g = new THREE.Group(); g.position.set(deskX(k), 0, deskZ(k)); scene.add(g);
  const MOW = PRO ? { wood: M_DESK_PRO.top, woodEdge: M_DESK_PRO.edge, metal: M_DESK_PRO.leg } : MO;
  for (let s = 0; s < DESK_SLOTS; s++) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 8, 28), M_GROMMET_RIM); rim.rotation.x = Math.PI / 2; rim.position.set(slotX(s) + GROM_DX, DESK_H + 0.001, GROM_Z); g.add(rim);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.027, 28), M_GROMMET); hole.rotation.x = -Math.PI / 2; hole.position.set(slotX(s) + GROM_DX, DESK_H + 0.0008, GROM_Z); g.add(hole);
  }
  const top = box(DESK_W, 0.03, DESK_D, MOW.wood); top.position.y = DESK_H - 0.015; g.add(top);
  const edge = box(DESK_W, 0.03, 0.006, MOW.woodEdge); edge.position.set(0, DESK_H - 0.015, DESK_D / 2); g.add(edge);
  for (const sx of [-1, 1]) {   // kaki panel samping
    const side = box(0.04, DESK_H - 0.03, DESK_D - 0.06, MOW.metal); side.position.set(sx * (DESK_W / 2 - 0.04), (DESK_H - 0.03) / 2, 0); g.add(side);
  }
  const modesty = box(DESK_W - 0.1, 0.35, 0.02, MOW.metal); modesty.position.set(0, DESK_H - 0.25, -DESK_D / 2 + 0.05); g.add(modesty);
  const tray = box(DESK_W - 0.12, 0.012, 0.1, MO.dark); tray.position.set(0, DESK_H - 0.12, -DESK_D / 2 + 0.11); g.add(tray);   // tray kabel bawah meja
  const plate = labelMesh(t('MEJA {n}', { n: k + 1 }), 0.16, 0.026, { color: '#fff', bg: '#2b3440', align: 'center' }); plate.position.set(DESK_W / 2 - 0.15, DESK_H - 0.015, DESK_D / 2 + 0.004); g.add(plate);
  g.userData.k = k;
  return g;
}

// --- laptop (VPCS)
function drawLaptopScreen(dev) {
  const { ctx: g, tex } = dev.screen, W = 512, H = 320, n = dev.node;
  g.fillStyle = n.running ? '#05080a' : '#1a1d21'; g.fillRect(0, 0, W, H);
  if (n.running) {
    g.fillStyle = '#3fb950'; g.font = 'bold 30px Consolas, monospace'; g.fillText(n.name, 22, 46);
    g.font = '24px Consolas, monospace'; g.fillStyle = '#9fe3a8';
    g.fillText('Welcome to Virtual PC', 22, 96);
    g.fillText(`telnet :${n.port}`, 22, 132);
    g.fillText('VPCS> _', 22, 200);
    g.fillStyle = '#4aa3ff'; g.font = '20px Segoe UI, sans-serif'; g.fillText(t('klik layar untuk membuka console'), 22, 290);
  } else {
    g.fillStyle = '#5b6570'; g.font = 'bold 30px Segoe UI, sans-serif'; g.textAlign = 'center';
    g.fillText(n.name, W / 2, H / 2 - 8); g.font = '20px Segoe UI, sans-serif'; g.fillText(t('mati · tekan tombol power'), W / 2, H / 2 + 28);
    g.textAlign = 'left';
  }
  tex.needsUpdate = true;
  const was = dev.screen.running; dev.screen.running = n.running;
  if (was !== null && was !== n.running && dev.screen.mat) {   // animasi boot / shutdown
    const m = dev.screen.mat;
    if (n.running) tween(900, e => m.color.setScalar(0.08 + 0.92 * e), { easing: ease.out });
    else tween(500, e => m.color.setScalar(1 - 0.6 * e), { done: () => m.color.setScalar(1) });
  }
}
function buildLaptop(node) {
  const g = new THREE.Group();
  const base = box(0.32, 0.016, 0.22, MO.laptop); base.position.y = 0.008; g.add(base);
  const keys = box(0.28, 0.002, 0.1, MO.keys); keys.position.set(0, 0.017, -0.035); g.add(keys);
  const pad = box(0.09, 0.0015, 0.06, MO.keys); pad.position.set(0, 0.0168, 0.065); g.add(pad);
  const hinge = new THREE.Group(); hinge.position.set(0, 0.016, -0.108); hinge.rotation.x = -0.3; g.add(hinge);
  const lid = box(0.32, 0.21, 0.008, MO.laptop); lid.position.set(0, 0.105, 0); hinge.add(lid);
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: tex });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.296, 0.185), screenMat);
  screen.position.set(0, 0.107, 0.0045); hinge.add(screen);
  // tombol power + LED
  const pbtn = cyl(0.007, 0.007, 0.003, M.btn, 16); pbtn.position.set(0.135, 0.0175, -0.093); g.add(pbtn);
  const led = box(0.006, 0.002, 0.003, M.ledOff); led.position.set(0.118, 0.0172, -0.093); g.add(led);
  const phit = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.03), new THREE.MeshBasicMaterial({ visible: false })); phit.position.set(0.13, 0.02, -0.093); g.add(phit);
  const lbl = labelMesh(node.name, 0.12, 0.012, { color: '#2b3440', align: 'center', font: 'bold' });
  lbl.rotation.x = -Math.PI / 2; lbl.position.set(0, 0.0172, 0.1); g.add(lbl);

  const dev = { node, group: g, pring: led, pbtn, ports: [], laptop: true, desk: 0, s: 0, screen: { ctx: c.getContext('2d'), tex, running: null, mat: screenMat } };
  addPick(phit, { kind: 'power', dev });
  addPick(screen, { kind: 'console', dev });
  addPick(base, { kind: 'device', dev });
  // port ethernet di sisi kiri
  const itf = [...node.interfaces].sort((a, b) => a.id - b.id)[0];
  if (itf) {
    const p = buildPort(g, -0.161, 0.008, { kind: 'dev', nodeId: node.id, ifId: itf.id, ifName: itf.name, networkId: itf.network_id, dev });
    p.group.rotation.y = -Math.PI / 2; p.group.scale.set(0.95, 0.95, 1);
    p.hit.scale.set(3, 2.5, 4);   // area klik port laptop dibuat besar supaya mudah dicolok dari jauh
    dev.ports.push(p); portIndex.set(`${node.id}:${itf.id}`, p);
  }
  drawLaptopScreen(dev);
  deviceIndex.set(node.id, dev);
  return dev;
}
function placeLaptop(dev, k, s) {
  desks[k].add(dev.group);
  dev.group.position.set(slotX(s), DESK_H, 0.04);
  dev.desk = k; dev.s = s;
}
const placeAt = (dev, p) => p.desk !== undefined ? placeLaptop(dev, p.desk, p.s) : placeDevice(dev, p.rack, p.u);
function findFreeDeskSlot(nDesks) {
  for (let k = 0; k < nDesks; k++) for (let s = 0; s < DESK_SLOTS; s++) if (!occupancy.has(deskKey(k, s))) return { desk: k, s };
  return { desk: nDesks, s: 0 };
}
function buildDesks(n) {
  for (const d of desks) scene.remove(d);
  desks = [];
  for (let k = 0; k < n; k++) desks.push(buildDesk(k));
  const rug = roomGroup.getObjectByName('rug');
  const x0 = deskX() - DESK_W / 2 - 0.3, x1 = deskX() + DESK_W / 2 + 0.3;
  const z0 = deskZ(0) - DESK_D / 2 - 0.3, z1 = deskZ(n - 1) + DESK_D / 2 + 0.6;
  rug.scale.set(x1 - x0, z1 - z0, 1); rug.position.set((x0 + x1) / 2, 0.002, (z0 + z1) / 2);
}
const deskPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DESK_H);
function deskSlotFromPointer(ev) {
  pick(ev);
  const p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(deskPlane, p)) return null;
  let best = null, bd = Infinity;
  desks.forEach((d, k) => { for (let s = 0; s < DESK_SLOTS; s++) { const dd = Math.hypot(p.x - (d.position.x + slotX(s)), p.z - d.position.z); if (dd < bd) { bd = dd; best = { desk: k, s }; } } });
  return best;
}
const ghostLap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.24), ghostMat.ok); ghostLap.visible = false; scene.add(ghostLap);
function showGhostAt(p, ok) {
  const m = ok ? ghostMat.ok : ghostMat.bad;
  if (p.desk !== undefined) {
    ghost.visible = false; ghostLap.material = m; ghostLap.visible = true;
    ghostLap.position.set(deskX() + slotX(p.s), DESK_H + 0.015, deskZ(p.desk) + 0.04);   // meja baru pun tampil bayangannya
  } else {
    ghostLap.visible = false; ghost.material = m; ghost.visible = true;
    ghost.position.set(racks[p.rack].position.x, uY(p.u), FRONT_Z + 0.012);
  }
}
function hideGhosts() { ghost.visible = false; ghostLap.visible = false; }


function pickDevice(ev) {
  pick(ev);
  for (const h of ray.intersectObjects(pickables, false)) { const d = devOf(h.object.userData); if (d) return d; }
  return null;
}
function slotFromPointer(ev) {
  pick(ev);
  const p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(movePlane, p)) return null;
  let rack = 0, best = Infinity;
  racks.forEach((g, i) => { const dx = Math.abs(p.x - g.position.x); if (dx < best) { best = dx; rack = i; } });
  const u = Math.max(0, Math.min(RACK_U - 1, Math.round((p.y - 0.06) / U - 0.5)));
  return { rack, u };
}
function setEditMode(on) {
  if (on && designMode) setDesignMode(false);
  editMode = on; cancelDrag();
  $('#btnEdit').textContent = t(on ? '✔ Selesai edit' : '✥ Edit rak');
  $('#btnEdit').classList.toggle('primary', on);
  $('#editBtns').style.display = on ? 'flex' : 'none';
  renderHelp();
}
const HELP_NORMAL = '<b>Klik port kosong</b>, lalu pilih port tujuan di daftar kanan (atau klik di dekat port tujuan) untuk colok kabel · <b>Klik kabel</b> untuk cabut · <b>Klik tombol power</b> untuk start/stop · <b>Klik port CON</b> (biru) / layar laptop untuk console · <b>Klik dua kali</b> perangkat untuk fokus · <b>ping</b> di console = paket berjalan di kabel · <b>Esc</b> batal / kembali · drag = putar, scroll = zoom';
const HELP_EDIT = '<b>Mode edit rak:</b> drag perangkat ke slot lain atau ke rak lain · hijau = slot kosong, merah = terisi · layout tersimpan otomatis di bridge (tidak mengubah PNETLab)';
const HELP_DESIGN = '<b>Mode desain:</b> pilih template di panel kanan, lalu klik slot kosong di rak untuk memasang · klik perangkat untuk memilih/menghapus · setelah itu colok kabel di mode biasa · Esc batal';
function renderHelp() { $('#helpText').innerHTML = t(designMode ? HELP_DESIGN : editMode ? HELP_EDIT : HELP_NORMAL); }

function startMove(dev, ev) {
  const from = posOf(dev);
  moving = { dev, from, to: from, valid: true, shown: false };
  controls.enabled = false;
  renderer.domElement.setPointerCapture(ev.pointerId);
  occupancy.delete(keyOf(from));
  updateMove(ev);
}
function updateMove(ev) {
  const s = moving.dev.laptop ? deskSlotFromPointer(ev) : slotFromPointer(ev); if (!s) return;   // laptop pindah antar-meja
  const valid = !occupancy.has(keyOf(s));
  if (keyOf(s) === keyOf(moving.to) && valid === moving.valid && moving.shown) return;
  moving.to = s; moving.valid = valid; moving.shown = true;
  showGhostAt(s, valid);
  glideTo(moving.dev, s);   // perangkat meluncur ke slot baru, kabel menyusul
  $('#mode').textContent = `${moving.dev.node.name} → ${slotName(s)}${valid ? '' : t(' (terisi)')}`;
  $('#mode').style.display = 'block';
}
function endMove() {
  const { dev, from, to, valid } = moving;
  const dest = valid ? to : from;
  if (keyOf(dest) !== keyOf(posOf(dev))) glideTo(dev, dest, 260); else scheduleCables();
  occupancy.set(keyOf(dest), dev.node.id);
  moving = null; hideGhosts(); controls.enabled = true;
  $('#mode').style.display = 'none';
  if (!valid) toast(t('Slot terisi, perangkat dikembalikan.'), 'err');
  else if (keyOf(dest) !== keyOf(from)) { saveLayout(); toast(`${dev.node.name} → ${slotName(dest)}`, 'ok'); }
}

function glideTo(dev, p, ms = 150) {
  if (dev.glide) { tweens.delete(dev.glide); dev.group.position.copy(dev.glide.target); }
  const prevW = dev.group.getWorldPosition(new THREE.Vector3());
  placeAt(dev, p);
  const target = dev.group.position.clone();
  dev.group.parent.updateWorldMatrix(true, false);
  const start = dev.group.parent.worldToLocal(prevW);
  dev.group.position.copy(start);
  dev.glide = tween(ms, e => dev.group.position.lerpVectors(start, target, e), { easing: ease.out, done: () => { dev.glide = null; scheduleCables(); } });
  dev.glide.target = target;
}
function addRack() {
  if (racks.length >= 8) return toast(t('Maksimal 8 rak.'), 'err');
  layout.racks.push({ title: `RACK ${rackLetter(racks.length)}` });
  rebuildKeepCamera(); saveLayout();
}
function removeLastRack() {
  const last = racks.length - 1;
  if (last < 1) return toast(t('Minimal 1 rak.'), 'err');
  if ([...occupancy.keys()].some(k => k.startsWith(last + ':'))) return toast(t('RACK {r} masih berisi perangkat. Pindahkan dulu.', { r: rackLetter(last) }), 'err');
  layout.racks.pop(); rebuildKeepCamera(); saveLayout();
}
function resetLayout() {
  if (!confirm(t('Kembalikan susunan rak ke posisi otomatis?'))) return;
  layout = { racks: null, devices: {} };
  buildWorld(LAB); saveLayout(); resetCamera(true);   // jangan salin posisi lama (beda dengan rebuildKeepCamera)
}
function rebuildKeepCamera() {
  const devs = {}; for (const [id, d] of deviceIndex) devs[id] = posOf(d);
  layout.devices = { ...layout.devices, ...devs };
  buildWorld(LAB);
}

renderer.domElement.addEventListener('pointermove', ev => {
  if (moving) { updateMove(ev); $('#tip').style.display = 'none'; return; }
  const tip = $('#tip');
  if (designMode) { designHover(ev, tip); return; }
  if (editMode) {
    const d = pickDevice(ev);
    const rt = d ? null : pickRackTitle(ev);
    renderer.domElement.style.cursor = d ? 'grab' : rt !== null ? 'pointer' : '';
    if (rt !== null) { tip.innerHTML = tipFor({ kind: 'rackTitle', rack: rt }); tip.style.display = 'block'; tip.style.left = ev.clientX + 14 + 'px'; tip.style.top = ev.clientY + 14 + 'px'; return; }
    if (d) { tip.innerHTML = `<b>${d.node.name}</b><br><span class="k">${t('{s} — drag untuk pindah', { s: slotName(posOf(d)) })}</span>`; tip.style.display = 'block'; tip.style.left = ev.clientX + 14 + 'px'; tip.style.top = ev.clientY + 14 + 'px'; }
    else tip.style.display = 'none';
    return;
  }
  const hit = pick(ev);
  setHover(hit?.object ?? null);
  if (hit && LAB) { tip.innerHTML = tipFor(hit.object.userData); tip.style.display = 'block'; tip.style.left = ev.clientX + 14 + 'px'; tip.style.top = ev.clientY + 14 + 'px'; }
  else tip.style.display = 'none';
  if (drag) updateDrag(hit, ev);
});
renderer.domElement.addEventListener('pointerdown', ev => {
  downAt = [ev.clientX, ev.clientY];
  if (editMode && ev.button === 0) { const d = pickDevice(ev); if (d) { setHover(null); startMove(d, ev); } }
});
renderer.domElement.addEventListener('pointerup', ev => {
  if (moving) return endMove();
  if (editMode) {
    if (downAt && Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) <= 5) { const rt = pickRackTitle(ev); if (rt !== null) renameRack(rt); }
    return;
  }
  if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 5) return; // itu orbit, bukan klik
  if (designMode) return designClick(ev);
  const hit = pick(ev);
  if (traceMode && hit?.object.userData?.kind !== 'cable' && hit?.object.userData?.kind !== 'port') { const near = cableNear(ev); if (near) return onClick(near.userData); }
  onClick(hit?.object.userData ?? null);
});
addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if (moving) { moving.valid = false; moving.to = moving.from; endMove(); return; }
  if (placing) { setPlacing(null); return; }
  if (drag) { cancelDrag(); return; }
  if (document.activeElement?.closest?.('.conwin, input')) return;
  if (traceMode || traced != null) { setTraceMode(false); return; }
  goBack();
});

// ------------------------------------------------------------------ mode desain (buat lab, tambah/hapus perangkat)
let designMode = false, placing = null, selected = null, templates = [];
function setDesignMode(on) {
  designMode = on;
  if (on && editMode) setEditMode(false);
  cancelDrag(); setPlacing(null); select(null);
  $('#btnDesign').classList.toggle('primary', on);
  $('#btnDesign').textContent = t(on ? '✔ Selesai desain' : '✎ Desain');
  $('#design').style.display = on ? 'block' : 'none';
  syncDevPanel();
  renderHelp();
  if (on) refreshDesignPanel();
}
let dsFolder = null;
async function refreshDesignPanel(folder = dsFolder) {
  $('#dsLab').textContent = LAB?.lab?.file ?? LAB?.lab?.name ?? '-';
  try {
    const l = await api('GET', '/api/labs' + (folder ? `?folder=${encodeURIComponent(folder)}` : ''));
    dsFolder = l.folder;
    $('#dsFolder').textContent = l.folder;
    const sel = $('#dsLabs'); sel.innerHTML = '';
    if (l.folder !== '/') sel.add(new Option(t('📁 .. (folder induk)'), 'dir:' + (l.folder.replace(/\/[^/]+$/, '') || '/')));
    for (const f of l.folders ?? []) sel.add(new Option('📁 ' + f.name, 'dir:' + f.path));
    for (const x of l.labs) sel.add(new Option(x.file, x.path, false, x.path === l.current));
    if (!l.labs.some(x => x.path === l.current)) sel.selectedIndex = -1;
  } catch (e) { toast(t('Daftar lab: {e}', { e: e.message }), 'err'); }
  if (!templates.length) {
    try { templates = await api('GET', '/api/templates'); } catch (e) { toast(t('Katalog: {e}', { e: e.message }), 'err'); }
  }
  renderTemplates();
}
function renderTemplates() {
  const q = $('#dsSearch').value.trim().toLowerCase();
  const list = $('#dsList'); list.innerHTML = '';
  for (const t of templates.filter(t => !q || t.id.toLowerCase().includes(q) || t.label.toLowerCase().includes(q))) {
    const d = document.createElement('div');
    d.innerHTML = '<span></span> <span class="id"></span>';
    d.children[0].textContent = t.label; d.children[1].textContent = t.id;
    if (placing?.template === t.id) d.className = 'sel';
    d.onclick = () => setPlacing(placing?.template === t.id ? null : { template: t.id, label: t.label });
    list.append(d);
  }
  if (!list.children.length) list.innerHTML = `<div class="id">${t('tidak ada template')}</div>`;
}
function setPlacing(p) {
  placing = p; hideGhosts();
  const lap = p?.template === 'vpcs';
  $('#dsHint').textContent = p ? (lap ? t('VPCS jadi laptop: klik posisi kosong di meja. Esc batal.') : t('Klik slot kosong di rak untuk memasang {t}. Esc batal.', { t: p.label })) : t('Pilih template, lalu klik slot kosong di rak (VPCS: di meja).');
  $('#mode').style.display = p ? 'block' : 'none';
  if (p) $('#mode').textContent = lap ? t('Taruh laptop {t} — klik meja (Esc batal)', { t: p.label }) : t('Pasang {t} — klik slot kosong (Esc batal)', { t: p.label });
  renderTemplates();
}
function select(dev) {
  selected = dev;
  const box = $('#dsSel');
  if (!dev) { box.textContent = t('Klik perangkat di rak untuk memilihnya.'); return; }
  const n = dev.node, isIol = n.type === 'iol', fixedIf = n.type === 'vpcs';
  const ethNow = n.ethernet || (isIol ? Math.ceil(n.interfaces.length / 4) : n.interfaces.length);
  box.innerHTML = `<div><b></b></div><div class="meta"></div>
    <label>${t('Nama perangkat')}</label><div class="row"><input id="dsEdName" maxlength="40"><button id="dsEdNameBtn">${t('Ganti nama')}</button></div>
    <label id="dsEdEthL"></label><div class="row"><input id="dsEdEth" type="number" min="1" style="flex:none;width:70px"><span id="dsEdEthHint" class="meta" style="flex:1;align-self:center"></span><button id="dsEdEthBtn">${t('Terapkan')}</button></div>
    <div class="row"><button class="danger" id="dsDel">${t('Hapus perangkat')}</button></div>`;
  box.querySelector('b').textContent = n.name;
  box.querySelector('.meta').textContent = `${n.template || n.type} · id ${n.id} · ${slotName(posOf(dev))} · ${t(n.running ? 'MENYALA' : 'mati')} · ${t('{n} interface', { n: n.interfaces.length })}`;
  $('#dsEdName').value = n.name;
  $('#dsEdNameBtn').onclick = () => editNode(dev, { name: $('#dsEdName').value.trim() });
  $('#dsEdName').onkeydown = e => { if (e.key === 'Enter') $('#dsEdNameBtn').click(); };
  const eth = $('#dsEdEth');
  if (fixedIf) {
    $('#dsEdEthL').textContent = t('Interface');
    eth.value = 1; eth.disabled = true; $('#dsEdEthBtn').disabled = true;
    $('#dsEdEthHint').textContent = t('VPCS selalu 1 interface');
  } else {
    const max = isIol ? 16 - (n.serial || 0) : 32;
    $('#dsEdEthL').textContent = t(isIol ? 'Jumlah grup port Ethernet (1 grup = 4 port e<grup>/0-3)' : 'Jumlah interface Ethernet');
    eth.max = max; eth.value = ethNow;
    const hint = () => { $('#dsEdEthHint').textContent = isIol ? t('= {n} port', { n: (+eth.value || 0) * 4 }) : ''; };
    eth.oninput = hint; hint();
    $('#dsEdEthBtn').onclick = () => editNode(dev, { ethernet: +eth.value });
  }
  $('#dsDel').onclick = () => deleteNode(dev);
  box.scrollIntoView({ block: 'nearest' });
}
async function editNode(dev, change) {
  const n = dev.node;
  if (change.name !== undefined) {
    if (!/^[A-Za-z0-9_.-]{1,40}$/.test(change.name)) return toast(t('Nama: huruf, angka, _ . - (tanpa spasi, maks 40)'), 'err');
    if (change.name === n.name) return;
    if (!confirm(t('Ganti nama {a} menjadi {b} di PNETLab?\n(Hostname di konfigurasi perangkat tidak ikut berubah.)', { a: n.name, b: change.name }))) return;
  }
  if (change.ethernet !== undefined) {
    if (n.running) return toast(t('{n} masih menyala. Matikan dulu untuk mengubah interface.', { n: n.name }), 'err');
    const now = n.ethernet || 0;
    if (change.ethernet === now) return;
    const unit = t(n.type === 'iol' ? ' grup port' : ' interface');
    const lost = change.ethernet < now ? t('\nInterface yang dikurangi beserta kabelnya akan hilang.') : '';
    if (!confirm(t('Ubah {n}: {a}{u} -> {b}{u}?{l}', { n: n.name, a: now, b: change.ethernet, u: unit, l: lost }))) return;
  }
  try {
    await api('POST', `/api/nodes/${n.id}/edit`, change);
    toast(t(change.name ? 'Nama {n} diperbarui' : 'Interface {n} diperbarui', { n: change.name || n.name }), 'ok');
    await refreshWorld();
    const d = deviceIndex.get(n.id); if (d) select(d);
  } catch (e) { toast(t('Gagal edit: {e}', { e: e.message }), 'err'); }
}
function designHover(ev, tip) {
  if (placing) {
    const s = placingSlot(ev); if (!s) return;
    const free = !occupancy.has(keyOf(s));
    showGhostAt(s, free);
    tip.innerHTML = `<b>${placing.label}</b><br><span class="k">${slotName(s)}${s.desk >= desks.length ? t(' (meja baru)') : ''}${free ? '' : t(' (terisi)')}</span>`;
  } else {
    const d = pickDevice(ev);
    renderer.domElement.style.cursor = d ? 'pointer' : '';
    if (!d) { tip.style.display = 'none'; return; }
    tip.innerHTML = `<b>${d.node.name}</b><br><span class="k">${t('klik untuk memilih')}</span>`;
  }
  tip.style.display = 'block'; tip.style.left = ev.clientX + 14 + 'px'; tip.style.top = ev.clientY + 14 + 'px';
}
// VPCS = laptop -> slot meja (meja terdekat dari kursor); lainnya -> slot rak
function placingSlot(ev) {
  if (placing.template !== 'vpcs') return slotFromPointer(ev);
  const s = deskSlotFromPointer(ev);
  if (s && !occupancy.has(keyOf(s))) return s;
  return findFreeDeskSlot(desks.length);   // semua penuh -> meja baru (desk = desks.length)
}
async function designClick(ev) {
  if (!placing) return select(pickDevice(ev));
  const s = placingSlot(ev); if (!s) return;
  if (occupancy.has(keyOf(s))) return toast(t('Slot terisi, pilih slot lain.'), 'err');
  const name = $('#dsNodeName').value.trim();
  if (name && !/^[A-Za-z0-9_.-]{1,40}$/.test(name)) return toast(t('Nama perangkat: huruf, angka, _ . - (maks 40)'), 'err');
  if (!confirm(t('Tambah {t}{n} ke lab {l} di PNETLab?\n({s})', { t: placing.label, n: name ? ` "${name}"` : '', l: LAB.lab.name, s: slotName(s) }))) return;
  try {
    const pos = s.desk !== undefined ? { left: 700 + s.desk * 200 + s.s * 60, top: 500 } : { left: 120 + s.rack * 260, top: 80 + (RACK_U - s.u) * 30 };
    const r = await api('POST', '/api/nodes/add', { template: placing.template, name: name || undefined, ...pos });
    if (r.id) layout.devices[r.id] = s;
    $('#dsNodeName').value = '';
    toast(t('Perangkat ditambahkan (id {id})', { id: r.id ?? '?' }), 'ok');
    await refreshWorld(); saveLayout();
  } catch (e) { toast(t('Gagal tambah perangkat: {e}', { e: e.message }), 'err'); }
}
async function deleteNode(dev) {
  const n = dev.node;
  if (n.running) return toast(t('{n} masih menyala. Matikan dulu.', { n: n.name }), 'err');
  if (!confirm(t('HAPUS {n} dari lab {l} di PNETLab?\nKabel yang tersambung ikut lepas. Tidak bisa dibatalkan.', { n: n.name, l: LAB.lab.name }))) return;
  try {
    await api('POST', `/api/nodes/${n.id}/delete`);
    delete layout.devices[n.id];
    toast(t('{n} dihapus', { n: n.name }), 'ok'); select(null);
    await refreshWorld(); saveLayout();
  } catch (e) { toast(t('Gagal hapus: {e}', { e: e.message }), 'err'); }
}
async function refreshWorld() {
  const devs = {}; for (const [id, d] of deviceIndex) devs[id] = posOf(d);
  layout.devices = { ...devs, ...layout.devices };
  LAB = await api('GET', '/api/lab');
  $('#labMeta').textContent = labMetaText();
  buildWorld(LAB);
}
async function openLabPath(p) {
  await api('POST', '/api/labs/open', { path: p });
  await loadLab(); if (designMode) refreshDesignPanel();
}
$('#btnDesign').onclick = () => LAB && setDesignMode(!designMode);
$('#dsSearch').oninput = renderTemplates;
$('#dsLabs').onchange = () => { const v = $('#dsLabs').value; if (v.startsWith('dir:')) refreshDesignPanel(v.slice(4)); };
$('#dsOpen').onclick = async () => {
  const p = $('#dsLabs').value; if (!p || p.startsWith('dir:') || p === LAB?.lab?.file) return;
  if (!confirm(t('Buka lab {p}?', { p }))) return;
  try { await openLabPath(p); toast(t('Lab dibuka: {p}', { p }), 'ok'); } catch (e) { toast(t('Gagal buka lab: {e}', { e: e.message }), 'err'); }
};
$('#dsCreate').onclick = async () => {
  const name = $('#dsNewName').value.trim();
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(name)) return toast(t('Nama lab: huruf, angka, _ atau - (maks 60)'), 'err');
  if (!confirm(t('Buat lab baru "{n}" di folder {f} PNETLab dan buka?', { n: name, f: dsFolder || '/' }))) return;
  try {
    const r = await api('POST', '/api/labs/create', { name, folder: dsFolder || undefined });
    $('#dsNewName').value = '';
    toast(t('Lab dibuat: {n}', { n: r.lab ?? name }), 'ok');
    await loadLab(); if (designMode) refreshDesignPanel();
  } catch (e) { toast(t('Gagal buat lab: {e}', { e: e.message }), 'err'); }
};

function renameRack(i) {
  const cur = layout.racks[i]?.title || `RACK ${rackLetter(i)}`;
  const v = prompt(t('Nama rak {r} (kosongkan untuk nama bawaan):', { r: rackLetter(i) }), cur);
  if (v === null) return;
  const name = v.trim().slice(0, 40);
  const def = DEFAULT_RACKS[i]?.title || `RACK ${rackLetter(i)}`;
  layout.racks[i].title = name || def;
  rebuildKeepCamera(); saveLayout();
  toast(t('Rak {r}: {n}', { r: rackLetter(i), n: layout.racks[i].title }), 'ok');
}
function pickRackTitle(ev) {
  pick(ev);
  for (const h of ray.intersectObjects(pickables, false)) if (h.object.userData?.kind === 'rackTitle') return h.object.userData.rack;
  return null;
}
function onClick(ud) {
  if (ud?.kind === 'rackTitle' && !drag) return renameRack(ud.rack);
  if (drag) {
    if (ud?.kind === 'port' && ud.port.kind === 'dev' && ud.port !== drag.from) return finishDrag(ud.port);
    if (drag.snap) return finishDrag(drag.snap);   // magnet: klik di dekat port tujuan
    return cancelDrag();
  }
  if (traceMode) {
    const id = ud?.kind === 'cable' ? ud.net?.id : ud?.kind === 'port' ? (ud.port.kind === 'patch' ? ud.port.networkId : ud.port.networkId || null) : null;
    if (ud?.kind === 'port' && !id) toast(t('{d} {p} belum terhubung.', { d: ud.port.dev?.node.name ?? 'Patch', p: ud.port.ifName }));
    return traceNet(id ?? null);
  }
  if (!ud) return;
  if (ud.kind === 'port') {
    const p = ud.port;
    if (p.kind === 'patch') return toast(t('Patch panel hanya tampilan di PoC ini.'));
    if (p.networkId > 0) return toast(t('{d} {p} sudah terpakai. Klik kabelnya untuk cabut.', { d: p.dev.node.name, p: p.ifName }));
    return startDrag(p);
  }
  if (ud.kind === 'cable') return unplug(ud);
  if (ud.kind === 'power') return power(ud.dev);
  if (ud.kind === 'console') return openConsole(ud.dev);
}

// --- colok kabel
const dragPlane = new THREE.Plane();
function startDrag(port) {
  const a = portWorld(port);
  dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), a.clone().add(new THREE.Vector3(0, 0, 0.12)));
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x4aa3ff, emissive: 0x1d4f8f, transparent: true, opacity: 0.85 }));
  scene.add(mesh);
  drag = { from: port, a, mesh, snap: null };
  $('#mode').textContent = t('Colok dari {d} {p} — pilih port di daftar kanan, atau klik dekat port tujuan (Esc batal)', { d: port.dev.node.name, p: port.ifName });
  $('#mode').style.display = 'block';
  showPortPicker(port);
}
// port kosong yang boleh jadi tujuan (bukan perangkat yang sama)
const freeTargets = from => [...portIndex.values()].filter(p => p.kind === 'dev' && p !== from && p.dev !== from.dev && !(p.networkId > 0));
function setSnap(p) {   // magnet: sorot port tujuan
  if (drag.snap === p) return;
  if (drag.snap && hovered?.userData?.port !== drag.snap) drag.snap.rim.material = M.socketRim;
  drag.snap = p;
  if (p) p.rim.material = hiliteRim;
}
function previewTo(b) {
  drag.mesh.geometry.dispose();
  drag.mesh.geometry = new THREE.TubeGeometry(cableCurve(drag.a, b), 48, 0.0028, 8, false);
}
const SNAP_PX = 42;
function updateDrag(hit, ev) {
  if (drag.pickerHover) return;            // sedang menyorot port lewat daftar
  let b, target = null;
  const ud = hit?.object.userData;
  if (ud?.kind === 'port' && ud.port.kind === 'dev' && ud.port !== drag.from && !(ud.port.networkId > 0)) target = ud.port;
  else if (ev) {                           // magnet: port kosong terdekat dari kursor (jarak di layar)
    const r = renderer.domElement.getBoundingClientRect();
    let best = SNAP_PX;
    for (const p of freeTargets(drag.from)) {
      const v = portWorld(p).project(camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - ev.clientX, (1 - v.y) / 2 * r.height + r.top - ev.clientY);
      if (d < best) { best = d; target = p; }
    }
  }
  setSnap(target);
  if (target) b = portWorld(target);
  else if (!ray.ray.intersectPlane(dragPlane, (b = new THREE.Vector3()))) return;
  previewTo(b);
}
function cancelDrag() {
  if (!drag) return;
  setSnap(null);
  scene.remove(drag.mesh); drag.mesh.geometry.dispose(); drag.mesh.material.dispose();
  drag = null; $('#mode').style.display = 'none';
  hidePortPicker();
}
// --- menu pilih port tujuan (tanpa harus membidik port kecil di 3D)
function showPortPicker(from) {
  const box = $('#portPick'), list = $('#ppList');
  $('#ppFrom').textContent = `${from.dev.node.name} ${from.ifName}`;
  const groups = new Map();
  for (const p of freeTargets(from)) { if (!groups.has(p.dev)) groups.set(p.dev, []); groups.get(p.dev).push(p); }
  // router/switch dulu (urut rak & dari atas), lalu laptop/host
  const devs = [...groups.keys()].sort((a, b) => (a.laptop - b.laptop) || ((a.rack ?? 0) - (b.rack ?? 0)) || ((b.u ?? 0) - (a.u ?? 0)) || ((a.desk ?? 0) - (b.desk ?? 0)) || ((a.s ?? 0) - (b.s ?? 0)));
  list.innerHTML = '';
  if (!devs.length) list.innerHTML = `<div class="meta">${t('Tidak ada port kosong.')}</div>`;
  for (const d of devs) {
    const row = document.createElement('div'); row.className = 'pp-dev';
    const name = document.createElement('div'); name.className = 'pp-name';
    name.innerHTML = `<b></b><span class="meta"></span>`;
    name.querySelector('b').textContent = d.node.name;
    name.querySelector('.meta').textContent = ` ${slotName(posOf(d))}${d.node.running ? ' · ON' : ''}`;
    row.append(name);
    const ports = document.createElement('div'); ports.className = 'pp-ports';
    for (const p of groups.get(d).sort((a, b) => a.ifName.localeCompare(b.ifName, undefined, { numeric: true }))) {
      const btn = document.createElement('button'); btn.textContent = p.ifName;
      btn.onmouseenter = () => { if (!drag) return; drag.pickerHover = true; setSnap(p); previewTo(portWorld(p)); };
      btn.onmouseleave = () => { if (!drag) return; drag.pickerHover = false; };
      btn.onclick = () => { if (drag) { drag.pickerHover = false; finishDrag(p); } };
      ports.append(btn);
    }
    row.append(ports); list.append(row);
  }
  $('#ppSearch').value = '';
  box.style.display = 'block';
  syncDevPanel();
}
function hidePortPicker() { $('#portPick').style.display = 'none'; syncDevPanel(); }
$('#ppSearch').oninput = () => {
  const q = $('#ppSearch').value.trim().toLowerCase();
  for (const row of $('#ppList').querySelectorAll('.pp-dev')) row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
};
$('#ppCancel').onclick = () => cancelDrag();
async function finishDrag(to) {
  const from = drag.from;
  if (to === from) return cancelDrag();
  if (to.networkId > 0) { toast(t('{d} {p} sudah terpakai.', { d: to.dev.node.name, p: to.ifName }), 'err'); return; }
  cancelDrag();
  const label = `${from.dev.node.name} ${from.ifName} ⇄ ${to.dev.node.name} ${to.ifName}`;
  try {
    await api('POST', '/api/links', { src_id: from.nodeId, src_if: from.ifId, dst_id: to.nodeId, dst_if: to.ifId });
    await reloadTopology();
    const netId = portIndex.get(`${from.nodeId}:${from.ifId}`)?.networkId;
    toast(t('Tersambung: {l}', { l: label }), 'ok', netId > 0 ? { label: t('Urungkan'), fn: async () => {
      try {
        const ud = cableGroup.children.find(m => m.userData?.net?.id === netId)?.userData;
        await api('POST', `/api/networks/${netId}/delete`);
        if (ud) await shrinkCable(ud);
        await reloadTopology(); toast(t('Dibatalkan: {l}', { l: label }));
      } catch (e) { toast(t('Gagal membatalkan: {e}', { e: e.message }), 'err'); }
    } } : null);
  } catch (e) { toast(t('Gagal colok: {e}', { e: e.message }), 'err'); }
}

// --- cabut kabel (eksperimental di bridge)
async function unplug(ud) {
  const e = ud.endpoints.map(x => `${nodeName(x.nodeId)} ${ifName(x.nodeId, x.ifId)}`).join('  ⇄  ');
  const p2p = ud.endpoints.length === 2 && ud.net?.id;
  if (!p2p && !confirm(t('Cabut kabel di PNETLab?\n\n{n}\n{e}\n\nIni MENGUBAH topologi lab.', { n: ud.net?.name ?? '', e }))) return;
  const [x, y] = ud.endpoints;
  try {
    if (p2p) await api('POST', `/api/networks/${ud.net.id}/delete`);       // sama seperti UI PNETLab
    else for (const x of ud.endpoints) await api('POST', '/api/unplug', { node_id: x.nodeId, if_id: x.ifId });
    toast(t('Kabel dicabut: {e}', { e }), 'ok', p2p ? { label: t('Urungkan'), fn: async () => {
      try {
        await api('POST', '/api/links', { src_id: x.nodeId, src_if: x.ifId, dst_id: y.nodeId, dst_if: y.ifId });
        await reloadTopology(); toast(t('Dipasang kembali: {e}', { e }), 'ok');
      } catch (err) { toast(t('Gagal memasang kembali: {e}', { e: err.message }), 'err'); }
    } } : null);
    await shrinkCable(ud);
    await reloadTopology();
  } catch (err) { toast(t('Gagal cabut: {e}', { e: err.message }), 'err'); await reloadTopology().catch(() => {}); }
}

function shrinkCable(ud) {   // animasi kabel ditarik keluar sebelum hilang
  const mesh = cableGroup.children.find(m => m.userData === ud);
  if (!mesh) return Promise.resolve();
  const g = mesh.geometry, total = g.index.count;
  for (const t of labelGroup.children) t.visible = false;
  return new Promise(res => tween(420, e => g.setDrawRange(0, Math.floor(total * (1 - e) / 6) * 6), { easing: ease.inOut, done: res }));
}

// --- power
const booting = new Set();   // perangkat yang sedang start/stop -> LED kuning berkedip
function blinkLeds(now) {
  if (!booting.size) return;
  const on = Math.floor(now / 260) % 2 === 0;
  for (const d of booting) d.pring.material = on ? M.ledAmber : M.ledOff;
}
async function power(dev) {
  const n = dev.node, action = n.running ? 'stop' : 'start';
  if (!confirm(t(action === 'start' ? 'Nyalakan {n}?' : 'Matikan {n}?', { n: n.name }))) return;
  dev.wantRunning = action === 'start'; booting.add(dev);
  pressButton(dev);
  try {
    await api('POST', `/api/nodes/${n.id}/${action}`);
    toast(t(action === 'start' ? '{n}: menyala' : '{n}: dimatikan', { n: n.name }), 'ok');
    setTimeout(async () => updateStatus(await api('GET', '/api/nodes')), 2500);
  } catch (e) { booting.delete(dev); toast(`${n.name}: ${e.message}`, 'err'); updateStatus([{ id: n.id, status: n.status }]); }
}
function pressButton(dev) {   // tombol power tertekan sebentar
  const b = dev.pbtn; if (!b) return;
  const z0 = b.userData.z0 ?? (b.userData.z0 = b.position.z), y0 = b.userData.y0 ?? (b.userData.y0 = b.position.y);
  tween(260, (e, k) => { const d = Math.sin(k * Math.PI) * 0.0025; if (dev.laptop) b.position.y = y0 - d * 0.5; else b.position.z = z0 - d; }, { easing: t => t });
}

// --- console: satu jendela per perangkat (bisa banyak sekaligus, digeser, diubah ukuran, disusun)
const consoles = new Map(); // nodeId -> { win, term, fit, ws, node }
let conZ = 30;
function focusConsole(c) {
  c.win.style.zIndex = ++conZ;
  for (const o of consoles.values()) o.win.classList.toggle('active', o === c);
  c.term.focus();
}
// Mode demo: console tiruan (tanpa PNETLab) supaya tampilan multi-jendela bisa dicoba
function fakeConsoleSocket(c) {
  let line = '';
  const ws = { readyState: 1, close() { this.readyState = 3; this.onclose?.(); } };
  const ios = c.node.type === 'iol';
  let cmode = 'exec', curIf = null;
  const P = () => ios ? `\r\n${c.node.name}${cmode === 'exec' ? '' : cmode === 'config' ? '(config)' : '(config-if)'}#` : '\r\nVPCS> ';
  const ipOf = n => n.demoIp ?? (n.demoIp = `10.0.0.${n.id}`);
  const say = (s, ms = 0) => setTimeout(() => ws.readyState === 1 && ws.onmessage?.({ data: s }), ms);
  // demo: ping berhasil kalau tujuan & semua perangkat di jalur menyala
  const reach = dst => {
    const seen = new Set([c.node.id]), q = [c.node];
    while (q.length) {
      const x = q.shift(); if (x === dst) return true;
      for (const i of x.interfaces) if (i.network_id > 0 && !x.demoIf?.[i.name]?.admin)
        for (const y of LAB.nodes) if (!seen.has(y.id) && y.running && y.interfaces.some(j => j.network_id === i.network_id && !y.demoIf?.[j.name]?.admin)) { seen.add(y.id); q.push(y); }
    }
    return false;
  };
  const longIf = n => n.replace(/^e(?:th(?:ernet)?)?\s*(?=\d)/i, 'Ethernet');
  const demoIf = c.node.demoIf ??= {};   // status interface tiruan: { 'e0/1': { admin, mode, vlan } }
  const run = cmd => {
    let m;
    if (ios) {
      if (/^(conf(igure)?\s+t(erminal)?)$/i.test(cmd)) { cmode = 'config'; return say('\r\nEnter configuration commands, one per line.  End with CNTL/Z.' + P()); }
      if (/^(end|exit)$/i.test(cmd) && cmode !== 'exec') { cmode = /^exit$/i.test(cmd) && cmode === 'if' ? 'config' : 'exec'; curIf = null; return say(P()); }
      if (cmode !== 'exec' && (m = cmd.match(/^int(?:erface)?\s+(e(?:th(?:ernet)?)?\s*\d+\/\d+)$/i))) {
        const nm = m[1].toLowerCase().replace(/^e\D*/, 'e');
        if (!c.node.interfaces.some(i => i.name === nm)) return say(`\r\n% Invalid input detected at '^' marker.` + P());
        curIf = nm; cmode = 'if'; return say(P());
      }
      if (cmode === 'if' && (m = cmd.match(/^(no\s+)?shut(?:down)?$/i))) {
        const st = (demoIf[curIf] ??= {}); st.admin = !m[1];
        const peerUp = !st.admin && c.node.interfaces.find(i => i.name === curIf)?.network_id > 0;
        say(P());
        return say(`\r\n*Dec 21 10:00:0${Math.floor(Math.random() * 9)}.123: %LINK-${st.admin ? 5 : 3}-${st.admin ? 'CHANGED' : 'UPDOWN'}: Interface ${longIf(curIf)}, changed state to ${st.admin ? 'administratively down' : peerUp ? 'up' : 'down'}` + P(), 500);
      }
      if (cmode === 'if' && (m = cmd.match(/^switchport\s+mode\s+(trunk|access)$/i))) { (demoIf[curIf] ??= {}).mode = m[1].toLowerCase(); return say(P()); }
      if (cmode === 'if' && (m = cmd.match(/^switchport\s+access\s+vlan\s+(\d+)$/i))) { Object.assign(demoIf[curIf] ??= {}, { mode: 'access', vlan: +m[1] }); return say(P()); }
      if (cmode === 'if' && /^ip\s+address\s/i.test(cmd)) return say(P());
      if (/^(show|sh)\s+(interfaces?|int)\s+status$/i.test(cmd)) {
        const rows = c.node.interfaces.map(i => { const st = demoIf[i.name] || {}, conn = st.admin ? 'disabled' : i.network_id > 0 ? 'connected' : 'notconnect';
          return `${longIf(i.name).replace('Ethernet', 'Et').padEnd(10)}${''.padEnd(19)}${conn.padEnd(13)}${String(st.mode === 'trunk' ? 'trunk' : st.vlan || 1).padEnd(11)}auto   auto unknown`; });
        return say(`\r\n\r\nPort      Name               Status       Vlan       Duplex  Speed Type\r\n${rows.join('\r\n')}` + P());
      }
    }
    if (cmd === 'show ip' && !ios) return say(`\r\nNAME        : ${c.node.name}[demo]\r\nIP/MASK     : ${ipOf(c.node)}/24\r\nGATEWAY     : 0.0.0.0\r\n` + P());
    if (cmd === 'show ip int brief' || cmd === 'sh ip int br') {
      const rows = c.node.interfaces.map((i, k) => { const st = (ios && demoIf[i.name]) || {}, s = st.admin ? 'administratively down' : i.network_id > 0 ? 'up' : 'down';
        return `${longIf(i.name).padEnd(23)}${(k === 0 ? ipOf(c.node) : 'unassigned').padEnd(16)}YES ${k === 0 ? 'manual' : 'unset '} ${s.padEnd(22)}${s === 'up' ? 'up' : 'down'}`; });
      return say(`\r\nInterface              IP-Address      OK? Method Status                Protocol\r\n${rows.join('\r\n')}\r\n` + P());
    }
    if ((m = cmd.match(/^ip\s+(\d+\.\d+\.\d+\.\d+)/)) && !ios) { c.node.demoIp = m[1]; return say(`\r\nPC : ${m[1]} 255.255.255.0\r\n` + P()); }
    if ((m = cmd.match(/^ping\s+(\S+)/))) {
      const dst = LAB.nodes.find(n => ipOf(n) === m[1] || n.name.toLowerCase() === m[1].toLowerCase());
      const ip = dst ? ipOf(dst) : m[1], ok = !!dst && dst !== c.node && reach(dst);
      if (ios) {
        say(`\r\nType escape sequence to abort.\r\nSending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:\r\n`);
        for (let k = 0; k < 5; k++) say(ok ? '!' : '.', 300 + k * 350);
        return say(`\r\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)` + P(), 2200);
      }
      say('\r\n');
      for (let k = 1; k <= 5; k++) say(ok ? `84 bytes from ${ip} icmp_seq=${k} ttl=64 time=${(0.4 + Math.random()).toFixed(3)} ms\r\n` : dst ? `${ip} icmp_seq=${k} timeout\r\n` : `host (${ip}) not reachable\r\n`, k * 650);
      return say(P(), 5 * 650 + 100);
    }
    say((cmd ? `\r\n(demo) ${cmd}\r\n` : '\r\n') + P().replace(/^\r\n/, ''));
  };
  ws.send = buf => {
    for (const ch of new TextDecoder().decode(buf)) {
      if (ch === '\r') { const cmd = line.trim(); line = ''; run(cmd); }
      else if (ch === '\x7f') { if (line) { line = line.slice(0, -1); ws.onmessage?.({ data: '\b \b' }); } }
      else { line += ch; ws.onmessage?.({ data: ch }); }
    }
  };
  setTimeout(() => { ws.onopen?.(); ws.onmessage?.({ data: `\x1b[33m${t('[demo] console tiruan {n}', { n: c.node.name })}\x1b[0m\r\n` }); }, 100);
  return ws;
}
function connectConsole(c) {
  c.ws?.close();
  if (DEMO) {
    const ws = c.ws = fakeConsoleSocket(c);
    c.win.dataset.state = 'connecting';
    ws.onmessage = e => { c.term.write(e.data); packets.watch(c.node, e.data); ifState.watch(c.node, e.data); };
    ws.onopen = () => { c.win.dataset.state = 'open'; setTimeout(() => ws.send(new TextEncoder().encode('\r')), 200); };
    ws.onclose = () => { if (c.ws === ws) c.win.dataset.state = 'closed'; };
    return;
  }
  const url = new URL(`console?node=${c.node.id}`, location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = c.ws = new WebSocket(url);
  ws.binaryType = 'arraybuffer';
  c.win.dataset.state = 'connecting';
  const dec = new TextDecoder();
  ws.onmessage = e => {
    c.term.write(typeof e.data === 'string' ? e.data : new Uint8Array(e.data));
    const txt = typeof e.data === 'string' ? e.data : dec.decode(e.data, { stream: true });
    packets.watch(c.node, txt); ifState.watch(c.node, txt);
  };
  ws.onopen = () => { c.win.dataset.state = 'open'; setTimeout(() => ws.readyState === 1 && ws.send(new TextEncoder().encode('\r')), 400); };
  ws.onclose = () => { if (c.ws === ws) c.win.dataset.state = 'closed'; };
}
function closeConsole(c) {
  c.ws?.close(); c.ws = null;
  c.ro.disconnect();
  const win = c.win; win.classList.add('closing');
  setTimeout(() => { c.term.dispose(); win.remove(); }, 160);
  consoles.delete(c.node.id);
  updateConsoleBar();
}
function openConsole(dev) {
  const n = dev.node;
  if (!n.running) return toast(t('{n} belum menyala. Klik tombol power dulu.', { n: n.name }));
  const open = consoles.get(n.id);
  if (open) { open.win.classList.remove('min'); focusConsole(open); return; }

  const win = document.createElement('div');
  win.className = 'conwin hud';
  win.innerHTML = `<div class="bar"><span class="dot"></span><span class="ttl"></span><span class="sub"></span>
      <button data-a="re" title="${t('Sambung ulang')}">↻</button><button data-a="min" title="${t('Kecilkan')}">–</button><button data-a="x" title="${t('Tutup')}">✕</button></div>
    <div class="screen"></div>`;
  win.querySelector('.ttl').textContent = n.name;
  win.querySelector('.sub').textContent = `telnet :${n.port}`;
  const k = consoles.size;
  // posisi awal: kanan layar, bertingkat, supaya rak tetap terlihat
  const W = Math.min(460, innerWidth - 16);
  win.style.width = W + 'px';
  win.style.left = Math.max(8, innerWidth - W - 12 - (k % 6) * 28) + 'px';
  win.style.top = Math.min(innerHeight - 200, 60 + (k % 6) * 28) + 'px';
  $('#consoles').append(win);

  const term = new Terminal({ fontSize: 13, fontFamily: 'Consolas, ui-monospace, monospace', cursorBlink: true, theme: { background: '#000' } });
  const fit = new FitAddon.FitAddon(); term.loadAddon(fit); term.open(win.querySelector('.screen'));
  const c = { win, term, fit, ws: null, node: n };
  c.ro = new ResizeObserver(() => { if (!win.classList.contains('min')) try { fit.fit(); } catch {} });
  c.ro.observe(win);
  term.onData(d => c.ws?.readyState === 1 && c.ws.send(new TextEncoder().encode(d)));
  consoles.set(n.id, c);

  win.addEventListener('pointerdown', () => focusConsole(c));
  win.querySelector('[data-a="x"]').onclick = e => { e.stopPropagation(); closeConsole(c); };
  win.querySelector('[data-a="re"]').onclick = () => { term.reset(); connectConsole(c); };
  win.querySelector('[data-a="min"]').onclick = e => { e.stopPropagation(); win.classList.toggle('min'); if (!win.classList.contains('min')) requestAnimationFrame(() => fit.fit()); };
  // geser lewat bilah judul
  const bar = win.querySelector('.bar');
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = win.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    bar.setPointerCapture(e.pointerId);
    const mv = ev => {
      win.style.left = Math.max(0, Math.min(innerWidth - 120, ev.clientX - dx)) + 'px';
      win.style.top = Math.max(0, Math.min(innerHeight - 32, ev.clientY - dy)) + 'px';
    };
    const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
  });
  bar.addEventListener('dblclick', e => { if (!e.target.closest('button')) tileConsoles(); });

  connectConsole(c);
  focusConsole(c);
  updateConsoleBar();
}
// Susun semua jendela console berdampingan (grid) di area kanan layar
function tileConsoles() {
  const list = [...consoles.values()]; if (!list.length) return;
  const x0 = innerWidth < 900 ? 8 : 320, y0 = 60, W = innerWidth - x0 - 8, H = innerHeight - y0 - 70;
  const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols);
  const w = Math.floor(W / cols) - 8, h = Math.floor(H / rows) - 8;
  list.forEach((c, i) => {
    c.win.classList.remove('min');
    Object.assign(c.win.style, { left: x0 + (i % cols) * (w + 8) + 'px', top: y0 + Math.floor(i / cols) * (h + 8) + 'px', width: w + 'px', height: h + 'px' });
  });
}
function updateConsoleBar() {
  const n = consoles.size;
  $('#btnTile').style.display = n > 1 ? '' : 'none';
  $('#btnCloseAll').style.display = n > 0 ? '' : 'none';
}
$('#btnTile').onclick = tileConsoles;
$('#btnCloseAll').onclick = () => { for (const c of [...consoles.values()]) closeConsole(c); };

// ------------------------------------------------------------------ loop
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  camera.fov = ISO ? (w < 700 ? 34 : 24) : (w < 700 ? 60 : 42); camera.updateProjectionMatrix();
  for (const c of consoles.values()) if (!c.win.classList.contains('min')) try { c.fit.fit(); } catch {}
}
addEventListener('resize', resize); resize();
renderer.setAnimationLoop(now => {
  runTweens(now);
  blinkLeds(now);
  packets.update(now);
  pulseTrace(now);
  blinkPortLeds(now);
  controls.update();
  renderer.render(scene, camera);
});

$('#btnReset').onclick = () => resetCamera(true);
$('#btnBack').onclick = goBack;
// --- bahasa (ID / EN)
$('#btnLang').textContent = getLang().toUpperCase();
$('#btnLang').onclick = () => setLang(getLang() === 'id' ? 'en' : 'id');
$('#btnEdit').textContent = t('✥ Edit rak'); $('#btnDesign').textContent = t('✎ Desain');
onLang(l => {
  $('#btnLang').textContent = l.toUpperCase();
  $('#btnView').textContent = t(ISO ? '◇ Isometrik' : '▣ Ruangan');
  $('#btnEdit').textContent = t(editMode ? '✔ Selesai edit' : '✥ Edit rak');
  $('#btnDesign').textContent = t(designMode ? '✔ Selesai desain' : '✎ Desain');
  renderHelp();
  const old = roomGroup.getObjectByName('apar');              // papan APAR di dinding
  if (old) { const es = labelMesh(t('APAR'), 0.16, 0.06, { color: '#fff', bg: '#c8262b', align: 'center' }); es.name = 'apar'; es.position.copy(old.position); roomGroup.remove(old); roomGroup.add(es); }
  for (const b of document.querySelectorAll('.conwin .bar button[data-a]')) b.title = t({ re: 'Sambung ulang', min: 'Kecilkan', x: 'Tutup' }[b.dataset.a]);
  cancelDrag();
  setLabelMode(labelMode); setCableMode(cableMode); setColorMode(colorMode);   // teks tombol + gambar ulang kabel
  setPacketBtn(); applyStyleEnv();
  if (LAB) {
    if (DEMO) { LAB.lab.name = t('DEMO (tanpa PNETLab)'); $('#labName').textContent = LAB.lab.name; }
    if (LAB.nodes.length || LAB.lab.file) { $('#labMeta').textContent = labMetaText(); }
    buildWorld(LAB);                                          // papan meja, layar laptop, daftar perangkat
    if (designMode) { select(null); setPlacing(placing); refreshDesignPanel(); }
  }
  if ($('#login').style.display === 'block') showLogin(true);
});
$('#btnView').onclick = () => setView(!ISO);
$('#btnView').textContent = t(ISO ? '◇ Isometrik' : '▣ Ruangan'); $('#btnView').classList.toggle('on', ISO);
// toolbar bisa dilipat
const setCollapsed = c => { $('#top').classList.toggle('collapsed', c); $('#btnCollapse').textContent = c ? '▸' : '▾'; localStorage.setItem('pnet3d.collapsed', c ? '1' : ''); };
$('#btnCollapse').onclick = () => setCollapsed(!$('#top').classList.contains('collapsed'));
setCollapsed(!!localStorage.getItem('pnet3d.collapsed'));
// bantuan: tampil sekali saat pertama kali, sesudahnya lewat tombol ?
const setHelp = on => { $('#help').style.display = on ? 'block' : 'none'; $('#btnHelp').classList.toggle('on', on); };
$('#btnHelp').onclick = () => setHelp($('#help').style.display !== 'block');
$('#helpClose').onclick = () => setHelp(false);
if (!localStorage.getItem('pnet3d.helpSeen') && !new URLSearchParams(location.search).has('shot')) { setHelp(true); localStorage.setItem('pnet3d.helpSeen', '1'); }

// --- daftar perangkat: cari, fokus kamera, power, console
let devPanelOn = false;
function syncDevPanel() {   // panel lain di kanan (desain, pilih port) didahulukan
  const busy = designMode || $('#portPick').style.display === 'block';
  $('#devPanel').style.display = devPanelOn && !busy ? 'block' : 'none';
  $('#btnDevices').classList.toggle('on', devPanelOn);
}
function setDevPanel(on) { devPanelOn = on; if (on) renderDevList(true); syncDevPanel(); }
$('#btnDevices').onclick = () => setDevPanel(!devPanelOn);
$('#devClose').onclick = () => setDevPanel(false);
$('#devSearch').oninput = () => filterDevList();
function filterDevList() {
  const q = $('#devSearch').value.trim().toLowerCase();
  for (const r of $('#devRows').children) r.style.display = !q || r.dataset.q.includes(q) ? '' : 'none';
}
function devState(d) { return booting.has(d) ? 'boot' : d.node.running ? 'on' : 'off'; }
let devSig = '';
function renderDevList(force = false) {
  if (!devPanelOn) return;
  const sig = [...deviceIndex.values()].map(d => d.node.id + d.node.name + devState(d) + slotName(posOf(d))).join('|');
  if (sig === devSig && !force) return;      // tidak berubah: jangan bangun ulang (hover tetap)
  devSig = sig;
  const devs = [...deviceIndex.values()].sort((a, b) => (a.laptop - b.laptop) || ((a.rack ?? 0) - (b.rack ?? 0)) || ((b.u ?? 0) - (a.u ?? 0)) || ((a.desk ?? 0) - (b.desk ?? 0)) || ((a.s ?? 0) - (b.s ?? 0)));
  const on = devs.filter(d => d.node.running).length;
  $('#devCount').textContent = t('{n} · {on} menyala', { n: devs.length, on });
  const rows = $('#devRows'); rows.innerHTML = '';
  if (!devs.length) rows.innerHTML = `<div class="meta">${t('Belum ada perangkat.')}</div>`;
  for (const d of devs) {
    const r = document.createElement('div'); r.className = 'dv'; r.dataset.st = devState(d);
    r.dataset.q = `${d.node.name} ${d.node.type} ${slotName(posOf(d))}`.toLowerCase();
    r.innerHTML = '<span class="dot"></span><div class="nm"><b></b><span></span></div><button data-a="pw"></button><button data-a="con" title="' + t('Buka console') + '">⌨</button>';
    r.querySelector('b').textContent = d.node.name;
    r.querySelector('.nm span').textContent = `${d.node.type} · ${slotName(posOf(d))}`;
    const pw = r.querySelector('[data-a="pw"]'), con = r.querySelector('[data-a="con"]');
    pw.textContent = '⏻'; pw.title = t(d.node.running ? 'Matikan' : 'Nyalakan'); pw.disabled = booting.has(d);
    con.disabled = !d.node.running;
    r.querySelector('.nm').onclick = () => focusDevice(d);
    r.querySelector('.nm').title = t('Klik untuk fokus kamera ke perangkat ini');
    r.onmouseenter = () => setHoverDev(d); r.onmouseleave = () => setHoverDev(null);
    pw.onclick = () => power(d).then(renderDevList);
    con.onclick = () => openConsole(d);
    rows.append(r);
  }
  filterDevList();
}
renderer.domElement.addEventListener('dblclick', ev => {   // klik dua kali perangkat = kamera fokus ke sana
  if (moving || drag) return;
  const d = pickDevice(ev);
  if (d) focusDevice(d);
});
$('#btnReload').onclick = () => reloadTopology().then(() => toast(t('Topologi dimuat ulang'), 'ok')).catch(e => toast(e.message, 'err'));
$('#btnRetry').onclick = loadLab;
$('#btnEdit').onclick = () => LAB && setEditMode(!editMode);
$('#btnLabels').onclick = () => setLabelMode({ ends: 'mid', mid: 'off', off: 'ends' }[labelMode]);
setLabelMode(labelMode);
$('#btnCables').onclick = () => setCableMode(cableMode === 'tidy' ? 'free' : 'tidy');
setCableMode(cableMode);
$('#btnColor').onclick = () => setColorMode(colorMode === 'func' ? 'net' : 'func');
setColorMode(colorMode);
$('#btnExport').onclick = e => { e.stopPropagation(); const m = $('#exportMenu'); m.style.display = m.style.display === 'block' ? 'none' : 'block'; };
document.addEventListener('click', e => { if (!e.target.closest('#exportMenu')) $('#exportMenu').style.display = 'none'; });
$('#expCsv').onclick = () => { $('#exportMenu').style.display = 'none'; exportCsv(); };
$('#expPng').onclick = () => { $('#exportMenu').style.display = 'none'; exportPng(); };
function setPacketBtn() { $('#btnPackets').textContent = t('Paket: {m}', { m: t(packets.enabled ? 'nyala' : 'mati') }); }
$('#btnPackets').onclick = () => { packets.setEnabled(!packets.enabled); setPacketBtn(); };
setPacketBtn();
$('#btnTrace').onclick = () => setTraceMode(!traceMode);
applyStyleEnv();
$('#btnAddRack').onclick = addRack;
$('#btnDelRack').onclick = removeLastRack;
$('#btnResetLayout').onclick = resetLayout;
renderHelp();
window.__rack = { scene, camera, controls, get lab() { return LAB; }, get racks() { return racks; }, get layout() { return layout; }, portIndex, deviceIndex, occupancy, uY, FRONT_Z, packets, updateStatus, power, ifState, openConsole, exportCsv, exportPng, tipFor }; // debug
loadLab();
