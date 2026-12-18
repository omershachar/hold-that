// The Bot Lab: bots against bots with a mind for each side, the recording of a battle, and that every reason a bot can give has words
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mindSource } from './helpers.mjs';
import * as sim from '../src/sim/index.js';
import { recordBattle, F, I, OUT, AWAY, standing } from '../src/lab/record.js';
import { measureSide, measureMany } from '../src/lab/measure.js';
import { REASONS, CODES, codeIndex } from '../src/lab/reasons.js';
const { createWorld, step, stateHash, GATE_Z } = sim;
const LINE = { level: 1, preset: 'gate', doctrine: 'line' }, HOLD = { level: 1, preset: 'setup', doctrine: 'cover' };
const run = (w, secs) => { for (let i = 0; i < secs * 60; i++) step(w); return w; };

test('a drill with a mind for each side and no pilot has a commander on both, and the first side fights instead of waiting for orders', () => {
  const w = createWorld({ battle: 0, pilots: 0, seed: 7, minds: [LINE, LINE] }); assert.deepEqual(w.armies.map(a => a.commander), ['ai', 'ai']);
  const z0 = w.armies[0].soldiers.map(s => s.pos.z); assert.ok(z0.every(z => z * GATE_Z[0] > 0)); run(w, 25);
  assert.ok(w.armies[0].soldiers.filter((s, i) => Math.abs(s.pos.z - z0[i]) > 30).length >= 10, 'they left their gate');
});
test('an army that sets up first stands on the stars of its own half, whichever side it is', () => {
  for (const side of [0, 1]) { const minds = [LINE, LINE]; minds[side] = HOLD; const w = createWorld({ battle: 0, pilots: 0, seed: 7, minds }), f = Math.sign(GATE_Z[side]), a = w.armies[side];
    assert.ok(a.soldiers.every(s => s.ai.star)); const mid = a.soldiers.reduce((n, s) => n + s.pos.z * f, 0) / 40; assert.ok(mid > 0, `side ${side}: ${mid}`); }
});
test('with a pilot in a drill his army keeps waiting for his orders, whatever the minds say', () => {
  assert.equal(createWorld({ battle: 0, pilots: 1, seed: 7, minds: [LINE, LINE] }).armies[0].commander, 'human');
});
test('a battle with no minds, or empty ones, steps to the same hash', () => {
  for (const battle of [0, 'tdm']) assert.equal(stateHash(run(createWorld({ battle, pilots: 0, seed: 9 }), 15)), stateHash(run(createWorld({ battle, pilots: 0, seed: 9, minds: [null, null] }), 15)));
});
test('in a team fight a side\'s level is its own: the better side freezes more over many battles', () => {
  let a = 0, b = 0; for (let i = 0; i < 6; i++) for (const s of [0, 1]) { const w = createWorld({ battle: 'tdm', pilots: 0, seed: 40 + i * 7, minds: s ? [{ level: 0 }, { level: 2 }] : [{ level: 2 }, { level: 0 }] }); run(w, 90); a += w.score[s]; b += w.score[1 - s]; }
  assert.ok(a > b * 1.1, `${a} to ${b}`); // (each pair of battles plays the better side from both gates)
});
test('a recording is the battle itself: its last frame is where a plain run of the same seed ends', () => {
  const cfg = { battle: 0, pilots: 0, seed: 21, minds: [LINE, HOLD] }, r = recordBattle(sim, cfg, { most: 20 }), w = run(createWorld(cfg), 0); while (w.tick < r.w.tick) step(w);
  assert.equal(stateHash(w), stateHash(r.w)); const f = r.f.at(-1); w.soldiers.forEach((s, i) => assert.ok(Math.abs(f[i * F] - s.pos.x) < 1e-3));
  assert.deepEqual(standing(r, r.frames - 1), [0, 1].map(d => w.soldiers.filter(s => s.army.side === d && !s.disabled && !s.full && !s.dormant).length)); assert.ok(r.i[0].length === 80 * I && OUT !== AWAY);
});
test('every reason the bots can give has words, and no word is left without a bot that gives it', () => {
  const src = mindSource(), given = new Set(['']);
  for (const l of src.split('\n')) { if (/because\(|chance\(|T\.why = /.test(l)) for (const m of l.matchAll(/(?:because\(s, |chance\(s, |T\.why = )([^;]*)/g)) for (const q of m[1].split(') &&')[0].replace(/=== '[^']*'/g, '').matchAll(/'([a-z-]{4,})'/g)) given.add(q[1]); }
  for (const k of [...Object.keys(sim.ORDER_NAMES), ...Object.keys(sim.MORE_ORDERS)]) given.add('order-' + k); given.delete('order-'); given.delete('aimWhy'); given.add('you'); // (a player's, not a bot's)
  for (const c of given) assert.ok(c in REASONS, `no words for ${c}`); for (const c of CODES) assert.ok(given.has(c), `nobody gives ${c}`);
  const w = run(createWorld({ battle: 'tdm', pilots: 0, seed: 3 }), 20); for (const s of w.soldiers) assert.ok(codeIndex(s.ai.why) > 0 || !s.ai.why, s.ai.why);
});
test('the measurements read a recording: shares are shares, and openings count what differs between battles', () => {
  const recs = [1, 2].map(i => recordBattle(sim, { battle: 1, seed: i * 31, minds: [LINE, HOLD] }, { most: 30 })), m = measureSide(recs[0], 1); for (const k of ['onOne', 'wasted', 'idle', 'chance']) assert.ok(!(m[k] < 0 || m[k] > 1), `${k} ${m[k]}`);
  const all = measureMany(recs); assert.equal(all.battles, 2); assert.ok(all.sides[1].openings >= 1 && all.sides[1].openings <= 2);
});
