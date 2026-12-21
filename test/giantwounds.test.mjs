// Giants react to where they are cut: the knees (both cut, it falls to its knees), the eyes (one halves its sight on that side, both blind it), and the swords thrown into them stay there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, giantSees, dropGiant, nearestSurface, GIANT, FOREST, BLADE, EYE, ARC, R, V3, GRAV, STEP } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';
import { eyeAt } from '../src/sim/giants.js';
import { changeBox } from '../src/sim/grid.js';

const withG = (k, v, fn) => { const was = GIANT[k]; GIANT[k] = v; try { return fn(); } finally { GIANT[k] = was; } };
// a forest duel with the bots still, giant 0 awake (or standing still) and the others standing, and the pilot parked out of the way
const world = (o = {}) => { const w = stillBots(createWorld({ giants: true, map: 'forest', battle: 'duel', seats: [0], seed: 7 })), s = w.pilots[0].soldier, g = w.giants[0]; for (const h of w.giants) h.still = h !== g || !!o.still;
  s.grab = false; s.contact = null; park(w, s); return { w, s, g }; };
const park = (w, s, p) => { s.pos.copy(p || V3(w.giants[0].pos.x, FOREST.floor + 60, w.giants[0].pos.z + 60)); s.vel.set(0, 0, 0); s.contact = null; };
const ticks = (w, n, each) => { const ev = []; for (let i = 0; i < n; i++) { if (each) each(i); setCommand(w, 0, emptyCommand()); step(w); ev.push(...drainEvents(w)); } return ev; };
// the pilot throws a sword, and it is sent from `from` straight at `to` (a short throw: gravity bends it by centimetres)
const throwAt = (w, s, from, to) => { s.blade = true; const c = emptyCommand(); c.throw = true; c.aim = [0, 0, 1]; setCommand(w, 0, c); step(w); const ev = drainEvents(w), b = w.blades[w.blades.length - 1];
  b.pos.copy(from); b.vel.subVectors(to, from).setLength(BLADE.speed); b.dir.copy(b.vel).normalize(); b.t = w.time - 1; return { b, ev: ev.concat(ticks(w, 20)) }; };
const fwd = g => V3(g.face[0], 0, g.face[1]), right = g => V3(-Math.sin(g.yaw), 0, Math.cos(g.yaw));
// a knee: 0 the left, 1 the right, on the front of the legs at knee height
const knee = (g, j) => V3().copy(g.pos).addScaledVector(V3(Math.cos(g.yaw), 0, Math.sin(g.yaw)), GIANT.legs[2] / 2 * g.kw - 0.05).addScaledVector(right(g), (j ? 1 : -1) * GIANT.legs[0] / 4 * g.kw).setY(g.pos.y + GIANT.knee.at * GIANT.legs[1] * g.sc * g.low);
const cutKnees = (w, s, g) => [0, 1].flatMap(j => { const k = knee(g, j); return throwAt(w, s, k.clone().addScaledVector(V3(Math.cos(g.yaw), 0, Math.sin(g.yaw)), 3), k).ev; });
const putOut = (w, s, g, j) => { bind(w); const e = eyeAt(g, j, V3()); return throwAt(w, s, e.clone().addScaledVector(fwd(g), 3), e).ev; };

test('both knees cut: the giant falls to its knees, lower, and does not walk; after GIANT.knee.down seconds it rises and limps on', () => {
  const { w, s, g } = world(), h0 = g.boxes[2].max.y, ev = cutKnees(w, s, g);
  assert.deepEqual(ev.filter(e => e.type === 'giantKnee').map(e => e.side), [0, 1]); assert.ok(ev.some(e => e.type === 'giantKneel' && e.giant === 0 && e.by === s.id));
  assert.ok(g.kneel && g.mode === 'kneel' && Math.abs(g.low - GIANT.knee.low) < 1e-9, `low ${g.low}`); assert.ok(g.boxes[2].max.y < h0 - 0.25 * g.h, 'its head is lower');
  // a pilot moving in the open 40 m in front draws it, and on its knees it does not come
  const at = g.pos.clone(), lure = g.pos.clone().addScaledVector(fwd(g), 40).setY(FOREST.floor + 8); let went = 0;
  const ev2 = ticks(w, (GIANT.knee.down + 3) * 60, () => { park(w, s, lure); s.vel.set(5, 0, 0); if (g.kneel) went = Math.max(went, Math.hypot(g.pos.x - at.x, g.pos.z - at.z)); });
  assert.equal(went, 0, 'it did not walk on its knees'); assert.ok(ev2.some(e => e.type === 'giantRise' && e.giant === 0)); assert.ok(!g.kneel && g.low > GIANT.knee.low && g.mode !== 'kneel');
  assert.ok(Math.hypot(g.pos.x - at.x, g.pos.z - at.z) > 2, 'up again, it comes on'); assert.deepEqual(g.knees, [true, true], 'limping on both');
});

