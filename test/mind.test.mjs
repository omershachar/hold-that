// The new mind (createWorld's minds, mind: 'new'): scores, dice among the best, and what a squad shares. The old one stays as it was beside it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { bind } from '../src/sim/ctx.js';
import { choose } from '../src/sim/mind/choose.js';
import { chooseTarget, starWorth, chooseSpot } from '../src/sim/mind/squad.js';
import { los } from '../src/sim/physics.js';
import { coverPointForStar } from '../src/sim/mind/places.js';
import { recordBattle } from '../src/lab/record.js';
import { measureMany, openings } from '../src/lab/measure.js';
const { createWorld, step, stateHash } = sim;
const LINE = { level: 1, preset: 'gate', doctrine: 'line' }, NEW = { ...LINE, mind: 'new' }, run = (w, secs) => { for (let i = 0; i < secs * 60; i++) step(w); return w; };

test('a choice never takes an option far below the best, and takes each of the good ones some of the time', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, seed: 5 }); bind(w); const n = { a: 0, b: 0, c: 0 }; for (let i = 0; i < 400; i++) n[choose([[1, 'a'], [0.9, 'b'], [0.5, 'c']], 0.85)]++;
  assert.equal(n.c, 0); assert.ok(n.a > 120 && n.b > 120, JSON.stringify(n)); assert.equal(choose([]), null); assert.equal(choose([[0, 'a']]), null);
});
test('a battle of the new mind replays to the same hash, and the old mind is the one a battle has when it does not say', () => {
  for (const battle of [0, 'tdm']) { const go = minds => stateHash(run(createWorld({ battle, pilots: 0, seed: 9, minds }), 20));
    assert.equal(go([NEW, NEW]), go([NEW, NEW])); assert.notEqual(go([NEW, NEW]), go([LINE, LINE])); assert.equal(go([LINE, LINE]), go([{ ...LINE, mind: 'old' }, { ...LINE, mind: 'nonsense' }])); }
});
test('an enemy three teammates already aim at is left to them when there is another in sight', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, seed: 3, map: 'steel', minds: [NEW, NEW] }); bind(w); w.stars.length = 0; w.cover.length = 0; delete w.grid;
  const [a, b] = w.armies, me = a.soldiers[0]; a.soldiers.forEach((s, i) => s.pos.set(i * 3, 0, 20)); b.soldiers.forEach((s, i) => s.pos.set(i === 0 ? 0 : 60, 0, i === 0 ? 0 : 400)); b.soldiers[1].pos.set(8, 0, -2);
  for (const m of a.soldiers.slice(1)) m.ai.target = b.soldiers[0]; for (let i = 0; i < 20; i++) { me.ai.target = null; assert.equal(chooseTarget(me), b.soldiers[1]); } assert.equal(me.ai.aimWhy, 'best-shot');
  for (const m of a.soldiers.slice(1)) m.ai.target = null; me.ai.target = null; let near = 0; for (let i = 0; i < 20; i++) near += chooseTarget(me) === b.soldiers[0]; assert.ok(near > 0, 'with nobody on him the nearest is worth shooting at');
});
test('a star another squad has is worth less, and one that looks at the enemy from another side is worth more', () => {
  const w = createWorld({ battle: 0, pilots: 0, seed: 3, minds: [NEW, NEW] }); bind(w); const at = (x, y, z) => ({ c: { x, y, z, distanceTo: o => Math.hypot(x - o.x, y - o.y, z - o.z), distanceToSquared: o => (x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2 } });
  const aim = at(0, 0, 0).c, from = at(0, 0, 60).c, mate = at(0, 0, 24), beside = at(24, 0, 0), same = at(0, 5, 24);
  assert.ok(starWorth(mate, from, aim, [mate], []) < starWorth(mate, from, aim, [], []) * 0.5); assert.ok(starWorth(beside, mate.c, aim, [mate], []) > starWorth(same, mate.c, aim, [mate], []) * 0.9);
});
test('a soldier\'s place on his star has an enemy in its sight more often than the old cover point has', () => {
  const w = run(createWorld({ battle: 0, pilots: 0, seed: 12, minds: [NEW, NEW] }), 20); bind(w); let n = 0, is = 0, was = 0;
  for (const s of w.soldiers) { const st = s.ai.star; if (s.full || !st) continue; s.ai.spot = null; const p = chooseSpot(s, st); if (!p) continue; n++;
    const foes = w.soldiers.filter(e => e.army !== s.army && !e.full && !e.disabled && w.time - e.lastSeen < 5 && e.pos.distanceTo(st.c) < 75), sees = q => foes.some(e => los(q, e.pos)); is += sees(p); was += sees(coverPointForStar(st, sim.GATE_Z[1 - s.army.side], s.idx)); }
  assert.ok(n > 10 && is / n > 0.7 && is > was, `${is} and ${was} of ${n}`);
});
test('the new mind wastes less aim, opens in more than one way, and beats the old from both gates', () => {
  const battle = (minds, seed) => recordBattle(sim, { battle: 0, seed, minds }, { most: 120 }), seeds = [501, 518, 535, 552];
  const was = measureMany(seeds.map(s => battle([LINE, LINE], s))), recs = seeds.map(s => battle([NEW, NEW], s)), is = measureMany(recs);
  for (const i of [0, 1]) { assert.ok(is.sides[i].wasted < was.sides[i].wasted, `${is.sides[i].wasted} was ${was.sides[i].wasted}`); assert.ok(new Set(recs.map(r => openings(r, i)[2].split('>')[0])).size > 1); }
  let won = 0; for (const s of seeds) for (const flip of [0, 1]) { const r = battle(flip ? [LINE, NEW] : [NEW, LINE], s), up = [0, 1].map(d => r.w.soldiers.filter(x => x.army.side === d && !x.full && !x.disabled).length); won += up[flip] > up[1 - flip]; } assert.ok(won >= 6, `${won} of 8`);
});
test('a world asked for the new mind has it on both sides, with a player\'s army still waiting for his orders, and a recording of it says so', async () => {
  const { configOf } = await import('../src/sandbox/record.js'), w = createWorld({ battle: 0, pilots: 1, seed: 4, mind: 'new' });
  assert.deepEqual(w.armies.map(a => [a.mind, a.commander]), [['new', 'human'], ['new', 'ai']]); assert.equal(configOf(w).mind, 'new');
  assert.deepEqual(createWorld({ battle: 0, pilots: 0, seed: 4, mind: 'new' }).armies.map(a => a.commander), ['human', 'ai'], 'an online room, made before its players sit down');
  const old = createWorld({ battle: 0, pilots: 1, seed: 4 }); assert.ok(old.armies.every(a => a.mind === 'old')); assert.ok(!('mind' in configOf(old)));
  const cfg = configOf(run(w, 5)), again = run(createWorld(cfg), 5); assert.equal(stateHash(w), stateHash(again));
});
test('squads of the squad mind cross one while another covers it from its star, fall back together, and the battle replays; the new mind does none of it', () => {
  const SQUAD = { ...NEW, mind: 'squad' }, go = mind => { const w = createWorld({ battle: 0, pilots: 0, seed: 9010, minds: [mind, mind] }), why = new Set(); let covered = 0, crossed = 0;
    while (w.time < 90 && !w.result) { step(w); for (const a of w.armies) { const l = a.cmd.toons; if (l.some(T => T.why === 'cross-covered')) { crossed++; covered += l.some(T => T.settledT && w.time < (T.coverT || 0)); } for (const T of l) why.add(T.why); } } return { w, why, covered, crossed }; };
  const a = go(SQUAD), b = go(SQUAD), n = go(NEW); for (const y of ['cross-covered', 'covering', 'regroup']) { assert.ok(a.why.has(y), y); assert.ok(!n.why.has(y), y); }
  assert.equal(stateHash(a.w), stateHash(b.w)); assert.ok(a.covered > 0.9 * a.crossed, `${a.covered} of ${a.crossed} ticks of a crossing had a landed squad covering it`);
});
