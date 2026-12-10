// A room with gravity, stage 1b: coming in to land on a rope, the two swords, and the practice giants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, covers, bind, giantSees, napeNeed, giantTop, grabBody, dropGiant, TORN, GRAV, GIANT, FOREST, GROUND_START, BLADE, ARC, STYLES, GRAV_STYLES, EYE, STEP, R, V3 } from '../src/sim/index.js';
import { cutArm, giantRage, moveGiant } from '../src/sim/giants.js';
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
  ticks(w, 60); ev = slashes(ticks(w, 8, (c, i) => { c.guard = i < 4; })); assert.equal(ev.length, 1, 'a tap'); assert.equal(ev[0].hand, 0); assert.ok(!s.guard);
  assert.ok(ev[0].sweep[0] * right[0] + ev[0].sweep[1] * right[1] + ev[0].sweep[2] * right[2] < -0.99, 'mirrored');
  ticks(w, 60); let up = 0; ev = slashes(ticks(w, 30, c => { c.guard = true; }, () => { if (s.guard) up++; })); assert.equal(ev.length, 0); assert.equal(up, 30 - GRAV.tapTicks, 'the guard is up from the tenth tick');
  assert.equal(slashes(ticks(w, 5)).length, 0, 'and letting go of a held guard swings nothing');
  assert.equal(slashes(ticks(w, 3, (c, i) => { c.slash = i === 0; }))[0].hand, 1, 'slash is the right hand too');
});

