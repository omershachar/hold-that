// Wire protocol between the room server and its clients (the browser, the desktop app, the MCP agent).
// JSON over one WebSocket. The server is authoritative: it steps the world and sends snapshots; a
// client keeps a "mirror" world built from the same config and seed (so stars, armies and soldier ids
// match) and copies each snapshot into it instead of stepping it. No DOM, no renderer.
//
//   client → server   hello {name, token?, v} · list · create {battle, diff, public} · join {code} · side {side}
//                     start · cmd {c} · leave · ping {t}
//   server → client   welcome {id, token, v} · rooms {list} · room {...} · start {config, pilot}
//                     snap {...} · end {result, stats} · error {msg} · pong {t}
import { createWorld, bind, V3 } from '../sim/index.js';

export const PROTOCOL = 1;
export const SNAP_EVERY = 3;            // ticks between snapshots: 20 Hz at the 60 Hz sim
export const MAX_MESSAGE = 16 * 1024;   // client → server; snapshots are bigger and flow the other way
export const ROOM_SIDE_LIMIT = 8;       // humans per side
export const NAME_MAX = 20;

export const cleanName = v => String(v ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, NAME_MAX) || 'Launchie';

const PARTS = ['head', 'torso', 'arms', 'legs'];
const KINDS = ['wall', 'star', 'gate'];
const r3 = v => Math.round(v * 1000) / 1000;
const r4 = v => Math.round(v * 10000) / 10000;

function flagsOf(s) {
  let f = 0; PARTS.forEach((k, i) => { if (s.fr[k]) f |= 1 << i; });
  if (s.full) f |= 16; if (s.disabled) f |= 32; if (s.tucked) f |= 64; if (s.grab) f |= 128; if (s.crawl) f |= 256; if (s.contact) f |= 512;
  return f;
}

// the shared part of a snapshot: every soldier as 11 numbers, plus gates, orders, seats and the result.
// Events are per client (log lines are filtered by side and pilot), so they are added by the caller
export function encodeSnapshot(w) {
  const s = new Array(w.soldiers.length * 11);
  w.soldiers.forEach((m, i) => { const o = i * 11; s[o] = r3(m.pos.x); s[o + 1] = r3(m.pos.y); s[o + 2] = r3(m.pos.z); s[o + 3] = r3(m.vel.x); s[o + 4] = r3(m.vel.y); s[o + 5] = r3(m.vel.z);
    s[o + 6] = r4(m.q.x); s[o + 7] = r4(m.q.y); s[o + 8] = r4(m.q.z); s[o + 9] = r4(m.q.w); s[o + 10] = flagsOf(m); });
  // piloted soldiers also carry what their pilot's HUD needs: the surface they touch, when they went out, fire cooldown
  const pilots = w.pilots.map(p => { const m = p.soldier, c = m.contact;
    return [p.side, m.id, p.connected ? 1 : 0, m.outT ?? -1, c ? KINDS.indexOf(c.kind) : -1, c ? r4(c.n.x) : 0, c ? r4(c.n.y) : 0, c ? r4(c.n.z) : 0, c && c.star ? c.star.i : -1]; });
  const gates = w.gates.map(g => [g.corners.map(Number), g.armed ? 1 : 0]);
  const orders = w.armies.map(a => a.orders ? a.orders.map(o => o.kind) : null);
  const mop = w.armies.map(a => a.mopUp ? a.mopUp.enemy.id : -1);
  return { tick: w.tick, time: r3(w.time), s, pilots, gates, orders, mop, result: w.result, called: w.called };
}

// the config a client needs to build an identical mirror world
export const worldConfig = w => ({ battle: w.battle, diff: w.diffIdx, seed: w.seed, versus: w.versus });
export function createMirror(config) {
  const w = createWorld({ battle: config.battle, diff: config.diff, seed: config.seed, pilots: 0 });
  w.mirror = true; return w;
}

function ensurePilot(w, id, side) {
  let p = w.pilots[id];
  if (!p) { p = w.pilots[id] = { id, side, soldier: null, army: w.armies.find(a => a.side === side && a.commander === 'human'), cmd: null, connected: true,
    stats: { shots: 0, hits: 0, parts: { head: 0, torso: 0, arms: 0, legs: 0 }, kills: 0, absorbed: 0, orders: 0, pushes: 0, selfFreeze: false, friendly: 0, takeovers: 0, maxPush: 0 } }; }
  return p;
}

