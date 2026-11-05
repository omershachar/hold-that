// Wire protocol between the room server and its clients (the browser, the desktop app, the MCP agent).
// JSON over one WebSocket. The server is authoritative: it steps the world and sends snapshots; a
// client keeps a "mirror" world built from the same config and seed (so stars, armies and soldier ids
// match) and copies each snapshot into it instead of stepping it. No DOM, no renderer.
//
//   client → server   hello {name, token?, v} · list · create {battle, diff, public} · join {code} · side {side}
//                     start · cmd {c} · leave · ping {t}
//   server → client   welcome {id, token, v} · rooms {list} · room {...} · start {config, pilot}
//                     snap {...} · end {result, stats} · error {msg} · pong {t}
import * as THREE from 'three';
import { createWorld, bind, newStats, V3 } from '../sim/index.js';

export const PROTOCOL = 5;              // 5: how far a soldier's legs are coiled; 4: a battle's arms and per-side teams, hands, folds, swings and blocks, loose blades; 3: rooms have a map, pilots report their trim; 2: arena modes, blades, flags, spin
export const SNAP_EVERY = 3;            // ticks between snapshots: 20 Hz at the 60 Hz sim
export const MAX_MESSAGE = 16 * 1024;   // client → server; snapshots are bigger and flow the other way
export const ROOM_SIDE_LIMIT = 8;       // humans per side
export const NAME_MAX = 20;

export const cleanName = v => String(v ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, NAME_MAX) || 'Launchie';

const PARTS = ['head', 'torso', 'arms', 'legs'];
const KINDS = ['wall', 'star', 'gate'];
const FLAG_STATES = ['home', 'carried', 'loose'], BLADE_STATES = ['fly', 'stuck', 'loose'];
export const STRIDE = 15;               // numbers per soldier in a snapshot
const r3 = v => Math.round(v * 1000) / 1000;
const r4 = v => Math.round(v * 10000) / 10000;

function flagsOf(s) {
  let f = 0; PARTS.forEach((k, i) => { if (s.fr[k]) f |= 1 << i; });
  if (s.full) f |= 16; if (s.disabled) f |= 32; if (s.tucked) f |= 64; if (s.grab) f |= 128; if (s.crawl) f |= 256; if (s.contact) f |= 512;
  if (s.dormant) f |= 1024; if (s.blade) f |= 2048; if (s.brute) f |= 4096; if (s.armor > 0) f |= 8192; if (s.carry) f |= 16384; if (s.hand === 'blade') f |= 32768; if (s.absorb) f |= 65536; if (s.swing) f |= 131072; if (s.block) f |= 262144; if (s.orb) f |= 524288; if (s.block && s.block.lead === s) f |= 1048576; f |= Math.ceil(s.charge * 3) << 21; // two bits: how far the legs are coiled
  return f;
}

// the shared part of a snapshot: every soldier as STRIDE numbers, plus gates, orders, seats, the arena's state,
// the thrown blades and the result. Events are per client (log lines are filtered by side and pilot), so they
// are added by the caller
export function encodeSnapshot(w) {
  const s = new Array(w.soldiers.length * STRIDE);
  w.soldiers.forEach((m, i) => { const o = i * STRIDE; s[o] = r3(m.pos.x); s[o + 1] = r3(m.pos.y); s[o + 2] = r3(m.pos.z); s[o + 3] = r3(m.vel.x); s[o + 4] = r3(m.vel.y); s[o + 5] = r3(m.vel.z);
    s[o + 6] = r4(m.q.x); s[o + 7] = r4(m.q.y); s[o + 8] = r4(m.q.z); s[o + 9] = r4(m.q.w); s[o + 10] = flagsOf(m);
    s[o + 11] = r3(m.spin.x); s[o + 12] = r3(m.spin.y); s[o + 13] = r3(m.spin.z); s[o + 14] = m.hold ? m.hold.id : -1; });
  // piloted soldiers also carry what their pilot's HUD needs: the surface they touch, when they went out, fire cooldown
  const pilots = w.pilots.map(p => { const m = p.soldier, c = m.contact;
    return [p.side, m.id, p.connected ? 1 : 0, m.outT ?? -1, c ? KINDS.indexOf(c.kind) : -1, c ? r4(c.n.x) : 0, c ? r4(c.n.y) : 0, c ? r4(c.n.z) : 0, c && c.star ? c.star.i : -1, r3(m.trim), m.trimming ? 1 : 0]; });
  const gates = w.gates.map(g => [g.corners.map(Number), g.armed ? 1 : 0]);
  const orders = w.armies.map(a => a.orders ? a.orders.map(o => o.kind) : null);
  const mop = w.armies.map(a => a.mopUp ? a.mopUp.enemy.id : -1);
  const blades = w.blades.map(b => { const d = b.state === 'stuck' ? b.dir : b.vel; return [b.id, BLADE_STATES.indexOf(b.state), r3(b.pos.x), r3(b.pos.y), r3(b.pos.z), r3(d.x), r3(d.y), r3(d.z), b.army]; });
  let arena = null;
  if (w.arena) {
    const timers = []; for (const m of w.soldiers) if (m.respawnAt != null || m.reviveT > 0) timers.push([m.id, m.respawnAt != null ? r3(m.respawnAt) : -1, r3(m.reviveT)]);
    arena = { score: w.score, timers,
      flags: w.flags && w.flags.map(f => [FLAG_STATES.indexOf(f.state), f.carrier ? f.carrier.id : -1, r3(f.pos.x), r3(f.pos.y), r3(f.pos.z), r3(f.vel.x), r3(f.vel.y), r3(f.vel.z)]),
      sv: w.sv && [w.sv.wave, w.sv.phase === 'wave' ? 1 : 0, r3(w.sv.next), w.sv.left || 0, w.sv.kills] };
  }
  return { tick: w.tick, time: r3(w.time), s, pilots, gates, orders, mop, blades, arena, result: w.result, called: w.called };
}

