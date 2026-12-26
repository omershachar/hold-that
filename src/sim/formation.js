// A linked block: a toon gripping one another and its leader, flying as one rigid thing. One velocity, one attitude;
// the ranks ahead of the leader take the shots meant for it, and a frozen member stays on as armour. The block
// launches on the leader's push. A member that hits something peels off; when the leader hits, it is over and everyone carries on alone.
// In the air it is a rigid body: b.vel is its centre of mass's velocity, b.L its angular momentum about that centre (the state, constant
// with nothing touching it), and b.w follows from b.L and the inertia, parallel axis over every member.
import * as THREE from 'three';
import { V3, FORMATION, INERTIA, R, qAxisAngle, qTurnTowards } from './constants.js';
import { W, emit } from './ctx.js';

const _q = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _v = V3(), _f = V3(), _r = V3(), _a = V3(), Z = V3(0, 0, 1);
const anchoredLead = b => b.lead.grab && !!b.lead.contact && !b.lead.full;
// the leader looks along +Z of the block's frame; the rest fill a square ahead of it, rank by rank
function slot(i) {
  const per = FORMATION.perRank, row = Math.floor(i / per), k = i % per + (i % per >= Math.floor(per / 2) ? 1 : 0), side = Math.round(Math.sqrt(per + 1));
  return V3(((k % side) - (side - 1) / 2) * FORMATION.gap, (Math.floor(k / side) - (side - 1) / 2) * FORMATION.gap, (row + 1) * FORMATION.gap);
}
export const blockOf = lead => W.blocks.find(b => b.lead === lead) || null;
function newBlock(lead, auto = false) {
  const b = { auto, lead, members: [], q: new THREE.Quaternion().setFromUnitVectors(Z, _f.copy(lead.aim).normalize()), vel: lead.vel.clone(), hit: false,
    com: lead.pos.clone(), c: V3(), L: lead.spin.clone().multiplyScalar(bodyI(lead)), w: lead.spin.clone(), I: [0, 0, 0, 0, 0, 0] };
  lead.block = b; W.blocks.push(b); return b;
}
const totalMass = b => b.members.reduce((m, x) => m + x.s.mass, b.lead.mass);
const bodyI = s => s.full ? s.mass * INERTIA : s.I;
// the centre of mass in the block's frame (the leader is its origin), and the inertia about it: xx yy zz xy xz yz, each member's own plus m d^2
function massProps(b) {
  const M = totalMass(b), c = b.c.set(0, 0, 0), I = b.I; for (const m of b.members) c.addScaledVector(m.off, m.s.mass / M);
  const one = (s, x, y, z) => { const k = s.mass, o = bodyI(s); I[0] += o + k * (y * y + z * z); I[1] += o + k * (x * x + z * z); I[2] += o + k * (x * x + y * y); I[3] -= k * x * y; I[4] -= k * x * z; I[5] -= k * y * z; };
  I.fill(0); one(b.lead, -c.x, -c.y, -c.z); for (const m of b.members) one(m.s, m.off.x - c.x, m.off.y - c.y, m.off.z - c.z);
}
// I^-1 v, both in the world: v to the block's frame, solved by cofactors, and back
function solveI(b, v0, out) {
  const [a, d, f, u, v, e] = b.I, A = d * f - e * e, B = v * e - u * f, C = u * e - v * d, det = a * A + u * B + v * C;
  _q.copy(b.q).invert(); const { x, y, z } = _a.copy(v0).applyQuaternion(_q);
  return out.set(A * x + B * y + C * z, B * x + (a * f - v * v) * y + (u * v - a * e) * z, C * x + (u * v - a * e) * y + (a * d - u * u) * z).divideScalar(det).applyQuaternion(b.q);
}
// the attitude changes the world's inertia, so a block not symmetric about its spin wobbles, as it should
function spinOf(b) {
  solveI(b, b.L, b.w);
  if (b.w.lengthSq() > FORMATION.maxSpin * FORMATION.maxSpin) { b.w.setLength(FORMATION.maxSpin); setSpin(b, b.w); }
}
// the angular momentum of the block turning at w: for when its shape changes under a spin, as when someone lets go
function setSpin(b, w) {
  const [a, d, f, u, v, e] = b.I; _q.copy(b.q).invert(); _a.copy(w).applyQuaternion(_q); const { x, y, z } = _a;
  b.L.set(a * x + u * y + v * z, u * x + d * y + e * z, v * x + e * y + f * z).applyQuaternion(b.q);
}
// what a blow along n at a member meets: the whole block, by its mass and by how hard it is to turn from there. Holding a surface, the room
export function contactInvMass(s, n, im) {
  const b = s.block; if (!b) return im; if (anchoredLead(b)) return 0;
  _r.subVectors(s.pos, b.com).cross(n); return 1 / totalMass(b) + _r.dot(solveI(b, _r, _f));
}
const rigidVel = (b, p, out) => out.crossVectors(b.w, _r.subVectors(p, b.com)).add(b.vel);
export function join(lead, s, auto = false) {
  const b = blockOf(lead) || newBlock(lead, auto), M = totalMass(b), T = M + s.mass;
  // momentum and angular momentum, conserved at the link: what the arrival carries about the centre they now share goes into the block's turn
  if (!anchoredLead(b)) { b.L.add(_r.subVectors(s.pos, b.com).cross(_v.subVectors(s.vel, b.vel)).multiplyScalar(M * s.mass / T)).addScaledVector(s.spin, bodyI(s)); b.com.multiplyScalar(M).addScaledVector(s.pos, s.mass).divideScalar(T); b.vel.multiplyScalar(M).addScaledVector(s.vel, s.mass).divideScalar(T); }
  _q.copy(b.q).invert();
  b.members.push({ s, off: _v.subVectors(s.pos, lead.pos).applyQuaternion(_q).clone(), slot: slot(b.members.length) });
  s.block = b; s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.wantGrab = false; s.hold = s.hold || null;
  emit('link', { id: s.id, lead: lead.id });
}
// you leave as you were moving: your point of the block's velocity, and its turn
function unlink(s, b) { s.block = null; s.peel = false; s.unlinkT = W.time; rigidVel(b, s.pos, s.vel); s.spin.copy(b.w); s.pushCd = Math.max(s.pushCd, 0.3); }
export function leaveBlock(s) {
  const b = s.block; if (!b) return;
  if (b.lead === s) return dissolve(b);
  b.members = b.members.filter(m => m.s !== s); unlink(s, b); emit('unlink', { id: s.id });
  if (!b.members.length) return dissolve(b);
  // the rest keep moving as they were: only the centre they turn about has moved
  const M = totalMass(b); b.com.multiplyScalar(M + s.mass).addScaledVector(s.pos, -s.mass).divideScalar(M); b.vel.multiplyScalar(M + s.mass).addScaledVector(s.vel, -s.mass).divideScalar(M);
  massProps(b); setSpin(b, b.w);
}
export function dissolve(b) {
  for (const m of b.members) unlink(m.s, b);
  if (!b.hit) rigidVel(b, b.lead.pos, b.lead.vel); b.lead.spin.copy(b.w); // (a leader that hit something has already been stopped by it)
  b.lead.block = null; b.lead.unlinkT = W.time; W.blocks.splice(W.blocks.indexOf(b), 1); emit('unlink', { id: b.lead.id, all: true });
}
// the whole block on the leader's legs, and every able member's: a block launches at one soldier's push only if all of it pushes
export function launch(b, dir, speed) {
  const all = [b.lead, ...b.members.map(m => m.s)], able = all.filter(s => !s.full && !s.fr.legs).length, M = totalMass(b);
  b.vel.copy(dir).multiplyScalar(speed * able / all.length);
  b.q.setFromUnitVectors(Z, _f.copy(dir).normalize()); // front rank first
  // the push acts at the leader's feet: unless its line passes through the centre of mass the block leaves turning. Feet on steel take most
  // of that torque, or a block would leave at several rad/s (see FORMATION.launchTorque)
  massProps(b); b.com.copy(b.c).applyQuaternion(b.q).add(b.lead.pos); b.flown = b.vel.length();
  _r.copy(b.lead.pos); if (b.lead.contact) _r.addScaledVector(b.lead.contact.n, -R);
  b.L.crossVectors(_r.sub(b.com), _a.copy(b.vel).multiplyScalar(M * FORMATION.launchTorque));
  for (const s of all) { s.grab = false; s.crawl = null; s.contact = null; s.pushCd = FORMATION.launchCd; s.pushes++; }
  emit('push', { id: b.lead.id, speed: b.vel.length(), block: true });
}

