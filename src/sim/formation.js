// A linked block: a toon gripping one another and its leader, flying as one rigid thing. One velocity, one attitude;
// the ranks ahead of the leader take the shots meant for it, and a frozen member stays on as armour. The block
// launches on the leader's push. A member that hits something peels off; when the leader hits, it is over and everyone carries on alone.
import * as THREE from 'three';
import { V3, FORMATION } from './constants.js';
import { W, emit } from './ctx.js';

const _q = new THREE.Quaternion(), _v = V3(), _f = V3(), Z = V3(0, 0, 1);
const anchoredLead = b => b.lead.grab && !!b.lead.contact && !b.lead.full;
// the leader looks along +Z of the block's frame; the rest fill a square ahead of it, rank by rank
function slot(i) {
  const per = FORMATION.perRank, row = Math.floor(i / per), k = i % per + (i % per >= Math.floor(per / 2) ? 1 : 0), side = Math.round(Math.sqrt(per + 1));
  return V3(((k % side) - (side - 1) / 2) * FORMATION.gap, (Math.floor(k / side) - (side - 1) / 2) * FORMATION.gap, (row + 1) * FORMATION.gap);
}
export const blockOf = lead => W.blocks.find(b => b.lead === lead) || null;
function newBlock(lead, auto = false) {
  const b = { auto, lead, members: [], q: new THREE.Quaternion().setFromUnitVectors(Z, _f.copy(lead.aim).normalize()), vel: lead.vel.clone(), hit: false };
  lead.block = b; W.blocks.push(b); return b;
}
const totalMass = b => b.members.reduce((m, x) => m + x.s.mass, b.lead.mass);
export function join(lead, s, auto = false) {
  const b = blockOf(lead) || newBlock(lead, auto), M = totalMass(b);
  if (!anchoredLead(b)) b.vel.multiplyScalar(M).addScaledVector(s.vel, s.mass).divideScalar(M + s.mass); // momentum, conserved at the link
  _q.copy(b.q).invert();
  b.members.push({ s, off: _v.subVectors(s.pos, lead.pos).applyQuaternion(_q).clone(), slot: slot(b.members.length) });
  s.block = b; s.grab = false; s.crawl = null; s.hold = s.hold || null;
  emit('link', { id: s.id, lead: lead.id });
}
function unlink(s, b) { s.block = null; s.unlinkT = W.time; s.vel.copy(b.vel); s.pushCd = Math.max(s.pushCd, 0.3); }
export function leaveBlock(s) {
  const b = s.block; if (!b) return;
  if (b.lead === s) return dissolve(b);
  b.members = b.members.filter(m => m.s !== s); unlink(s, b); emit('unlink', { id: s.id });
  if (!b.members.length) dissolve(b);
}
export function dissolve(b) {
  for (const m of b.members) unlink(m.s, b);
  b.lead.block = null; b.lead.unlinkT = W.time; W.blocks.splice(W.blocks.indexOf(b), 1); emit('unlink', { id: b.lead.id, all: true });
}
// the whole block on the leader's legs, and every able member's: a block launches at one soldier's push only if all of it pushes
export function launch(b, dir, speed) {
  const all = [b.lead, ...b.members.map(m => m.s)], able = all.filter(s => !s.full && !s.fr.legs).length;
  b.vel.copy(dir).multiplyScalar(speed * able / all.length);
  b.q.setFromUnitVectors(Z, _f.copy(dir).normalize()); // front rank first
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
      _q.setFromUnitVectors(Z, _f.copy(b.lead.aim).normalize()); b.q.rotateTowards(_q, FORMATION.turn * dt);
    } else b.lead.vel.copy(b.vel);
    for (const m of b.members) {
      // a body arrives where it arrives, then is drawn into its place
      _v.subVectors(m.slot, m.off); const d = _v.length(); if (d > 1e-4) m.off.addScaledVector(_v, Math.min(1, FORMATION.closeRate * dt / d));
      m.s.pos.copy(m.off).applyQuaternion(b.q).add(b.lead.pos); m.s.vel.copy(b.vel); m.s.spin.set(0, 0, 0); m.s.grab = false; m.s.crawl = null;
    }
  }
}
// anything in the block that hit something this tick breaks it up, at the end of the step
// a body bumping a member shoves the whole block a little, by the block's whole mass: it does not break it
export function noteBump(s) { const b = s.block; if (!b) return; const M = totalMass(b); b.vel.addScaledVector(_v.subVectors(s.vel, b.vel), s.mass / M); s.vel.copy(b.vel); }
// the leader hitting it ends the block; anyone else hitting it peels off and the rest fly on
export function noteHit(s) { const b = s.block; if (!b || s.vel.distanceToSquared(b.vel) <= 1e-6) return; if (b.lead === s) b.hit = true; else s.peel = true; }
