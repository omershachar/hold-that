// Comet (MODES.comet, src/sim/comet.js and src/sim/mind/comet.js): the comet carried, thrown and dropped, a ring that scores only from its front and inside its hoop,
// the firefly's own dice and its catch, the end of a match, the mirror online, and bots against bots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, bind, outcome, MODES, COMET, R, V3 } from '../src/sim/index.js';
import { throughRing, flyRand } from '../src/sim/comet.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, PROTOCOL } from '../src/net/protocol.js';
import { REASONS } from '../src/lab/reasons.js';
import { run } from './helpers.mjs';

const cmd = (w, id, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, id, c); };
// a battle of Comet with one pilot on side 0; everyone else out of the way and still, the firefly kept away, the pilot parked in the open
function room(map = 'sphere') {
  const w = createWorld({ battle: 'comet', seats: [0], map, seed: 9 }); bind(w); const a = w.pilots[0].soldier;
  for (const s of w.soldiers) if (s !== a) { s.pos.set(30 + s.id * 2.5, -30, 0); s.vel.set(0, 0, 0); s.ai.think = 1e9; }
  w.fly.next = 1e9; a.pos.set(0, -12, 20); a.vel.set(0, 0, 0); a.grab = false; a.contact = null; return { w, a };
}
const events = (w, type) => drainEvents(w).filter(e => e.type === type);

test('Comet is a mode of the rules: two sides, three rings each turned through the middle, the comet in the middle, the firefly away at first', () => {
  assert.equal(MODES.comet.arena, 'comet');
  for (const map of ['sphere', 'steel', 'deep', 'hull']) {
    const w = createWorld({ battle: 'comet', pilots: 0, map, seed: 3 });
    assert.equal(w.rings.length, 2 * COMET.ring.n, map);
    const [ours, theirs] = [0, 1].map(side => w.rings.filter(r => r.side === side));
    ours.forEach((r, i) => { assert.ok(r.c.clone().add(theirs[i].c).length() < 1e-9, `${map}: ring ${i} has its twin through the middle`); assert.ok(r.c.z > 0 && r.n.z < 0, `${map}: side 0's rings are at its end, facing the middle`); });
    assert.equal(w.ball.spot.z, 0, `${map}: the comet starts as far from one side's rings as the other's`); assert.equal(w.ball.state, 'loose'); assert.equal(w.fly.state, 'away');
  }
});

test('a ring scores the comet that goes through it from the front, and not one from behind, nor one past the hoop', () => {
  const r = { c: V3(0, 0, 30), n: V3(0, 0, -1) }, rad = COMET.ring.r - COMET.ball.r;
  assert.equal(throughRing(r, V3(0, 0, 29), V3(0, 0, 31)), true, 'from the front, through the middle');
  assert.equal(throughRing(r, V3(1.5, -1, 29.5), V3(1.5, -1, 30.2)), true, 'from the front, off the middle but inside the hoop');
  assert.equal(throughRing(r, V3(0, 0, 31), V3(0, 0, 29)), false, 'from behind');
  assert.equal(throughRing(r, V3(rad + 0.1, 0, 29), V3(rad + 0.1, 0, 31)), false, 'past the hoop');
  assert.equal(throughRing(r, V3(0, 0, 28), V3(0, 0, 29.5)), false, 'short of it');
});

