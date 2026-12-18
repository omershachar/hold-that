// Command Mode (Hagai's concept, stage 1): marks, one order from who + what + where, taking it back, the clock, and the bots doing what they are told
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, isActive, bind, sanitizeCommand, drainEvents, GATE_Z, GAME_MIND, orderName } from '../src/sim/index.js';
import { CMD_FIRE } from '../src/sim/mind/sense.js';
import { los } from '../src/sim/physics.js';
import { makeCommand, layMark, orderFor, given, marked, before, takeBack, clockStep, CLOCK, nearestStarIndex, lastMark, clockText, fireOf, splitOf, squadLabel, ladder, frozenOpens, MARK_KEYS, FREE_KEYS, CHORD } from '../src/client/command.js';
import { ACTIONS } from '../src/client/keys.js';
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
  assert.deepEqual(back.restore, [{ which: 1, kind: 'hold', star: 1, undo: true }], 'an opening place nobody gave is put back as one (stage 2: it was a given Hold)');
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

/* ---- stage 2: the leader's orders, each measured on the bots ---- */
const shotsBy = (w, ids, out) => { for (const e of drainEvents(w)) if (e.type === 'shot' && ids.has(e.id)) out.n++; };
const midStar = w => w.cover.filter(st => !st.minor).sort((x, y) => Math.abs(x.c.z) - Math.abs(y.c.z))[0];
// a squad storming the middle star, with one more order on top, for 25 s: how often it fires, how often it sits tucked, how fast it flies
function storming(seed, more) {
  const { w, a, send, order } = armies(seed); order({ which: 3, kind: 'storm', star: midStar(w).i }); if (more) order({ which: 3, kind: more, star: -1 });
  const ids = new Set(a.toons[3].map(s => s.id)), shots = { n: 0 }; let ticks = 0, tucked = 0, speed = 0;
  run(w, 25, () => { send({}); shotsBy(w, ids, shots); for (const s of a.toons[3]) if (isActive(s)) { ticks++; tucked += s.tucked ? 1 : 0; speed += s.vel.length(); } });
  return { shots: shots.n, tucked: tucked / ticks, speed: speed / ticks };
}

test('hold fire silences a squad: not one shot in 25 seconds of a storm that fires dozens without it', () => {
  for (const seed of [3, 7]) { const free = storming(seed), held = storming(seed, 'holdfire');
    assert.ok(free.shots >= 10, `seed ${seed}: it fires freely (${free.shots})`); assert.equal(held.shots, 0, `seed ${seed}: hold fire`); }
});

test('suppressing fire: the same storm fires at least half as many shots again', () => {
  for (const seed of [3, 7, 11]) { const free = storming(seed), sup = storming(seed, 'suppress');
    assert.ok(sup.shots >= 1.4 * free.shots, `seed ${seed}: ${sup.shots} shots against ${free.shots}`); }
});

test('crouch: knees up nearly all the time, and a slower suit', () => {
  for (const seed of [3, 7, 11]) { const up = storming(seed), down = storming(seed, 'crouch');
    assert.ok(down.tucked > 0.97 && down.tucked > up.tucked, `seed ${seed}: tucked ${down.tucked.toFixed(3)} against ${up.tucked.toFixed(3)}`);
    assert.ok(down.speed < up.speed, `seed ${seed}: ${down.speed.toFixed(2)} m/s against ${up.speed.toFixed(2)}`); }
  // and a second crouch stands it up again
  const { w, a, order } = armies(); order({ which: 1, kind: 'crouch', star: -1 }); assert.equal(a.orders[1].crouch, true); order({ which: 1, kind: 'crouch', star: -1 }); assert.equal(a.orders[1].crouch, false); void w;
});

// how near a point is to the line of a lane, as orderedTarget measures it
const offLane = (lane, p) => { const d = lane.to.clone().sub(lane.from), k = Math.max(-0.1, Math.min(1.1, p.clone().sub(lane.from).dot(d) / d.lengthSq())); return lane.from.clone().addScaledVector(d, k).distanceTo(p); };

