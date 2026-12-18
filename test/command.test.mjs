// Command Mode (Hagai's concept, stage 1): marks, one order from who + what + where, taking it back, the clock, and the bots doing what they are told
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, isActive, bind, sanitizeCommand, GATE_Z, GAME_MIND, orderName } from '../src/sim/index.js';
import { makeCommand, layMark, orderFor, given, marked, before, takeBack, clockStep, CLOCK, nearestStarIndex, lastMark, clockText } from '../src/client/command.js';
import { run } from './helpers.mjs';

const STARS = [{ i: 0, c: { x: 0, y: 0, z: 0 } }, { i: 1, c: { x: 0, y: 0, z: 40 } }, { i: 2, c: { x: 1, y: 0, z: 39 }, minor: true }];

test('marks are numbered in their own group: A1, A2, then B1 is the first of Bravo', () => {
  const C = makeCommand();
  assert.equal(layMark(C, { star: 0, at: [0, 0, 0] }).label, 'A1');
  assert.equal(layMark(C, { at: [5, 0, 5] }).label, 'A2');
  C.group = 1; assert.equal(layMark(C, { star: 1, at: [0, 0, 40] }).label, 'B1');
  C.group = 0; assert.equal(layMark(C, { at: [1, 1, 1] }).label, 'A3');
  assert.equal(lastMark(C).label, 'A3');
});

test('who, what and where make one order of the rules\' own: squad 2 storms B1 is { which: 1, kind: storm, star }', () => {
  const C = makeCommand(); C.group = 1; const b1 = layMark(C, { star: 1, at: [0, 0, 40] });
  assert.deepEqual(orderFor(C, 1, 'storm', b1, STARS), { which: 1, kind: 'storm', star: 1 });
  // a mark on a spot sends the squad to the star nearest it, never a handhold
  const spot = layMark(C, { at: [1, 0, 38] }); assert.deepEqual(orderFor(C, 'all', 'hold', spot, STARS), { which: 'all', kind: 'hold', star: 1 });
  assert.equal(nearestStarIndex(STARS, [1, 0, 39]), 1);
  // orders with no place need none; go is the last mark, stormed; a mark order with no mark, or a squad that is not one, is nothing
  assert.deepEqual(orderFor(C, 0, 'cover', null, STARS), { which: 0, kind: 'cover', star: -1 });
  assert.deepEqual(orderFor(C, 3, 'retreat', null, STARS), { which: 3, kind: 'retreat', star: -1 });
  assert.deepEqual(orderFor(C, 2, 'go', null, STARS), { which: 2, kind: 'storm', star: 1 });
  assert.equal(orderFor(makeCommand(), 2, 'go', null, STARS), null);
  assert.equal(orderFor(C, 0, 'hold', null, STARS), null);
  assert.equal(orderFor(C, 7, 'cover', null, STARS), null);
  // and the rules take every one of them as it is
  for (const kind of ['hold', 'storm', 'cover', 'retreat']) assert.deepEqual(sanitizeCommand({ order: { which: 1, kind, star: 1 } }).order, { which: 1, kind, star: 1 }, kind);
  assert.equal(sanitizeCommand({ order: { which: 1, kind: 'dance', star: 1 } }).order, null);
  assert.equal(orderName('storm'), 'Storm'); assert.equal(orderName('hold'), 'Hold that star');
});

test('Ctrl+Z takes back the last order: the squads it reached are told again what they were told before, and a mark it laid goes with it', () => {
  const C = makeCommand(), armyOrders = [0, 1, 2, 3, 4].map(t => ({ kind: 'hold', star: { i: t } }));
  const m = layMark(C, { star: 1, at: [0, 0, 40] }), o = orderFor(C, 1, 'storm', m, STARS);
  const e = given(C, o, { t: 65, mark: m, laid: m, was: before(o, armyOrders) });
  assert.equal(C.given[0], e); assert.equal(e.label, 'A1'); assert.equal(clockText(e.t), '1:05');
  const back = takeBack(C);
  assert.deepEqual(back.restore, [{ which: 1, kind: 'hold', star: 1 }]);
  assert.equal(C.marks.length, 0, 'the mark it laid is gone'); assert.equal(layMark(C, { at: [0, 0, 0] }).label, 'A1', 'and its number is free again');
  // to every squad: every squad is put back
  const all = orderFor(C, 'all', 'retreat', null, STARS); given(C, all, { was: before(all, armyOrders) });
  assert.equal(takeBack(C).restore.length, 5);
  // a mark laid alone is taken back too; with nothing left, nothing
  const C2 = makeCommand(); marked(C2, layMark(C2, { at: [0, 0, 0] })); assert.deepEqual(takeBack(C2).restore, []); assert.equal(C2.marks.length, 0); assert.equal(takeBack(C2), null);
});

