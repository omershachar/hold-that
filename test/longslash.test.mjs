// The snappy swing: in a room with gravity every style (GRAV_STYLES) draws back for a few ticks on the press, then sweeps fast and eases into its follow-through, and the keys give each direction its shape; weightless rooms keep STYLES.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bladePose, bladePoseAt, arcAngle, swordOf, stylesOf, STYLES, GRAV_STYLES, TUNE, STEP, EYE, ARC, GIANT, MAGNET, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, advanceMirror } from '../src/net/protocol.js';

const forest = () => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }));
const D = Math.PI / 180;
// the seat alone in the air, looking along -z, upright
function seat(w) { const s = w.pilots[0].soldier; s.pos.set(0, 40, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; return s; }
const press = (w, o = {}) => { const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; Object.assign(c, o); setCommand(w, 0, c); step(w); return drainEvents(w); };
const idle = (w, n = 1) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...press(w)); return ev; };
const way = (s, w, tick) => { const p = bladePose(s, swordOf(w), tick); return p.tip.clone().sub(p.grip).normalize(); };

test('in a room with gravity a fast swing is in the air 3 + 12 ticks over 110 degrees, a medium 5 + 18 over 160 and a strong 8 + 27 over 220', () => {
  for (const [style, name, wind, ticks, deg] of [[1, 'fast', 3, 12, 110], [2, 'medium', 5, 18, 160], [3, 'strong', 8, 27, 220]]) {
    const w = forest(), s = seat(w); assert.equal(stylesOf(w), GRAV_STYLES); press(w, { slash: true, style }); const a = s.arc; let n = 1; while (s.arc) { idle(w); if (s.arc) n++; }
    assert.equal(a.st, name); assert.equal(a.w, wind); assert.equal(a.ticks, ticks); assert.ok(Math.abs(a.ang - deg * D) < 1e-12, name); assert.equal(n, wind + ticks, `${name} was in the air ${n} ticks`);
  }
  assert.ok(GRAV_STYLES.fast.ticks * STEP <= 0.2 && GRAV_STYLES.strong.ticks * STEP <= 0.45, 'a fifth of a second fast, under half a second strong');
});

test('the blade moves on the press\'s first tick, drawing back against the sweep, and nothing is cut while it draws back', () => {
  const w = forest(), s = seat(w), foe = w.soldiers.find(o => o.army.side !== s.army.side), y = GRAV_STYLES.medium;
  // the foe stands where the blade draws back to, behind the start of the arc: right of the look, a little behind
  const ph = -(y.angle / 2 + y.back / 2) * D; foe.pos.set(-Math.sin(ph) * 4, 40 + EYE - ARC.drop, -Math.cos(ph) * 4); foe.vel.set(0, 0, 0); foe.dormant = false;
  const ev = press(w, { slash: true, style: 2 }), a = s.arc, t0 = way(s, w, a.t0); ev.push(...idle(w));
  assert.ok(a.th < 0, 'drawn back on the first tick'); assert.ok(way(s, w, a.t0 + 1).angleTo(t0) > 1 * D, 'and the blade has moved');
  ev.push(...idle(w, a.w - 1)); assert.ok(!ev.some(e => (e.type === 'cut' || e.type === 'glance') && e.id === foe.id), 'nothing cut in the wind-up');
  assert.ok(Math.abs(a.th + y.back * D) < 1e-9, 'all the way back as the wind-up ends');
  const after = idle(w, 3); assert.ok(after.some(e => (e.type === 'cut' || e.type === 'glance') && e.id === foe.id), 'the sweep goes back through it, and that is live');
});

