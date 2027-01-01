// The gorilla of the Open City (src/sim/gorilla.js): what he does to whom he catches, in the order he does it, that he is never inside anything, and that a world with him in it replays, is written down and is copied as any other
import test from 'node:test';
import assert from 'node:assert/strict';
import { playScene, step, setCommand, emptyCommand, drainEvents, stateHash, topOf, APE, OPEN, R } from '../src/sim/index.js';
import { writeWorld, readWorld } from '../src/sim/keep.js';
import { copyWorld, twins } from '../src/sim/copy.js';
import { wetAt } from '../src/sim/opencity.js';
import { bringIn } from '../src/sim/chase.js';

const op = o => ({ ...emptyCommand(), sbx: [o] }), world = (at, after) => { const w = playScene('sharedcity'); for (let i = 0; i < 90; i++) step(w); setCommand(w, 2, op({ op: 'gorilla', at, ...(after && { after }) })); step(w); drainEvents(w); for (let p = 0; p < 3; p++) setCommand(w, p, emptyCommand()); return w; };
const go = (w, most, until = null, each = () => {}) => { const seen = []; for (let i = 0; i < most; i++) { step(w); const ev = drainEvents(w); seen.push(...ev.filter(e => e.type === 'gorilla')); each(ev); if (until && until(ev)) return seen; } return until ? assert.fail(`not in ${most} ticks: ${seen.map(e => e.what).join(' ')}`) : seen; };
const said = what => ev => ev.some(e => e.type === 'gorilla' && e.what === what);

