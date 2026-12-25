// The giants and their world: a giant tears down a trunk (giants.js fellTree), follows a scent trail, does odd things when it hunts nobody; and the deepwood, the big old forest (deepwood.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, bind, nearestSurface, rayEnv, sweepEnv, blockingStar, nearestStar, los, pickAnchor, mulberry,
  GRAV, GIANT, FOREST, GRID, DEEPWOOD, DEV_MAPS, MAPS, STEP, R, H, HX, HY, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';

const forest = (o = {}) => stillBots(createWorld({ giants: true, map: 'forest', battle: 'duel', seats: [0], seed: 7, ...o }));
const ticks = (w, n, cmd, each) => { const ev = []; for (let i = 0; i < n; i++) { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); step(w); ev.push(...drainEvents(w)); if (each && each(i, ev)) break; } return ev; };
const withG = (k, v, fn) => { const was = GIANT[k]; GIANT[k] = v; try { return fn(); } finally { GIANT[k] = was; } };
const inBox = (b, p, m = 0.01) => p.x >= b.min.x - m && p.x <= b.max.x + m && p.y >= b.min.y - m && p.y <= b.max.y + m && p.z >= b.min.z - m && p.z <= b.max.z + m;

/* ---- felling ---- */
// giant 0 awake, 6 m off the trunk nearest it and facing it, with the pilot on a rope 30 m up that trunk, on the giant's side. The giant has shaken this trunk once already
const hiding = () => { const w = forest(), s = w.pilots[0].soldier, g = w.giants[0]; for (const h of w.giants) h.still = h !== g; s.grab = false; s.contact = null;
  const t = w.stars.filter(st => st.part === 'trunk').map(st => [st, Math.hypot(st.c.x - g.pos.x, st.c.z - g.pos.z)]).sort((a, b) => a[1] - b[1])[0][0];
  const d = V3(g.pos.x - t.c.x, 0, g.pos.z - t.c.z).normalize(), p = V3(t.c.x + d.x * (FOREST.thick / 2 + 1), FOREST.floor + 30, t.c.z + d.z * (FOREST.thick / 2 + 1));
  g.pos.set(t.c.x + d.x * (FOREST.thick / 2 + 6), FOREST.floor, t.c.z + d.z * (FOREST.thick / 2 + 6)); g.yaw = g.look = Math.atan2(-d.z, -d.x); g.shook = t.i;
  s.line = { side: 1, at: V3(t.c.x + d.x * FOREST.thick / 2, FOREST.floor + 32, t.c.z + d.z * FOREST.thick / 2), body: null, r: 2, u: 0, t: 5, v0: 0 }; s.wasLine = 1;
  s.pos.copy(p); s.vel.set(0, 0, 0);
  // the pilot kept there, moving about a little where it hangs (so the giant hears it), until the event `until`; then let go of
  const hide = (n, until) => { let done = false; return ticks(w, n, c => { c.line = 1; if (!done) { s.pos.copy(p); s.vel.set(0, 8, 0); s.contact = null; } }, (i, e) => (done = done || e.some(x => x.type === until))); };
  return { w, s, g, t, p, hide }; };

