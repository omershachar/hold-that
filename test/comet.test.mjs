// Comet (MODES.comet, src/sim/comet.js and src/sim/mind/comet.js): the comet carried, thrown and dropped, a ring that scores only from its front and inside its hoop,
// the firefly's own dice and its catch, the end of a match, the mirror online, bots against bots, and the bots' judgement: the lead, who fetches, the pass, the level spread.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, bind, outcome, MODES, COMET, R, V3 } from '../src/sim/index.js';
import { throughRing, flyRand } from '../src/sim/comet.js';
import { cometGoal, leadPoint, ranked } from '../src/sim/mind/comet.js';
import { leadTime, ballPath, PATH } from '../src/sim/mind/lead.js';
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
  assert.equal(b.state, 'wait'); assert.ok(b.pos.z * r.c.z > 0 && Math.abs(b.pos.z) > 1 && b.vel.length() === 0, 'back nearer the side that conceded, at rest'); run(w, COMET.ball.wait + 0.1); assert.equal(b.state, 'loose');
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

/* ---- the bots' judgement (mind/comet.js, mind/lead.js) ---- */
// a world of bots in which only `keep` think and act; the rest are parked far off, still, and think no more
function botRoom({ map = 'sphere', seed = 9, levels } = {}) {
  const w = createWorld({ battle: 'comet', pilots: 0, map, seed, mind: 'new', ...(levels && { minds: levels.map(level => ({ level, mind: 'new' })) }) }); bind(w);
  w.fly.next = 1e9; for (const s of w.soldiers) { s.pos.set(40 + s.id * 2.5, 40, 0); s.vel.set(0, 0, 0); s.ai.think = 1e9; } return w;
}
const think = s => { s.ai.think = 0; };

test('the lead: a body meets something moving where its own speed and the other\'s velocity say, and the comet\'s way ahead bounces off the steel as the rules fly it', () => {
  // from rest at 10 m/s to a thing 10 m off going 5 m/s across: 100 + 25 t^2 = 100 t^2
  assert.ok(Math.abs(leadTime(V3(0, 0, 0), 10, V3(10, 0, 0), V3(0, 5, 0)) - Math.sqrt(100 / 75)) < 1e-9);
  assert.equal(leadTime(V3(0, 0, 0), 5, V3(10, 0, 0), V3(8, 0, 0)), -1, 'running away faster than it can fly: never');
  const w = botRoom({ map: 'hull', levels: [2, 2] }), b = w.ball; b.pos.copy(b.spot); b.vel.set(-9, 3, 7); b.dragT = 1e9; // (a Commander: he sees all of the lead; a throw's grace: no drag in this flight)
  const path = ballPath().map(p => p.clone()), turned = path.findIndex((p, k) => k > 1 && p.clone().sub(path[k - 1]).dot(path[k - 1].clone().sub(path[k - 2])) < 0.9 * path[k - 1].distanceToSquared(path[k - 2]));
  assert.ok(turned > 1, 'it comes back off the steel inside the path');
  // the path agrees with the rules: the comet the world flies is where the path said, second by second, bounces and all
  for (let t = 1; t <= 3; t++) { run(w, 1); const at = path[Math.round(t / PATH.dt)]; assert.ok(b.pos.distanceTo(at) < 1, `${t} s: flown ${b.pos.toArray()} said ${at.toArray()}`); }
  // and with the drag on, the path still agrees with the rules
  { b.pos.copy(b.spot); b.vel.set(0, 6, 0); b.dragT = 0; const dp = ballPath().map(p => p.clone()); run(w, 2); assert.ok(b.pos.distanceTo(dp[Math.round(2 / PATH.dt)]) < 0.3, 'drag in the path'); assert.ok(b.vel.length() < 6 * 0.5, 'slowed'); }
  // a fetch from rest aims at where the comet will be, not where it is: ahead along its flight
  const s = w.soldiers[0]; b.dragT = 1e9; b.pos.copy(b.spot); b.vel.set(0, 6, 0); // (a throw's grace: the straight flight this checks)
  s.pos.copy(b.spot).add(V3(0, 0, 15)); s.vel.set(0, 0, 0);
  const p = leadPoint(s, b, 15), t = (p.y - b.spot.y) / 6; assert.ok(t > 0.5 && Math.abs(p.distanceTo(s.pos) / 15 - t) < 0.2, `meets it on its way: ${p.toArray()}`);
});

test('one bot of a side fetches a loose comet, the best placed, and the others take places: one covers our rings, one guards, one goes up', () => {
  const w = botRoom(), b = w.ball; b.pos.set(0, 0, 0); b.vel.set(0, 0, 0);
  const side = w.armies[0].soldiers; side.forEach((s, i) => { s.pos.set(-20 + i * 3, -25, 10 + i * 8); s.contact = null; s.vel.set(0, 0, 0); think(s); });
  side[2].pos.set(0, -12, 0); // the nearest
  for (let i = 0; i < 3; i++) step(w);
  const why = side.map(s => s.ai.why);
  assert.deepEqual(why.filter(x => x === 'comet-fetch').length, 1, `one fetches: ${why}`); assert.equal(side[2].ai.why, 'comet-fetch', 'the nearest');
  assert.equal(side[3].ai.why, 'comet-guard'); assert.ok(why.includes('comet-cover'), `one covers: ${why}`);
  assert.equal(ranked(side[0], b, 'ball')[0], side[2]);
});

