// Orders first: a squad under a player's order carries it out before it looks after itself (ai.js toonGoal, seek).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, isActive, isBare, bind } from '../src/sim/index.js';
import { run } from './helpers.mjs';
import { Vector3 } from 'three';
const V3 = (x, y, z) => new Vector3(x, y, z);

const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
// the first drill, the pilot on his gate wall, an order given to every toon a second in
function drill({ seed = 101, battle = 0, map, still = false } = {}) {
  const w = createWorld({ battle, seats: [0], seed, map }); bind(w); if (still) w.armies[1].inert = true;
  const a = w.armies[0], p = w.pilots[0].soldier, mid = w.cover.slice().sort((x, y) => x.c.length() - y.c.length())[0];
  run(w, 1, () => cmd(w, {}));
  return { w, a, p, mid, bots: a.soldiers.filter(s => s !== p), order: (kind, which = 'all', star = mid) => { cmd(w, { order: { which, kind, star: star ? star.i : -1 } }); step(w); } };
}
// how many bots, once on their star (held half a second: a glance off it is not reaching it), were off it for over a second while they could still fight and move, however they came off: a push, a swing, a bump, a drift.
// (Frozen legs, frozen or lost arms send a bot elsewhere, order or not: to its crate. A bot that was hit is out of the count from then on)
function leaves(w, bots, starOf, seconds) {
  const off = new Map(), on = new Map(), hit = new Set(), left = new Set();
  for (let i = 0; i < seconds * 60; i++) {
    cmd(w, {}); step(w); drainEvents(w);
    for (const b of bots) { if (!isActive(b) || b.fr.legs || b.fr.arms || isBare(b)) hit.add(b.id); if (hit.has(b.id)) continue;
      if (b.contact && b.contact.star === starOf(b)) { on.set(b.id, (on.get(b.id) || 0) + 1 / 60); if (on.get(b.id) >= 0.5) off.set(b.id, 0); } else if (on.set(b.id, 0) && off.has(b.id)) { off.set(b.id, off.get(b.id) + 1 / 60); if (off.get(b.id) > 1) left.add(b.id); } }
  }
  return left.size;
}

test('a squad told to hold a star lands on it and stays on it under fire, rather than kicking off it for the far side', () => {
  const { w, a, mid, order } = drill(); order('hold', 0); const toon = a.toons[0].filter(b => b.pilot == null);
  const off = leaves(w, toon, () => mid, 16);
  const able = toon.filter(b => isActive(b) && !b.fr.legs), on = able.filter(b => b.contact && b.contact.star === mid);
  assert.equal(off, 0, 'nobody left the star it was told to hold');
  assert.ok(on.length >= 0.75 * able.length, `${on.length} of ${able.length} able soldiers on the star`);
});

test('a squad told to spread out stays on the stars it was given once it reaches them', () => {
  const { w, a, bots, order } = drill(); order('spread');
  const starOf = b => { const o = a.orders[b.toon]; return o.stars[(b.idx + b.toon) % o.stars.length]; };
  assert.equal(leaves(w, bots, starOf, 14), 0, 'nobody left its own star');
});

test('a squad told to follow a pilot standing on a wall gathers beside him on that wall', () => {
  const { w, p, bots, order } = drill({ still: true }); order('follow'); run(w, 20, () => cmd(w, {}));
  // (a toon's ring: 4.6 m round him, and each toon after the first 2.4 m further out, along his wall)
  const n = p.contact.n, near = bots.filter(b => b.contact && !b.contact.star && b.contact.n.dot(n) > 0.9 && b.pos.distanceTo(p.pos) < 9 + 2.4 * b.toon);
  assert.ok(near.length >= 0.8 * bots.length, `${near.length} of ${bots.length} on his wall, on their rings round him`);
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
  run(w, 3, () => { cmd(w, {}); w.lastFreezeT = -100; }); assert.ok(a.mopUp, 'the mop-up is on'); // (kept quiet: a freeze in these seconds, which depends on how the bots move, would put the mop-up off)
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

test('a bot that comes onto the star it was sent to too fast to stop swings round it and lands on it, rather than being flung off', () => {
  const { w, a, mid, order } = drill({ still: true }); order('hold', 0); const b = a.toons[0].find(x => x.pilot == null);
  // just off one of the star's faces, flying along it at 12 m/s, toward where it would be thrown off the far side: its hand closes on the star at speed, and the arm swings it round
  const n = V3(-1, 1, 1).normalize(), k = mid.s / 3; b.pos.set(mid.c.x - k, mid.c.y + k, mid.c.z + k).addScaledVector(n, 1.1); b.vel.set(1, 0, 1).normalize().multiplyScalar(12); b.contact = null; b.grab = false; b.ai.think = 0;
  let swung = false; const evs = []; run(w, 6, () => { cmd(w, {}); for (const e of drainEvents(w)) if (e.id === b.id) { evs.push(e.type); if (e.type === 'swing') swung = true; } });
  assert.ok(swung, `it swung (${evs.join(' ')})`);
  assert.ok(b.contact && b.contact.star === mid, `on the star at the end, ${b.pos.distanceTo(mid.c).toFixed(1)} m from its middle`);
});

test('a squad told to follow a pilot who is put Out holds the star nearest it, not a star from an older order, until he is back', () => {
  const { w, a, p, mid, order } = drill({ still: true }); const far = w.cover.slice().sort((x, y) => y.c.distanceTo(p.pos) - x.c.distanceTo(p.pos))[0];
  order('hold', 0, far); order('follow', 0); run(w, 8, () => cmd(w, {})); p.full = true; run(w, 2, () => cmd(w, {}));
  const toon = a.toons[0].filter(b => b !== p), o = a.orders[0];
  assert.ok(o.lost && o.lost !== far, 'a star of its own, not the old one');
  assert.ok(o.lost.c.distanceTo(p.pos) < far.c.distanceTo(p.pos), 'nearer than the old order\'s star');
  assert.ok(toon.every(b => b.ai.goal && b.ai.goal.distanceTo(o.lost.c) < (o.lost.s || 4) * 2 + 3), 'and every one of the toon goes for it');
  p.full = false; run(w, 1, () => cmd(w, {})); assert.equal(o.lost, null, 'he is back: they follow him again');
});