test('he catches a player on a roof, throws him across the city twice, and the third time gives him to the police; twice over, and they are no more men for it', () => {
  const w = world([-60, 0, -60], [0]), s = w.pilots[0].soldier, G = w.gorilla, calls = [], cops = []; let above = true;
  const each = ev => { for (const e of ev) if (e.type === 'gorilla' && !['leap', 'land'].includes(e.what)) { calls.push(e.what); if (e.what === 'landed') { assert.ok(!s.full); assert.ok(Math.abs(s.pos.y - R - topOf(w, s.pos.x, s.pos.z, 1)) < 1.2, 'just over the ground'); assert.equal(wetAt(s.pos.x, s.pos.z), null); assert.ok(s.pos.y < OPEN.floor + 3); } } if (G.thrown && topOf(w, s.pos.x, s.pos.z, R) > s.pos.y) above = false; if (!G.arc && G.pos.y < topOf(w, G.pos.x, G.pos.z) - 0.01) above = false; };
  for (let round = 0; round < 2; round++) { calls.length = 0; go(w, 150 * 60, said('gave'), each); assert.deepEqual(calls.filter(c => c !== 'after' && c !== 'come'), ['grab', 'throw', 'landed', 'grab', 'throw', 'landed', 'grab', 'gave']); assert.equal(w.chase.phase, 'jail'); assert.equal(w.chase.cops.filter(c => c !== w.chase.guard && !c.dormant && !c.full).length, 3, 'three wait for the guard to call them'); cops.push(w.chase.cops.length);
    let n = 0; go(w, 60 * 60, () => w.chase.phase === 'free', () => { const c = emptyCommand(); c.use = n++ % 70 === 0; setCommand(w, 0, c); }); setCommand(w, 0, emptyCommand()); assert.ok(G.pos.distanceTo(s.pos) > 20, 'not at the door'); const had = go(w, 14 * 60, null, each).map(e => e.what); assert.ok(!had.includes('grab'), 'let out of the cell he has a start: ' + had); }
  assert.ok(above, 'never inside a box'); assert.equal(cops[1], cops[0]); assert.ok(!s.noHands && !w.chase.men[0].tied);
});
test('a world read while he holds somebody, while somebody flies and while he leaps goes on as the one it was written from, and so does a copy', () => {
  const a = world([-60, 0, -60], [0]), b = playScene('sharedcity'), c = playScene('sharedcity'), T = twins(a, c); // (b: through the text, c: copied)
  for (const when of [() => a.gorilla.arc, () => a.gorilla.mode === APE.wind, () => a.gorilla.thrown]) { go(a, 60 * 60, () => when()); delete a.ways; delete b.ways; readWorld(b, writeWorld(a)); copyWorld(a, c, T); assert.equal(stateHash(b), stateHash(a)); assert.equal(stateHash(c), stateHash(a)); for (let i = 0; i < 240; i++) for (const w of [a, b, c]) { step(w); drainEvents(w); } assert.equal(stateHash(b), stateHash(a)); assert.equal(stateHash(c), stateHash(a)); }
});
test('the banana from its tree makes him a friend, who leaves him alone and beats the one he strikes', () => {
  const w = world([150, 0, -20]), G = w.gorilla, p = w.pilots[0], s = p.soldier, use = () => { const c = emptyCommand(); c.use = true; setCommand(w, 0, c); step(w); setCommand(w, 0, emptyCommand()); return drainEvents(w); };
  const B = G.banana; assert.ok(B && B.at.y < OPEN.floor + 9, 'it hangs where a hand can reach'); s.pos.set(B.at.x - 1, topOf(w, B.at.x - 1, B.at.z, 0.5) + R + 0.05, B.at.z); s.vel.set(0, 0, 0); assert.ok(s.pos.distanceTo(B.at) < 3.4);
  assert.ok(said('took')(use())); assert.equal(B.by, 0); G.pos.set(s.pos.x - 5, topOf(w, s.pos.x - 5, s.pos.z), s.pos.z); assert.ok(said('friend')(use())); assert.equal(G.friend, 0); assert.equal(G.held, -1);
  const calls = go(w, 20 * 60).map(e => e.what); assert.ok(!calls.includes('grab'), calls.join()); const d = Math.hypot(G.pos.x - s.pos.x, G.pos.z - s.pos.z); assert.ok(d > 3 && d < 20, 'beside him, not over him: ' + d);
  setCommand(w, 0, op({ op: 'bot', at: [s.pos.x - 4, s.pos.y, s.pos.z], side: 1, level: 0 })); step(w); setCommand(w, 0, emptyCommand()); const id = drainEvents(w).find(e => e.type === 'sbx' && e.op === 'bot').id, o = w.soldiers[id];
  w.events.push({ t: w.time + 1 / 60, type: 'cut', by: s.id, id }); go(w, 20 * 60, said('smash')); assert.ok(o.vel.length() > 5, 'he flies');
});
test('whom he holds is let go when the gorilla is taken out of the city, and a list without him spares him', () => {
  const w = world([-60, 0, -60], [0]), s = w.pilots[0].soldier; go(w, 60 * 60, said('grab')); setCommand(w, 2, op({ op: 'gorilla', off: true })); step(w); drainEvents(w); assert.equal(w.gorilla, undefined); setCommand(w, 2, emptyCommand()); for (let i = 0; i < 120; i++) step(w); assert.ok(w.tick >= s.stunT && !s.full);
  const v = world([-60, 0, -60], [1]); v.pilots[1].soldier.pos.set(300, OPEN.floor + R, 100); go(v, 10 * 60); assert.equal(v.gorilla.prey, v.pilots[1].soldier.id);
});

test('with time stopped he stands still, whoever he holds stays in his hands and whoever he threw hangs in the air, and then it all goes on', () => {
  const w = world([-60, 0, -60], [0]), G = w.gorilla, s = w.pilots[0].soldier, still = on => { setCommand(w, 1, op({ op: 'still', on })); step(w); drainEvents(w); setCommand(w, 1, emptyCommand()); };
  for (const when of [() => G.held >= 0 && G.mode === APE.wind, () => G.thrown && w.tick - G.thrown.arc.t0 > 30]) { go(w, 60 * 60, () => when()); still(true); const at = s.pos.clone(), his = G.pos.clone(), mode = G.mode; for (let i = 0; i < 300; i++) step(w); drainEvents(w); assert.ok(s.pos.distanceTo(at) < 0.01, 'he moved ' + s.pos.distanceTo(at)); assert.ok(G.pos.distanceTo(his) < 1e-9); assert.equal(G.mode, mode); still(false); const before = s.pos.clone(); step(w); assert.ok(s.pos.distanceTo(before) < 3, 'no jump to the end'); }
  go(w, 30 * 60, said('landed'));
});