test('the comet is taken by a touch, rides with its carrier, is thrown along the aim with the thrower drifting back, and a frozen carrier lets it go', () => {
  const { w, a } = room(); const b = w.ball; b.pos.copy(a.pos).add(V3(0, 0, -1.2)); drainEvents(w);
  step(w); assert.equal(b.carrier, a); assert.equal(a.carry, b); assert.equal(b.state, 'carried'); assert.ok(events(w, 'ball').some(e => e.what === 'taken' && e.by === a.id));
  run(w, 0.5); assert.ok(b.pos.distanceTo(a.pos) < 1.2, 'it goes where the carrier goes');
  const m0 = a.vel.clone().multiplyScalar(a.mass).addScaledVector(b.vel, COMET.ball.mass);
  cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], fire: true }); step(w);
  assert.equal(b.state, 'loose'); assert.equal(a.carry, null, 'fire throws it: a carrier has no hand for the gun');
  assert.ok(b.vel.z < -COMET.ball.throwSpeed + 1 && a.vel.z > 0, 'the comet goes forward, the thrower back');
  assert.ok(a.vel.clone().multiplyScalar(a.mass).addScaledVector(b.vel, COMET.ball.mass).distanceTo(m0) < 1e-6, 'momentum conserved');
  step(w); assert.equal(b.state, 'loose', 'the thrower does not catch it again at once');
  // taken again, then frozen: it is let go where the carrier was
  b.pos.copy(a.pos); b.vel.set(0, 0, 0); run(w, COMET.ball.noCatch + 0.1); assert.equal(b.carrier, a);
  freezePart(a, 'torso', null); assert.equal(b.state, 'loose'); assert.equal(a.carry, null); assert.ok(events(w, 'ball').some(e => e.what === 'dropped' && e.by === a.id));
});

test('thrown through their ring from in front it scores ten for the thrower\'s side and comes back to the middle; from behind it scores nothing', () => {
  const { w, a } = room(); const b = w.ball, r = w.rings.find(x => x.side === 1);
  a.pos.copy(r.c).addScaledVector(r.n, 8); b.pos.copy(a.pos); step(w); assert.equal(b.carrier, a); drainEvents(w);
  const aim = r.c.clone().sub(a.pos).normalize(); cmd(w, 0, { aim: aim.toArray(), fire: true }); step(w);
  let goal = null; run(w, 1.5, () => { for (const e of events(w, 'ball')) if (e.what === 'scored') goal = e; });
  assert.ok(goal, 'through the ring'); assert.equal(goal.side, 0); assert.equal(goal.ring, r.i); assert.deepEqual(w.score, [COMET.ring.points, 0]);
  assert.equal(b.state, 'wait'); assert.ok(b.pos.distanceTo(b.spot) < 1e-9, 'back in the middle'); run(w, COMET.ball.wait + 0.1); assert.equal(b.state, 'loose');
  // from behind: the same ring, thrown through it the other way
  a.pos.copy(r.c).addScaledVector(r.n, -8); b.pos.copy(a.pos); b.vel.set(0, 0, 0); a.vel.set(0, 0, 0); run(w, COMET.ball.noCatch + 0.1); assert.equal(b.carrier, a); drainEvents(w);
  cmd(w, 0, { aim: r.c.clone().sub(a.pos).normalize().toArray(), slash: true }); step(w); assert.equal(b.state, 'loose', 'a cut throws it too');
  run(w, 1.5); assert.deepEqual(w.score, [COMET.ring.points, 0], 'nothing from behind');
});

test('the firefly comes from the world\'s seed alone: the same seed flies the same path, another another; it is caught by a touch for thirty and goes away for a while', () => {
  const path = seed => { const w = createWorld({ battle: 'comet', pilots: 0, seed, map: 'steel' }); for (const a of w.armies) a.inert = true; for (const s of w.soldiers) s.pos.set(55, 55, -55 + s.id); const out = [];
    run(w, COMET.fly.first + 6, () => { if (w.fly.state === 'live' && w.tick % 30 === 0) out.push(w.fly.pos.toArray().map(v => +v.toFixed(4)).join()); }); return out; };
  const p1 = path(11), p2 = path(11), p3 = path(12);
  assert.ok(p1.length > 5, 'it showed'); assert.deepEqual(p1, p2); assert.notDeepEqual(p1, p3);
  assert.ok(new Set(p1).size === p1.length, 'it never stops');
  const f = { k: 7 }, g = { k: 7 }; for (let i = 0; i < 20; i++) assert.equal(flyRand(f), flyRand(g)); // its own stream: a number, nothing else
  // caught: a suit on it
  const { w, a } = room(); w.fly.next = 0; step(w); assert.equal(w.fly.state, 'live'); drainEvents(w);
  const speeds = []; run(w, 1, () => speeds.push(w.fly.vel.length())); assert.ok(Math.max(...speeds) > COMET.fly.speed[0] * 0.7 && Math.max(...speeds) <= COMET.fly.speed[1] + 1e-9, 'quick, but slower than a strong push');
  a.pos.copy(w.fly.pos); a.vel.set(0, 0, 0); step(w);
  const caught = events(w, 'fly').find(e => e.what === 'caught'); assert.ok(caught && caught.by === a.id && caught.side === 0); assert.deepEqual(w.score, [COMET.fly.points, 0]);
  assert.equal(w.fly.state, 'away'); assert.ok(w.fly.next >= w.time + COMET.fly.away[0] - 1e-9, 'and it is away for a while');
});