// copy a snapshot into the mirror. Positions go to s.netPos/netVel; the client's renderer extrapolates
// s.pos from them every frame (see advanceMirror), so motion stays smooth between 20 Hz snapshots
export function applySnapshot(w, snap, nowSec) {
  bind(w);
  const s = snap.s;
  for (let i = 0; i < w.soldiers.length; i++) {
    const m = w.soldiers[i], o = i * 11; if (o + 10 >= s.length) break;
    if (!m.netPos) { m.netPos = V3(); m.netVel = V3(); m.pos.set(s[o], s[o + 1], s[o + 2]); }
    m.netPos.set(s[o], s[o + 1], s[o + 2]); m.netVel.set(s[o + 3], s[o + 4], s[o + 5]); m.vel.copy(m.netVel); m.netT = nowSec;
    m.q.set(s[o + 6], s[o + 7], s[o + 8], s[o + 9]); m.up.set(0, 1, 0).applyQuaternion(m.q); m.fwd.set(0, 0, 1).applyQuaternion(m.q);
    const f = s[o + 10];
    PARTS.forEach((k, j) => { m.fr[k] = !!(f & (1 << j)); });
    m.full = !!(f & 16); m.disabled = !!(f & 32); m.tucked = !!(f & 64); m.grab = !!(f & 128); m.crawl = (f & 256) ? (m.crawl || V3()) : null;
    if (!(f & 512)) m.contact = null; else if (!m.contact) m.contact = { n: V3(0, 0, 1), kind: 'wall', star: null };
    m.pilot = null;
  }
  snap.pilots.forEach(([side, sid, connected, outT, kind, nx, ny, nz, star], id) => {
    const p = ensurePilot(w, id, side), m = w.soldiers[sid]; if (!m) return;
    p.soldier = m; p.connected = !!connected; if (connected) m.pilot = id;
    m.outT = outT >= 0 ? outT : null;
    if (kind >= 0) { if (!m.contact) m.contact = { n: V3(), kind: 'wall', star: null }; m.contact.kind = KINDS[kind]; m.contact.n.set(nx, ny, nz); m.contact.star = star >= 0 ? w.stars[star] : null; }
  });
  w.pilots.length = snap.pilots.length;
  snap.gates.forEach(([corners, armed], i) => { const g = w.gates[i]; g.corners = corners.map(Boolean); g.armed = !!armed; });
  snap.orders.forEach((kinds, i) => { const a = w.armies[i]; if (kinds && a.orders) kinds.forEach((k, t) => { a.orders[t].kind = k; }); });
  snap.mop.forEach((id, i) => { const a = w.armies[i]; a.mopUp = id >= 0 ? { enemy: w.soldiers[id], star: null } : null; });
  w.time = snap.time; w.tick = snap.tick; w.result = snap.result; w.called = snap.called;
  for (const e of snap.ev || []) w.events.push(e);
}

// dead reckoning between snapshots: nothing pulls in the room, so position + velocity x age is close to
// exact until something collides. The age is capped so a stalled connection freezes motion, not flings it
const _p = V3();
export function advanceMirror(w, nowSec, smooth = 1) {
  for (const m of w.soldiers) {
    if (!m.netPos) continue;
    const age = Math.min(Math.max(nowSec - m.netT, 0), 0.15);
    _p.copy(m.netPos).addScaledVector(m.netVel, age);
    // carry the body along at its velocity, then close part of any gap to the prediction: corrections
    // ease in, but a body in flight never trails behind where it should be
    const dt = m.advT ? Math.min(Math.max(nowSec - m.advT, 0), 0.1) : 0; m.advT = nowSec;
    if (age < 0.15) m.pos.addScaledVector(m.netVel, dt);
    if (m.pos.distanceToSquared(_p) > 9) m.pos.copy(_p); // a teleport (takeover, reset): snap, do not glide
    else m.pos.lerp(_p, smooth);
  }
}