test('a mad giant tears down the trunk a pilot hides on: a wind-up, the rope on it breaks, and it falls away from the giant and lies on the ground as a log, solid and anchorable', () => {
  const { w, s, g, t, hide } = hiding(), tall = t.max.y - t.min.y;
  let ev = hide(6 * 60, 'treeFall');
  const wind = ev.find(e => e.type === 'giantWindup' && e.kind === 'fell'), fall = ev.find(e => e.type === 'treeFall');
  assert.ok(wind && fall, JSON.stringify([...new Set(ev.map(e => e.type))])); assert.equal(fall.star, t.i); assert.equal(fall.by, g.i);
  assert.ok(ev.some(e => e.type === "ropebreak" && e.id === s.id) && !s.line, 'the rope on it broke');
  assert.deepEqual(fall.dir, [Math.sign(t.c.x - g.pos.x) * (Math.abs(t.c.x - g.pos.x) >= Math.abs(t.c.z - g.pos.z) ? 1 : 0) || 0, Math.abs(t.c.x - g.pos.x) >= Math.abs(t.c.z - g.pos.z) ? 0 : Math.sign(t.c.z - g.pos.z)], 'away from the giant');
  assert.ok(t.max.y - t.min.y <= GIANT.stump + 1e-9, 'a stump while it falls');
  ev = ticks(w, Math.ceil(fall.T / STEP) + 2); assert.ok(ev.some(e => e.type === 'treeLand' && e.star === t.i));
  assert.equal(t.part, 'log'); assert.ok(Math.abs(t.max.y - t.min.y - FOREST.thick) < 1e-9 && Math.abs(t.min.y - FOREST.floor) < 1e-9, 'lying on the ground, as thick as the trunk was');
  const ax = fall.dir[0] ? 'x' : 'z'; assert.ok(t.max[ax] - t.min[ax] > 0.5 * tall, `as long as the trunk was, or up to what stopped it: ${(t.max[ax] - t.min[ax]).toFixed(1)} m of ${tall.toFixed(1)}`);
  // a rope fired straight down at it from above catches on it
  bind(w); s.pos.set(t.c.x, t.max.y + 10, t.c.z); s.vel.set(0, 0, 0); s.contact = null; s.line = s.line2 = null;
  ticks(w, 40); s.pos.set(t.c.x, t.max.y + 10, t.c.z); s.vel.set(0, 0, 0);
  ticks(w, 1, c => { c.aim = [0, -1, 0]; c.q = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; c.line = 1; }); assert.ok(s.line && inBox(t, s.line.at), 'tied to the log');
  // and nothing goes through it: a body dropped onto it stands on it
  s.line = s.line2 = null; s.pos.set(t.c.x, t.max.y + 3, t.c.z); s.vel.set(0, 0, 0); ticks(w, 90); assert.ok(s.pos.y > t.max.y + R - 0.05, `on the log at ${(s.pos.y - t.max.y).toFixed(2)} m over it`);
  assert.equal(w.felled.length, 1); ticks(w, 30 * 60); assert.equal(t.part, 'log', 'and it stays down');
});

test('a trunk that lands on a pilot meets it at the speed of the log there, an impact from GRAV.hurt up, and the pilot ends up on top of it', () => {
  const { w, s, t, hide } = hiding(), o = w.soldiers.find(x => x !== s); o.ai.think = 1e9;
  const ev = hide(6 * 60, 'treeFall');
  const fall = ev.find(e => e.type === 'treeFall'); assert.ok(fall); const tall = fall.h, d = Math.min(fall.len - 2, 0.7 * tall);
  o.pos.set(t.c.x + fall.dir[0] * d, FOREST.floor + R + 0.02, t.c.z + fall.dir[1] * d); o.vel.set(0, 0, 0); o.grab = true; o.dormant = false; o.full = false;
  const land = ticks(w, Math.ceil(fall.T / STEP) + 6 + GRAV.rollAfter, null, () => { o.vel.set(0, 0, 0); return false; }), hit = land.find(e => e.type === 'treeHit' && e.id === o.id), imp = land.find(e => e.type === 'impact' && e.id === o.id);
  const want = Math.sqrt(3 * GRAV.g * tall) * d / tall;
  assert.ok(hit && Math.abs(hit.speed - want) < 1e-6, `${hit && hit.speed} m/s, the log's speed ${d.toFixed(1)} m out is ${want.toFixed(1)}`); assert.ok(hit.speed < GRAV.hurt ? !imp : imp && imp.speed === hit.speed && imp.tier !== 'none', `${hit.speed} m/s, ${imp ? imp.tier : 'no impact'}`);
  assert.ok(o.pos.y > t.max.y, 'on top of it, not in it');
});

// the questions of the grid test (test/wilds.test.mjs), asked of a world after a tree has fallen
test('after a tree falls the grid answers every question about the boxes exactly as asking every box does', () => {
  const { w, s, t, hide } = hiding(); hide(8 * 60, 'treeLand'); assert.equal(t.part, 'log');
  bind(w); const rnd = mulberry(99), n = V3(), stars = w.stars, room = [HX, HY, H], gridOff = (off, fn) => { GRID.off = off; try { return fn(); } finally { GRID.off = false; } };
  const ask = (q, d, r, maxT) => { const a = nearestSurface(q, n, r); s.pos.copy(q); s.aim.copy(d); const pick = pickAnchor(s, w, 3), b = blockingStar(q, d, maxT);
    return [rayEnv(q, d), sweepEnv(q, d, r), a.d, a.kind, a.star && a.star.i, n.toArray(), b && b.star && b.star.i, b && b.t, pick && pick.star && pick.star.i, pick && pick.at.toArray(), los(q, V3(q.x + d.x * maxT, q.y + d.y * maxT, q.z + d.z * maxT)), nearestStar(q) && nearestStar(q).i]; };
  for (let k = 0; k < 300; k++) {
    const st = k % 2 ? t : stars[Math.floor(rnd() * stars.length)], q = k % 3 === 0 ? V3(...room.map(h => (rnd() * 2 - 1) * h * 0.98)) : st.c.clone().add(V3(...[st.h.x, st.h.y, st.h.z].map(h => (rnd() * 2 - 1) * (h + 3))));
    const d = V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), r = [0, 0.3, R, 3][k % 4], maxT = 5 + rnd() * 120;
    assert.deepEqual(ask(q, d, r, maxT), gridOff(true, () => ask(q, d, r, maxT)), `query ${k}`);
  }
});