test('watch this lane: the squad takes the star where it is, and nine in ten of the enemies it aims at are in the lane or close by', () => {
  for (const seed of [3, 7, 11]) { const { w, a, send, order } = armies(seed);
    order({ which: 2, kind: 'watch', star: -1, at: [0, 0, 0] }); const o = a.orders[2]; assert.equal(o.kind, 'watch'); assert.ok(o.lane && o.star, 'a lane from a star');
    let picks = 0, kept = 0; run(w, 30, (_, i) => { send({}); if (i % 10) return; for (const s of a.toons[2]) { const t = s.ai.target; if (!t || !isActive(s)) continue; picks++; if (offLane(o.lane, t.pos) <= CMD_FIRE.lane + 2 || t.pos.distanceTo(s.pos) < CMD_FIRE.near + 2) kept++; } });
    assert.ok(picks > 20, `seed ${seed}: it aims at what crosses (${picks})`); assert.ok(kept >= 0.9 * picks, `seed ${seed}: ${kept} of ${picks} in the lane`);
    const live = a.toons[2].filter(isActive); assert.ok(live.filter(s => s.pos.distanceTo(o.star.c) < 12).length >= 0.6 * live.length, `seed ${seed}: on its star`); }
});

test('focus fire: everyone of the squad who can see the one marked aims at him, and the order ends when he is out', () => {
  let checked = 0;
  for (const seed of [3, 7, 11]) { const { w, a, send, order } = armies(seed); run(w, 8, () => send({}));
    const m = middle(a.toons[1].filter(isActive)), e = w.armies[1].soldiers.filter(isActive).sort((x, y) => x.pos.distanceTo(m) - y.pos.distanceTo(m))[0];
    order({ which: 1, kind: 'focus', star: -1, id: e.id }); assert.deepEqual(a.orders[1].focus, { id: e.id });
    let see = 0, on = 0; run(w, 3, (_, i) => { send({}); if (i % 20 || !isActive(e)) return; for (const s of a.toons[1]) if (isActive(s) && !s.fr.arms && s.ai.think > 0.05 && s.pos.distanceTo(e.pos) < 100 && los(s.pos, e.pos)) { see++; if (s.ai.target === e) on++; } });
    if (see) { checked++; assert.ok(on >= 0.7 * see, `seed ${seed}: ${on} of ${see} who could see him`); }
    if (!isActive(e)) { run(w, 1, () => send({})); assert.equal(a.orders[1].focus, null, 'the focus ends with him'); } }
  assert.ok(checked >= 2, 'measured in at least two battles');
});

test('fire on my aim: the squad shoots where the player aims, at enemies on his line of sight and nobody else', () => {
  const { w, a, send, order } = armies(7); run(w, 6, () => send({})); const me = w.pilots[0].soldier;
  const e = w.armies[1].soldiers.filter(isActive).sort((x, y) => x.pos.distanceTo(me.pos) - y.pos.distanceTo(me.pos))[0], look = () => e.pos.clone().sub(me.pos).normalize();
  send({ aim: look().toArray(), order: { which: 0, kind: 'aim', star: -1 } }); step(w); assert.equal(a.orders[0].fire, 'aim');
  let on = 0, other = 0; run(w, 3, (_, i) => { const d = look(); send({ aim: d.toArray() }); if (i % 20) return;
    for (const s of a.toons[0]) if (isActive(s) && s !== me && s.ai.target) { const t = s.ai.target.pos.clone().sub(me.pos).normalize(); if (t.dot(d) > CMD_FIRE.aimCos - 0.01) on++; else other++; } });
  assert.ok(on > 5, `some aim along his line (${on})`); assert.equal(other, 0, 'nobody off it');
});

