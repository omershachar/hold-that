// A page ahead of the line (src/client/ahead.js, src/sim/copy.js): what you do is there at once, and the world the other side steps is never touched by it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { playScene, step, setCommand, emptyCommand, drainEvents, stateHash, writeWorld, readWorld, copyWorld, twins, lendWays, bind, TUCK } from '../src/sim/index.js';
import { waysStep } from '../src/sim/ways.js'; import { hitCop } from '../src/sim/chase.js'; import { makeAhead } from '../src/client/ahead.js';

const dice = (n = 7) => () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const made = () => { const w = playScene('sharedcity'); drainEvents(w); return w; };
const does = (r, w, p) => { const c = emptyCommand(), y = r() * 6.28, at = w.pilots[p].soldier.pos; c.aim = [Math.sin(y), r() * 0.6 - 0.4, Math.cos(y)]; c.move = [r() * 2 - 1, r() > 0.3 ? 1 : -1]; c.fire = r() > 0.7; c.slash = r() > 0.9; c.use = r() > 0.95; c.slot = r() > 0.97 ? 1 + Math.floor(r() * 4) : 0; if (r() > 0.97) c.sbx = [{ op: 'box', add: [at.x + 3, at.y + 1, at.z + 3 + r() * 5, 1, 1, 1], part: 'wall' }]; return c; };

test('a world made the same as another steps on as it does, and the other is not written to', () => {
  const a = made(), b = made(), T = twins(a, b), r = dice();
  for (let n = 0; n < 40; n++) {
    for (let i = 0; i < 2; i++) { setCommand(a, 0, does(r, a, 0)); setCommand(a, 1, does(r, a, 1)); step(a); drainEvents(a); } const text = n % 10 ? '' : writeWorld(a), me = b.pilots[0].soldier;
    for (let i = n % 7; i > 0; i--) { setCommand(b, 0, does(r, b, 0)); step(b); drainEvents(b); }
    copyWorld(a, b, T); assert.equal(stateHash(b), stateHash(a)); assert.equal(b.pilots[0].soldier, me); if (text) assert.equal(writeWorld(a), text);
    if (n % 10 === 0) { for (let i = 0; i < 5; i++) { const c = does(r, a, 0); for (const w of [a, b]) { setCommand(w, 0, c); step(w); drainEvents(w); } } assert.equal(stateHash(b), stateHash(a), 'after five ticks more'); }
  }
});

// the other side: takes your commands `late` ticks after they were made, one a tick, goes on with the last when none has come, and its word is `late` ticks on its way back
function line({ late = 4, uneven = 0, friend = () => emptyCommand(), ticks = 400, stall = [0, 0], cost = 1, you }) { // (cost: ms a mending seems to take; a dear one is done less often)
  let clock = 0;
  const there = made(), text = writeWorld(there), sure = made(), shown = made(), r = dice(3); for (const w of [sure, shown]) readWorld(w, text);
  const heard = [], go = cs => { cs.forEach((c, i) => setCommand(shown, i, c)); step(shown); A.told(); heard.push(...drainEvents(shown)); }, A = makeAhead({ sure, shown, seat: 0, go, now: () => clock += cost, play: e => heard.push(...e) });
  const up = [], down = [], truth = [], seen = []; let last = emptyCommand(), n = 0, at = 0, back = 0; const wire = o => JSON.parse(JSON.stringify(o));
  for (let t = 0; t < ticks; t++) {
    const c = wire(you(t, shown)), k = A.mine(c); at = Math.max(at, (t >= stall[0] && t < stall[1] ? stall[1] : t) + late + Math.floor(r() * uneven)); if (k) up.push({ at, k, c }); seen.push(shown.pilots[0].soldier.pos.clone());
    if (up.length && up[0].at <= t) { const m = up.shift(); last = m.c; n = m.k; } else last = { ...last, fire: last.fire, slash: false, use: false, slot: 0, sbx: null, push: null };
    const cs = [last, wire(friend(t, there)), emptyCommand()]; cs.forEach((q, i) => setCommand(there, i, q)); step(there); truth.push(...drainEvents(there)); back = Math.max(back, t + late + Math.floor(r() * uneven)); down.push({ at: back, cs: wire(cs), n, h: stateHash(there) });
    while (down.length && down[0].at <= t) { const m = down.shift(); A.word(m.cs, m.n); assert.equal(stateHash(sure), m.h, 'the sure world is the other side\'s'); } A.mend();
  }
  return { A, heard, truth, seen, shown, sure, there };
}