test('a tap of the other hand late in a swing chains into it, as one hand chains', () => {
  const { w, s } = pilotAt(0, 30, 0), T = GRAV_STYLES.medium.wind + GRAV_STYLES.medium.ticks, ev = slashes(ticks(w, T + 4, (c, i) => { c.fire = i === 0; c.guard = i >= T - 6 && i < T - 3; }));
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
// a pilot hanging in the air behind giant g's neck, `back` metres from the weak spot's outer face, looking at it; own: its speed, sideways. Calm giants (GIANT.fury 0): all of one build, the cut at giantCut
const withG = (k, v, fn) => { const was = GIANT[k]; GIANT[k] = v; try { return fn(); } finally { GIANT[k] = was; } };
const behind = (back, o = {}) => withG('fury', 0, () => { const w = forest(o.w), s = w.pilots[0].soldier, g = w.giants[0], [fx, fz] = g.face, far = GIANT.torso[2] / 2 + back; for (const h of w.giants) h.still = true;
  s.pos.set(g.pos.x - fx * far, FOREST.floor + GIANT.weakUp - (EYE - ARC.drop) + 0.1, g.pos.z - fz * far); s.vel.set(0, 0, 0); if (o.own) s.vel.set(-fz * o.own, 0, fx * o.own); s.grab = false; s.contact = null;
  const aim = o.aim || [fx, 0, fz], yaw = Math.atan2(-aim[0], -aim[2]), q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  return { w, s, g, ev: ticks(w, o.ticks || 20, (c, i) => { c.aim = aim; c.q = q; c.fire = i === 0; if (o.move) c.move = o.move; }) }; });

test('the forest has 5 giants of about 15 m (13.5 to 16.5, each its own) standing in the lanes, clear of the trunks, the starts and the line between the gates, and the same ones for the same seed', () => {
  for (const seed of [1, 7, 99]) { const w = forest({ seed }), trunks = w.stars.filter(st => st.part === 'trunk'); assert.equal(w.giants.length, FOREST.giants); for (const g of w.giants) assert.ok(g.h >= 15 * (1 - GIANT.vary.height) && g.h <= 15 * (1 + GIANT.vary.height), `${g.h} m`);
    for (const g of w.giants) { assert.equal(g.boxes.length, 3); assert.ok(Math.abs(Math.max(...g.boxes.map(b => b.max.y)) - FOREST.floor - g.h) < 1e-9); assert.ok(Math.abs(Math.min(...g.boxes.map(b => b.min.y)) - FOREST.floor) < 1e-9);
      assert.ok(Math.abs(g.pos.x) > 6 && Math.abs(Math.abs(g.pos.z) - GROUND_START.forest[0]) >= 20); for (const t of trunks) assert.ok(Math.hypot(t.c.x - g.pos.x, t.c.z - g.pos.z) > 8);
      assert.ok(Math.abs(g.weak.c.y - FOREST.floor - GIANT.weakUp * g.sc) < 1e-9 && (g.weak.c.x - g.pos.x) * g.face[0] + (g.weak.c.z - g.pos.z) * g.face[1] < -0.5 * g.sc, 'the weak spot is behind its neck'); }
    assert.deepEqual(forest({ seed }).giants.map(g => [g.pos.x, g.pos.z, g.k]), w.giants.map(g => [g.pos.x, g.pos.z, g.k])); }
  assert.equal(createWorld({ battle: 'duel' }).giants, null);
});

test('a blade through the weak spot faster than giantCut kills the giant, which lies on the ground where it fell for the rest of the round', () => {
  const m = behind(2), down = m.ev.find(e => e.type === 'giantDown'); assert.ok(down, JSON.stringify(m.ev.map(e => e.type)));
  assert.ok(down.speed > GRAV.giantCut && down.speed < 70, `${down.speed} m/s`); /* (the snappy sweep: about 56 m/s two metres off, where the long even one made 13) */ assert.equal(down.by, m.s.id); assert.equal(down.giant, 0); assert.ok(down.tick > 0 && down.own < 3, `own ${down.own}`); assert.equal(m.w.pilots[0].stats.giants, 1);
  assert.ok(m.g.down && m.g.boxes.every(b => b.min.y >= FOREST.floor - 1e-9 && b.max.y <= FOREST.floor + GIANT.torso[2] + 1e-9), 'it lies on the ground, a body to stand on'); assert.ok(m.g.weak.c.y < FOREST.floor - 100, 'and its neck cannot be cut again');
  const ev = ticks(m.w, 40 * 60); assert.ok(m.g.down && m.g.dead && !ev.some(e => e.type === 'giantUp'), 'still dead 40 s on');
});

test('a blade through the weak spot slower than giantCut, raised to 200 m/s, only glances, while the rules\' own giantCut drops it at that speed; a blade into its chest from in front strikes it once, does nothing and sweeps on', () => withG('fury', 0, () => {
  assert.ok(GRAV.giantCut < 9); const was = GRAV.giantCut; GRAV.giantCut = 200; let m; try { m = behind(1.5); } finally { GRAV.giantCut = was; } const gl = m.ev.find(e => e.type === 'glance'); assert.ok(gl && gl.giant === 0, JSON.stringify(m.ev.map(e => e.type))); assert.ok(gl.speed > was && gl.speed < 200, `${gl.speed} m/s`); assert.ok(!m.g.down);
  const c = forest(), s = c.pilots[0].soldier, g = c.giants[0], [fx, fz] = g.face; for (const h of c.giants) h.still = true; s.pos.set(g.pos.x - fx * (GIANT.torso[2] / 2 + 1.3), FOREST.floor + 10.5, g.pos.z - fz * (GIANT.torso[2] / 2 + 1.3)); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
  let going = null; const yaw = Math.atan2(-fx, -fz), ev = ticks(c, 30, (cm, i) => { cm.aim = [fx, 0, fz]; cm.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; cm.fire = i === 0; }, (i, e) => { if (going == null && e.some(x => x.type === 'giantHit')) going = !!s.arc; }); // (whether the blade was still going on the tick of the blow)
  assert.ok(ev.some(e => e.type === 'giantHit' && e.weak === false && e.giant === 0)); assert.ok(!g.down && !ev.some(e => e.type === 'giantDown' || e.type === 'glance')); assert.equal(ev.filter(e => e.type === 'giantHit').length, 1, 'one blow a swing'); assert.ok(going, 'the blade goes on through');
}));

test('from behind, a swing whose blade crosses the giant\'s head on its way still drops it at the nape; from in front the same swing does not', () => withG('fury', 0, () => {
  const m = behind(2, { move: [0, 1] }), types = m.ev.map(e => e.type); assert.ok(types.indexOf('giantHit') >= 0 && types.indexOf('giantHit') < types.indexOf('giantDown'), JSON.stringify(types)); assert.ok(m.g.down); // (a sweep from above down: through the head, then the neck)
  const w = forest(), s = w.pilots[0].soldier, g = w.giants[0], [fx, fz] = g.face, n = g.weak.c, far = GIANT.torso[2] + 1.5; for (const h of w.giants) h.still = true;
  s.pos.set(n.x + fx * far, n.y - (EYE - ARC.drop), n.z + fz * far); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; const yaw = Math.atan2(fx, fz);
  const ev = ticks(w, 40, (c, i) => { c.aim = [-fx, 0, -fz]; c.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; c.fire = i === 0; }); assert.ok(ev.some(e => e.type === 'giantHit')); assert.ok(!g.down && !ev.some(e => e.type === 'giantDown' || e.type === 'glance'), JSON.stringify(ev.map(e => e.type)));
}));

test('after a giant is cut down, a giant within GIANT.rage.r drops any meal and hunts the cutter and is madder than before, one further off is not, and the rage fades back', () => {
  const w = forest(), s = w.pilots[0].soldier; bind(w); const g = w.giants[0], d = o => Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z);
  const near = w.giants.find(o => o !== g && d(o) <= GIANT.rage.r), far = w.giants.find(o => o !== g && d(o) > GIANT.rage.r); assert.ok(near && far, 'one of each in this forest');
  const food = w.soldiers.find(o => o !== s); near.meal = true; near.target = food.id; near.hunt = 2; // (walking to a meal: rage beats it)
  dropGiant(g, s, 20, g.weak.c.clone()); const ev = drainEvents(w).filter(e => e.type === 'giantRage'); assert.ok(!near.meal, 'the meal is dropped');
  assert.equal(near.target, s.id); assert.equal(near.hunt, 2); assert.ok(giantRage(w, near) > 0); assert.ok(ev.some(e => e.giant === near.i && e.by === s.id && e.cause === g.i));
  assert.notEqual(far.target, s.id); assert.equal(giantRage(w, far), 0); assert.ok(!ev.some(e => e.giant === far.i));
  w.time += GIANT.rage.fade + 1; assert.equal(giantRage(w, near), 0, 'faded');
  withG('fury', 0, () => { const c = forest(), p = c.pilots[0].soldier; bind(c); const n = c.giants.find(o => o !== c.giants[0] && Math.hypot(o.pos.x - c.giants[0].pos.x, o.pos.z - c.giants[0].pos.z) <= GIANT.rage.r); dropGiant(c.giants[0], p, 20, c.giants[0].weak.c.clone()); assert.equal(n.target, p.id, 'a calm giant turns to the cutter'); assert.equal(giantRage(c, n), 0, 'and stays calm'); });
});

test('a giant\'s box moving at 9 m/s onto a suit leaves it outside, and so does one the suit is holding on to', () => {
  const gap = (s, g) => Math.min(...g.boxes.map(b => Math.hypot(s.pos.x - Math.max(b.min.x, Math.min(s.pos.x, b.max.x)), s.pos.y - Math.max(b.min.y, Math.min(s.pos.y, b.max.y)), s.pos.z - Math.max(b.min.z, Math.min(s.pos.z, b.max.z)))));
  for (const hold of [false, true]) { const w = forest(), s = w.pilots[0].soldier, g = w.giants[0], [fx, fz] = g.face; bind(w); const torso = g.boxes[1];
    s.pos.set(g.pos.x + fx * (torso.h.x + torso.h.z + 3), FOREST.floor + 10.5, g.pos.z + fz * (torso.h.x + torso.h.z + 3)); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
    if (hold) { s.pos.set(g.pos.x + fx * (torso.h.z + R), torso.c.y, g.pos.z + fz * (torso.h.z + R)); s.grab = true; s.contact = { n: V3(fx, 0, fz), kind: 'wall', star: torso }; }
    const v = 9 * STEP;
    for (let i = 0; i < 60; i++) { moveGiant(w, g, g.pos.x + fx * v, g.pos.z + fz * v); assert.ok(gap(s, g) >= R - 1e-6, `${hold ? 'holding' : 'in the way'}, tick ${i}: ${gap(s, g)} m`); }
    assert.ok(s.vel.x * fx + s.vel.z * fz >= 9 - 1e-6, 'and pushed on at the box\'s speed');
  }
  // a giant's legs walking at 9 m/s onto a suit against a trunk do not push it into the trunk: out to the side instead
  const w = forest(), s = w.pilots[0].soldier, g = w.giants[0]; bind(w); const t = w.stars.find(st => st.part === 'trunk'), legs = g.boxes[0], box = b => Math.hypot(s.pos.x - Math.max(b.min.x, Math.min(s.pos.x, b.max.x)), s.pos.y - Math.max(b.min.y, Math.min(s.pos.y, b.max.y)), s.pos.z - Math.max(b.min.z, Math.min(s.pos.z, b.max.z)));
  moveGiant(w, g, t.min.x - 3 - legs.h.x, t.c.z); s.pos.set(t.min.x - R, FOREST.floor + 4, t.c.z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
  for (let i = 0; i < 18; i++) { moveGiant(w, g, g.pos.x + 9 * STEP, g.pos.z); assert.ok(gap(s, g) >= R - 1e-6 && box(t) >= R - 1e-6, `tick ${i}: ${gap(s, g)} m off the giant, ${box(t)} off the trunk`); }
});

test('flying into a giant at 43 m/s freezes the legs, as a trunk would, and a rope catches on one', () => {
  const V = (GRAV.hurtLegs + GRAV.hurtFull) / 2;
  const w = forest(), s = w.pilots[0].soldier, g = w.giants[0], legs = g.boxes[0]; for (const h of w.giants) h.still = true; s.grab = false; s.contact = null;
  s.pos.set(legs.max.x + R + V * STEP * 0.5, FOREST.floor + 5, g.pos.z); s.vel.set(-V, 0, 0);
  const ev = ticks(w, 12); assert.equal(ev.find(e => e.type === 'impact').tier, 'legs'); assert.ok(s.fr.legs);
  const m = forest(), p = m.pilots[0].soldier, h = m.giants[0]; for (const x of m.giants) x.still = true; p.grab = false; p.contact = null; p.pos.set(h.pos.x + 20, FOREST.floor + 10, h.pos.z); p.vel.set(0, 0, 0);
  ticks(m, 1, c => { c.aim = [-1, 0, 0]; c.q = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; c.line = 1; }); assert.ok(p.line && Math.abs(p.line.at.x - h.boxes[1].max.x) < 0.01, 'on its chest');
});

test('a forest fight with a giant dropped in it replays to the same hash', () => {
  const run = () => { const m = behind(1.5, { ticks: 200 }); return [stateHash(m.w), m.g.drops]; }, a = run();
  assert.equal(a[1], 1); assert.deepEqual(run(), a);
});

/* ---- the giants hunt ---- */
// a world with one giant awake (giant 0, 15 m) and the rest standing still; a pilot hovering at p (put back there every tick until `free` says so)
const awake = (o = {}) => { const w = forest(o), s = w.pilots[0].soldier, g = w.giants[0]; for (const h of w.giants) h.still = h !== g; s.grab = false; s.contact = null; return { w, s, g }; };
const ahead = (g, d, up) => V3(g.pos.x + g.face[0] * d, FOREST.floor + up, g.pos.z + g.face[1] * d);
const hover = (w, s, p, n, free = () => false) => ticks(w, n, null, (i, ev) => { if (free(ev)) return true; s.pos.copy(p); s.vel.set(0, 0, 0); s.contact = null; return false; });
// ticks from a grab until the pilot is Down: held `hold` s calm, eaten in less mad
const EATEN = GIANT.hold * 60 + 10;

test('a giant sees a pilot in front of it in the open, and not through a trunk, nor one far behind it', () => {
  const { w, s, g } = awake(); bind(w); s.pos.copy(ahead(g, 30, 10)); assert.ok(giantSees(g, s), 'in the open, 30 m in front');
  s.pos.copy(ahead(g, -30, 10)); assert.ok(!giantSees(g, s), '30 m behind');
  const eye = V3(g.pos.x, FOREST.floor + 13.9, g.pos.z), t = w.stars.filter(st => st.part === 'trunk').sort((a, b) => a.c.distanceTo(eye) - b.c.distanceTo(eye))[0], d = V3(t.c.x - eye.x, 0, t.c.z - eye.z).normalize();
  g.face = [d.x, d.z]; s.pos.set(t.c.x + d.x * 6, eye.y, t.c.z + d.z * 6); assert.ok(!giantSees(g, s), 'behind a trunk');
});

test('a giant that sees a pilot turns its head to them and walks toward them, and its weak spot is always behind where it looks', () => {
  const { w, s, g } = awake(), ev = hover(w, s, ahead(g, 25, 8), 30); assert.ok(ev.some(e => e.type === 'giantSee' && e.id === s.id && e.giant === 0), 'it saw the pilot');
  const from = Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z); hover(w, s, s.pos.clone(), 240, () => g.act || g.held >= 0);
  assert.ok(Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z) < from - 6 || g.act, `it came on: ${from.toFixed(1)} m then ${Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z).toFixed(1)} m`);
  // the pilot moves round to its side: the head follows, and the nape stays on the far side of the neck from them
  const side = V3(g.pos.x - g.face[1] * 20, FOREST.floor + 10, g.pos.z + g.face[0] * 20); hover(w, s, side, 90);
  const lx = side.x - g.pos.x, lz = side.z - g.pos.z, l = Math.hypot(lx, lz);
  assert.ok((g.face[0] * lx + g.face[1] * lz) / l > 0.6, 'it looks at them');
  assert.ok((g.weak.c.x - g.pos.x) * lx + (g.weak.c.z - g.pos.z) * lz < 0, 'and the weak spot is turned away from them');
});

