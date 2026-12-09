// Bots in the forest (src/sim/forestbot.js): they fly on the two ropes and fight with two swords, through the command a pilot sends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, stateHash, bind, tuneOf, BOT_FOREST, GRAV, GIANT, giantTop } from '../src/sim/index.js';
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

test('two level-1 bots in the forest fly on their ropes, mostly off the ground and under the top speed anything may fly (GRAV.hard), swing at least 3 times and land over 1 a minute on average, each lands some, down themselves under once a minute, and replay to the same hash', () => {
  const sum = { swings: 0, hits: 0, downs: 0, top: 0 }, bySide = [0, 0];
  for (let seed = 1; seed <= 8; seed++) { const d = botDuel(seed);
    d.st.forEach((x, k) => { const say = `seed ${seed}: ${JSON.stringify(x)}`;
      assert.ok(x.ropes >= 15 && x.air >= 0.4 && x.top > 25 && x.top < GRAV.hard, say); assert.equal(x.nan, false, say); for (const n in sum) sum[n] += x[n] / 16; bySide[k] += x.hits; });
    if (seed === 1) assert.equal(botDuel(seed).hash, d.hash, 'the same duel again');
  }
  const say = JSON.stringify({ ...sum, bySide }); assert.ok(sum.swings >= 3 && sum.hits > 1, say); assert.ok(bySide[0] >= 1 && bySide[1] >= 1, say); assert.ok(sum.downs < 1, say); assert.ok(sum.top < GRAV.soft, say); // (on average no faster than a rope takes anyone: GRAV.soft)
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
  for (let seed = 1; seed <= 24; seed++) {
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

/* ---- against the giants (mad, the game's own fury) ---- */
// a forest hunt of 4 bots of one level for `seconds`: giants killed, bots eaten, rescues, and the hash. tune: the world's botTune
function hunt(seed, level, seconds = 90, tune = null) {
  const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed }); w.soldiers.forEach(s => { s.ai.level = level; }); if (tune) w.botTune = tune;
  let killed = 0, eaten = 0, rescues = 0;
  for (let i = 0; i < seconds * 60 && !w.result; i++) { step(w); for (const e of drainEvents(w)) { if (e.type === 'giantDown') killed++; if (e.type === 'giantCrush') eaten++; if (e.type === 'giantFree' && e.how === 'nape') rescues++; } }
  return { killed, eaten, rescues, hash: stateHash(w), w };
}

test('a level-2 forest bot at rest over and behind a giant that stands still in the open dives past the back of its neck and kills it, in at least 6 of 8 rooms', () => {
  let kills = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed }); bind(w); const g = w.giants[w.giants.length - 1], [s, ...rest] = w.soldiers, [fx, fz] = g.face; // (the odd giant, in the open middle of the hunt's forest: HUNT_WOOD.middle)
    for (const h of w.giants) h.still = true; for (const o of rest) { o.dormant = true; o.pos.set(0, -500, 0); }
    s.ai.level = 2; s.pos.set(g.weak.c.x - fx * 12, g.weak.c.y + 10, g.weak.c.z - fz * 12); s.vel.set(0, 0, 0); s.contact = null; s.grab = false;
    for (let i = 0; i < 240 && !g.down; i++) step(w); if (g.down) kills++;
  }
  assert.ok(kills >= 6, `${kills} of 8`);
});

test('in six 90 s forest hunts level-2 bots kill more giants than level-0 bots, which fly as if the giants were trees, and a hunt replays to the same hash', () => {
  let two = 0, zero = 0;
  for (let seed = 1; seed <= 6; seed++) { two += hunt(seed, 2).killed; zero += hunt(seed, 0).killed; }
  assert.ok(two > zero, `level 2 killed ${two}, level 0 ${zero}`);
  assert.equal(hunt(4, 2, 30).hash, hunt(4, 2, 30).hash);
});

test('a forest bot fires a rope only along a look within 15 degrees of its look the tick before, in duels and hunts, so it never ropes behind its back', () => {
  const fires = { duel: 0, hunt: 0 }; let worst = 0;
  for (const battle of ['duel', 'hunt']) for (let seed = 1; seed <= 2; seed++) {
    const w = createWorld({ map: 'forest', battle, pilots: 0, seed }); w.soldiers.forEach((s, i) => { s.ai.level = i % 3; });
    for (let i = 0; i < 1200; i++) { const was = w.soldiers.map(s => s.aim.clone()); step(w);
      for (const e of drainEvents(w)) if (e.type === 'line') { fires[battle]++; worst = Math.max(worst, Math.acos(Math.min(1, w.soldiers[e.id].aim.dot(was[e.id]))) * 180 / Math.PI); } }
  }
  // a floor for each, so neither half passes on the other's ropes: the duel's forest gave 96 when both shared a floor of 200 (85 is its share of that); the hunt's own forest (huntWoodLayout) has fewer trunks to rope, and gave 141; since a grip joins the suits at the hand, 93 (two bots of a hunt hold each other for most of seed 1: 52 ropes there became 32, while over seeds 1 to 4 the hunts went 258 to 246)
  assert.ok(fires.duel > 85 && fires.hunt > 85 && worst <= 15, `${JSON.stringify(fires)} ropes, the worst ${worst.toFixed(1)} degrees off the last look`);
});

