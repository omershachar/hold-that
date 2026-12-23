// Bots and the real swing (TUNE.swing, an experiment): with it on a bot times its swing, picks its sweep, and may guard or cut back. With it off nothing changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, TUNE, ARC, BLADE, BOT_SWING, R, V3 } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const dojo = (o = {}) => createWorld({ map: 'dojo', battle: 'duel', pilots: 0, arms: 'blades', seed: 7, ...o });
const swinging = fn => () => { const was = TUNE.swing; TUNE.swing = 1; try { fn(); } finally { TUNE.swing = was; } };
// the scenes were staged for the 1.95 m sword: their distances are scaled by what the knife reaches to a body's middle against it, as the bots' own are (BOT_SWING.ref)
const K = (BLADE.knife + R) / (BOT_SWING.ref + R);
// two bots in the open in the middle of the dojo, `gap` metres apart on z, at rest, out of their moment of grace; `still` has no mind of its own
function pair(o, gap, still = true) {
  const w = dojo(o); bind(w); const [a, b] = w.soldiers;
  a.pos.set(0, 0, 0); b.pos.set(0, 0, -gap); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.shieldT = -1; s.ai.think = 0; } if (still) b.ai.think = 1e9; return { w, a, b };
}
// step until an event of this type (or the ticks run out)
function until(w, type, ticks) { for (let i = 0; i < ticks; i++) { step(w); const e = drainEvents(w).find(x => x.type === type); if (e) return e; } return null; }


test('a bot closing on its target starts its swing before the target is in reach, and the blade lands', swinging(() => {
  const { w, a, b } = pair({}, 8.5); a.vel.set(0, 0, -14);
  // the press is the wind-up's start (strikeWindup); the blade leaves ARC.wind ticks later
  const press = until(w, 'strikeWindup', 90); assert.ok(press && press.id === a.id, 'it swung');
  const gap = a.pos.distanceTo(b.pos) - R; assert.ok(gap > BLADE.knife, `pressed ${gap.toFixed(2)} m from the body`);
  const cut = until(w, 'cut', ARC.wind + ARC.ticks + 2); assert.ok(cut && cut.id === b.id, 'and cut it');
}));

test('a bot does not swing at a target that is out of reach and not closing', swinging(() => {
  const { w } = pair({}, 6); let swung = false; for (let i = 0; i < 20; i++) { step(w); if (drainEvents(w).some(e => e.type === 'slash')) swung = true; }
  assert.equal(swung, false);
}));

test('a bot sweeps its blade the way its target is drifting, and more than one way at a target that is still', swinging(() => {
  for (const x of [-3, 3]) { const { w, b } = pair({}, 1.6 * K); b.vel.set(x, 0, 0); const e = until(w, 'slash', 30); assert.ok(e && e.sweep[0] * x > 0.5, `drifting ${x}: swept ${e && e.sweep}`); }
  const ways = new Set(); for (let seed = 1; seed <= 6; seed++) { const e = until(pair({ seed }, 0.8 * K).w, 'slash', 60); ways.add(e.sweep.map(v => Math.round(v * 10)).join()); }
  assert.ok(ways.size > 1, `${ways.size} sweeps in six`);
}));

test('a bot sometimes parries a swing coming at it, and at the default difficulty well over half of clean cuts still land', swinging(() => {
  let cuts = 0, guards = 0; const n = 30;
  for (let seed = 1; seed <= n; seed++) {
    const w = dojo({ pilots: undefined, seats: [0], seed }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a);
    a.pos.set(0, 0, 0); b.pos.set(0, 0, -2.3 * K); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.shieldT = -1; } b.slashCd = 0.45; b.ai.target = a; b.ai.think = 0.2; // its own blade is between swings
    const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; c.slash = true; setCommand(w, 0, c);
    for (let i = 0; i < ARC.wind + ARC.ticks + 2; i++) { step(w); for (const e of drainEvents(w)) { if ((e.type === 'cut' || e.type === 'stagger') && e.id === b.id) cuts++; /* (a cut from a standstill reels the body: ARC.fly) */ if (e.type === 'guard' && e.id === b.id) guards++; } }
    assert.equal(b.ai.cmd.guard, false, 'the guard is down once the swing is over');
  }
  assert.ok(guards > 0 && guards < n / 2, `${guards} guarded of ${n}`); assert.ok(cuts > n * 0.6, `${cuts} landed of ${n}`);
}));