test('a swipe that meets a pilot is an impact at the hand’s speed, and the pilot flies off with the hand', () => withG('grabShare', 0, () => {
  const { w, s, g } = awake(); let swat = null; const ev = hover(w, s, ahead(g, 6, 10), 240, ev => (swat = ev.find(e => e.type === 'giantSwat' && e.id === s.id))); ev.push(...ticks(w, 10));
  assert.ok(ev.some(e => e.type === 'giantSwipe' && e.giant === 0), JSON.stringify([...new Set(ev.map(e => e.type))])); assert.ok(swat, 'the hand met the pilot');
  const imp = ev.find(e => e.type === 'impact' && e.id === s.id); assert.ok(imp && Math.abs(imp.speed - swat.speed) < 1e-9 && imp.speed > GRAV.hurt, `an impact at ${swat.speed.toFixed(1)} m/s`);
}));

test('a calm giant’s grab holds the pilot in its hand, a swing of the sword cuts it free and lames that arm, and held too long the pilot is Down', () => withG('fury', 0, () => withG('grabShare', 1, () => {
  let { w, s, g } = awake(), ev = hover(w, s, ahead(g, 6, 10), 300, ev => ev.some(e => e.type === 'giantGrab'));
  const grab = ev.find(e => e.type === 'giantGrab'); assert.ok(grab && grab.id === s.id && s.inHand && g.held === s.id, 'caught');
  ticks(w, 30); assert.ok(s.inHand && s.pos.distanceTo(g.arms[grab.arm].hand) < 1e-9, 'it moves with the hand'); assert.ok(!s.line && !s.line2);
  ev = ticks(w, 6, (c, i) => { c.fire = i === 0; }); const free = ev.find(e => e.type === 'giantFree');
  assert.ok(free && free.how === 'cut' && !s.inHand && g.held === -1, JSON.stringify(ev.map(e => e.type))); assert.ok(g.arms[grab.arm].off > w.time + GIANT.armOff - 1, 'that arm hangs useless'); assert.ok(!s.full);
  ({ w, s, g } = awake()); ev = hover(w, s, ahead(g, 6, 10), 300, ev => ev.some(e => e.type === 'giantGrab')); assert.ok(s.inHand);
  ev = ticks(w, EATEN); assert.ok(ev.some(e => e.type === 'giantCrush' && e.id === s.id) && s.full && !s.inHand, 'crushed, and Down');
})));