test('split: squad 5 breaks into 5-A and 5-B, each half takes its own order and goes its own way; regroup makes it one again', () => {
  for (const seed of [3, 7]) { const { w, a, send, order } = armies(seed);
    const stars = w.cover.filter(st => !st.minor && st.c.z * Math.sign(GATE_Z[0]) > -10).sort((x, y) => x.c.x - y.c.x), P = stars[0], Q = stars[stars.length - 1];
    order({ which: 4, kind: 'split', star: -1 }); assert.equal(a.orders[4].halves.length, 2);
    order({ which: 4, kind: 'hold', star: P.i, half: 0 }); order({ which: 4, kind: 'storm', star: Q.i, half: 1 });
    assert.equal(a.orders[4].halves[0].star, P); assert.equal(a.orders[4].halves[1].star, Q); assert.equal(a.orders[4].halves[1].kind, 'storm');
    run(w, 30, () => send({}));
    const sq = a.toons[4], A = middle(sq.slice(0, 4).filter(isActive)), B = middle(sq.slice(4).filter(isActive)), d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    assert.ok(d(A, P.c) < d(A, Q.c) && d(B, Q.c) < d(B, P.c), `seed ${seed}: A by its star (${d(A, P.c).toFixed(0)} m), B by its own (${d(B, Q.c).toFixed(0)} m)`);
    // an order to the squad reaches both halves; regroup: one squad, one order
    order({ which: 4, kind: 'cover', star: -1 }); assert.ok(a.orders[4].halves.every(h => h.kind === 'cover'));
    order({ which: 4, kind: 'regroup', star: -1 }); assert.equal(a.orders[4].halves, null); }
  // the wire carries the half, the enemy and the spot, and nothing else of the kind
  assert.deepEqual(sanitizeCommand({ order: { which: 1, kind: 'watch', star: -1, half: 1, at: [1, 2, 3], undo: true } }).order, { which: 1, kind: 'watch', star: -1, half: 1, at: [1, 2, 3], undo: true });
  assert.deepEqual(sanitizeCommand({ order: { which: 1, kind: 'focus', star: -1, half: 2, id: -3, at: [1, 'x', 3] } }).order, { which: 1, kind: 'focus', star: -1 });
});

test('an order taken back to a squad that had none yet puts its opening place back, not a given Hold', () => {
  const { w, a, order } = armies(); const was = a.orders[2].star; assert.ok(!a.orders[2].given);
  order({ which: 2, kind: 'storm', star: midStar(w).i }); assert.ok(a.orders[2].given);
  order({ which: 2, kind: 'hold', star: was.i, undo: true }); assert.equal(a.orders[2].given, false); assert.equal(a.orders[2].star, was);
});

/* ---- stage 2: the page's side of it ---- */
test('the leader\'s keys make the rules\' orders: R + click watches a lane, T + click focuses on the enemy clicked, S, D, C, Z and X need no place', () => {
  const C = makeCommand(), spot = layMark(C, { at: [3, 4, 5] }), foe = layMark(C, { at: [9, 9, 9] }); foe.foe = 41;
  assert.deepEqual(orderFor(C, 1, 'watch', spot, STARS), { which: 1, kind: 'watch', star: -1, at: [3, 4, 5] });
  assert.deepEqual(orderFor(C, 1, 'focus', foe, STARS), { which: 1, kind: 'focus', star: -1, at: [9, 9, 9], id: 41 });
  assert.deepEqual(orderFor(C, 'all', 'focus', spot, STARS), { which: 'all', kind: 'focus', star: -1, at: [3, 4, 5] });
  for (const k of ['suppress', 'crouch', 'split', 'regroup']) assert.deepEqual(orderFor(C, 2, k, null, STARS), { which: 2, kind: k, star: -1 }, k);
  assert.equal(orderFor(C, 1, 'watch', null, STARS), null, 'a watch needs its mark');
  // C goes round the fire modes, squad by squad: free fire, on my aim, hold fire, free again
  // (each order lands in the army's orders, as the rules keep a fire mode: null, 'aim' or 'hold'; the page reads them back from there)
  const orders = [0, 1, 2, 3, 4].map(() => ({ fire: null })), seen = []; for (let i = 0; i < 4; i++) { const o = orderFor(C, 3, 'fire', null, STARS, orders); seen.push(o.kind); orders[3].fire = { aim: 'aim', holdfire: 'hold', free: null }[o.kind]; } assert.deepEqual(seen, ['aim', 'holdfire', 'free', 'aim']);
  assert.equal(fireOf(orders, 3), 'aim'); assert.equal(fireOf(orders, 0), 'free', 'another squad is as it was'); assert.equal(fireOf(orders, 'all'), 'free', 'all: free unless every squad is one way');
  // the keys while Command Mode is open, and none of them is a key normal play gives to anything with P held: P is no action
  assert.deepEqual(MARK_KEYS, { KeyQ: 'hold', KeyW: 'storm', KeyR: 'watch', KeyT: 'focus' });
  assert.deepEqual(Object.values(FREE_KEYS), ['cover', 'retreat', 'go', 'suppress', 'crouch', 'fire', 'split', 'regroup']);
  assert.ok(!ACTIONS.flatMap(([, l]) => l).some(([, , code]) => code === CHORD), 'P is nobody\'s key');
});