test('a bot sometimes cuts back into a swing coming at it, sweeping the way that blade sweeps, and not every time', swinging(() => {
  let answers = 0; const n = 30;
  for (let seed = 1; seed <= n; seed++) {
    const w = dojo({ pilots: undefined, seats: [0], seed }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a);
    a.pos.set(0, 0, 0); b.pos.set(0, 0, -2.6); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.shieldT = -1; } b.ai.target = a; b.ai.think = 1e9; b.ai.reach = 0; // it judges them too far off to start a swing of its own: all it can do is answer
    const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; c.slash = true; setCommand(w, 0, c); let mine = null;
    for (let i = 0; i < ARC.wind + ARC.ticks; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'slash' && e.arc) { if (e.id === a.id) mine = e.sweep; else { answers++; assert.ok(e.sweep[0] * mine[0] > 0.9, `swept ${e.sweep} into ${mine}`); } } }
  }
  assert.ok(answers > 0 && answers < n / 2, `${answers} answered of ${n}`);
}));

// the distance a bot judged its reach to be, the first time it looked at a target too far to cut: its level's `far`, scaled to the knife (K), off by at most its level's `misjudge`
const judged = (o, level) => { const { w, a } = pair(o, 6); a.ai.level = level; step(w); return a.ai.reach; };
const inBand = (reach, k) => Math.abs(reach - BOT_SWING.far[k] * K) <= BOT_SWING.misjudge[k] + 1e-9;

test('a bot whose own level is set judges its reach by that level\'s numbers, whatever the world\'s difficulty', swinging(() => {
  assert.ok(BOT_SWING.far[2] - BOT_SWING.misjudge[2] > BOT_SWING.far[1] + BOT_SWING.misjudge[1], 'the two bands do not meet');
  for (let seed = 1; seed <= 5; seed++) { const r = judged({ seed, diff: 1 }, 2); assert.ok(inBand(r, 2), `judged ${r}`); }
}));

test('a bot with no level of its own takes the world\'s difficulty', swinging(() => {
  assert.equal(dojo().soldiers[0].ai.level, null);
  for (let seed = 1; seed <= 5; seed++) { assert.ok(inBand(judged({ seed, diff: 2 }, null), 2)); assert.ok(!inBand(judged({ seed, diff: 1 }, null), 2)); }
}));

test('a bot late in its swing presses again for the next when its target is still in reach', swinging(() => {
  const { w, a, b } = pair({}, 2.6 * K); a.ai.level = 2; assert.equal(BOT_SWING.chain[2], 1); // (level 2 chains every time)
  const first = until(w, 'slash', 60); assert.ok(first && first.chain === 0, 'it swung');
  b.pos.copy(a.pos).add(V3().fromArray(first.aim).cross(V3().fromArray(first.sweep)).multiplyScalar(2.5 * K)); // the target steps out of the blade's plane: the swing misses, and it is still close
  const next = until(w, 'slash', ARC.ticks + 2); assert.ok(next && next.id === a.id && next.chain === 1, 'a second swing followed the first with no wait');
}));

test('a bot whose swing is over, with an armed enemy in reach, raises its guard on some seeds, holds it and then lowers it', swinging(() => {
  let held = 0; const n = 40, hold = Math.round(BOT_SWING.holdFor[1] * 60);
  for (let seed = 1; seed <= n; seed++) {
    const { w, a, b } = pair({ seed }, 2.2); a.ai.level = 1; a.ai.target = b; a.ai.think = 1e9; a.ai.swungT0 = 1; a.slashCd = 5; b.hand = 'blade'; // staged: its own swing has just ended, and its blade has a long wait
    step(w); step(w); if (!a.guard) continue; held++;
    for (let i = 0; i < hold - 6; i++) step(w); assert.ok(a.guard, 'still up near the end of its hold');
    for (let i = 0; i < 12; i++) step(w); assert.equal(a.guard, false, 'and down after it'); assert.equal(a.ai.cmd.guard, false);
  }
  assert.ok(held >= 6 && held <= 28, `${held} held of ${n}`); // (the level's chance is 0.4)
}));