test('in the hunt a giant killed is a point, and every giant dead wins it; a pilot a giant puts Down is a point to the giants and back in five seconds', () => {
  const m = behind(1.5, { w: { battle: 'hunt' } }); assert.equal(m.w.arena, 'hunt'); assert.ok(m.g.down); assert.deepEqual(m.w.score, [1, 0]);
  assert.equal(m.w.armies[1].soldiers.length, 0, 'nobody on the giants’ side'); assert.ok(m.w.giants.length === FOREST.giants);
  for (const g of m.w.giants.slice(0, -1)) g.dead = true; ticks(m.w, 40); assert.equal(m.w.result, null, 'one still alive');
  m.w.giants.at(-1).dead = true; ticks(m.w, 40); assert.equal(m.w.result && m.w.result.winner, 0, 'all dead wins it');
  withG('grabShare', 1, () => { const { w, s, g } = awake({ battle: 'hunt' }); s.shieldT = -1; hover(w, s, ahead(g, 6, 10), 300, ev => ev.some(e => e.type === 'giantGrab')); assert.ok(s.inHand);
    ticks(w, EATEN); assert.ok(s.full); assert.deepEqual(w.score, [0, 1]); ticks(w, 5 * 60 + 10); assert.ok(!s.full, 'back after five seconds'); });
  assert.equal(createWorld({ map: 'sphere', battle: 'hunt' }).map, 'forest', 'the hunt is played where there are giants');
});

test('a hunt of bots replays to the same hash, and the giants in it walk, see and strike', () => {
  const run = () => { const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed: 3 }), seen = new Set(); for (let i = 0; i < 60 * 40; i++) { step(w); for (const e of drainEvents(w)) seen.add(e.type); } return [stateHash(w), [...seen].filter(t => t.startsWith('giant')).sort()]; };
  const a = run(); assert.deepEqual(run(), a); for (const t of ['giantStep', 'giantSee']) assert.ok(a[1].includes(t), a[1].join());
});


/* ---- mad giants (GIANT.fury) ---- */
const huntRun = (map, seed, n, each) => { const w = createWorld({ map, battle: 'hunt', pilots: 0, seed }); for (let i = 0; i < n; i++) { step(w); const ev = drainEvents(w); if (each) each(w, ev); } return w; };

test('at fury 0 the giants are as they always were: a forest and a wilds hunt hash as they did before the madness', () => withG('fury', 0, () => {
  assert.equal(stateHash(huntRun('forest', 3, 1800)), '841dc536'); assert.equal(stateHash(huntRun('wilds', 5, 1800)), 'dc7ac712'); // (the forest's taken again when a hand came to refuse a catch it could not hold (catchLoad): it was 03ec3636; the forest's taken again when a grip came to close on the drawn suit (a hand cannot close on a body leaving faster than HOLD.chase): it was 9fc446e7, and before the joint 84c142b9. the wilds' hunt: its giants round the hunters since bigmaps.js, so a hash of its own; both retaken when the tank grew to 10 s; both again when the bots began to land on the brake and roll late and perches filled it fast, when the bots' look began to turn at a pilot's rate, and for the softer landings and the jump that rises; the forest's again when the hunt got a forest of its own, battles.js huntWoodLayout; the wilds' when walking began to gather speed, the move keys began to reel and the roll's wait got a dash; both when the swing grew long and the nape grew, the forest's again when a moving giant began to put suits out of its way)
  assert.ok(Math.abs(forest().giants[0].L - 0.62 * 15) < 1e-9, 'and the arm of old');
}));