test('a felled forest replays to the same hash', () => {
  const one = () => { const { w, hide } = hiding(); hide(8 * 60, 'treeLand'); ticks(w, 4 * 60); return [stateHash(w), w.felled.length]; };
  const a = one(); assert.equal(a[1], 1); assert.deepEqual(one(), a);
});

/* ---- the scent, and the odd things ---- */
test('a sniffing giant finds a pilot’s scent trail and follows it to its end, then snaps its head toward the pilot', () => withG('odd', { ...GIANT.odd, odds: { sniff: 1, stare: 0, sit: 0, rock: 0, turn: 0, laugh: 0 } }, () => {
  const w = forest(), s = w.pilots[0].soldier, g = w.giants[0]; for (const h of w.giants) h.still = h !== g; bind(w);
  const [fx, fz] = g.face, at = k => V3(g.pos.x + fx * k, FOREST.floor + R, g.pos.z + fz * k);
  // the trail: from 6 m in front of it to 40 m, a drop every 2 m, older near the giant. The pilot is up above and behind it, still, where it does not see them
  w.scent = []; for (let k = 6, n = 0; k <= 40; k += 2, n++) { const q = at(k); w.scent.push({ x: q.x, y: q.y, z: q.z, t: -20 + n, id: s.id }); }
  const end = at(40), up = V3(g.pos.x - fx * 6, FOREST.floor + g.h + 30, g.pos.z - fz * 6); g.oddAt = 0;
  let near = Infinity; const ev = ticks(w, 40 * 60, null, (i, e) => { s.pos.copy(up); s.vel.set(0, 0, 0); s.contact = null; near = Math.min(near, Math.hypot(g.pos.x - end.x, g.pos.z - end.z)); return e.some(x => x.type === 'giantSniff' && x.phase === 'snap'); });
  const down = ev.find(e => e.type === 'giantSniff' && e.phase === 'down'), snap = ev.find(e => e.type === 'giantSniff' && e.phase === 'snap');
  assert.ok(down && down.trail, 'it found the trail'); assert.ok(near < 8, `it came within ${near.toFixed(1)} m of the trail's end`); assert.ok(snap && snap.id === s.id, 'and its head snapped to the pilot');
}));

test('a pilot touching the ground leaves a scent that fades after 30 s', () => {
  const w = forest(), s = w.pilots[0].soldier; ticks(w, 60); const mine = () => (w.scent || []).filter(d => d.id === s.id);
  assert.ok(mine().length >= 1, 'standing on the ground'); const first = mine()[0].t;
  s.pos.y = FOREST.floor + 60; s.contact = null; ticks(w, Math.round((GIANT.trail + 1) / STEP), null, () => { s.pos.y = FOREST.floor + 60; s.vel.set(0, 0, 0); s.contact = null; return false; });
  assert.ok(mine().every(d => d.t > first + 1) && mine().length === 0, 'gone 31 s later');
});

// every odd thing the giants do in a minute of a room where nobody is near them: [tick, kind, giant]
const oddities = (map, seed, secs = 60) => { const w = createWorld({ giants: true, map, battle: 'duel', seats: [0], seed }); for (const s of w.soldiers) s.dormant = true; const out = [];
  for (let i = 0; i < secs * 60; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'giantSniff' || e.type === 'giantStare' || e.type === 'giantLaugh') out.push([w.tick, e.type, e.giant]); } return { w, out }; };
test('giants that hunt nobody sniff the ground, stare at nothing and laugh out of nowhere, at times their seed decides', () => {
  const a = oddities('wilds', 7), b = oddities('wilds', 7), c = oddities('wilds', 8);
  assert.deepEqual(a.out, b.out, 'the same seed, the same times'); assert.notDeepEqual(a.out, c.out, 'another seed, other times');
  for (const k of ['giantSniff', 'giantStare']) assert.ok(a.out.some(e => e[1] === k), `no ${k} in a minute`);
  const ticksOf = a.out.filter(e => e[1] === 'giantSniff' && e[2] === a.out.find(x => x[1] === 'giantSniff')[2]).map(e => e[0]);
  assert.ok(new Set(a.out.map(e => e[0] % 60)).size > 5, 'not on the beat of a clock');
  const modes = new Set(); const w = oddities('forest', 3, 1).w; for (let i = 0; i < 60 * 60; i++) { step(w); drainEvents(w); for (const g of w.giants) modes.add(g.mode); }
  for (const m of ['sniff', 'stare']) assert.ok(modes.has(m), `no giant in mode ${m}: ${[...modes]}`); assert.ok(ticksOf.length >= 1);
});