test('the sweep is faster in its first half than its second, crosses the look half its ticks in at its fastest, and ends exactly at the end of its arc', () => {
  for (const name of ['fast', 'medium', 'strong']) { const y = GRAV_STYLES[name], a = { pk: y.peak, w: y.wind, bk: y.back * D, ticks: y.ticks, ang: y.angle * D }, h = y.wind + y.ticks / 2, e = y.wind + y.ticks;
    const first = arcAngle(a, h) - arcAngle(a, y.wind), second = arcAngle(a, e) - arcAngle(a, h); assert.ok(first > second, `${name}: ${first} then ${second}`); assert.equal(arcAngle(a, e), a.ang);
    assert.ok(Math.abs(arcAngle(a, h) - a.ang / 2) < 1e-12, `${name}: along the look half the sweep in`);
    const pace = t => arcAngle(a, t + 0.01) - arcAngle(a, t), top = pace(h); for (let t = y.wind; t < e - 0.01; t += 0.5) assert.ok(pace(t) <= top + 1e-12, `${name}: fastest at the look, not at ${t}`);
    for (let t = y.wind; t < e - 0.01; t += 0.5) assert.ok(arcAngle(a, t + 0.5) >= arcAngle(a, t), `${name}: never turns back in the sweep`); }
});

test('a forward-key swing starts above the head and ends below the aim, in every style, and half a stick forward chops the same', () => {
  for (const [style, move] of [[1, [0, 1]], [2, [0, 1]], [3, [0, 1]], [2, [0, 0.5]]]) {
    const w = forest(), s = seat(w); press(w, { slash: true, style, move }); const a = s.arc, top = way(s, w, a.t0), end = way(s, w, a.t0 + a.w + a.ticks);
    assert.ok(top.y > 0.7, `${a.st} ${move}: starts overhead, ${top.toArray()}`); assert.ok(end.y < -0.2 && end.z < 0.05, `${a.st} ${move}: ends below the aim, ${end.toArray()}`); assert.ok(Math.abs(top.x) < 1e-9);
  }
});

test('a back-key swing rises from low to high, and a strafe-left swing goes level from right to left', () => {
  let w = forest(), s = seat(w); press(w, { slash: true, style: 2, move: [0, -1] }); let a = s.arc; assert.ok(way(s, w, a.t0).y < -0.9 && way(s, w, a.t0 + a.w + a.ticks).y > 0.9, 'rising');
  w = forest(); s = seat(w); press(w, { slash: true, style: 2, move: [-1, 0] }); a = s.arc; const from = way(s, w, a.t0), to = way(s, w, a.t0 + a.w + a.ticks);
  assert.ok(from.x > 0.9 && to.x < -0.9 && Math.abs(from.y) < 1e-9 && Math.abs(to.y) < 1e-9, `level, right to left: ${from.toArray()} to ${to.toArray()}`);
});

test('a press late in a fast swing flows into the next with no wind-up, the way the keys say then', () => {
  const w = forest(), s = seat(w); press(w, { slash: true, style: 1 }); const a = s.arc; idle(w, a.w + a.ticks - 3); press(w, { slash: true, style: 1 }); idle(w, 1);
  const ev = press(w, { move: [0, 1] }); let b = s.arc; if (b === a) { ev.push(...press(w, { move: [0, 1] })); b = s.arc; }
  assert.ok(b && b !== a, 'the next swing is going'); assert.equal(b.n, 1); assert.equal(b.w, 0); assert.equal(b.bk, 0); assert.ok(b.th >= 0, 'no draw-back');
  assert.ok(b.d[1] < -0.99, `forward at that moment: it chops, ${b.d}`); assert.ok(ev.some(e => e.type === 'slash' && e.chain === 1));
});

test('the planned path and the pose at an angle agree with the pose at a tick', () => {
  const w = forest(), s = seat(w); press(w, { slash: true, style: 3, move: [0.7, 0.7] }); const a = s.arc;
  for (const e of [0, 2.5, a.w, a.w + 4, a.w + a.ticks]) assert.ok(bladePoseAt(s, swordOf(w), arcAngle(a, e)).tip.distanceTo(bladePose(s, swordOf(w), a.t0 + e).tip) < 1e-9, `at ${e}`);
});