test('a mad giant hears a pilot on the move 200 m away and out of its sight, and goes there', () => {
  const w = stillBots(createWorld({ map: 'wilds', battle: 'duel', seats: [0], seed: 7 })), s = w.pilots[0].soldier, g = w.giants[0]; g.still = false; s.grab = false;
  const p = V3(g.pos.x - g.face[0] * 200, g.pos.y + 30, g.pos.z - g.face[1] * 200); bind(w); s.pos.copy(p); assert.ok(!giantSees(g, s), 'behind it, far off');
  const from = Math.hypot(p.x - g.pos.x, p.z - g.pos.z); ticks(w, 8 * 60, null, () => { s.pos.copy(p); s.vel.set(6, 0, 0); s.contact = null; return false; });
  assert.ok(Math.hypot(p.x - g.pos.x, p.z - g.pos.z) < from - 20, `${from.toFixed(0)} m, then ${Math.hypot(p.x - g.pos.x, p.z - g.pos.z).toFixed(0)} m`);
});

test('a mad giant sprints at a pilot at well over twice the walk it had', () => {
  const { w, s, g } = awake(); let top = 0, last = g.pos.clone();
  hover(w, s, ahead(g, 70, 12), 5 * 60, () => { top = Math.max(top, Math.hypot(g.pos.x - last.x, g.pos.z - last.z) * 60); last.copy(g.pos); return false; });
  assert.ok(top > 2 * GIANT.walk[1] && top <= GIANT.mad.run[1][1] * GIANT.lungeFast + 1e-6, `${top.toFixed(1)} m/s`);
});

// giant 0 awake and the pilot hanging `up` m up the trunk nearest it, on its side, on a rope in the trunk; near: the giant moved to stand that far off the trunk, facing it
// (the pilot moves about a little where it hangs, so the giant hears it)
const onTrunk = (up, near, tall = 0) => { const { w, s, g } = awake(), t = w.stars.filter(st => st.part === 'trunk' && st.max.y > FOREST.floor + tall).map(st => [st, Math.hypot(st.c.x - g.pos.x, st.c.z - g.pos.z)]).sort((a, b) => a[1] - b[1])[0][0];
  const d = V3(g.pos.x - t.c.x, 0, g.pos.z - t.c.z).normalize(), p = V3(t.c.x + d.x * (FOREST.thick / 2 + 1), FOREST.floor + up, t.c.z + d.z * (FOREST.thick / 2 + 1));
  if (near) { g.pos.set(t.c.x + d.x * (FOREST.thick / 2 + near), FOREST.floor, t.c.z + d.z * (FOREST.thick / 2 + near)); g.yaw = g.look = Math.atan2(-d.z, -d.x); }
  s.line = { side: 1, at: V3(t.c.x + d.x * FOREST.thick / 2, FOREST.floor + up + 2, t.c.z + d.z * FOREST.thick / 2), body: null, r: 2, u: 0, t: 5, v0: 0 }; s.wasLine = 1;
  return { w, s, g, p, run: (n, stop) => ticks(w, n, c => { c.line = 1; }, (i, e) => { s.pos.copy(p); s.vel.set(0, 4, 0); s.contact = null; return e.some(x => x.type === stop); }) }; };
test('a mad giant shakes the trunk a pilot hangs from out of its reach, after a wind-up, and the rope slips', () => {
  const { s, run } = onTrunk(45, 6), ev = run(4 * 60, 'giantShake'), sh = ev.find(e => e.type === 'giantShake');
  assert.ok(sh && sh.ids.includes(s.id) && ev.some(e => e.type === 'giantWindup' && e.kind === 'shake'), JSON.stringify([...new Set(ev.map(e => e.type))])); assert.ok(!s.line, 'the rope is off');
});

test('a mad giant leaps at a pilot on a rope in a trunk within 30 m, after a wind-up', () => {
  const { s, run } = onTrunk(18), ev = run(4 * 60, 'giantLeap');
  const leap = ev.find(e => e.type === 'giantLeap'), wind = ev.find(e => e.type === 'giantWindup' && e.kind === 'leap');
  assert.ok(leap && leap.phase === 'up' && leap.id === s.id && wind, JSON.stringify([...new Set(ev.map(e => e.type))]));
});

test('every mad swipe and grab is wound up at least 15 ticks before it can land, and one pilot takes one blow a tick', () => {
  const last = {}, hits = {}; let n = 0;
  for (const seed of [1, 4]) huntRun('forest', seed, 40 * 60, (w, ev) => { for (const e of ev) {
    if (e.type === 'giantWindup') last[e.giant] = w.tick;
    if (e.type === 'giantSwat' || (e.type === 'giantGrab' && !e.meal)) { n++; assert.ok(last[e.giant] != null && w.tick - last[e.giant] >= 15, `${e.type} ${w.tick - last[e.giant]} ticks after its wind-up`);
      const k = `${seed}:${w.tick}:${e.id}`; assert.ok(!hits[k], 'two blows in one tick'); hits[k] = true; } } });
  assert.ok(n >= 5, `${n} blows`);
});

test('the smallest giants run on all fours now and then, and only they do', () => {
  const on = new Set(); let w; w = huntRun('wilds', 5, 30 * 60, (x, ev) => { for (const e of ev) if (e.type === 'giantCrawl' && e.on) on.add(e.giant); });
  assert.ok(on.size > 0); for (const i of on) assert.equal(w.giants[i].size, 0);
});

test('a grab not cut free ends in the giant eating the pilot: two limbs, then the body, and the pilot is Down', () => withG('grabShare', 1, () => {
  const { w, s, g } = awake(); hover(w, s, ahead(g, 6, 10), 300, ev => ev.some(e => e.type === 'giantGrab')); assert.ok(s.inHand);
  const eat = ticks(w, EATEN).filter(e => e.type === 'giantEat'); assert.deepEqual(eat.map(e => e.victim), [s.id, s.id, s.id]); assert.equal(eat[2].part, 'body');
  assert.ok(s.full && !s.inHand && s.torn & TORN.body && [TORN.armL, TORN.armR, TORN.legL, TORN.legR].filter(b => s.torn & b).length === 2, `torn ${s.torn}`);
}));