test('what you do is there in the tick you do it, and nothing has to be put right while the others go on as they were', () => {
  const o = line({ you: t => ({ ...emptyCommand(), move: [0, t > 60 ? 1 : 0] }) }); const first = o.seen.findIndex((p, i) => i > 50 && p.distanceTo(o.seen[50]) > 0.001);
  assert.ok(first >= 60 && first <= 62, `he moved at ${first}`); assert.equal(o.shown.tick, o.sure.tick + o.A.way.length); assert.equal(o.A.drift, 0); assert.ok(o.A.mends <= 8, `${o.A.mends} times`);
});

test('with a friend who never holds still, over an uneven line, the shown world comes out the sure one', () => {
  const r = dice(5), q = dice(9), o = line({ late: 5, uneven: 4, you: (t, w) => does(r, w, 0), friend: (t, w) => does(q, w, 1) }); assert.ok(o.A.mends > 50); assert.equal(o.shown.tick, o.sure.tick + o.A.way.length);
  while (o.A.way.length) { const c = o.A.way[0]; o.A.word([c.c, emptyCommand(), emptyCommand()], c.n); } o.A.wrong = true; o.A.mend(); assert.equal(stateHash(o.shown), stateHash(o.sure));
});

for (const cost of [1, 9]) test(`a cut is heard once, yours and your friend's, when a mending costs ${cost} ms`, () => {
  const cuts = (L, id) => L.filter(e => e.type === 'slash' && e.id === id).length, pull = (a, b) => t => ({ ...emptyCommand(), fire: t > 90 && t % a === b }), o = line({ late: 5, uneven: 3, cost, you: pull(40, 3), friend: pull(40, 21) });
  const ids = [0, 1].map(i => o.there.pilots[i].soldier.id); for (const id of ids) { const all = cuts(o.truth, id), got = cuts(o.heard, id); assert.ok(all > 4, `${all} cuts`); assert.ok(Math.abs(got - all) <= 1, `${got} heard of ${all}`); }
});

test('a press that waits at a stalled line is heard once all the same', () => {
  const o = line({ late: 4, stall: [100, 124], you: t => ({ ...emptyCommand(), fire: t === 101 }) }), id = o.there.pilots[0].soldier.id, n = L => L.filter(e => e.type === 'slash' && e.id === id).length; assert.equal(n(o.truth), 1); assert.equal(n(o.heard), 1);
});

test('the police roused in the world that is ahead still find their way in it', () => {
  const a = made(), b = made(), T = twins(a, b); bind(a); waysStep(a.pilots[0].soldier.pos); copyWorld(a, b, T); lendWays(a, b, {}); assert.equal(b.ways.ready, true);
  bind(b); b.chase.t0 = 0; hitCop({ cop: {} }, b.pilots[0].soldier); assert.equal(b.chase.phase, 'run'); assert.equal(b.ways.ready, true);
});

test('a number of the rules, one for every world of the page, is changed when the word comes and not before', () => {
  const key = Object.keys(TUCK).find(k => typeof TUCK[k] === 'number'), old = TUCK[key]; const sure = made(), shown = made(), none = emptyCommand(), A = makeAhead({ sure, shown, seat: 0, go: cs => { cs.forEach((c, i) => setCommand(shown, i, c)); step(shown); A.told(); drainEvents(shown); } });
  const c = { ...none, sbx: [{ op: 'rule', key: 'TUCK.' + key, value: old * 1.01 }] }, n = A.mine(c); assert.equal(TUCK[key], old); A.word([c, none, none], n); assert.equal(TUCK[key], old * 1.01); A.wrong = true; A.mend(); assert.equal(stateHash(shown), stateHash(sure)); TUCK[key] = old;
});
