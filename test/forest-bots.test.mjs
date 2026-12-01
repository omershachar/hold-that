// Bots in the forest (src/sim/forestbot.js): they fly on the two ropes and fight with two swords, through the command a pilot sends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, stateHash, GRAV, GIANT } from '../src/sim/index.js';
import { stillGiants } from './helpers.mjs';

// a forest duel between two bots of the given levels, for `seconds`: what each did, the score and the hash. each(w) runs after every tick
function botDuel(seed, levels = [1, 1], seconds = 60, each = null) {
  // (calm giants, standing still: the duel is the bots'. A mad giant's build is its own, and moves the trunks' neighbours)
  const fury = GIANT.fury; GIANT.fury = 0; let w; try { w = stillGiants(createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed })); } finally { GIANT.fury = fury; } w.soldiers.forEach((s, i) => { s.ai.level = levels[i]; });
  const st = w.soldiers.map(() => ({ ropes: 0, air: 0, top: 0, hits: 0, swings: 0, downs: 0, nan: false }));
  for (let i = 0; i < seconds * 60; i++) { step(w); if (each) each(w);
    for (const e of drainEvents(w)) { if (e.type === 'line') st[e.id].ropes++; if (e.type === 'slash') st[e.id].swings++; if (e.type === 'impact' && e.tier === 'full') st[e.id].downs++; if (e.type === 'freeze' && e.by >= 0 && e.by !== e.id) st[e.by].hits++; }
    w.soldiers.forEach((s, k) => { if (!s.contact) st[k].air++; st[k].top = Math.max(st[k].top, s.vel.length()); if (!s.pos.toArray().concat(s.vel.toArray()).every(Number.isFinite)) st[k].nan = true; }); }
  for (const x of st) x.air /= seconds * 60;
  return { st, score: w.score.slice(), hash: stateHash(w) };
}

test('two level-1 bots in the forest fly on their ropes, mostly off the ground and under 60 m/s, swing at least 3 times and land over 1 a minute on average, each lands some, down themselves under once a minute, and replay to the same hash', () => {
  const sum = { swings: 0, hits: 0, downs: 0, top: 0 }, bySide = [0, 0];
  for (let seed = 1; seed <= 8; seed++) { const d = botDuel(seed);
    d.st.forEach((x, k) => { const say = `seed ${seed}: ${JSON.stringify(x)}`;
      assert.ok(x.ropes >= 15 && x.air >= 0.4 && x.top > 25 && x.top < 60, say); assert.equal(x.nan, false, say); for (const n in sum) sum[n] += x[n] / 16; bySide[k] += x.hits; });
    if (seed === 1) assert.equal(botDuel(seed).hash, d.hash, 'the same duel again');
  }
  const say = JSON.stringify({ ...sum, bySide }); assert.ok(sum.swings >= 3 && sum.hits > 1, say); assert.ok(bySide[0] >= 1 && bySide[1] >= 1, say); assert.ok(sum.downs < 1, say); assert.ok(sum.top < 50, say);
});

test('a level-2 bot wins strictly more forest duels against a level-0 bot than it loses, with at least 6 of 12 decided', () => {
  let won = 0, lost = 0; for (let seed = 1; seed <= 12; seed++) { const { score } = botDuel(seed, [2, 0]); if (score[0] > score[1]) won++; else if (score[0] < score[1]) lost++; }
  assert.ok(won > lost && won + lost >= 6, `won ${won}, lost ${lost} of 12`);
});

test('every command a forest bot writes is one a pilot could send: sanitizeCommand passes it unchanged', () => {
  let n = 0;
  botDuel(2, [1, 0], 30, w => { for (const s of w.soldiers) { const c = s.ai.cmd, san = sanitizeCommand(c); for (const k in san) assert.deepEqual(san[k], c[k] ?? san[k], `${k} at tick ${w.tick}`); n++; } });
  assert.ok(n > 3000);
});

test('a forest bot that raises its guard against a swing keeps it up past a tap, so a parry never swings its left sword', () => {
  let guards = 0, lefts = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = stillGiants(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed })), me = w.pilots[0].soldier, b = w.soldiers.find(x => x !== me); b.ai.level = seed % 3;
    me.pos.set(0, me.pos.y, 0); b.pos.set(0, me.pos.y, -3.5); b.ai.target = me;
    let run = 0;
    for (let i = 0; i < 900; i++) {
      const c = emptyCommand(); c.aim = b.pos.clone().sub(me.pos).normalize().toArray(); c.slash = i % 25 === 0; setCommand(w, 0, c); step(w);
      // a press of the guard key is the left sword's swing (2 ticks, meant) or a guard held past GRAV.tapTicks: never a parry let go in between, which the rules would read as a swing
      for (const e of drainEvents(w)) if (e.type === 'slash' && e.id === b.id && e.hand === 0) lefts++;
      if (b.ai.cmd.guard) run++; else { if (run) { assert.ok(run <= 2 || run > GRAV.tapTicks, `seed ${seed}: the guard key down ${run} ticks`); if (run > 2) guards++; } run = 0; }
    }
  }
  assert.ok(guards > 0 && lefts > 0, `${guards} guards held, ${lefts} left swings meant`);
});