// giant 0 awake with the other side's bot Down at its feet in front of it, and the pilot far behind it and still
const feast = () => { const { w, s, g } = awake(), b = w.soldiers.find(o => o !== s); bind(w); b.pos.copy(ahead(g, 7, 0.5)); b.vel.set(0, 0, 0); b.full = true; s.pos.copy(ahead(g, -120, 20)); return { w, s, g, b }; };
test('a giant with nobody to hunt picks up a body and eats it, and drops it for a pilot who flies past fast', () => {
  let { w, s, g, b } = feast(), ev = hover(w, s, s.pos.clone(), 6 * 60, e => e.some(x => x.type === 'giantEat'));
  assert.ok(ev.some(e => e.type === 'giantGrab' && e.meal && e.id === b.id) && ev.some(e => e.type === 'giantEat' && e.victim === b.id), JSON.stringify([...new Set(ev.map(e => e.type))]));
  ({ w, s, g, b } = feast()); hover(w, s, s.pos.clone(), 4 * 60, e => e.some(x => x.type === 'giantGrab')); assert.ok(g.meal && g.held === b.id, 'it has the body');
  const p = ahead(g, -40, 15); ev = ticks(w, 60, null, (i, e) => { s.pos.copy(p).addScaledVector(V3(-g.face[1], 0, g.face[0]), (i - 30) * 0.4); s.vel.set(-g.face[1] * 24, 0, g.face[0] * 24); s.contact = null; return e.some(x => x.type === 'giantDrop'); });
  assert.ok(ev.some(e => e.type === 'giantDrop' && e.victim === b.id && e.id === s.id) && g.target === s.id && !g.meal && !b.inHand);
});

test('a mad giant goes for a pilot on the move before a still one a little nearer', () => {
  const { w, s, g } = awake(), o = w.soldiers.find(x => x !== s), still = ahead(g, -60, 10), moving = ahead(g, -70, 10); moving.x += g.face[1] * 20; moving.z -= g.face[0] * 20;
  ticks(w, 30, null, () => { s.pos.copy(still); s.vel.set(0, 0, 0); o.pos.copy(moving); o.vel.set(15, 0, 0); s.contact = o.contact = null; return false; });
  assert.equal(g.target, o.id); assert.ok(Math.hypot(moving.x - g.pos.x, moving.z - g.pos.z) > Math.hypot(still.x - g.pos.x, still.z - g.pos.z));
});

/* ---- dead giants, every giant its own, the climber ---- */
test('a giant killed in the hunt is a body on the ground until the round ends: a rope ties to it a tick before the end', () => {
  const m = behind(1.5, { w: { battle: 'hunt' } }), { w, s, g } = m; assert.ok(g.dead); w.time = 480 - 30 * STEP; ticks(w, 28); assert.equal(w.result, null); assert.ok(g.down && g.dead);
  const b = g.boxes[1]; s.pos.set(b.c.x, b.c.y + 12, b.c.z); s.vel.set(0, 0, 0); s.contact = null; ticks(w, 1, c => { c.aim = [0, -1, 0]; c.q = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; c.line = 1; });
  assert.ok(s.line && g.boxes.some(x => x.min.x - 0.01 <= s.line.at.x && s.line.at.x <= x.max.x + 0.01 && x.min.y - 0.01 <= s.line.at.y && s.line.at.y <= x.max.y + 0.01 && x.min.z - 0.01 <= s.line.at.z && s.line.at.z <= x.max.z + 0.01), 'tied to the body');
  ticks(w, 40); assert.ok(w.result && w.result.reason === 'time' || w.result, 'and then the round is over');
});

test('two mad giants of one size differ in height, arms, build, pace, temper and face, from the seed', () => {
  const [a, b] = forest().giants, k = g => [g.h, g.L / g.h, g.kw / g.sc, g.kind.pace, g.kind.temper, g.kind.face];
  k(a).forEach((v, i) => assert.notEqual(v, k(b)[i], `${i}`)); assert.ok(a.L / a.h >= GIANT.vary.arm[0] && a.L / a.h <= GIANT.vary.arm[1]); assert.ok(['swipe', 'grab', 'leap', 'stomp'].includes(a.kind.fav));
  assert.deepEqual(forest().giants.map(k), forest().giants.map(k), 'the same for the same seed'); assert.equal(forest().giants.filter(g => g.kind.climber).length, 1, 'and one of them climbs');
});

test('the climber goes up a trunk to a pilot hanging 40 m up it within 20 s, and comes in reach of them', () => {
  const { w, s, g, run } = onTrunk(40, 6, 46); g.kind.climber = true; let up = -1;
  const ev = run(20 * 60, 'giantWindup'), on = ev.find(e => e.type === 'giantClimb' && e.on), wind = ev.find(e => e.type === 'giantWindup' && e.id === s.id && (e.kind === 'swipe' || e.kind === 'grab'));
  assert.ok(on && wind, JSON.stringify([...new Set(ev.map(e => e.type))])); assert.ok(g.pos.y > FOREST.floor + 15 && g.climb, `up ${(g.pos.y - FOREST.floor).toFixed(1)} m`);
});

/* ---- hiding and death from above ---- */
test('a mad giant does not notice a still pilot 30 m above its head and behind it for 2 s', () => {
  const { w, s, g } = awake(), ev = hover(w, s, V3(g.pos.x - g.face[0] * 6, FOREST.floor + g.h + 30, g.pos.z - g.face[1] * 6), 150);
  assert.ok(!ev.some(e => e.type === 'giantSee') && g.target !== s.id, `target ${g.target}`);
});