test('a carrier with an enemy on him passes to a free teammate nearer their rings, and keeps it with nobody near', () => {
  const w = botRoom({ map: 'hull' }), b = w.ball, [s, m] = w.armies[0].soldiers, e = w.armies[1].soldiers[0], r = w.rings.find(x => x.side === 1);
  s.pos.copy(r.c).addScaledVector(r.n, 45); s.vel.set(0, 0, 0); b.pos.copy(s.pos); step(w); assert.equal(b.carrier, s);
  m.pos.copy(r.c).addScaledVector(r.n, 22).add(V3(4, 0, 0)); m.vel.set(0, 0, 0);
  cometGoal(s); assert.equal(s.ai.why, 'comet-carry', 'nobody near: it carries on'); s.ai.ballThrow = null;
  e.pos.copy(s.pos).add(V3(0, 7, 0)); e.vel.set(0, 0, 0);
  cometGoal(s); assert.equal(s.ai.why, 'comet-pass');
  const to = m.pos.clone().sub(s.pos).normalize(); assert.ok(s.ai.ballThrow.dot(to) > 0.97, 'thrown at him');
  // an enemy on the line to him: no pass there
  s.ai.ballThrow = null; e.pos.lerpVectors(s.pos, m.pos, 0.5); cometGoal(s); assert.notEqual(s.ai.why, 'comet-pass');
});

test('the level spread: a Recruit misses rings a Commander puts the comet through, from the same spots with the same dice', () => {
  const goals = level => { let n = 0;
    for (let k = 0; k < 24; k++) {
      const w = botRoom({ seed: 100 + k, levels: [level, 1] }), b = w.ball, s = w.armies[0].soldiers[0], r = w.rings.filter(x => x.side === 1)[k % 3];
      s.pos.copy(r.c).addScaledVector(r.n, 13 + (k % 4)).add(V3((k % 3) - 1, ((k >> 2) % 3) - 1, 0)); s.vel.set(0, 0, 0); b.pos.copy(s.pos); think(s); drainEvents(w);
      run(w, 2.5, () => { for (const e of drainEvents(w)) if (e.type === 'ball' && e.what === 'scored') n++; });
    }
    return n; };
  const easy = goals(0), mid = goals(1), hard = goals(2);
  assert.ok(easy < mid && mid <= hard, `Recruit ${easy}, Soldier ${mid}, Commander ${hard} of 24`); assert.ok(hard >= 20 && easy <= 16, `Recruit ${easy}, Commander ${hard} of 24`);
});

test('a calmer comet: a wall leaves it the set share of its speed; a loose comet slows and a fresh throw does not within its grace; a goal restarts it toward the side that conceded', () => {
  // the wall: straight at a wall at 10 m/s, it leaves with `bounce` of it (a sphere's wall is square on at the pole of the room)
  { const { w } = room(); const b = w.ball; b.pos.set(0, 0, 0); b.vel.set(0, 0, 0); b.dragT = 1e9; // (no drag: the bounce alone)
    const dir = V3(0, 0, 1); b.pos.set(0, 0, 0); b.vel.copy(dir).multiplyScalar(10); let hit = null;
    for (let i = 0; i < 600 && !hit; i++) { const before = b.vel.length(); step(w); if (b.vel.dot(dir) < 0) hit = { before, after: b.vel.length() }; }
    assert.ok(hit, 'it met the steel'); assert.ok(Math.abs(hit.after / hit.before - COMET.ball.bounce) < 0.05, `left ${hit.after / hit.before} of its speed`); }
  // drag: a dropped comet slows by e^-drag a second; a thrown one flies true for `grace`
  { const { w } = room(); const b = w.ball; b.pos.set(0, 0, 0); b.vel.set(0, 0, 3); b.dragT = 0; b.touchT = w.time; run(w, 1);
    assert.ok(Math.abs(b.vel.length() / 3 - Math.exp(-COMET.ball.drag)) < 0.02, `loose: ${b.vel.length() / 3}`); }
  { const { w, a } = room(); const b = w.ball; a.pos.set(0, 0, 0); b.pos.copy(a.pos); step(w); assert.equal(b.carrier, a);
    a.vel.set(0, 0, 0); b.dragT = 0; cmd(w, 0, { aim: [0, 0, 1], fire: true }); step(w); cmd(w, 0, {});
    assert.ok(b.state === 'loose' && Math.abs(b.vel.length() - COMET.ball.throwSpeed) < 0.01, 'thrown at full speed'); run(w, COMET.ball.grace - 0.2);
    assert.ok(Math.abs(b.vel.length() - COMET.ball.throwSpeed) < 0.01, 'still full speed inside the grace'); }
  // the restart: the side that conceded has the comet nearer; the other side's goal puts it the other way
  for (const side of [0, 1]) { const { w } = room(); const r = w.rings.find(x => x.side === side), b = w.ball; b.pos.copy(r.c).addScaledVector(r.n, 1); b.vel.copy(r.n).multiplyScalar(-8); b.by = 0;
    run(w, 0.5); assert.equal(b.state, 'wait'); assert.ok(b.pos.z * r.c.z > 0, `side ${side} conceded: the comet is at its end`); }
}); 