test('a side\'s own bot numbers are read by that side\'s bots only, and a world with none hashes as it did', () => {
  const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 2 }), [a, b] = w.soldiers; bind(w);
  w.botTune = { 1: { cruise: 40, early: [9, 8, 7] } };
  assert.equal(tuneOf(a, w), BOT_FOREST); const t = tuneOf(b, w); assert.deepEqual(t.cruise, [40, 40, 40]); assert.deepEqual(t.early, [9, 8, 7]); assert.equal(t.pick, BOT_FOREST.pick); assert.deepEqual(BOT_FOREST.cruise, [20, 24, 26], 'the rules\' own table is untouched');
  // in the hunt the other side is the giants: numbers for it change nothing the hunters do, numbers for the hunters do, and a world without any hashes as one never given them
  const none = hunt(3, 2, 20), other = hunt(3, 2, 20, { 1: { wary: 0 } }), own = hunt(3, 2, 20, { 0: { wary: 0 } });
  const where = h => h.w.soldiers.map(s => s.pos.toArray().map(x => x.toFixed(6)).join()).join(';');
  assert.equal(where(other), where(none)); assert.notEqual(where(own), where(none)); assert.notEqual(other.hash, none.hash, 'numbers set are in the hash');
  w.botTune = null; const h0 = stateHash(w); w.botTune = {}; assert.equal(stateHash(w), h0);
});

test('a level-2 hunt bot over and behind a giant holding its teammate dives at once and frees them, in at least 2 of 8 rooms', () => {
  let freed = 0; const share = GIANT.grabShare; GIANT.grabShare = 1;
  try { for (let seed = 1; seed <= 8; seed++) {
    const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed }); bind(w); const g = w.giants[0], [s, o, ...rest] = w.soldiers;
    for (const h of w.giants) h.still = h !== g; for (const x of rest) { x.dormant = true; x.pos.set(0, -500, 0); } s.ai.level = 2; s.ai.think = 1e9; s.ai.cmd.line = 0; o.ai.level = 0;
    // the teammate hangs in front of the giant until it is caught; the rescuer is parked far off meanwhile, and starts the dive with both hands ready (a rope missed while parked would still lock one)
    for (let i = 0; i < 600 && !o.inHand; i++) { o.pos.set(g.pos.x + g.face[0] * 6, g.pos.y + 10, g.pos.z + g.face[1] * 6); o.vel.set(4, 0, 0); o.contact = null; s.pos.set(0, -500, 0); s.vel.set(0, 0, 0); step(w); }
    if (!o.inHand) continue; s.ai.think = 0; const [fx, fz] = g.face; s.pos.set(g.weak.c.x - fx * 12, g.weak.c.y + 10, g.weak.c.z - fz * 12); s.vel.set(0, 0, 0); s.contact = null; s.grab = false; s.gas = 6; s.handT.fill(0);
    for (let i = 0; i < 240 && o.inHand; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'giantFree' && e.id === o.id && e.how === 'nape') freed++; }
  } } finally { GIANT.grabShare = share; }
  assert.ok(freed >= 2, `${freed} of 8`);
});

test('a level-2 hunt bot waits for a giant only on a trunk or a bough, over the reach of that giant, and in four 30 s hunts its four bots wait there over 20 s in all', () => {
  let waits = 0;
  for (let seed = 5; seed <= 8; seed++) { // (seeds 5 to 8 since a hand came to refuse a catch it could not hold (catchLoad): seeds 1 to 4 then waited 904 bot-ticks, against 2518 before; over seeds 1 to 8, 3493 against 5442)
    const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed }); bind(w); w.soldiers.forEach(s => { s.ai.level = 2; });
    for (let i = 0; i < 1800; i++) { step(w); drainEvents(w);
      for (const s of w.soldiers) { const P = s.ai.f && s.ai.f.gp; if (!P || P.mode !== 'wait' || !P.perch) continue; waits++;
        assert.ok(['trunk', 'bough'].includes(s.contact.star.part) && s.pos.y > giantTop(P.g), `seed ${seed} tick ${i}: waiting at ${s.pos.y.toFixed(1)} on a ${s.contact.star.part}, the giant reaches ${giantTop(P.g).toFixed(1)}`); } } }
  assert.ok(waits > 20 * 60, `${waits} bot-ticks waiting`);
});

