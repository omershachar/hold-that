// A room with gravity, stage 1b: coming in to land on a rope, the two swords, and the practice giants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, covers, bind, GRAV, GIANT, FOREST, GROUND_START, BLADE, ARC, STYLES, EYE, STEP, R, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';

const forest = (o = {}) => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7, ...o }));
const FLOOR = FOREST.floor + R, G = GRAV.g;
const pilotAt = (x, y, z, o) => { const w = forest(o), s = w.pilots[0].soldier; s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; return { w, s }; };
const ticks = (w, n, cmd, each) => { const ev = []; for (let i = 0; i < n; i++) { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); step(w); ev.push(...drainEvents(w)); if (each && each(i, ev)) break; } return ev; };
const slashes = ev => ev.filter(e => e.type === 'slash');

/* ---- arriving ---- */
// standing in the open middle, the look that puts a rope 40 m off on a trunk
const aim40 = (w, s) => { const eye = V3(s.pos.x, s.pos.y + EYE, s.pos.z); for (const t of w.stars.filter(st => st.part === 'trunk').sort((a, b) => Math.hypot(b.c.x, b.c.z) - Math.hypot(a.c.x, a.c.z))) { const dh = Math.hypot(t.c.x - eye.x, t.c.z - eye.z) - FOREST.thick / 2; if (dh > 38) continue; const y = eye.y + Math.sqrt(1600 - dh * dh); if (y < t.max.y - 2) return V3(t.c.x, y, t.c.z).sub(eye).normalize().toArray(); } };
const arrive = grab => { const { w, s } = pilotAt(0, FLOOR, 0); ticks(w, 30); const aim = aim40(w, s); let from = 0, touched = false;
  const ev = ticks(w, 400, (c, i) => { c.aim = aim; c.line = 1; c.grab = grab && i > 20; /* (Grab beside the ground would take hold of the ground) */ }, i => { if (i === 0) from = s.line ? s.line.r : 0; touched = touched || !!s.hit || (!!s.contact && s.pos.y > FLOOR + 5); return touched && i > 0 && !s.hit && (s.grab || s.full || s.vel.y < -3); });
  return { w, s, from, impact: ev.find(e => e.type === 'impact') }; };

test('a rope pulled straight to its trunk from 40 m arrives too fast to live through, and with Grab held it brakes to 9 m/s and the hand holds the trunk', () => {
  let m = arrive(false); assert.ok(m.from > 37 && m.from < 43, `the rope caught ${m.from} m off`); assert.ok(m.impact && m.impact.speed > GRAV.hurtLegs, `no Grab: ${m.impact && m.impact.speed} m/s`); assert.ok(m.s.fr.legs);
  m = arrive(true); assert.equal(m.impact, undefined, 'with Grab nothing is hurt'); assert.ok(m.s.grab && !m.s.fr.legs && m.s.pos.y > FLOOR + 5, `holding the trunk ${m.s.pos.y - FLOOR} m up`);
});

test('nearer its anchor than 5 m a rope holds and does not pull', () => {
  const { w, s } = pilotAt(0, 0, 0); s.line = { side: 1, at: V3(0, GRAV.near - 0.5, 0), body: null, r: GRAV.near - 0.5, u: 0, t: 0, v0: 0 }; s.wasLine = 1;
  ticks(w, 1, c => { c.line = 1; }); assert.equal(s.gas, GRAV.gas); assert.ok(Math.abs(s.vel.y) < 1e-9 && s.pulling === 0, 'held, not wound');
});

/* ---- two swords ---- */
test('the forest issues everyone two swords and no gun, and fights with the real swing', () => {
  const w = forest({ battle: 'tdm' }); assert.equal(w.arms, 'twin'); assert.ok(w.swing && w.twin);
  for (const s of w.soldiers) assert.ok(s.blade && s.blade2 && s.hand === 'blade');
  const z = createWorld({ battle: 'duel', seats: [0], arms: 'twin' }); assert.equal(z.arms, 'standard', 'and no other room does'); assert.ok(!z.twin && !z.soldiers[0].blade2);
});