test('a pilot walking on the ground 40 m from a 15 m giant is caught within 8 s', () => {
  const { w, s, g } = awake(); s.pos.copy(ahead(g, 40, 0)); s.pos.y = FLOOR; let caught = null;
  ticks(w, 8 * 60, c => { c.move = [0, 1]; }, (i, ev) => !!(caught = ev.find(e => (e.type === 'giantSwat' || e.type === 'giantGrab') && e.id === s.id)));
  assert.ok(caught, `${Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z).toFixed(1)} m off at the end`);
});

test('a mad giant’s grab is final: the pilot’s own sword swung in its fist frees nobody, and they are eaten', () => withG('grabShare', 1, () => {
  const { w, s, g } = awake(); hover(w, s, ahead(g, 6, 10), 300, ev => ev.some(e => e.type === 'giantGrab')); assert.ok(s.inHand);
  let ev = ticks(w, 40, (c, i) => { c.fire = i % 20 === 0; }); assert.ok(!ev.some(e => e.type === 'giantFree' || e.type === 'giantArm') && s.inHand, 'still held');
  ev = ticks(w, EATEN); assert.ok(ev.some(e => e.type === 'giantCrush' && e.id === s.id) && s.full);
}));

test('another pilot cutting the nape of a giant while it eats frees the one in its fist, hurt but alive', () => withG('grabShare', 1, () => withG('sidePass', 0, () => {
  const { w, s, g } = awake(), o = w.soldiers.find(x => x !== s); s.pos.copy(ahead(g, -150, 5));
  ticks(w, 300, null, (i, ev) => { o.pos.copy(ahead(g, 6, 10)); o.vel.set(4, 0, 0); o.contact = null; s.vel.set(0, 0, 0); return ev.some(e => e.type === 'giantGrab'); }); assert.ok(o.inHand && g.held === o.id);
  g.still = true; bind(w); const [fx, fz] = g.face, far = GIANT.torso[2] / 2 * g.kw + 1.5; s.pos.set(g.pos.x - fx * far, g.weak.c.y - (EYE - ARC.drop) + 0.1, g.pos.z - fz * far); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
  const yaw = Math.atan2(-fx, -fz), ev = ticks(w, 20, (c, i) => { c.aim = [fx, 0, fz]; c.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; c.fire = i === 0; });
  assert.ok(ev.some(e => e.type === 'giantDown') && ev.some(e => e.type === 'giantFree' && e.id === o.id && e.how === 'nape'), JSON.stringify([...new Set(ev.map(e => e.type))])); assert.ok(!o.full && !o.inHand);
})));

test('a dive onto the nape cuts at giantCut, and a level pass needs more', () => {
  const { w, s, g } = awake(); bind(w); s.vel.set(0, -20, 0); assert.equal(napeNeed(g, s), GRAV.giantCut); s.vel.set(20, 0, 0); assert.ok(Math.abs(napeNeed(g, s) - GRAV.giantCut * (1 + GIANT.sidePass)) < 1e-9);
  withG('fury', 0, () => assert.equal(napeNeed(g, s), GRAV.giantCut, 'calm: any way at all'));
});

test('a still pilot hanging in front of a mad giant over the most its hand reaches, a leap included, is never leapt at or struck, and one under it is', () => {
  const stay = up => { const { w, s, g } = awake(); bind(w); const at = ahead(g, 14, 0); at.y = giantTop(g) + up; const ev = hover(w, s, at, 5 * 60);
    return ev.some(e => (e.type === 'giantWindup' && e.kind === 'leap' && e.id === s.id) || ((e.type === 'giantSwat' || e.type === 'giantGrab') && e.id === s.id)); };
  assert.equal(stay(3), false, 'over its reach'); assert.equal(stay(-10), true, 'under it');
});

/* ---- fixes from the night's review ---- */
const grabbed = (o = {}) => withG('grabShare', 1, () => { const m = awake(o); m.s.shieldT = -1; hover(m.w, m.s, ahead(m.g, 6, 10), 300, ev => ev.some(e => e.type === 'giantGrab')); return m; });

test('a held pilot who is thawed stays at their gate and the giant’s hold ends; one let out of the hand any other way is never pulled back into it', () => {
  let { w, s, g } = grabbed(); assert.ok(s.inHand && g.held === s.id); s.respawnAt = w.time; ticks(w, 1); const gate = s.pos.clone(); ticks(w, 10);
  assert.ok(!s.inHand && g.held === -1 && !(g.act && g.act.kind === 'hold'), 'let go'); assert.ok(s.pos.distanceTo(gate) < 3 && s.pos.distanceTo(g.arms[0].hand) > 10 && s.pos.distanceTo(g.arms[1].hand) > 10, 'at the gate');
  ({ w, s, g } = grabbed()); const hand = g.arms[s.inHand.arm].hand; s.inHand = null; s.pos.copy(ahead(g, -30, 5)); ticks(w, 1);
  assert.equal(g.held, -1); assert.ok(s.pos.distanceTo(hand) > 10, 'not pulled back');
});

test('a hunt tuned to no giants is won by the hunters at once', () => { const was = FOREST.giants; FOREST.giants = 0;
  try { const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed: 3 }); assert.equal(w.giants.length, 0); for (let i = 0; i < 60; i++) step(w); assert.equal(w.result && w.result.winner, 0); } finally { FOREST.giants = was; }
});

test('a climbing giant lets go of a trunk felled under it and falls to the ground at once', () => {
  const { w, s, g, run } = onTrunk(40, 6, 46); g.kind.climber = true; run(20 * 60, 'giantWindup'); assert.ok(g.climb && g.pos.y > FOREST.floor + 5, 'up the trunk');
  const st = g.climb.st; st.felled = { star: st.i }; s.line = null; s.pos.copy(ahead(g, -60, 0)); ticks(w, 1); assert.equal(g.climb, null, 'off it');
  ticks(w, 180); assert.ok(g.pos.y - FOREST.floor < 0.5, `on the ground, ${(g.pos.y - FOREST.floor).toFixed(1)} m up`);
});

