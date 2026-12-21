// Status interface dari output console: link up/down, shutdown, VLAN / trunk, IP.
// Sumber yang dikenali (Cisco IOS/IOL, VPCS):
//   %LINK-3-UPDOWN / %LINK-5-CHANGED / %LINEPROTO-5-UPDOWN      (log saat link berubah)
//   show ip interface brief · show interfaces status · show vlan brief · show interfaces trunk
//   perintah yang diketik di mode config: interface X → shutdown / no shutdown /
//   switchport mode trunk|access / switchport access vlan N / ip address A M
//   VPCS: ip 10.0.0.1/24, show ip
// Data disimpan per lab di localStorage, jadi tetap ada setelah halaman dimuat ulang.

const IP = String.raw`\d{1,3}(?:\.\d{1,3}){3}`;
const IFN = String.raw`(?:[A-Za-z][A-Za-z-]*)\s?\d+(?:\/\d+)*(?:\.\d+)?`;
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b[()][A-Z0-9]|\x1b[=>]/g;

// "Ethernet0/1", "Et0/1", "e0/1", "GigabitEthernet0/0" → "e0/1", "g0/0".  "eth0" (VPCS/Linux) tetap "eth0".
export function normIf(name = '') {
  const s = String(name).trim().toLowerCase().replace(/\s+/g, '');
  if (/^eth\d+$/.test(s)) return s;
  const m = /^([a-z])[a-z-]*([\d/.]+)$/.exec(s);
  return m ? m[1] + m[2] : s;
}

const RX = {
  link: new RegExp(String.raw`%LINK-\d-(?:UPDOWN|CHANGED):\s*Interface\s+(${IFN}),\s*changed state to\s+(administratively down|up|down)`, 'i'),
  proto: new RegExp(String.raw`%LINEPROTO-\d-UPDOWN:\s*Line protocol on Interface\s+(${IFN}),\s*changed state to\s+(up|down)`, 'i'),
  brief: new RegExp(String.raw`^\s*(${IFN})\s+(${IP}|unassigned)\s+(?:YES|NO)\s+\S+\s+(administratively down|up|down)\s+(up|down)`, 'i'),
  status: new RegExp(String.raw`^\s*(${IFN})\s+(?:.*?\s)?(connected|notconnect|disabled|err-disabled|monitoring)\s+(trunk|routed|\d+)\s`, 'i'),
  vlanRow: /^\s*(\d{1,4})\s+(\S+)\s+(active|act\/lshut|suspended|act\/unsup)\s*(.*)$/i,
  vlanCont: new RegExp(String.raw`^\s{20,}((?:${IFN})(?:,\s*${IFN})*)\s*$`, 'i'),
  trunkRow: new RegExp(String.raw`^\s*(${IFN})\s+(?:on|auto|desirable|nonegotiate)\s+\S+\s+trunking`, 'i'),
  cfgIf: new RegExp(String.raw`\(config(?:-if)?\)#\s*int(?:erface)?\s+(${IFN})\s*$`, 'i'),
  cfgExit: /\(config[^)]*\)#\s*(?:exit|end)\s*$|^\S+#\s*$/i,
  cfgShut: /\(config-if\)#\s*(no\s+)?shut(?:down)?\s*$/i,
  cfgMode: /\(config-if\)#\s*(?:no\s+)?switchport\s+mode\s+(trunk|access)\s*$/i,
  cfgVlan: /\(config-if\)#\s*switchport\s+access\s+vlan\s+(\d+)\s*$/i,
  cfgIp: new RegExp(String.raw`\(config-if\)#\s*ip\s+address\s+(${IP})\s+(${IP})`, 'i'),
  vpcsIp: new RegExp(String.raw`^\s*\S*[>#]\s*ip\s+(${IP})(\/\d+)?`, 'i'),
  vpcsShow: new RegExp(String.raw`IP\/MASK\s*:\s*(${IP})(\/\d+)`),
};
const maskBits = m => m.split('.').reduce((a, o) => a + (+o).toString(2).replace(/0/g, '').length, 0);