test('fire swings the right-hand sword and a tap of the guard key the left, which sweeps the other way; the key held is the guard, and swings nothing', () => {
  const { w, s } = pilotAt(0, 20, 0); let ev = slashes(ticks(w, 3, (c, i) => { c.fire = i === 0; }));
  assert.equal(ev.length, 1); assert.equal(ev[0].hand, 1); assert.ok(ev[0].arc && s.arc.hand === 1); const right = ev[0].sweep;
  ticks(w, 40); ev = slashes(ticks(w, 8, (c, i) => { c.guard = i < 4; })); assert.equal(ev.length, 1, 'a tap'); assert.equal(ev[0].hand, 0); assert.ok(!s.guard);
  assert.ok(ev[0].sweep[0] * right[0] + ev[0].sweep[1] * right[1] + ev[0].sweep[2] * right[2] < -0.99, 'mirrored');
  ticks(w, 40); let up = 0; ev = slashes(ticks(w, 30, c => { c.guard = true; }, () => { if (s.guard) up++; })); assert.equal(ev.length, 0); assert.equal(up, 30 - GRAV.tapTicks, 'the guard is up from the tenth tick');
  assert.equal(slashes(ticks(w, 5)).length, 0, 'and letting go of a held guard swings nothing');
  assert.equal(slashes(ticks(w, 3, (c, i) => { c.slash = i === 0; }))[0].hand, 1, 'slash is the right hand too');
});

test('a tap of the other hand late in a swing chains into it, as one hand chains', () => {
  const { w, s } = pilotAt(0, 30, 0), T = STYLES.medium.ticks, ev = slashes(ticks(w, T + 4, (c, i) => { c.fire = i === 0; c.guard = i >= T - 6 && i < T - 3; }));
  assert.deepEqual(ev.map(e => [e.hand, e.chain]), [[1, 0], [0, 1]]); assert.ok(s.arc && s.arc.hand === 0 && s.arc.t0 === T + 1, 'with no wait');
});

test('two swords guard a wider front than one, and a thrown sword leaves one to fight on with until it is picked up again', () => {
  const { w, s } = pilotAt(0, FLOOR, 0); ticks(w, 30); bind(w); s.guard = true;
  const side = a => V3(Math.sin(a), 0, -Math.cos(a)).multiplyScalar(R).add(s.pos), deg = Math.PI / 180;
  assert.ok(covers(s, side(60 * deg)) && !covers(s, side(70 * deg)), '50 degrees times 1.3'); s.guard = false;
  let ev = ticks(w, 2, (c, i) => { c.aim = [0, -1, 0]; c.q = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; c.throw = i === 0; }); assert.ok(ev.some(e => e.type === 'throw')); assert.ok(s.blade && !s.blade2 && s.hand === 'blade');
  bind(w); s.guard = true; assert.ok(!covers(s, side(60 * deg)), 'one sword: the guard it always was'); s.guard = false;
  ev = slashes(ticks(w, 20, (c, i) => { c.fire = i === 14; c.guard = i < 3; })); assert.deepEqual(ev.map(e => e.hand), [1], 'the tap has nothing to swing, fire has');
  ev = ticks(w, 60); assert.ok(ev.some(e => e.type === 'pickup' && e.id === s.id), 'it stuck in the ground at their feet'); assert.ok(s.blade && s.blade2);
  ticks(w, 40); assert.equal(slashes(ticks(w, 8, (c, i) => { c.guard = i < 4; }))[0].hand, 0);
});

/* ---- giants ---- */
// a pilot hanging in the air behind giant g's neck, `back` metres from the weak spot's outer face, looking at it; own: its speed, sideways
const behind = (back, o = {}) => { const w = forest(), s = w.pilots[0].soldier, g = w.giants[0], [fx, fz] = g.face, far = GIANT.torso[2] / 2 + back;
  s.pos.set(g.pos.x - fx * far, FOREST.floor + GIANT.weakUp - (EYE - ARC.drop) + 0.1, g.pos.z - fz * far); s.vel.set(0, 0, 0); if (o.own) s.vel.set(-fz * o.own, 0, fx * o.own); s.grab = false; s.contact = null;
  const aim = o.aim || [fx, 0, fz], yaw = Math.atan2(-aim[0], -aim[2]), q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  return { w, s, g, ev: ticks(w, o.ticks || 20, (c, i) => { c.aim = aim; c.q = q; c.fire = i === 0; }) }; };