test('let in with no place said she sits on her tree, and comes only after who touches it, and climbs up again when the police have him', () => {
  const w = world(undefined, [0, 1]), G = w.gorilla, [s, o] = w.pilots.map(p => p.soldier), up = G.pos.clone(); assert.ok(G.perch && up.y > OPEN.floor + 90, 'high: ' + up.y); const put = (p, x) => { const z = G.home.z + 0.5; p.pos.set(G.home.x + x, topOf(w, G.home.x + x, z, 0.05) + R + 0.05, z); p.vel.set(0, 0, 0); };
  put(s, -16); let calls = go(w, 20 * 60).map(e => e.what); assert.deepEqual(calls, [], 'near it is not on it'); assert.ok(G.pos.distanceTo(up) < 1e-9);
  put(s, -3 - R - 0.1); calls = go(w, 150 * 60, said('gave')); assert.ok(calls.some(e => e.what === 'woke' && e.id === s.id)); assert.ok(!calls.some(e => e.what === 'grab' && e.id !== s.id), 'nobody but him'); assert.equal(calls.filter(e => e.what === 'throw').length, 2);
  go(w, 90 * 60, () => G.perch); assert.ok(G.pos.distanceTo(up) < 1e-9); assert.ok(!o.full);
  o.pos.set(up.x - 3, up.y + R + 0.05, up.z); o.vel.set(0, 0, 0); go(w, 5 * 60, said('grab')); assert.equal(G.held, o.id, 'on the crown beside her too');
});

test('somebody close against the foot of a tower, right under him on its roof, is not out of his reach', () => {
  const w = world([-60, 0, -60], [0]), G = w.gorilla, s = w.pilots[0].soldier; let b = null; for (const o of w.stars) if (o.h.x > 8 && o.h.z > 8 && o.max.y > OPEN.floor + 30 && o.max.y < 20 && topOf(w, o.min.x - 1, o.c.z, 2.9) < OPEN.floor + 1 && (!b || o.i < b.i)) b = o; assert.ok(b);
  s.pos.set(b.min.x - R - 0.05, OPEN.floor + R + 0.05, b.c.z); s.vel.set(0, 0, 0); G.pos.set(b.min.x + 2, topOf(w, b.min.x + 2, b.c.z), b.c.z); G.arc = null; go(w, 20 * 60, said('grab'));
});

test('her friend dead, or ten minutes gone, she goes back to her tree and a new banana hangs on another', () => {
  for (const why of ['dead', 'time']) { const w = world(undefined, [0]), G = w.gorilla, s = w.pilots[0].soldier, was = G.banana.at.clone(); G.banana.by = 0; s.pos.set(G.pos.x - 4, G.pos.y + R + 0.1, G.pos.z); const c = emptyCommand(); c.use = true; setCommand(w, 0, c); step(w); setCommand(w, 0, emptyCommand()); drainEvents(w); assert.equal(G.friend, 0); assert.ok(w.tick < G.banana.back, 'no other meanwhile');
    s.pos.set(330, topOf(w, 330, -47, 0.5) + R + 0.1, -47); s.vel.set(0, 0, 0); go(w, 5 * 60); assert.equal(G.friend, 0); if (why === 'dead') s.full = true; else G.friendT -= 600 * 60; go(w, 60, said('left')); s.full = false; assert.equal(G.friend, -1); const at = G.banana.at; assert.ok(at.distanceTo(was) > 40 && w.tick >= G.banana.back); assert.ok(Math.abs(topOf(w, at.x - 1, at.z, 0.4) + 2.6 - at.y) < 1, 'over open ground');
    go(w, 60 * 60, () => G.perch); }
});

// her tree's boughs, the highest first, and a player put on the outer end of one (k: how many times farther from the trunk than its middle)
const boughs = (w, G) => { const t = w.stars.filter(b => b.part === 'trunk').sort((a, b) => Math.hypot(a.c.x - G.home.x, a.c.z - G.home.z) - Math.hypot(b.c.x - G.home.x, b.c.z - G.home.z))[0]; return w.stars.filter(b => b.part === 'bough' && b.min.x < t.max.x + 0.3 && b.max.x > t.min.x - 0.3 && b.min.z < t.max.z + 0.3 && b.max.z > t.min.z - 0.3).sort((a, b) => b.c.y - a.c.y); };
const onBough = (p, b, G) => { const x = b.c.x - G.home.x, z = b.c.z - G.home.z, along = b.h.x > b.h.z; p.pos.set(b.c.x + (along ? Math.sign(x) * (b.h.x - 1) : 0), b.max.y + R + 0.02, b.c.z + (along ? 0 : Math.sign(z) * (b.h.z - 1))); p.vel.set(0, 0, 0); };