// Pembaca murni (tanpa DOM/3D): set(ifKey, patch) dipanggil tiap ada info baru.
export function makeIfParser(set) {
  let buf = '', cur = null, vlanCur = null;
  const ports = s => s.split(/,\s*/).map(normIf).filter(Boolean);
  const line = l => {
    let m;
    if ((m = l.match(RX.link))) return set(normIf(m[1]), { state: m[2].toLowerCase() === 'administratively down' ? 'admin' : m[2].toLowerCase() });
    if ((m = l.match(RX.proto))) return set(normIf(m[1]), { proto: m[2].toLowerCase() });
    if ((m = l.match(RX.brief))) {
      const p = { state: m[3].toLowerCase() === 'administratively down' ? 'admin' : m[3].toLowerCase(), proto: m[4].toLowerCase() };
      if (m[2] !== 'unassigned') p.ip = m[2];
      return set(normIf(m[1]), p);
    }
    if ((m = l.match(RX.trunkRow))) return set(normIf(m[1]), { mode: 'trunk' });
    if ((m = l.match(RX.status))) {
      const st = m[2].toLowerCase(), v = m[3].toLowerCase();
      const p = { state: st === 'connected' ? 'up' : st === 'disabled' ? 'admin' : 'down' };
      if (v === 'trunk') p.mode = 'trunk'; else if (v === 'routed') p.mode = 'routed'; else { p.mode = 'access'; p.vlan = +v; }
      return set(normIf(m[1]), p);
    }
    if ((m = l.match(RX.vlanRow))) {
      vlanCur = +m[1];
      if (m[4].trim()) for (const k of ports(m[4].trim())) set(k, { vlan: vlanCur, mode: 'access' });
      return;
    }
    if (vlanCur != null && (m = l.match(RX.vlanCont))) { for (const k of ports(m[1])) set(k, { vlan: vlanCur, mode: 'access' }); return; }
    vlanCur = null;
    if ((m = l.match(RX.cfgIf))) { cur = normIf(m[1]); return; }
    if (cur) {
      if ((m = l.match(RX.cfgShut))) return set(cur, { state: m[1] ? 'up' : 'admin' });
      if ((m = l.match(RX.cfgMode))) return set(cur, { mode: m[1].toLowerCase() });
      if ((m = l.match(RX.cfgVlan))) return set(cur, { vlan: +m[1], mode: 'access' });
      if ((m = l.match(RX.cfgIp))) return set(cur, { ip: m[1], prefix: maskBits(m[2]), mode: 'routed' });
      if (RX.cfgExit.test(l)) cur = null;
    }
    if ((m = l.match(RX.vpcsShow))) return set('eth0', { ip: m[1], prefix: +m[2].slice(1) });
    if ((m = l.match(RX.vpcsIp))) return set('eth0', { ip: m[1], ...(m[2] ? { prefix: +m[2].slice(1) } : {}) });
  };
  return text => {
    buf += text.replace(ANSI, '');
    while (/[^\x08]\x08/.test(buf)) buf = buf.replace(/[^\x08]\x08/, '');
    const parts = buf.split(/\r\n|\n|\r/);
    buf = parts.pop();
    parts.forEach(line);
    if (buf.length > 4000) buf = buf.slice(-2000);
  };
}

// Penyimpanan per lab: Map `${nodeId}:${ifKey}` → { state, proto, ip, prefix, mode, vlan, at }
export function createIfState({ getKey, onChange }) {
  let map = new Map(), key = null;
  const parsers = new Map();
  const load = () => {
    const k = getKey(); if (k === key) return; key = k; parsers.clear();
    try { map = new Map(Object.entries(JSON.parse(localStorage.getItem('pnet3d.if.' + k) || '{}'))); } catch { map = new Map(); }
  };
  let saveT = null;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => localStorage.setItem('pnet3d.if.' + key, JSON.stringify(Object.fromEntries(map))), 300); };
  let changeT = null;
  const changed = () => { if (changeT) return; changeT = requestAnimationFrame(() => { changeT = null; onChange?.(); }); };
  function watch(node, text) {
    load();
    if (!parsers.has(node.id)) parsers.set(node.id, makeIfParser((k, patch) => {
      const id = `${node.id}:${k}`, old = map.get(id) || {};
      const next = { ...old, ...patch, at: Date.now() };
      if (patch.mode === 'trunk' || patch.mode === 'routed') delete next.vlan;
      map.set(id, next); save(); changed();
    }));
    parsers.get(node.id)(text);
  }
  function get(nodeId, ifName) { load(); return map.get(`${nodeId}:${normIf(ifName)}`) || null; }
  function clearNode(nodeId) { load(); for (const k of [...map.keys()]) if (k.startsWith(nodeId + ':')) map.delete(k); save(); changed(); }
  return { watch, get, clearNode };
}