test('nobody can take hold of a pilot in a giant’s fist, and a giant that grabs either of two in a grip takes it out of the grip', () => {
  let { w, s, g } = grabbed(); const o = w.soldiers.find(x => x !== s); bind(w); o.pos.copy(s.pos).add(V3(0, 0, 1)); assert.equal(grabBody(o, s), false); assert.ok(!o.hold && !s.heldBy);
  // the pilot holds the suit the giant goes after, Grab down all the while (a bot's empty command would let go at once, and then nobody would be holding it)
  ({ w, s, g } = awake()); const b = w.soldiers.find(x => x !== s), at = ahead(g, 6, 10); bind(w); b.pos.copy(at); s.pos.copy(at).add(V3(0, 1, 0)); b.vel.set(0, 0, 0); assert.ok(grabBody(s, b));
  const ev = withG('grabShare', 1, () => ticks(w, 300, c => { c.grab = true; }, (i, e) => { if (e.some(x => x.type === 'giantGrab')) return true; assert.equal(b.heldBy, s, 'held until the fist closes'); b.pos.copy(at); b.vel.set(0, 0, 0); b.contact = null; s.pos.copy(at).add(V3(0, 1, 0)); s.vel.set(0, 0, 0); return false; }));
  const got = ev.find(e => e.type === 'giantGrab'); assert.ok(got && (got.id === b.id || got.id === s.id) && w.soldiers[got.id].inHand, 'one of the two caught'); assert.ok(!s.hold && !b.heldBy, 'and the grip is gone');
});

test('a pilot let go after a bite stays torn and keeps the limb frozen until they are thawed', () => {
  const { w, s, g } = grabbed(); const ev = ticks(w, EATEN, null, (i, e) => e.some(x => x.type === 'giantEat')); assert.ok(ev.some(e => e.type === 'giantEat' && e.victim === s.id));
  bind(w); dropGiant(g, s, 20, s.pos); assert.ok(!s.inHand && !s.full && s.torn); const torn = s.torn; ticks(w, 30); assert.equal(s.torn, torn);
});

test('cutting the arm on the side of the foot a giant stomps with does not stop the stomp', () => {
  const { w, s, g } = awake(); bind(w); g.act = { kind: 'stomp', arm: 1, t0: w.time, T: 0.5 }; cutArm(g, 1, s, 20); assert.equal(g.act && g.act.kind, 'stomp');
  assert.ok(ticks(w, 40).some(e => e.type === 'giantStomp' && e.phase === 'down'), 'the foot comes down');
});

test('a giant drawn off a body by a pilot hidden behind a trunk and loud now and then does not flip back and forth between the two', () => {
  const { w, s, g, b } = feast(); hover(w, s, s.pos.clone(), 4 * 60, e => e.some(x => x.type === 'giantGrab')); assert.ok(g.meal && g.held === b.id, 'it has the body');
  const t = w.stars.filter(st => st.part === 'trunk').sort((a, c) => Math.hypot(a.c.x - g.pos.x, a.c.z - g.pos.z) - Math.hypot(c.c.x - g.pos.x, c.c.z - g.pos.z))[0], d = V3(t.c.x - g.pos.x, 0, t.c.z - g.pos.z).normalize();
  const p = V3(t.c.x + d.x * (FOREST.thick / 2 + 1.5), FOREST.floor + 0.8 * g.h, t.c.z + d.z * (FOREST.thick / 2 + 1.5)), side = V3(-d.z, 0, d.x);
  const ev = ticks(w, 150, null, i => { s.pos.copy(p); s.vel.copy(side).multiplyScalar(Math.floor(i / 15) % 2 ? 0 : 24); s.contact = null; return false; });
  assert.equal(ev.filter(e => e.type === 'giantDrop').length, 1, 'one drop'); assert.ok(!g.meal, 'and it does not go back for the body');
});

test('a pilot in a giant\'s hand moves no faster than GRAV.hard, however far the hand jumps in a tick: in a level-1 forest duel a hand that moves at 178 m/s with a pilot in it flings them at 75 at most', () => {
  const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 6 }); /* (seed 6 since the snappy swing: seed 3's duel no longer puts anyone in a hand) */ w.soldiers.forEach(s => { s.ai.level = 1; }); let top = 0, held = false, hand = 0;
  for (let i = 0; i < 600; i++) { step(w); drainEvents(w); for (const s of w.soldiers) { top = Math.max(top, s.vel.length()); held ||= !!s.inHand; } for (const g of w.giants) if (g.held >= 0) for (const a of g.arms) hand = Math.max(hand, a.vel.length()); }
  assert.ok(held, 'someone was in a giant\'s hand'); assert.ok(hand > 150, `the hand moved at ${hand} m/s`); assert.ok(top <= GRAV.hard + 1e-6, `${top} m/s`);
});

test('a pilot knocked out of one giant\'s fist by another giant coming into it is put outside that giant\'s boxes on the same tick, not left inside them', () => {
  const w = forest(), s = w.pilots[0].soldier; bind(w); const [g, h] = w.giants; for (const o of w.giants) o.still = o !== g; g.cd = 99;
  const torso = g.boxes[1]; s.pos.copy(torso.c); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; // (in h's fist, where g's body now is)
  s.inHand = { giant: h.i, arm: 0 }; h.held = s.id; h.act = { kind: 'hold', arm: 0, t0: w.time, T: GIANT.hold, from: h.arms[0].hand.clone(), id: s.id, meal: false, bit: 0 };
  setCommand(w, 0, emptyCommand()); step(w); const ev = drainEvents(w); assert.ok(ev.some(e => e.type === 'giantFree' && e.how === 'drop' && e.id === s.id), JSON.stringify(ev.map(e => e.type)));
  const gap = Math.min(...g.boxes.map(b => Math.hypot(s.pos.x - Math.max(b.min.x, Math.min(s.pos.x, b.max.x)), s.pos.y - Math.max(b.min.y, Math.min(s.pos.y, b.max.y)), s.pos.z - Math.max(b.min.z, Math.min(s.pos.z, b.max.z)))));
  assert.ok(gap >= R - 0.05, `${gap} m from the giant's nearest box`);
});