// (staged as test/giants.test.mjs stages a cut at the nape: its distance for a 2.5 m reach scaled to today's, rising from a jump through the wind-up)
test('a kneeling giant\'s nape is lower, and a cut through it from behind still kills it', () => withG('fury', 0, () => {
  const { w, s, g } = world({ still: true }), up = g.weak.c.y; cutKnees(w, s, g); ticks(w, 30); assert.ok(g.weak.c.y < up - 3, `${up.toFixed(1)} then ${g.weak.c.y.toFixed(1)} m`);
  const [fx, fz] = g.face, far = GIANT.torso[2] / 2 + 2 * BLADE.reach / 2.5, rise = (ARC.wind + ARC.ticks / 2) * STEP, aim = [fx, 0, fz], yaw = Math.atan2(-fx, -fz), q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  s.blade = true; s.hand = 'blade'; s.slashCd = 0; s.pos.set(g.pos.x - fx * far, g.weak.c.y - (EYE - ARC.drop) + 0.1 - GRAV.g * rise ** 2 / 2, g.pos.z - fz * far); s.vel.set(0, GRAV.g * rise, 0); let down = null;
  for (let i = 0; i < 20 + ARC.wind && !down; i++) { const c = emptyCommand(); c.aim = aim; c.q = q; c.fire = i === 0; setCommand(w, 0, c); step(w); const ev = drainEvents(w); down = ev.find(e => e.type === 'giantDown'); }
  assert.ok(down && g.dead, 'the nape cut kills it on its knees');
}));

test('one eye put out halves the giant\'s sight on that side only', () => withG('fury', 0, () => withG('sight', 40, () => {
  const { w, s, g } = world({ still: true }); bind(w);
  const at = (side, d) => { const a = Math.atan2(g.face[1], g.face[0]) + side * 0.5; return V3(g.pos.x + Math.cos(a) * d, FOREST.floor + 14, g.pos.z + Math.sin(a) * d); }; // (side 1: its right)
  const sees = p => { park(w, s, p); return giantSees(g, s); }, far = 0.75 * GIANT.sight, near = 0.4 * GIANT.sight;
  assert.ok(sees(at(-1, far)) && sees(at(1, far)), 'both sides at 30 m, with two eyes');
  const ev = putOut(w, s, g, 0); assert.ok(ev.some(e => e.type === 'giantBlind' && e.eye === 0 && e.blind === false)); assert.deepEqual(g.eyes, [true, false]); bind(w);
  assert.ok(!sees(at(-1, far)) && sees(at(-1, near)), 'its left: 30 m no, 16 m yes'); assert.ok(sees(at(1, far)), 'its right: 30 m still');
})));

test('both eyes put out: the giant is blind, never sees a pilot in front of it, and flails its arms at nothing', () => {
  const { w, s, g } = world({ still: true }); putOut(w, s, g, 0); const ev = putOut(w, s, g, 1); g.still = false; assert.ok(ev.some(e => e.type === 'giantBlind' && e.eye === 1 && e.blind)); assert.ok(g.blind);
  const front = g.pos.clone().addScaledVector(fwd(g), 22).setY(FOREST.floor + 10); bind(w); park(w, s, front); assert.ok(!giantSees(g, s));
  const ev2 = ticks(w, 10 * 60, () => park(w, s, front)); assert.ok(!ev2.some(e => e.type === 'giantSee'), 'it saw nobody');
  assert.ok(ev2.filter(e => e.type === 'giantSwipe' && e.id === -1 && e.blind).length >= 2, `${ev2.filter(e => e.type === 'giantSwipe').length} swipes`);
});

