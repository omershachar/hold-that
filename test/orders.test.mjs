// Orders first: a squad under a player's order carries it out before it looks after itself (ai.js toonGoal, seek).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, isActive, isBare, bind } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
// the first drill, the pilot on his gate wall, an order given to every toon a second in
function drill({ seed = 101, battle = 0, map, still = false } = {}) {
  const w = createWorld({ battle, seats: [0], seed, map }); bind(w); if (still) w.armies[1].inert = true;
  const a = w.armies[0], p = w.pilots[0].soldier, mid = w.cover.slice().sort((x, y) => x.c.length() - y.c.length())[0];
  run(w, 1, () => cmd(w, {}));
  return { w, a, p, mid, bots: a.soldiers.filter(s => s !== p), order: (kind, which = 'all', star = mid) => { cmd(w, { order: { which, kind, star: star ? star.i : -1 } }); step(w); } };
}
// every push a bot makes off the given star while it runs. (One with nothing left to fight with goes to rearm, order or not: crate.js)
function pushesOff(w, bots, starOf, seconds) {
  let n = 0; for (let i = 0; i < seconds * 60; i++) {
    const on = new Map(bots.map(b => [b.id, b.contact && b.contact.star === starOf(b) && !isBare(b)]));
    cmd(w, {}); step(w); for (const e of drainEvents(w)) if (e.type === 'push' && on.get(e.id)) n++;
  }
  return n;
}

test('a squad told to hold a star lands on it and stays on it under fire, rather than kicking off it for the far side', () => {
  const { w, a, mid, order } = drill(); order('hold', 0); const toon = a.toons[0].filter(b => b.pilot == null);
  const off = pushesOff(w, toon, () => mid, 16);
  const able = toon.filter(b => isActive(b) && !b.fr.legs), on = able.filter(b => b.contact && b.contact.star === mid);
  assert.equal(off, 0, 'nobody pushed off the star it was told to hold');
  assert.ok(on.length >= 0.75 * able.length, `${on.length} of ${able.length} able soldiers on the star`);
});

test('a squad told to spread out stays on the stars it was given once it reaches them', () => {
  const { w, a, bots, order } = drill(); order('spread');
  const starOf = b => { const o = a.orders[b.toon]; return o.stars[(b.idx + b.toon) % o.stars.length]; };
  assert.equal(pushesOff(w, bots, starOf, 14), 0, 'nobody pushed off its own star');
});

test('a squad told to follow a pilot standing on a wall gathers beside him on that wall', () => {
  const { w, p, bots, order } = drill({ still: true }); order('follow'); run(w, 20, () => cmd(w, {}));
  // (a toon's ring: 4.6 m round him, and each toon after the first 2.4 m further out)
  const near = bots.filter(b => b.pos.distanceTo(p.pos) < 9 + 2.4 * b.toon);
  assert.ok(near.length >= 0.85 * bots.length, `${near.length} of ${bots.length} on their rings round him`);
});

test('a squad told to lock on a pilot comes to him and links into his block', () => {
  const { w, p, a, order } = drill({ still: true }); order('lock', 0); run(w, 8, () => cmd(w, { grab: true }));
  const toon = a.toons[0].filter(b => b !== p), linked = toon.filter(b => b.block && b.block === p.block);
  assert.ok(p.block && linked.length >= toon.length - 1, `${linked.length} of ${toon.length} linked to him`);
});

test('a squad told to rush the gate puts soldiers on the enemy gate\'s corners', () => {
  const { w, a, order } = drill({ still: true }); order('gate', 0); run(w, 20, () => cmd(w, {}));
  const gz = -60, toon = a.toons[0].filter(b => b.pilot == null), there = toon.filter(b => Math.abs(b.pos.z - gz) < 4);
  assert.ok(there.length >= 4, `${there.length} of ${toon.length} at their gate`);
});

test('a toon its player has ordered keeps its order through a mop-up, and a toon he has not ordered goes hunting', () => {
  const { w, a, mid, order } = drill({ still: true }); order('hold', 0);
  const enemies = w.armies[1].soldiers; enemies.slice(2).forEach(e => { e.full = true; }); w.lastFreezeT = -100;
  run(w, 3, () => cmd(w, {})); assert.ok(a.mopUp, 'the mop-up is on');
  const hunt = a.mopUp.star.c, ordered = a.toons[0].find(b => b.pilot == null && b.ai.goal), free = a.toons[1].find(b => b.ai.goal);
  assert.ok(ordered.ai.goal.distanceTo(mid.c) < mid.s * 2 + 2, 'the ordered toon still goes for its star');
  assert.ok(free.ai.goal.distanceTo(hunt) < mid.s * 3 + 4, 'the other toon goes for the hunt\'s star');
});

test('a bot on a machine gun gets off it when its player gives its toon an order, and does not cross the room for one', () => {
  const { w, a, mid, bots, order } = drill({ map: 'hull', still: true }); const g = w.guns[0], b = bots.find(x => x.toon === 0);
  b.pos.copy(g.seat); b.vel.set(0, 0, 0); b.ai.think = 0; run(w, 1, () => cmd(w, {}));
  assert.equal(b.mount, g.i ?? 0, 'it took the gun');
  order('hold', 0, mid); run(w, 1, () => cmd(w, {}));
  assert.equal(b.mount, null, 'it got off for the order'); run(w, 3, () => cmd(w, {}));
  assert.ok(bots.filter(x => x.toon === 0).every(x => x.mount == null), 'and none of its toon went back for it');
});

test('a bot sent to hold a star that finds itself drifting away from it turns back on its jets and reaches it', () => {
  const { w, a, mid, order } = drill({ still: true }); order('hold', 0); const b = a.toons[0].find(x => x.pilot == null);
  const away = b.pos.clone().sub(mid.c).setLength(1); b.pos.copy(mid.c).addScaledVector(away, 20); b.vel.copy(away).multiplyScalar(2.5); b.contact = null; b.grab = false; b.ai.think = 0;
  let on = false; run(w, 15, () => { cmd(w, {}); if (b.contact && b.contact.star === mid) on = true; });
  assert.ok(on, `it reached the star (${b.pos.distanceTo(mid.c).toFixed(0)} m from it at the end)`);
});