test('weightless rooms keep the swing as it was: the steel cube times every style by STYLES at an even pace', () => {
  assert.deepEqual([STYLES.fast.ticks, STYLES.medium.ticks, STYLES.strong.ticks], [10, 18, 28]); assert.deepEqual([STYLES.fast.angle, STYLES.medium.angle, STYLES.strong.angle], [100, 140, 200]);
  const was = TUNE.swing; TUNE.swing = 1;
  try { for (const [style, name] of [[1, 'fast'], [2, 'medium'], [3, 'strong']]) { const w = stillBots(createWorld({ map: 'steel', battle: 'duel', seats: [0] })), s = seat(w); assert.equal(stylesOf(w), STYLES);
    press(w, { slash: true, style, move: [0, 1] }); const a = s.arc; let n = 1; idle(w); assert.ok(Math.abs(a.th - a.ang / a.ticks) < 1e-12, 'an even step from the first tick'); n++; while (s.arc) { idle(w); if (s.arc) n++; }
    assert.equal(n, STYLES[name].ticks, name); assert.equal(a.wt, STYLES[name].weight); assert.equal(a.pk, undefined); assert.ok(a.d[1] > 0.99, 'forward still sweeps up'); } }
  finally { TUNE.swing = was; }
});

test('a mirror of a room with gravity times a blade in the air by the shaped curve, so between snapshots it sweeps where the server\'s does, a chop\'s lift and all', () => {
  const w = forest(), s = seat(w); press(w, { slash: true, style: 3, move: [0, 1] }); idle(w, 6);
  const m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); const ma = m.soldiers[s.id].arc;
  assert.equal(ma.ticks, GRAV_STYLES.strong.ticks); assert.equal(ma.w, GRAV_STYLES.strong.wind); assert.ok(Math.abs(ma.th - s.arc.th) < 1e-12, 'where the server\'s is'); assert.ok(Math.abs(ma.o - s.arc.o) < 1e-4);
  advanceMirror(m, 3 * STEP); idle(w, 3); assert.ok(Math.abs(ma.th - s.arc.th) < 1e-9, `three ticks on: ${ma.th} and ${s.arc.th}`);
  const ms = m.soldiers[s.id], mt = bladePose(ms, swordOf(m)), st = bladePose(s, swordOf(w)); assert.ok(mt.tip.clone().sub(mt.grip).distanceTo(st.tip.clone().sub(st.grip)) < 0.01, `and the blade points where it does: ${mt.tip.clone().sub(mt.grip).toArray()} ${st.tip.clone().sub(st.grip).toArray()}`);
});

// a dive straight down at `v` m/s behind (or in front of) a still giant's neck, looking level at it, no keys: the press `off` ticks after the moment a player is taught (the wind-up and half the sweep before the grip passes the nape)
function dive(v, off, front = false) {
  const w = forest(), s = seat(w), g = w.giants[0], [fx, fz] = g.face, b = g.weak, back = front ? -(GIANT.torso[2] + 2) : 2, hy = b.c.y; for (const o of w.soldiers) if (o !== s) o.dormant = true;
  s.pos.set(b.c.x - fx * (b.h.x * Math.abs(fx) + b.h.z * Math.abs(fz) + back), hy - (EYE - ARC.drop) + 20, b.c.z - fz * (b.h.x * Math.abs(fx) + b.h.z * Math.abs(fz) + back)); s.vel.set(0, -v, 0);
  const ax = front ? -fx : fx, az = front ? -fz : fz, yaw = Math.atan2(-ax, -az), y = GRAV_STYLES.medium, lead = y.wind + y.ticks / 2 - off; let arc = null, down = false;
  for (let i = 0; i < 200 && !down; i++) { const d = s.pos.y + EYE - ARC.drop - hy, vt = -s.vel.y * STEP, gg = w.gravity * STEP * STEP, t = (-vt + Math.sqrt(vt * vt + 2 * gg * Math.max(0, d))) / gg;
    const ev = press(w, { aim: [ax, 0, az], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], style: 2, fire: !arc && t <= lead }); if (!arc && s.arc) arc = { ...s.arc }; down ||= ev.some(e => e.type === 'giantDown'); }
  return { arc, down };
}