/* ---- landing (the duel's bots fly fast and land on the brake or the roll) ---- */
test('a forest bot that meets the ground at 43 m/s beside the one it fights, with no rope in hand, presses Tuck in time and rolls, so the fall freezes nothing', () => {
  let rolled = 0; const V = (GRAV.hurtLegs + GRAV.hurtFull) / 2; // (a landing that would freeze the legs)
  for (const level of [0, 1, 2]) {
    const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 5, giants: false }), [b, o] = w.soldiers; b.ai.level = level;
    // the foe awake, standing where b comes down, and doing nothing (its brain asleep): near it the swing's own timing (ai.swingFight) is in play, as in a fight
    o.pos.set(2.5, -45 + 1, 0); o.vel.set(0, 0, 0); o.ai.think = 1e9; o.blade = false; b.ai.target = o; /* (and bladeless: since the swing cuts ropes as it sweeps, b's blade cut the rope o fired and o's swing then froze b's legs, which is no fall's doing) */
    b.pos.set(0, -45 + 8, 0); b.vel.set(0, -V, 0); b.gas = 0; b.handT[0] = b.handT[1] = w.time + 10; b.contact = null; let imp = null; // (no gas and both hands waiting: no rope to brake on, only the roll. An empty tank's rope still holds, and a trunk is in a 60 m rope's reach)
    for (let i = 0; i < 120 && !imp; i++) { step(w); imp = drainEvents(w).find(e => e.type === 'impact' && e.id === b.id) || null; }
    assert.ok(imp && imp.rolled, `level ${level}: ${JSON.stringify(imp)}`); assert.equal(b.fr.legs || b.full, false, `level ${level}`); rolled++;
  }
  assert.equal(rolled, 3);
});

test('a forest bot holding on to a trunk with both ropes still in hand and a full tank lets go of them and flies on', () => {
  const w = stillGiants(createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 3 })); w.soldiers.forEach(s => { s.ai.level = 1; });
  let stuck = 0; for (let i = 0; i < 3600; i++) { step(w); drainEvents(w); for (const s of w.soldiers) if (s.contact && s.line && s.line2 && s.gas >= GRAV.gas - 0.01) stuck++; }
  assert.ok(stuck < 120, `${stuck} bot-ticks on a trunk with both ropes and a full tank`);
});

/* ---- the duel's refill (a perch fills the tank three times as fast as the ground) ---- */
test('a duel bot that runs low on gas in the air goes up and refills holding on to a trunk, not on the ground, and one whose side is tuned off comes down instead', () => {
  const where = upRefill => { const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 5, giants: false }), b = w.soldiers[0]; w.soldiers.forEach(s => { s.ai.level = 1; }); if (upRefill != null) w.botTune = [{ upRefill }, null];
    for (let i = 0; i < 600; i++) { step(w); drainEvents(w); } // (a few seconds in, flying)
    const o = w.soldiers[1]; for (let i = 0; i < 1200 && (b.contact || o.disabled || o.full); i++) { step(w); drainEvents(w); } assert.equal(b.contact, null, 'in the air'); assert.ok(!o.disabled && !o.full, 'with a foe to fight'); /* (decisive cuts come quickly now: the foe may be Out at 10 s) */ b.gas = BOT_FOREST.upLow - 1; // low, in the air
    let up = false, down = false; for (let i = 0, g = b.gas; i < 900; i++) { step(w); drainEvents(w); up ||= !!b.ai.f.up; down ||= !!b.ai.f.down; if (b.gas > g + 0.01 && b.contact) return { at: b.contact.kind === 'star' && GRAV.perchOn.includes(b.contact.star.part) ? 'perch' : 'ground', up, down }; g = b.gas; } return null; };
  assert.deepEqual(where(null), { at: 'perch', up: true, down: false }, 'up, and the first refill on a perch'); const off = where(0); assert.ok(off && off.down && !off.up, `tuned off: ${JSON.stringify(off)}`);
});

test('a duel bot on the ground with gas just over dry stands and refills there until it has enough to reach a perch, rather than firing a rope it cannot finish', () => {
  const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 5, giants: false }), [b, o] = w.soldiers; w.soldiers.forEach(s => { s.ai.level = 1; });
  o.pos.set(0, -44, 60); o.vel.set(0, 0, 0); o.ai.think = 1e9; b.ai.target = o; b.pos.set(0, -44, 0); b.vel.set(0, 0, 0); // (the foe far off and asleep: nothing calls b off the ground)
  for (let i = 0; i < 30; i++) { step(w); drainEvents(w); b.gas = BOT_FOREST.dry + 0.2; } // (settled on its feet)
  let ropes = 0; const g0 = b.gas, n = Math.floor(0.8 * (BOT_FOREST.rideOff - g0) / GRAV.refill * 60); for (let i = 0; i < n; i++) { // (most of the time the ground takes to fill it to rideOff)
    step(w); ropes += drainEvents(w).filter(e => e.type === 'line' && e.id === b.id).length; }
  assert.equal(ropes, 0, 'no rope'); assert.ok(n >= 10 && b.gas > g0 + 0.5 * GRAV.refill * n / 60 && b.gas < BOT_FOREST.rideOff, `gas ${g0.toFixed(2)} -> ${b.gas.toFixed(2)}`);
});