// the config a client needs to build an identical mirror world (an arena's team size decides its soldier ids)
export const worldConfig = w => ({ battle: w.battle, diff: w.diffIdx, seed: w.seed, versus: w.versus, team: w.team, map: w.map, arms: w.arms });
export function createMirror(config) {
  const w = createWorld({ battle: config.battle, diff: config.diff, seed: config.seed, pilots: 0, team: config.team ?? undefined, map: config.map, arms: config.arms });
  w.mirror = true; return w;
}

function ensurePilot(w, id, side) {
  let p = w.pilots[id];
  if (!p) { p = w.pilots[id] = { id, side, soldier: null, army: w.armies.find(a => a.side === side && a.commander === 'human'), cmd: null, connected: true, stats: newStats() }; }
  return p;
}

// copy a snapshot into the mirror. Positions go to s.netPos/netVel; the client's renderer extrapolates
// s.pos from them every frame (see advanceMirror), so motion stays smooth between 20 Hz snapshots
export function applySnapshot(w, snap, nowSec) {
  bind(w);
  const s = snap.s;
  for (let i = 0; i < w.soldiers.length; i++) {
    const m = w.soldiers[i], o = i * STRIDE; if (o + STRIDE - 1 >= s.length) break;
    if (!m.netPos) { m.netPos = V3(); m.netVel = V3(); m.pos.set(s[o], s[o + 1], s[o + 2]); }
    m.netPos.set(s[o], s[o + 1], s[o + 2]); m.netVel.set(s[o + 3], s[o + 4], s[o + 5]); m.vel.copy(m.netVel); m.netT = nowSec;
    m.q.set(s[o + 6], s[o + 7], s[o + 8], s[o + 9]); m.up.set(0, 1, 0).applyQuaternion(m.q); m.fwd.set(0, 0, 1).applyQuaternion(m.q);
    const f = s[o + 10];
    PARTS.forEach((k, j) => { m.fr[k] = !!(f & (1 << j)); });
    m.full = !!(f & 16); m.disabled = !!(f & 32); m.tucked = !!(f & 64); m.grab = !!(f & 128); m.crawl = (f & 256) ? (m.crawl || V3()) : null;
    if (!(f & 512)) m.contact = null; else if (!m.contact) m.contact = { n: V3(0, 0, 1), kind: 'wall', star: null };
    m.dormant = !!(f & 1024); m.blade = !!(f & 2048); m.brute = !!(f & 4096); m.armor = (f & 8192) ? 1 : 0; m.carry = (f & 16384) ? (m.carry || true) : null; m.hand = m.zombie ? null : (f & 32768) ? 'blade' : m.blade && (w.arms === 'blades') ? null : w.arms === 'blades' ? null : 'gun'; m.absorb = (f & 65536) ? (m.absorb || true) : null; m.swing = (f & 131072) ? (m.swing || true) : null; m.block = (f & 262144) ? (m.block || true) : null; m.blockLead = !!(f & 1048576); m.charge = ((f >> 21) & 3) / 3;
    m.spin.set(s[o + 11], s[o + 12], s[o + 13]); if (!m.tq) m.tq = new THREE.Quaternion(); m.netQ = (m.netQ || new THREE.Quaternion()).copy(m.q);
    const h = s[o + 14]; m.hold = h >= 0 ? w.soldiers[h] || null : null;
    m.pilot = null; m.respawnAt = null; m.reviveT = 0;
  }
  for (const m of w.soldiers) m.heldBy = null; for (const m of w.soldiers) if (m.hold) m.hold.heldBy = m; // who has whom, for the hints
  // the thrown blades, kept as the same objects while they live so the renderer can follow them
  const prev = new Map(w.blades.map(b => [b.id, b]));
  w.blades = (snap.blades || []).map(([id, st, x, y, z, dx, dy, dz, army]) => {
    const b = prev.get(id) || { id, pos: V3(), vel: V3(), dir: V3(), army, netT: nowSec };
    b.state = BLADE_STATES[st]; b.army = army; b.netPos = (b.netPos || V3()).set(x, y, z); b.netT = nowSec;
    if (st === 1) { b.vel.set(0, 0, 0); b.dir.set(dx, dy, dz); b.pos.set(x, y, z); } else { b.vel.set(dx, dy, dz); b.dir.copy(b.vel).normalize(); if (!prev.has(id)) b.pos.set(x, y, z); }
    return b;
  });
  const ar = snap.arena;
  if (ar) {
    w.score = ar.score;
    for (const [id, resp, rv] of ar.timers) { const m = w.soldiers[id]; if (m) { m.respawnAt = resp >= 0 ? resp : null; m.reviveT = rv; } }
    if (ar.flags && w.flags) ar.flags.forEach(([st, carrier, x, y, z, vx, vy, vz], i) => { const f = w.flags[i];
      f.state = FLAG_STATES[st]; f.carrier = carrier >= 0 ? w.soldiers[carrier] : null; f.netPos = (f.netPos || V3()).set(x, y, z); f.vel.set(vx, vy, vz); f.netT = nowSec; if (f.state !== 'loose') f.pos.set(x, y, z);
      if (f.carrier) f.carrier.carry = f; });
    if (ar.sv && w.sv) { const [wave, live, next, left, kills] = ar.sv; Object.assign(w.sv, { wave, phase: live ? 'wave' : 'break', next, left, kills }); }
  }
  snap.pilots.forEach(([side, sid, connected, outT, kind, nx, ny, nz, star, trim, trimming], id) => {
    const p = ensurePilot(w, id, side), m = w.soldiers[sid]; if (!m) return;
    p.soldier = m; p.connected = !!connected; if (connected) m.pilot = id;
    m.outT = outT >= 0 ? outT : null; m.trim = trim; m.trimming = !!trimming;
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
const _p = V3(), _dq = new THREE.Quaternion(), _ax = V3();
export function advanceMirror(w, nowSec, smooth = 1) {
  // thrown blades and a loose flag fly straight: position + velocity x age
  for (const b of w.blades) if (b.state !== 'stuck' && b.netPos) { _p.copy(b.netPos).addScaledVector(b.vel, Math.min(nowSec - b.netT, 0.2)); b.pos.lerp(_p, b.pos.distanceToSquared(_p) > 16 ? 1 : 0.5); }
  if (w.flags) for (const f of w.flags) if (f.state === 'loose' && f.netPos) { _p.copy(f.netPos).addScaledVector(f.vel, Math.min(nowSec - f.netT, 0.15)); f.pos.lerp(_p, 0.5); }
  for (const m of w.soldiers) {
    if (!m.netPos) continue;
    // a tumbling frozen suit keeps turning between snapshots at the spin it was sent with
    // a live body's tumble is the suit's only, drawn on top of its facing: worked out here from its spin
    if (!m.full) { const wl = m.spin.length(), adt = m.advT ? Math.min(Math.max(nowSec - m.advT, 0), 0.1) : 0; if (wl > 1e-3) { _dq.setFromAxisAngle(_ax.copy(m.spin).divideScalar(wl), wl * adt); m.tq.premultiply(_dq).normalize(); } else if (m.tq.w < 0.9999) m.tq.slerp(_dq.identity(), Math.min(1, adt * 8)); }
    if (m.full && m.netQ) { const wl = m.spin.length(), age = Math.min(Math.max(nowSec - m.netT, 0), 0.15); if (wl > 1e-3) { _dq.setFromAxisAngle(_ax.copy(m.spin).divideScalar(wl), wl * age); m.q.copy(m.netQ).premultiply(_dq); m.up.set(0, 1, 0).applyQuaternion(m.q); m.fwd.set(0, 0, 1).applyQuaternion(m.q); } }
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