test('a dive at a giant\'s nape pressed five ticks late or five early still drops it: the magnet times the swing and turns it toward the nape', () => {
  for (const off of [5, -5]) { const { arc, down } = dive(20, off); assert.equal(arc.mg, 'nape', `${off}`); assert.ok(down, `pressed ${off} ticks off`); }
  const late = dive(20, 5).arc; assert.ok(late.w < GRAV_STYLES.medium.wind, `a late press winds up shorter: ${late.w}`); assert.ok(late.w >= GRAV_STYLES.medium.wind * MAGNET.wind[0] - 1e-9);
});

test('from in front of a giant the magnet locks on nothing and the nape never drops', () => {
  const { arc, down } = dive(20, 0, true); assert.equal(arc.mg, undefined); assert.equal(down, false);
});

test('a press with nothing in reach is swung exactly as pressed: the wind-up, the look and the sweep as the style has them', () => {
  const w = forest(), s = seat(w); for (const g of w.giants) g.down = true; press(w, { slash: true, style: 2 }); const a = s.arc;
  assert.equal(a.w, GRAV_STYLES.medium.wind); assert.equal(a.m, undefined); assert.equal(a.mg, undefined); assert.deepEqual(a.a, [0, 0, -1]); assert.equal(MAGNET.foe, 0, 'and a foe is not locked on in the duel');
});

test('a mirror draws a swing the magnet has timed and turned where the server has it', () => {
  const w = forest(), s = seat(w), g = w.giants[0], [fx, fz] = g.face, b = g.weak; for (const o of w.soldiers) if (o !== s) o.dormant = true;
  s.pos.set(b.c.x - fx * 4, b.c.y - (EYE - ARC.drop) + 2, b.c.z - fz * 4); s.vel.set(0, -12, 0); const yaw = Math.atan2(-fx, -fz);
  press(w, { aim: [fx, 0, fz], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], style: 2, fire: true }); const a = s.arc; assert.equal(a.mg, 'nape'); idle(w, 3);
  const m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); const ma = m.soldiers[s.id].arc;
  assert.ok(Math.abs(ma.w - a.w) < 1e-4 && Math.abs(ma.m - a.m) < 1e-4, `${ma.w} ${ma.m} against ${a.w} ${a.m}`); assert.ok(Math.abs(ma.th - a.th) < 1e-3);
  for (const e of [4, 8, 12, 16]) { const p = bladePose(m.soldiers[s.id], swordOf(m), a.t0 + e), q = bladePose(s, swordOf(w), a.t0 + e); assert.ok(p.tip.clone().sub(p.grip).angleTo(q.tip.clone().sub(q.grip)) < 1e-3, `at ${e}`); }
});

test('a rope where the blade draws back is not cut while it draws back, only when the sweep comes through it', () => {
  const w = forest(), s = seat(w), o = w.soldiers.find(m => m.army.side !== s.army.side), y = 40 + EYE - ARC.drop; for (const g of w.giants) g.down = true;
  o.pos.set(4, y - 10, 0); o.vel.set(0, 0, 0); o.contact = null; o.line = { side: 1, at: V3(4, y + 10, 0), body: null, r: 25, u: 0, t: 0, v0: 0 }; o.ai.cmd.line = 1; o.wasLine = 1; /* (its key held) */ // (straight up and down, right of the seat: where a level swing from the right starts and draws back to)
  const ev = press(w, { slash: true, style: 2 }); for (let i = 1; i < GRAV_STYLES.medium.wind; i++) ev.push(...idle(w));
  assert.ok(o.line && !ev.some(e => e.type === 'ropecut'), `whole through the wind-up: ${JSON.stringify(ev.map(e => e.type))} ${!!o.line}`); const after = idle(w, 3); assert.ok(after.some(e => e.type === 'ropecut' && e.id === o.id && e.by === s.id), 'cut by the sweep'); assert.equal(o.line, null);
});