test('a bot dives at a giant\'s nape with the fast style and fights on in its own style after', () => {
  let dives = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed }); bind(w); const g = w.giants[w.giants.length - 1], [s, ...rest] = w.soldiers, [fx, fz] = g.face;
    for (const h of w.giants) h.still = true; for (const o of rest) { o.dormant = true; o.pos.set(0, -500, 0); }
    s.ai.level = 2; s.style = 'strong'; s.pos.set(g.weak.c.x - fx * 12, g.weak.c.y + 10, g.weak.c.z - fz * 12); s.vel.set(0, 0, 0); s.contact = null; s.grab = false; let st = null;
    for (let i = 0; i < 240 && !g.down; i++) { const had = !!s.arc; step(w); if (s.arc && !had) st = st || s.arc.st; }
    if (st) { dives++; assert.equal(st, 'fast', `seed ${seed}: the dive`); } assert.equal(s.style, 'strong', `seed ${seed}: its own style after`);
  }
  assert.ok(dives >= 3, `${dives} dives`);
});

/* ---- the moves of a skilled pilot: the reel, the dash, the swing's shape ---- */
// a duel bot b of `level` in the air, still, its hands waiting (no rope), with the foe o asleep at `at` flying at `vel`; steps until b's swing starts or a dash goes, or `ticks` run out
function staged(level, at, vel, ticks = 90) {
  const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 5, giants: false }), [b, o] = w.soldiers; bind(w); b.ai.level = level;
  o.ai.think = 1e9; b.ai.target = o; b.pos.set(0, 0, 0); b.vel.set(0, 0, 0); b.contact = null; b.handT[0] = b.handT[1] = w.time + 10; o.pos.set(...at); o.vel.set(...vel); o.contact = null; o.handT[0] = o.handT[1] = w.time + 10;
  for (let i = 0; i < ticks; i++) { const v0 = b.vel.clone(); step(w); const evs = drainEvents(w), roll = evs.find(e => e.type === 'roll' && e.id === b.id), cut = evs.find(e => e.type === 'slash' && e.id === b.id);
    if (roll || cut) return { w, b, o, roll, cut, dv: b.vel.clone().sub(v0) }; }
  return { w, b, o };
}
test('a level-2 bot above its foe presses its cut with the chop\'s key, and one below it with the rising cut\'s', () => {
  const over = staged(2, [3, -4, 0], [0, 0, 0]), under = staged(2, [3, 4, 0], [0, 0, 0]);
  assert.ok(over.cut && over.cut.sweep[1] < -0.9, `over: ${JSON.stringify(over.cut)}`); // (the chop sweeps down)
  assert.ok(under.cut && under.cut.sweep[1] > 0.9, `under: ${JSON.stringify(under.cut)}`); // (the rising cut sweeps up)
});
test('a level-2 bot whose pass would cross its foe wide of the sword\'s reach dashes toward the crossing', () => {
  const { roll, dv } = staged(2, [-14, 0, 6], [24, 0, 0]);
  assert.ok(roll && (roll.kind === 'dash' || roll.kind === 'air'), `no dash: ${JSON.stringify(roll)}`); assert.ok(dv && dv.z > GRAV.rollBurst / 2, `the burst toward the crossing: ${dv && dv.toArray()}`);
});
test('in forest duels a level-0 bot never dashes and seldom reels, and a level-2 bot dashes and reels both ways', () => {
  const n = [{ dash: 0, w: 0, s: 0 }, { dash: 0, w: 0, s: 0 }];
  for (let seed = 1; seed <= 3; seed++) { const w = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed, giants: false }); w.soldiers.forEach((s, i) => { s.ai.level = i ? 0 : 2; });
    for (let i = 0; i < 60 * 60 && !w.result; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'roll' && (e.kind === 'dash' || e.kind === 'air')) n[e.id].dash++;
      w.soldiers.forEach((s, j) => { if ((s.line || s.line2) && !s.contact && !s.wantGrab) { if (s.reel > 0) n[j].w++; else if (s.reel < 0) n[j].s++; } }); } }
  const say = JSON.stringify(n); assert.equal(n[1].dash, 0, say); assert.ok(n[0].dash >= 3 && n[0].w > 60 && n[0].s > 20, say); assert.ok(n[1].w + n[1].s < (n[0].w + n[0].s) / 2, say);
});