test('split: an order goes to one half, 2-A or 2-B, only once the squad is split; regroup ends it; take-back undoes each', () => {
  const C = makeCommand(), m = layMark(C, { star: 1, at: [0, 0, 40] });
  const lone = [0, 1, 2, 3, 4].map(t => ({ kind: 'hold', star: { i: t }, given: true, halves: null }));
  assert.deepEqual(orderFor(C, 1, 'hold', m, STARS, lone, { half: 0 }), { which: 1, kind: 'hold', star: 1 }, 'not split: the whole squad');
  const sp = orderFor(C, 1, 'split', null, STARS); assert.ok(!splitOf(lone, 1));
  assert.equal(squadLabel(1, 0), '2-A'); assert.equal(squadLabel(1, 1), '2-B'); assert.equal(squadLabel(1), '2');
  const army = [0, 1, 2, 3, 4].map(t => ({ kind: 'hold', star: { i: t }, given: true, halves: t === 1 ? [{ kind: 'hold', star: { i: 1 }, given: true }, { kind: 'cover', star: { i: 3 }, given: true, crouch: true }] : null }));
  assert.ok(splitOf(army, 1) && !splitOf(army, 0));
  assert.deepEqual(orderFor(C, 1, 'storm', m, STARS, army, { half: 1 }), { which: 1, kind: 'storm', star: 1, half: 1 });
  // taking back an order to 2-B gives 2-B its own order back
  const o = orderFor(C, 1, 'storm', m, STARS, army, { half: 1 }); given(C, o, { was: before(o, army) }); assert.deepEqual(takeBack(C).restore, [{ which: 1, half: 1, kind: 'cover', star: 3 }]);
  // taking back a split joins it again; a regroup splits it again; a crouch stands it up; a fire mode puts back the one before
  given(C, sp, { was: before(sp, army.map(a => ({ ...a, halves: null }))) }); assert.deepEqual(takeBack(C).restore, [{ which: 1, kind: 'regroup', star: -1 }]);
  const rg = orderFor(C, 1, 'regroup', null, STARS); given(C, rg, { was: before(rg, army) }); assert.deepEqual(takeBack(C).restore, [{ which: 1, kind: 'split', star: -1 }]);
  const cr = orderFor(C, 2, 'crouch', null, STARS); given(C, cr, { was: before(cr, army) }); assert.deepEqual(takeBack(C).restore, [{ which: 2, kind: 'crouch', star: -1 }]);
  const hf = { which: 2, kind: 'holdfire', star: -1 }; given(C, hf, { was: before(hf, army) }); assert.deepEqual(takeBack(C).restore, [{ which: 2, kind: 'free', star: -1 }]);
  assert.ok(!splitOf(army.map(a => ({ ...a, halves: null })), 1));
});