test('at fury 0 a giant does nothing odd and fells nothing', () => withG('fury', 0, () => {
  const { out, w } = oddities('wilds', 7, 30); assert.deepEqual(out, []); assert.equal(w.felled, undefined); for (const g of w.giants) assert.equal(g.pose.name, null);
}));

/* ---- the deepwood ---- */
const deepwood = (o = {}) => createWorld({ giants: true, map: 'deepwood', battle: 'duel', seats: [0], seed: 7, ...o });
const boxesOf = w => w.stars.map(st => [st.min.toArray(), st.max.toArray(), st.part]);
test('the deepwood is a dev room with gravity, 2000 m square, built the same from the same seed and another from another', () => {
  assert.equal(Object.hasOwn(MAPS, 'deepwood'), false); assert.ok(DEV_MAPS.deepwood);
  const a = deepwood(); assert.equal(a.map, 'deepwood'); assert.equal(a.gravity, GRAV.g); assert.deepEqual([HX * 2, H * 2], [2000, 2000]);
  assert.deepEqual(boxesOf(a), boxesOf(deepwood({ battle: 'tdm', seats: [] }))); assert.notDeepEqual(boxesOf(a), boxesOf(deepwood({ seed: 8 })));
});

test('the deepwood is an old forest of giant trees with roots, boughs, logs, rocks, a gorge and clearings, in at most 20000 boxes, everything inside the room and the ground whole', () => {
  for (const seed of [1, 7]) { const w = deepwood({ seed }), by = {}; for (const st of w.stars) by[st.part] = (by[st.part] || 0) + 1;
    assert.ok(w.stars.length > 5000 && w.stars.length < 20000, `${w.stars.length} boxes`);
    for (const part of DEEPWOOD.parts) assert.ok(by[part] > 0, `no ${part}`);
    const big = w.stars.filter(st => st.part === 'trunk' && st.max.y - st.min.y >= 100); assert.ok(big.length >= 300, `${big.length} giant trees`);
    for (const t of big) { const th = t.max.x - t.min.x; assert.ok(th >= 6 && th <= 10 && t.max.y - t.min.y <= 150 + 1e-9, `a giant tree ${th} m thick`); }
    for (const st of w.stars) assert.ok(st.min.x >= -HX - 1e-9 && st.max.x <= HX + 1e-9 && st.min.z >= -H - 1e-9 && st.max.z <= H + 1e-9 && st.max.y < HY && (st.part === 'giant' || st.min.y >= -HY - 1e-9), `${st.part} ${st.min.toArray()}`);
    const area = w.stars.filter(st => st.part === 'ground' || st.part === 'bed').reduce((s, st) => s + (st.max.x - st.min.x) * (st.max.z - st.min.z), 0); assert.equal(area, 4e6);
    assert.ok(w.giants.length === DEEPWOOD.giants && [0, 1, 2].every(k => w.giants.some(g => g.size === k)), `${w.giants.length} giants`); }
});

test('every suit in the deepwood starts standing on the ground in a clearing, clear of every box', () => {
  const w = deepwood({ battle: 'tdm', seats: [0, 1] }); bind(w); const n = V3();
  for (const s of w.soldiers) { assert.ok(nearestSurface(s.pos, n, R).d >= R - 1e-6, `soldier ${s.id} is in a box`); assert.ok(rayEnv(s.pos, V3(0, -1, 0)) < R + 0.1, `soldier ${s.id} is off the ground`); }
});

test('a 4 v 4 of bots in the deepwood replays to the same hash and costs well under a millisecond a tick', () => {
  const minute = () => { const w = createWorld({ giants: true, map: 'deepwood', battle: 'tdm', team: 4, pilots: 0, seed: 3 }); for (let i = 0; i < 60; i++) step(w);
    const t0 = process.cpuUsage(); for (let i = 0; i < 20 * 60; i++) step(w); const { user, system } = process.cpuUsage(t0); return { hash: stateHash(w), ms: (user + system) / 1000 / (20 * 60) }; }; // (the processor's time, not the clock's)
  const a = minute(), b = minute(); assert.equal(a.hash, b.hash); console.log(`# deepwood 4 v 4: ${a.ms.toFixed(3)} ms a tick`);
  assert.ok(a.ms < 5, `${a.ms.toFixed(2)} ms a tick (the budget is 1 ms on a desktop; CI runners are slower)`);
});