test('the clock: a battle of your own slows to about 0.15 while Command Mode is open, easing in and out; online it never slows', () => {
  const C = makeCommand();
  const first = clockStep(C, 0.1, { open: true, online: false }); assert.ok(first < 1 && first > CLOCK.slow, `eases in (${first})`);
  for (let i = 0; i < 30; i++) clockStep(C, 1 / 60, { open: true, online: false }); assert.equal(C.clock, CLOCK.slow); assert.ok(Math.abs(CLOCK.slow - 0.15) < 1e-9);
  const out = clockStep(C, 0.1, { open: false, online: false }); assert.ok(out > CLOCK.slow && out < 1, `eases out (${out})`);
  for (let i = 0; i < 60; i++) clockStep(C, 1 / 60, { open: false, online: false }); assert.equal(C.clock, 1);
  const N = makeCommand(); for (let i = 0; i < 60; i++) assert.equal(clockStep(N, 1 / 60, { open: true, online: true }), 1, 'online: real time');
});

// the Armies battle, as Command Mode finds it: the player on his gate wall, a squad of his ordered by the command, as the page sends it
function armies(seed = 7) {
  const w = createWorld({ battle: 0, seats: [0], seed, mind: GAME_MIND, own: true }); bind(w);
  const send = extra => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
  run(w, 0.5, () => send({}));
  return { w, a: w.armies[0], send, order: o => { send({ order: o }); step(w); } };
}
const middle = list => { const m = { x: 0, y: 0, z: 0 }; for (const s of list) { m.x += s.pos.x; m.y += s.pos.y; m.z += s.pos.z; } const n = list.length || 1; return { x: m.x / n, y: m.y / n, z: m.z / n }; };

test('a squad told to hold a far star has most of its living soldiers near it within 30 seconds', () => {
  const { w, a, send, order } = armies(); const sq = a.toons[2], c = middle(sq);
  const far = w.cover.filter(st => !st.minor).sort((x, y) => Math.hypot(y.c.x - c.x, y.c.y - c.y, y.c.z - c.z) - Math.hypot(x.c.x - c.x, x.c.y - c.y, x.c.z - c.z)).find(st => Math.abs(st.c.z - GATE_Z[0]) > 40 && st.c.z * Math.sign(GATE_Z[0]) > -10);
  order({ which: 2, kind: 'hold', star: far.i }); assert.equal(a.orders[2].star, far);
  run(w, 30, () => send({}));
  const live = sq.filter(isActive), near = live.filter(s => s.pos.distanceTo(far.c) < 14);
  assert.ok(live.length >= 3, `${live.length} still in the fight`);
  assert.ok(near.length >= 0.6 * live.length, `${near.length} of ${live.length} living soldiers within 14 m of the star`);
});

test('a squad told to storm a star flies onto it, and one told to retreat ends nearer its own gate than it was', () => {
  const { w, a, send, order } = armies(11); const sq = a.toons[1], gate = { x: 0, y: 0, z: GATE_Z[0] };
  const mid = w.cover.filter(st => !st.minor).sort((x, y) => Math.abs(x.c.z) - Math.abs(y.c.z))[0];
  order({ which: 1, kind: 'storm', star: mid.i }); assert.equal(a.orders[1].kind, 'storm');
  run(w, 25, () => send({}));
  const out = sq.filter(isActive), dOut = out.reduce((n, s) => n + s.pos.distanceTo(gate), 0) / out.length;
  assert.ok(out.filter(s => s.pos.distanceTo(mid.c) < 16).length >= 0.5 * out.length, 'the storm reached the star');
  order({ which: 1, kind: 'retreat', star: -1 }); assert.equal(a.orders[1].kind, 'retreat');
  run(w, 25, () => send({}));
  const back = sq.filter(isActive), dBack = back.reduce((n, s) => n + s.pos.distanceTo(gate), 0) / back.length;
  assert.ok(back.length >= 2, `${back.length} left`);
  assert.ok(dBack < dOut - 15, `nearer its gate: ${dBack.toFixed(1)} m against ${dOut.toFixed(1)} m`);
});

test('a squad told to take cover goes behind the star nearest it', () => {
  const { w, a, send, order } = armies(3); const sq = a.toons[3];
  order({ which: 3, kind: 'cover', star: -1 }); const st = a.orders[3].star; assert.ok(st && !st.minor, 'a star was picked');
  run(w, 20, () => send({}));
  const live = sq.filter(isActive); assert.ok(live.filter(s => s.pos.distanceTo(st.c) < 12).length >= 0.6 * live.length, 'most of it on that star');
});

test('Command Mode\'s jump: a standing player flies a teammate instead, and his own suit goes back to its bot', () => {
  const { w, a, send } = armies(); const me = w.pilots[0].soldier, to = a.toons[3][2];
  send({ sbx: [{ op: 'ride', id: to.id }] }); step(w);
  assert.equal(w.pilots[0].soldier, to); assert.equal(to.pilot, 0); assert.equal(me.pilot, null);
  const foe = w.armies[1].soldiers[0]; send({ sbx: [{ op: 'ride', id: foe.id }] }); step(w); assert.equal(w.pilots[0].soldier, to, 'never into an enemy');
});