test('over six dojo duels bots chain many swings, some of them up to the chain\'s limit', swinging(() => {
  let chained = 0, most = 0;
  for (let seed = 1; seed <= 6; seed++) { const w = dojo({ seed }); for (const s of w.soldiers) { s.ai.level = 2; }
    run(w, 60, () => { for (const e of drainEvents(w)) if (e.type === 'slash' && e.chain > 0) { chained++; most = Math.max(most, e.chain); } }); }
  assert.ok(chained >= 20, `${chained} chained swings`); assert.equal(most, ARC.chain - 1);
}));

test('over six dojo duels bots at the middle level chain at least a few swings', swinging(() => {
  let chained = 0; for (let seed = 1; seed <= 6; seed++) { const w = dojo({ seed }); run(w, 60, () => { for (const e of drainEvents(w)) if (e.type === 'slash' && e.chain > 0) chained++; }); }
  assert.ok(chained >= 10, `${chained} chained swings`);
}));

test('a bot holding a surface swings without its sweep keys starting a crawl', swinging(() => {
  const { w, a, b } = pair({}, 2); a.pos.set(6, 6, 14 - R - 0.1); a.vel.set(0, 0, 1); a.grab = true; a.ai.think = 1e9; a.ai.target = b; b.pos.set(6, 6, 50); let swung = false, crawled = false;
  for (let i = 0; i < 30; i++) step(w); assert.ok(a.contact, 'it holds the wall'); b.pos.set(6, 6, 14 - R - 1.9 * K); drainEvents(w);
  for (let i = 0; i < 90; i++) { step(w); if (drainEvents(w).some(e => e.type === 'slash' && e.id === a.id)) swung = !!a.contact; if (a.crawl) crawled = true; }
  assert.ok(swung, 'it swung with a hand on the wall'); assert.equal(crawled, false);
}));

test('over six dojo duels a level-2 bot freezes a level-0 bot more often than it is frozen', swinging(() => {
  const score = [0, 0];
  for (let seed = 1; seed <= 6; seed++) {
    const w = dojo({ seed }), hard = seed % 2; for (const s of w.soldiers) s.ai.level = s.army.side === hard ? 2 : 0;
    run(w, 120, () => drainEvents(w)); score[0] += w.score[hard]; score[1] += w.score[1 - hard];
  }
  assert.ok(score[0] > score[1] * 1.5, `level 2 scored ${score[0]}, level 0 scored ${score[1]}`);
}));

// (about four bot duels in ten have a clash in them, so a handful of seeds can have none: twenty-four cannot, short of the bots no longer crossing blades)
test('over twenty-four dojo duels two bots clash blades in at least four, and most of the duels end by score', swinging(() => {
  let withClash = 0, byScore = 0; const n = 24;
  for (let seed = 1; seed <= n; seed++) {
    const w = dojo({ seed }); let clashed = false; run(w, 300, () => { if (!w.result) for (const e of drainEvents(w)) if (e.type === 'clash') clashed = true; });
    if (clashed) withClash++; if (w.result && w.result.how === 'score') byScore++;
  }
  assert.ok(withClash >= 4, `a clash in ${withClash} of ${n}`); assert.ok(byScore >= 16, `${byScore} of ${n} ended by score`);
}));

test('in today\'s worlds bots cut at the chest: in a team fight with blades well under half of the cuts land on legs', () => {
  let legs = 0, n = 0;
  for (let seed = 1; seed <= 4; seed++) { const w = createWorld({ battle: 'tdm', map: 'sphere', team: 8, arms: 'blades', seats: [], seed, mind: 'new', crouch: true }); w.def = { ...w.def, timeLimit: Infinity, scoreTo: Infinity };
    for (let i = 0; i < 60 * 60; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'cut') { n++; if (e.part === 'legs') legs++; } } }
  assert.ok(n > 20, `${n} cuts`); assert.ok(legs < n * 0.5, `${legs} of ${n} on the legs`);
});