test('the forest has 5 giants 15 m tall standing in the lanes, clear of the trunks, the starts and the line between the gates, and the same ones for the same seed', () => {
  for (const seed of [1, 7, 99]) { const w = forest({ seed }), trunks = w.stars.filter(st => st.part === 'trunk'); assert.equal(w.giants.length, FOREST.giants);
    for (const g of w.giants) { assert.equal(g.boxes.length, 3); assert.equal(Math.max(...g.boxes.map(b => b.max.y)) - FOREST.floor, GIANT.height); assert.equal(Math.min(...g.boxes.map(b => b.min.y)), FOREST.floor);
      assert.ok(Math.abs(g.pos.x) > 6 && Math.abs(Math.abs(g.pos.z) - GROUND_START.forest[0]) >= 20); for (const t of trunks) assert.ok(Math.hypot(t.c.x - g.pos.x, t.c.z - g.pos.z) > 8);
      assert.ok(Math.abs(g.weak.c.y - FOREST.floor - GIANT.weakUp) < 1e-9 && (g.weak.c.x - g.pos.x) * g.face[0] + (g.weak.c.z - g.pos.z) * g.face[1] < -1, 'the weak spot is behind its neck'); }
    assert.deepEqual(forest({ seed }).giants.map(g => [g.pos.x, g.pos.z, g.k]), w.giants.map(g => [g.pos.x, g.pos.z, g.k])); }
  assert.equal(createWorld({ battle: 'duel' }).giants, null);
});

test('a blade through the weak spot at 13 m/s drops the giant, which is out of play for 6 s and then stands again in the same place', () => {
  const m = behind(1.5), down = m.ev.find(e => e.type === 'giantDown'); assert.ok(down, JSON.stringify(m.ev.map(e => e.type)));
  assert.ok(down.speed > 12 && down.speed < 14.5, `${down.speed} m/s`); assert.equal(down.by, m.s.id); assert.equal(down.giant, 0); assert.ok(down.tick > 0 && down.own < 3); assert.equal(m.w.pilots[0].stats.giants, 1);
  assert.ok(m.g.down && m.g.boxes.every(b => b.max.y < FOREST.floor), 'nothing of it is left in the room');
  ticks(m.w, GRAV.giantBack * 60 - 30); assert.ok(m.g.down); const ev = ticks(m.w, 40); assert.ok(!m.g.down && ev.some(e => e.type === 'giantUp' && e.giant === 0));
  assert.equal(Math.max(...m.g.boxes.map(b => b.max.y)) - FOREST.floor, GIANT.height);
});

test('a blade through the weak spot at 10 m/s only glances, and a blade into its chest is stopped and does nothing', () => {
  let m = behind(1.1); const gl = m.ev.find(e => e.type === 'glance'); assert.ok(gl && gl.giant === 0, JSON.stringify(m.ev.map(e => e.type))); assert.ok(gl.speed > 9 && gl.speed < GRAV.giantCut, `${gl.speed} m/s`); assert.ok(!m.g.down);
  const c = forest(), s = c.pilots[0].soldier, g = c.giants[0], [fx, fz] = g.face; s.pos.set(g.pos.x - fx * (GIANT.torso[2] / 2 + 1.3), FOREST.floor + 10.5, g.pos.z - fz * (GIANT.torso[2] / 2 + 1.3)); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
  const yaw = Math.atan2(-fx, -fz), ev = ticks(c, 20, (cm, i) => { cm.aim = [fx, 0, fz]; cm.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; cm.fire = i === 0; });
  assert.ok(ev.some(e => e.type === 'giantHit' && e.weak === false && e.giant === 0)); assert.ok(!g.down && !ev.some(e => e.type === 'giantDown' || e.type === 'glance')); assert.ok(s.slashCd > 0 && !s.arc, 'the swing is over, with its wait');
});

test('flying into a giant at 25 m/s freezes the legs, as a trunk would, and a rope catches on one', () => {
  const w = forest(), s = w.pilots[0].soldier, g = w.giants[0], legs = g.boxes[0]; s.grab = false; s.contact = null;
  s.pos.set(legs.max.x + R + 25 * STEP * 0.5, FOREST.floor + 5, g.pos.z); s.vel.set(-25, 0, 0);
  const ev = ticks(w, 8); assert.equal(ev.find(e => e.type === 'impact').tier, 'legs'); assert.ok(s.fr.legs);
  const m = forest(), p = m.pilots[0].soldier, h = m.giants[0]; p.grab = false; p.contact = null; p.pos.set(h.pos.x + 20, FOREST.floor + 10, h.pos.z); p.vel.set(0, 0, 0);
  ticks(m, 1, c => { c.aim = [-1, 0, 0]; c.q = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; c.line = 1; }); assert.ok(p.line && Math.abs(p.line.at.x - h.boxes[1].max.x) < 0.01, 'on its chest');
});

test('a forest fight with a giant dropped in it replays to the same hash', () => {
  const run = () => { const m = behind(1.5, { ticks: 200 }); return [stateHash(m.w), m.g.drops]; }, a = run();
  assert.equal(a[1], 1); assert.deepEqual(run(), a);
});