test('a match ends at the score that wins it, or with the clock, the side ahead winning', () => {
  const w = createWorld({ battle: 'comet', pilots: 0, seed: 4 }); for (const s of w.soldiers) s.dormant = true;
  w.score = [MODES.comet.scoreTo + 10, 30]; run(w, 0.6); assert.equal(w.result.winner, 0); assert.equal(outcome(w, 1), 'loss');
  const t = createWorld({ battle: 'comet', pilots: 0, seed: 4 }); for (const s of t.soldiers) s.dormant = true; t.score = [20, 40]; t.time = MODES.comet.timeLimit; run(t, 0.6); assert.equal(t.result.winner, 1); assert.equal(t.result.how, 'time');
  const freeze = createWorld({ battle: 'comet', seats: [0], seed: 4 }); bind(freeze); freezePart(freeze.soldiers.find(s => s.army.side === 1), 'torso', null); assert.deepEqual(freeze.score, [0, 0], 'a freeze scores nothing in Comet');
});

test('online, the mirror has the comet, its carrier and the firefly from the snapshot, and the protocol says so', () => {
  assert.ok(PROTOCOL >= 34);
  const w = createWorld({ battle: 'comet', pilots: 0, seed: 21, map: 'steel' }), m = createMirror(worldConfig(w));
  run(w, 2); const b = w.ball; b.pos.copy(w.soldiers[3].pos); run(w, 0.2); w.fly.next = 0; run(w, 0.5); assert.ok(b.carrier && w.fly.state === 'live');
  applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 1);
  assert.equal(m.ball.state, 'carried'); assert.equal(m.ball.carrier.id, b.carrier.id); assert.equal(m.soldiers[b.carrier.id].carry, m.ball); assert.equal(m.fly.state, 'live');
  assert.equal(m.rings.length, w.rings.length); assert.ok(m.rings.every((r, i) => r.c.distanceTo(w.rings[i].c) < 1e-9), 'the mirror finds the same rings');
});

test('bots play it on both sides: battles of bots finish with goals by both sides, every reason in words, no exception, and a world replays to the same hash', () => {
  const goals = [0, 0], why = new Set(); let throws = 0, fly = 0;
  for (const [map, seed] of [['sphere', 1], ['steel', 2], ['sphere', 3], ['hull', 4], ['deep', 5], ['steel', 6]]) {
    const w = createWorld({ battle: 'comet', pilots: 0, seed, map, mind: 'new' });
    run(w, MODES.comet.timeLimit + 1, () => { for (const e of drainEvents(w)) { if (e.type === 'ball' && e.what === 'scored') goals[e.side]++; if (e.type === 'ball' && e.what === 'thrown') throws++; if (e.type === 'fly' && e.what === 'caught') fly++; }
      if (w.tick % 60 === 0) for (const s of w.soldiers) why.add(s.ai.why); });
    assert.ok(w.result, `${map} ${seed}: it ended`); assert.ok(w.soldiers.every(s => Number.isFinite(s.pos.x + s.vel.y + s.q.w)), 'no NaN');
  }
  assert.ok(goals[0] >= 3 && goals[1] >= 3, `goals both ways: ${goals}`); assert.ok(throws >= goals[0] + goals[1]);
  for (const c of ['comet-carry', 'comet-throw', 'comet-fetch', 'comet-guard', 'comet-support']) assert.ok(why.has(c), `seen: ${c}`);
  for (const c of why) if (c) assert.ok(REASONS[c], `a reason in words: ${c}`);
  const h = seed => stateHash(run(createWorld({ battle: 'comet', pilots: 0, seed, mind: 'new' }), 60));
  assert.equal(h(8), h(8));
});