test('a thrown sword that bites a giant stays at its spot as the giant walks, cannot be picked up, and stays in it after it dies', () => {
  const { w, s, g } = world(), t = g.boxes[1], spot = t.c.clone().addScaledVector(fwd(g), GIANT.torso[2] / 2 * g.kw - 0.05), { b } = throwAt(w, s, spot.clone().addScaledVector(fwd(g), 3), spot);
  assert.equal(b.state, 'stuck'); assert.equal(b.giant, 0); const off = b.pos.distanceTo(t.c), at = g.pos.clone(), lure = g.pos.clone().addScaledVector(fwd(g), 45).setY(FOREST.floor + 8);
  ticks(w, 4 * 60, () => { park(w, s, lure); s.vel.set(5, 0, 0); }); assert.ok(g.pos.distanceTo(at) > 3, 'it walked'); assert.ok(w.blades.includes(b) && Math.abs(b.pos.distanceTo(t.c) - off) < 0.5, `${off.toFixed(2)} then ${b.pos.distanceTo(t.c).toFixed(2)} m off the torso's middle`);
  bind(w); dropGiant(g, s, 10, g.pos); s.blade = false; ticks(w, 10 * 60, () => park(w, s, b.pos.clone().add(V3(0, R, 0))));
  assert.ok(w.blades.includes(b) && !s.blade, 'still in it, and nobody took it'); const lie = g.boxes[1];
  assert.ok(b.pos.x >= lie.min.x - 0.5 && b.pos.x <= lie.max.x + 0.5 && b.pos.y >= lie.min.y - 0.5 && b.pos.y <= lie.max.y + 0.5 && b.pos.z >= lie.min.z - 0.5 && b.pos.z <= lie.max.z + 0.5, 'in the body where it lies');
});

test('a pilot held in a giant\'s fist between two trunks closer together than a body is wide is put clear of both, never left inside one', () => withG('grabShare', 1, () => {
  const { w, s, g } = world(), front = g.pos.clone().addScaledVector(fwd(g), 6).setY(FOREST.floor + 10); 
  for (let i = 0; i < 300 && !s.inHand; i++) ticks(w, 1, () => park(w, s, front)); assert.ok(s.inHand, 'it grabbed the pilot'); ticks(w, 75); // (lifted to its face)
  const r = right(g), th = FOREST.thick / 2, trunks = w.stars.filter(st => st.part === 'trunk').slice(0, 2); bind(w);
  trunks.forEach((st, k) => changeBox(w.stars, st, s.pos.x + r.x * (k ? 1 : -1) * (0.75 + th), FOREST.floor + 20, s.pos.z + r.z * (k ? 1 : -1) * (0.75 + th), th, 20, th));
  let closest = Infinity, held = 0; const n = V3();
  ticks(w, 60, i => { if (!s.inHand || !i) return; held++; bind(w); closest = Math.min(closest, nearestSurface(s.pos, n, R).d); }); // (from the first tick after the trunks came)
  assert.ok(held > 20, `${held} ticks in the fist`); assert.ok(closest > R - 0.01, `${closest.toFixed(2)} m from a trunk`);
}));

test('a blind giant\'s flailing draws nothing from the world\'s stream the bots draw from, and never reaches past its arm', () => {
  const blind = flail => { const { w, s, g } = world({ still: true }); putOut(w, s, g, 0); putOut(w, s, g, 1); g.still = !flail; const acts = new Set();
    ticks(w, 15 * 60, () => { park(w, s); if (g.act && g.act.kind === 'swipe') acts.add(g.act); }); return { w, g, acts: [...acts] }; };
  const a = blind(true), b = blind(false); assert.ok(a.acts.length >= 3, `${a.acts.length} flails`);
  for (const x of a.acts) assert.ok(Math.hypot(x.rh, x.dy) <= a.g.L + 1e-9, `reach ${Math.hypot(x.rh, x.dy).toFixed(2)} of ${a.g.L.toFixed(2)} m`);
  assert.deepEqual([a.w.rng(), a.w.rng()], [b.w.rng(), b.w.rng()], 'the world\'s stream is where it would be without the flailing');
});

test('a giant keeps at most GIANT.stuck blades and the room at most its second number: past either, the one stuck longest is gone, and a dead giant\'s blades lie still', () => withG('stuck', [2, 3], () => {
  const { w, s } = world({ still: true }), [g0, g1] = w.giants, into = (g, k) => { const t = g.boxes[1], f = fwd(g), spot = t.c.clone().addScaledVector(f, GIANT.torso[2] / 2 * g.kw - 0.05).add(V3(0, 0.4 * k - 0.4, 0));
    const { b } = throwAt(w, s, spot.clone().addScaledVector(f, 3), spot); assert.equal(b.giant, g.i); return b; };
  const a = [0, 1, 2].map(k => into(g0, k)); assert.deepEqual(w.blades.filter(b => b.giant === 0), a.slice(1), 'the first of three in one giant is gone');
  const c = [0, 1].map(k => into(g1, k)); assert.deepEqual(w.blades.filter(b => b.giant != null), [a[2], ...c], 'four in the room: the oldest, in the other giant, is gone');
  bind(w); dropGiant(g1, s, 10, g1.pos); ticks(w, 2); const at = c.map(b => b.pos.clone()); ticks(w, 60, () => park(w, s));
  assert.ok(c.every((b, i) => b.rest && b.pos.equals(at[i])), 'at rest where the body lies');
}));