test('the ladder: wheel out climbs soldier, squad, army; wheel in drops; Caps Lock goes to the army and back where it came from; a tab goes straight there', () => {
  const C = makeCommand(); assert.equal(C.level, 'soldier');
  assert.deepEqual(ladder(C, 'up'), { from: 'soldier', to: 'squad' }); assert.deepEqual(ladder(C, 'up'), { from: 'squad', to: 'army' }); assert.deepEqual(ladder(C, 'up'), { from: 'army', to: 'army' }, 'no higher');
  assert.deepEqual(ladder(C, 'down'), { from: 'army', to: 'squad' }); assert.deepEqual(ladder(C, 'down'), { from: 'squad', to: 'soldier' }); assert.deepEqual(ladder(C, 'down'), { from: 'soldier', to: 'soldier' }, 'no lower');
  assert.deepEqual(ladder(C, 'caps'), { from: 'soldier', to: 'army' }); assert.deepEqual(ladder(C, 'caps'), { from: 'army', to: 'soldier' }, 'back to the soldier');
  ladder(C, 'squad'); assert.deepEqual(ladder(C, 'caps'), { from: 'squad', to: 'army' }); assert.deepEqual(ladder(C, 'caps'), { from: 'army', to: 'squad' }, 'back to the squad it came from');
  assert.deepEqual(ladder(C, 'soldier'), { from: 'squad', to: 'soldier' }); assert.deepEqual(ladder(C, 'nonsense'), { from: 'soldier', to: 'soldier' });
});

test('the frozen rule: your suit frozen in a battle of your own opens Command Mode once, to pick who to ride; online, never', () => {
  const C = makeCommand();
  assert.equal(frozenOpens(C, { active: true, online: false, id: 4 }), false, 'not while it is in the fight');
  assert.equal(frozenOpens(C, { active: false, online: false, id: 4 }), true, 'frozen: it opens');
  assert.equal(frozenOpens(C, { active: false, online: false, id: 4 }), false, 'once for that suit: closed again, it stays closed');
  assert.equal(frozenOpens(C, { active: false, online: false, id: 9 }), true, 'the next suit you ride, frozen in its turn, opens it again');
  assert.equal(frozenOpens(makeCommand(), { active: false, online: true, id: 4 }), false, 'online: never');
});

test('the clock rule: slowed only in a battle of your own with Command Mode open, never online, whatever opened it', () => {
  const C = makeCommand(); for (let i = 0; i < 60; i++) clockStep(C, 1 / 60, { open: true, online: false }); assert.equal(C.clock, CLOCK.slow, 'alone: slow');
  for (let i = 0; i < 60; i++) clockStep(C, 1 / 60, { open: false, online: false }); assert.equal(C.clock, 1, 'closed: real time again');
  const N = makeCommand(); N.level = 'army'; frozenOpens(N, { active: false, online: true, id: 1 }); for (let i = 0; i < 120; i++) assert.equal(clockStep(N, 1 / 60, { open: true, online: true }), 1, 'online, open: real time, every frame');
});

test('online, an Armies room takes Command Mode\'s orders over the wire: a lane to watch, a split and an order to one half, hold fire', async () => {
  const { createGameServer } = await import('../server/app.mjs'), { wsClient } = await import('./helpers.mjs'), { PROTOCOL } = await import('../src/net/protocol.js');
  assert.ok(PROTOCOL >= 35, 'the new orders bumped the protocol');
  const app = createGameServer({ multiplayer: true, diagnostics: false }), { port } = await app.listen(0, '127.0.0.1');
  try {
    const a = wsClient(port); await a.open; await a.next(m => m.t === 'welcome');
    a.send({ t: 'create', battle: 0, diff: 0 }); await a.next(m => m.t === 'room'); a.send({ t: 'start' }); const st = await a.next(m => m.t === 'start');
    const cmd = order => { const c = emptyCommand(); c.order = order; a.send({ t: 'cmd', c }); };
    const heard = text => a.next(m => m.t === 'snap' && JSON.stringify(m).includes(text), 6000);
    cmd({ which: 1, kind: 'watch', star: -1, at: [0, 0, 0] }); const s1 = await a.next(m => m.t === 'snap' && m.orders && m.orders[st.side] && m.orders[st.side][1][0] === 'watch', 6000); assert.ok(s1);
    cmd({ which: 3, kind: 'split', star: -1 }); await heard('Toon 4: split');
    cmd({ which: 3, kind: 'storm', star: 0, half: 1 }); await heard('Toon 4-B: storm');
    cmd({ which: 4, kind: 'holdfire', star: -1 }); await heard('Toon 5: hold fire');
    a.close();
  } finally { app.close(); }
});