/* who joins: toonmates with a link order that have reached the leader or anyone already gripping it */
function gather() {
  for (const a of W.armies) { if (!a.orders) continue;
    a.orders.forEach((o, t) => { if (o.kind !== 'lock') return;
      const by = o.by != null ? W.pilots[o.by] : null, lead = by && by.connected ? by.soldier : a.lead; if (!lead || lead.full || lead.pilot == null) return; // only a pilot can launch a block
      if (lead.block && lead.block.lead !== lead) return;
      const b = blockOf(lead), r2 = FORMATION.linkReach * FORMATION.linkReach;
      for (const s of a.toons[t]) {
        if (s === lead || s.block || s.full || s.heldBy || s.hold || s.pilot != null || W.time - (s.unlinkT ?? -9) < FORMATION.relink) continue;
        const near = s.pos.distanceToSquared(lead.pos) < r2 || (b && b.members.some(m => m.s.pos.distanceToSquared(s.pos) < r2));
        if (near && !lead.block?.hit) join(lead, s);
      }
    });
  }
}

// before the bodies move: each member back on its place in the block, moving with it
export function blockStep(dt) {
  if (!W.blocks) return; gather();
  for (let i = W.blocks.length - 1; i >= 0; i--) {
    const b = W.blocks[i]; if (b.hit) { dissolve(b); continue; }
    // a flight ends when the leader is at something and not leaving it, or when it has lost its speed: the front rank can take all of a stop
    if (b.flown && ((b.lead.contact && b.lead.pushCd <= 0 && b.vel.dot(b.lead.contact.n) < 1) || b.vel.length() < b.flown * 0.25)) { dissolve(b); continue; }
    // a block needs someone to launch it: a leader frozen, gone or out of the suit ends it
    if (b.lead.dormant || b.lead.full || (b.lead.pilot == null && !b.auto)) { dissolve(b); continue; }
    // and a toon ordered elsewhere lets go
    if (!b.auto) for (const m of b.members.slice()) { const o = m.s.army.orders && m.s.army.orders[m.s.toon]; if (!o || o.kind !== 'lock') leaveBlock(m.s); }
    if (!W.blocks.includes(b)) continue;
    for (const m of b.members.slice()) if (m.s.peel) { m.s.peel = false; const v = m.s.vel.clone(); leaveBlock(m.s); m.s.vel.copy(v); }
    if (!W.blocks.includes(b)) continue;
    const fixed = anchoredLead(b);
    if (fixed) {
      b.vel.set(0, 0, 0);
      // standing on something the block can still be pointed: slowly, where the leader looks
      _q.setFromUnitVectors(Z, _f.copy(b.lead.aim).normalize()); qTurnTowards(b.q, _q, FORMATION.turn * dt); b.L.set(0, 0, 0);
    }
    // a body arrives where it arrives, then is drawn into its place. That is inside the block: the centre stays put, and a spin quickens as the block closes up
    for (const m of b.members) { _v.subVectors(m.slot, m.off); const d = _v.length(); if (d > 1e-4) m.off.addScaledVector(_v, Math.min(1, FORMATION.closeRate * dt / d)); }
    massProps(b); spinOf(b);
    if (fixed) { b.com.copy(b.c).applyQuaternion(b.q).add(b.lead.pos); b.lead.bv.copy(b.vel); b.lead.spin.copy(b.w); } else place(b.lead, -b.c.x, -b.c.y, -b.c.z, b);
    for (const m of b.members) { place(m.s, m.off.x - b.c.x, m.off.y - b.c.y, m.off.z - b.c.z, b); m.s.grab = false; m.s.crawl = null; }
    // the frame moves on for the next tick, in step with the bodies, which physicsStep moves now
    b.com.addScaledVector(b.vel, dt);
    const wl = b.w.length(); if (wl > 1e-6) { qAxisAngle(_dq, _a.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(_dq).normalize(); }
  }
}
// a body on its place in the block's frame (x, y, z from the centre of mass), moving as that point of the block does
function place(s, x, y, z, b) { s.pos.set(x, y, z).applyQuaternion(b.q).add(b.com); rigidVel(b, s.pos, s.vel); s.bv.copy(s.vel); s.spin.copy(b.w); }
// anything in the block that hit something this tick breaks it up, at the end of the step
// a body bumping a member shoves the whole block a little and turns it about its centre of mass, by the block's whole mass and inertia: it does not break it
export function noteBump(s) {
  const b = s.block; if (!b || s.peel || (b.hit && b.lead === s)) return; _v.subVectors(s.vel, s.bv); if (_v.lengthSq() < 1e-12) return; // (a body that hit something this tick has already gone: the wall's stop is not the block's)
  if (anchoredLead(b)) { s.vel.copy(s.bv); return; } // the room took it
  b.L.add(_r.subVectors(s.pos, b.com).cross(_a.copy(_v).multiplyScalar(s.mass))); b.vel.addScaledVector(_v, s.mass / totalMass(b)); spinOf(b);
  // all of it at once: the next blow this tick has to find the block already moving as this one left it
  retake(b.lead, b); for (const m of b.members) retake(m.s, b);
}
function retake(s, b) { if (s.peel || (b.hit && b.lead === s)) return; rigidVel(b, s.pos, s.vel); s.bv.copy(s.vel); s.spin.copy(b.w); }
// the leader hitting it ends the block; anyone else hitting it peels off and the rest fly on
export function noteHit(s) { const b = s.block; if (!b || s.vel.distanceToSquared(s.bv) <= 1e-6) return; if (b.lead === s) b.hit = true; else s.peel = true; }
