// Animasi paket ping: output console dibaca, lalu bola cahaya berjalan di kabel 3D.
// Biru = echo request, hijau = reply kembali, merah = gagal (timeout / unreachable).
// Tujuan dikenali dari IP yang terlihat di console (show ip, ip 10.0.0.1/24, ip address …, show ip int brief)
// atau dari nama node. Kalau belum dikenal, paket hanya berjalan sampai perangkat tetangga.

const IP = String.raw`\d{1,3}(?:\.\d{1,3}){3}`;
const RX = {
  ansi: /\x1b\[[0-9;?]*[A-Za-z]|\x1b[()][A-Z0-9]|\x1b[=>]/g,
  cmd: /[>#$]\s*ping\s+(?:-\S+\s+(?:\d+\s+)?)*(\S+)/i,
  vpcsIp: new RegExp(String.raw`[>#]\s*ip\s+(${IP})(?:\/\d+|\s+\d)`, 'i'),
  iosIp: new RegExp(String.raw`ip\s+address\s+(${IP})\s+\d`, 'i'),
  showIp: new RegExp(String.raw`IP\/MASK\s*:\s*(${IP})\/`),
  brief: new RegExp(String.raw`^\s*[A-Za-z][\w/.:-]*\s+(${IP})\s+YES\s`),
  linuxIp: new RegExp(String.raw`inet\s+(${IP})\/\d+`),
  okReply: new RegExp(String.raw`\d+\s+bytes\s+from\s+(${IP}|[\w.-]+)[:\s(]`, 'i'),
  vpcsTimeout: new RegExp(String.raw`(${IP})\s+icmp_seq=\d+\s+timeout`, 'i'),
  unreach: new RegExp(String.raw`host\s+\((${IP})\)\s+not\s+reachable`, 'i'),
  linuxFail: /Destination Host Unreachable|Request timeout for icmp_seq|100% packet loss/i,
  iosSend: new RegExp(String.raw`Sending\s+\d+,\s+\d+-byte\s+ICMP\s+Echos\s+to\s+(${IP}|[\w.-]+)`, 'i'),
  iosEnd: /Success rate is/i,
};

// Pembaca output console (murni, tanpa 3D; bisa diuji di Node). emit(kind, value):
//   ('ping', { target, ok })  ·  ('ip', ip milik perangkat ini)
export function makeParser(emit) {
  let buf = '', ios = null, iosSeen = 0, cmdTarget = null;
  const iosChars = s => {   // hasil ping IOS datang karakter per karakter: ! . U
    const m = s.match(/^[!.U?&]+/); if (!m) return;
    for (const ch of m[0].slice(iosSeen)) emit('ping', { target: ios, ok: ch === '!' });
    iosSeen = m[0].length;
  };
  const line = l => {
    let m;
    if (ios) { iosChars(l); iosSeen = 0; if (RX.iosEnd.test(l)) ios = null; }
    if ((m = l.match(RX.iosSend))) { ios = m[1]; iosSeen = 0; return; }
    if ((m = l.match(RX.cmd))) { cmdTarget = m[1]; return; }
    if ((m = l.match(RX.vpcsIp)) || (m = l.match(RX.iosIp)) || (m = l.match(RX.showIp)) || (m = l.match(RX.brief)) || (m = l.match(RX.linuxIp))) {
      if (!m[1].startsWith('127.') && m[1] !== '0.0.0.0') emit('ip', m[1]);
      return;
    }
    if ((m = l.match(RX.okReply))) return emit('ping', { target: m[1], ok: true });
    if ((m = l.match(RX.vpcsTimeout)) || (m = l.match(RX.unreach))) return emit('ping', { target: m[1], ok: false });
    if (cmdTarget && RX.linuxFail.test(l)) emit('ping', { target: cmdTarget, ok: false });
  };
  return text => {
    buf += text.replace(RX.ansi, '');
    while (/[^\x08]\x08/.test(buf)) buf = buf.replace(/[^\x08]\x08/, '');   // backspace
    const parts = buf.split(/\r\n|\n|\r/);
    buf = parts.pop();
    parts.forEach(line);
    if (buf.length > 4000) buf = buf.slice(-2000);
    if (ios) iosChars(buf);
  };
}

export function createPackets({ THREE, scene, camera, cableGroup, getLab, getKey, toast, t }) {
  let enabled = localStorage.getItem('pnet3d.packets') !== 'off';
  const group = new THREE.Group(); scene.add(group);
  const COLOR = { req: 0x5fd6ff, ok: 0x3fff6a, fail: 0xff4d4d };
  const coreGeo = new THREE.SphereGeometry(0.008, 14, 10), haloGeo = new THREE.SphereGeometry(0.016, 14, 10);
  const live = [];          // paket yang sedang berjalan
  const nextAt = new Map(); // jadwal per perangkat sumber, supaya !!!!! tidak menumpuk
  const hinted = new Set();
  const parsers = new Map();
  let ipMap = new Map(), ipKey = null;

  const loadIps = () => {
    const k = getKey(); if (k === ipKey) return; ipKey = k;
    try { ipMap = new Map(Object.entries(JSON.parse(localStorage.getItem('pnet3d.ip.' + k) || '{}')).map(([ip, id]) => [ip, +id])); }
    catch { ipMap = new Map(); }
  };
  const saveIps = () => localStorage.setItem('pnet3d.ip.' + ipKey, JSON.stringify(Object.fromEntries(ipMap)));

  // ---- graf topologi: perangkat ↔ network
  function neighbours(lab) {
    const byNet = new Map(), adj = new Map();
    for (const n of lab.nodes) for (const i of n.interfaces) if (i.network_id > 0) {
      if (!byNet.has(i.network_id)) byNet.set(i.network_id, new Set());
      byNet.get(i.network_id).add(n.id);
    }
    for (const [net, ids] of byNet) for (const a of ids) for (const b of ids) if (a !== b) {
      if (!adj.has(a)) adj.set(a, []);
      adj.get(a).push({ to: b, net });
    }
    return adj;
  }
  function route(lab, src, dst) {
    const adj = neighbours(lab);
    if (dst == null) { const h = adj.get(src)?.[0]; return h ? [{ from: src, ...h }] : []; }
    const prev = new Map([[src, null]]), q = [src];
    while (q.length) {
      const x = q.shift(); if (x === dst) break;
      for (const h of adj.get(x) || []) if (!prev.has(h.to)) { prev.set(h.to, { from: x, ...h }); q.push(h.to); }
    }
    if (!prev.has(dst)) return null;
    const hops = []; for (let h = prev.get(dst); h; h = prev.get(h.from)) hops.unshift(h);
    return hops;
  }
  // satu hop → potongan kurva kabel (kabel langsung, atau lewat patch panel)
  function segments(hops) {
    const cables = cableGroup.children.filter(m => m.userData?.pkt);
    const segs = [];
    for (const h of hops) {
      const direct = cables.find(m => m.userData.pkt.net === h.net && m.userData.pkt.b != null);
      if (direct) { const p = direct.userData.pkt; segs.push({ curve: p.curve, rev: p.a !== h.from, mesh: direct }); continue; }
      const a = cables.find(m => m.userData.pkt.net === h.net && m.userData.pkt.a === h.from);
      const b = cables.find(m => m.userData.pkt.net === h.net && m.userData.pkt.a === h.to);
      if (a) segs.push({ curve: a.userData.pkt.curve, rev: false, mesh: a });
      if (b) segs.push({ curve: b.userData.pkt.curve, rev: true, mesh: b });
    }
    for (const s of segs) s.len = s.curve.getLength();
    return segs;
  }
  const pointAt = (segs, total, d, out) => {
    d = Math.max(0, Math.min(total, d));
    for (const s of segs) {
      if (d <= s.len || s === segs.at(-1)) { const u = Math.min(1, d / s.len); return s.curve.getPointAt(s.rev ? 1 - u : u, out); }
      d -= s.len;
    }
    return out;
  };

  function makeBall() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: COLOR.req, transparent: true, depthTest: false }));
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: COLOR.req, transparent: true, opacity: 0.33, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    core.renderOrder = halo.renderOrder = 20;
    g.add(halo, core);
    const trail = [0.7, 0.5, 0.32].map(s => {
      const m = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: COLOR.req, transparent: true, opacity: s * 0.8, depthTest: false }));
      m.scale.setScalar(s); m.renderOrder = 19; group.add(m); return m;
    });
    group.add(g);
    return { g, core, halo, trail, color(c) { for (const m of [core, halo, ...trail]) m.material.color.setHex(c); } };
  }
  function flashCables(segs, now) {
    for (const s of segs) if (s.mesh.parent) {
      const m = s.mesh.material;
      if (!m.userData.base) m.userData.base = m.emissive.getHex();
      m.emissive.setHex(COLOR.fail); m.emissiveIntensity = 1;
      s.mesh.userData.flashUntil = now + 650;
      live.push({ flash: s.mesh, t0: now });
    }
  }

  function launch(src, dst, ok, now) {
    const lab = getLab(); if (!lab) return;
    const hops = route(lab, src, dst);
    if (!hops || !hops.length) return;
    const segs = segments(hops); if (!segs.length) return;
    const total = segs.reduce((a, s) => a + s.len, 0);
    const dur = Math.min(2200, Math.max(380, total / 0.9 * 1000));
    const start = Math.max(now, nextAt.get(src) || 0);
    nextAt.set(src, start + 200);
    if (live.filter(p => p.ball).length > 18) return;
    const ball = makeBall(); ball.g.visible = false; ball.trail.forEach(m => { m.visible = false; });
    live.push({ ball, segs, total, dur, start, ok, known: dst != null, phase: 'req' });
  }

  function onPing(srcId, target, ok) {
    if (!enabled) return;
    loadIps();
    const lab = getLab(); if (!lab) return;
    let dst = ipMap.get(target);
    if (dst == null) dst = lab.nodes.find(n => n.name.toLowerCase() === String(target).toLowerCase())?.id;
    if (dst != null && !lab.nodes.some(n => n.id === dst)) dst = undefined;
    if (dst === srcId) return;
    if (dst == null && !hinted.has(target)) {
      hinted.add(target);
      toast(t('Tujuan {ip} belum dikenal. Ketik "show ip" di console perangkat tujuan agar paket digambar sampai tujuan.', { ip: target }));
    }
    launch(srcId, dst ?? null, ok, performance.now());
  }

  function watch(node, text) {
    if (!parsers.has(node.id)) parsers.set(node.id, makeParser((kind, v) => {
      if (kind === 'ip') { loadIps(); if (ipMap.get(v) !== node.id) { ipMap.set(v, node.id); saveIps(); } }
      else onPing(node.id, v.target, v.ok);
    }));
    parsers.get(node.id)(text);
  }

  function update(now) {
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      if (p.flash) {   // kabel berkedip merah lalu kembali
        const k = (now - p.t0) / 650, m = p.flash.material;
        if (k >= 1 || !p.flash.parent) { m.emissive.setHex(m.userData.base ?? 0); m.emissiveIntensity = 1; live.splice(i, 1); }
        else m.emissiveIntensity = (1 - k) * (0.6 + 0.4 * Math.sin(k * 18));
        continue;
      }
      if (now < p.start) continue;
      const { ball } = p;
      let k = (now - p.start) / p.dur;
      // fase: req (maju) → ok: rep (balik)  ·  gagal: pop merah di ujung
      if (p.phase === 'req' && k >= 1) {
        if (p.ok) { p.phase = 'rep'; p.start = now; ball.color(COLOR.ok); k = 0; }
        else { p.phase = 'pop'; p.start = now; ball.color(COLOR.fail); flashCables(p.known ? p.segs.slice(-1) : p.segs, now); k = 0; }
      } else if (p.phase === 'rep' && k >= 1) { p.phase = 'done'; }
      if (p.phase === 'pop') {
        const e = Math.min(1, (now - p.start) / 420);
        ball.g.scale.setScalar(ball.g.scale.x * (1 + e * 0.08));
        ball.core.material.opacity = ball.halo.material.opacity = (1 - e) * 0.9;
        ball.trail.forEach(m => { m.visible = false; });
        if (e >= 1) p.phase = 'done';
      } else if (p.phase !== 'done') {
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const dist = p.phase === 'req' ? e * p.total : (1 - e) * p.total, dir = p.phase === 'req' ? -1 : 1;
        ball.g.visible = true;
        pointAt(p.segs, p.total, dist, ball.g.position);
        const z = Math.min(2.2, Math.max(0.7, ball.g.position.distanceTo(camera.position) / 1.1));   // tetap terlihat dari jauh
        ball.g.scale.setScalar(z);
        ball.halo.scale.setScalar(1 + 0.25 * Math.sin(now / 70));
        ball.trail.forEach((m, j) => { m.visible = true; m.scale.setScalar([0.7, 0.5, 0.32][j] * z); pointAt(p.segs, p.total, dist + dir * (j + 1) * 0.02 * z, m.position); });
      }
      if (p.phase === 'done') {
        for (const m of [ball.core, ball.halo, ...ball.trail]) { m.material.dispose(); m.parent?.remove(m); }
        group.remove(ball.g); live.splice(i, 1);
      }
    }
  }

  function setEnabled(on) {
    enabled = on; localStorage.setItem('pnet3d.packets', on ? 'on' : 'off');
    if (!on) for (const p of live) if (p.ball) p.phase = 'done';
  }
  return { watch, update, setEnabled, get enabled() { return enabled; }, get busy() { return live.some(p => p.ball); }, onPing, ipMap: () => ipMap };
}