test('she gives up after ninety seconds on one who stays out on a bough of her tree, whoever else touches it meanwhile, and only a new touch rouses her again', () => {
  const w = world(undefined, [0, 1]), G = w.gorilla, [s, o] = w.pilots.map(p => p.soldier), id = s.id, b = boughs(w, G)[0], stay = n => { const seen = []; for (let i = 0; i < n; i++) { onBough(s, b, G); seen.push(...go(w, 1)); } return seen; };
  const first = stay(60 * 60); assert.ok(first.some(e => e.what === 'woke' && e.id === id) && first.some(e => e.what === 'after' && e.id === id), 'she comes for him'); assert.ok(!first.some(e => e.what === 'grab'), 'out of her reach');
  onBough(o, b, G); const other = stay(2); assert.ok(other.some(e => e.what === 'woke' && e.id === o.id)); o.pos.set(-300, OPEN.floor + R + 0.05, 300); o.vel.set(0, 0, 0);
  stay(31 * 60); assert.notEqual(G.prey, id, 'done with him, though another has touched it since'); o.full = true; stay(2); o.full = false; const last = stay(60 * 60); assert.ok(G.perch, 'on her crown again'); assert.ok(!last.some(e => e.what === 'woke'), 'he has not moved');
  s.pos.x += 60; go(w, 2); assert.ok(stay(2).some(e => e.what === 'woke' && e.id === id), 'away and back is a new touch');
});
test('her trunk taken out of the world she goes to live on another, the same in a world read from a text and in a copy', () => {
  const a = world(undefined, [0]), b = playScene('sharedcity'), c = playScene('sharedcity'), T = twins(a, c), G = a.gorilla, was = G.home.clone(); go(a, 30);
  setCommand(a, 2, op({ op: 'box', at: [was.x, was.y - 40, was.z], r: 3 })); step(a); assert.ok(drainEvents(a).some(e => e.type === 'sbx' && e.op === 'box' && e.ok)); setCommand(a, 2, emptyCommand()); delete a.ways; delete b.ways; readWorld(b, writeWorld(a)); copyWorld(a, c, T);
  for (let i = 0; i < 90 * 60; i++) { for (const w of [a, b, c]) { step(w); drainEvents(w); } if (i % 60 === 0) { assert.equal(stateHash(b), stateHash(a), 'read, tick ' + i); assert.equal(stateHash(c), stateHash(a), 'copied, tick ' + i); } if (G.perch && i > 60) break; }
  assert.ok(G.perch, 'she sits again'); assert.ok(Math.hypot(G.pos.x - was.x, G.pos.z - was.z) > 10, 'on another tree'); assert.ok(a.stars.some(t => t.part === 'trunk' && Math.hypot(t.c.x - G.pos.x, t.c.z - G.pos.z) < 0.01 && t.max.y < G.pos.y));
});
test('who is put in the cell by the police or is dead is not hunted when he is back, until he touches her tree again', () => {
  for (const why of ['cell', 'dead']) { const w = world(undefined, [0]), G = w.gorilla, s = w.pilots[0].soldier, b = boughs(w, G)[0]; onBough(s, b, G); assert.ok(go(w, 40).some(e => e.what === 'woke')); assert.equal(G.prey, s.id, 'hunted');
    if (why === 'cell') { assert.ok(bringIn(s, [0])); go(w, 2); w.chase.phase = 'free'; } else { s.full = true; go(w, 2); s.full = false; }
    G.wait.fill(0); s.pos.set(330, topOf(w, 330, -47, 0.5) + R + 0.1, -47); s.vel.set(0, 0, 0); const had = go(w, 30 * 60).map(e => e.what); assert.ok(!had.includes('after') && !had.includes('grab'), why + ': ' + had); assert.equal(G.prey, -1);
    onBough(s, b, G); assert.ok(go(w, 2).some(e => e.what === 'woke'), 'a new touch'); }
});
