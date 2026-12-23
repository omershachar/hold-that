// fireRate: a battle's setting for how fast its guns fire (constants.FIRE_RATE), the same for everyone in it, bots too. Normal is the rate the guns always had.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, FIRE_RATE, cleanFireRate, gunGap, MG, AMMO, STEP, GAME_MIND } from '../src/sim/index.js';
import { mount } from '../src/sim/mg.js';
import { createMirror, worldConfig } from '../src/net/protocol.js';
import { cleanRoomConfig, worldOptions } from '../src/net/config.js';
import { configOf } from '../src/sandbox/record.js';
import { RATES, rateRow, fireRateOf } from '../src/client/setupscreen.js';
import { armsCard } from '../src/client/chooser.js';
import { holdFires } from '../src/client/scope.js';
import { WORDS } from '../src/client/words.js';
import { createGameServer } from '../server/app.mjs';
import { wsClient } from './helpers.mjs';

// one pilot with everyone else asleep, the trigger held for `secs`; every: ticks between two commands (1 a battle of your own, 2 or 3 a page on a server). Returns the ticks a shot left on
function hold(kind, rate, secs, every = 1, o = {}) {
  const mg = kind === 'mg', w = createWorld({ battle: 'tdm', seats: [0], seed: 5, map: mg ? 'hull' : 'steel', arms: kind === 'm24' ? 'sniper' : 'guns', fireRate: rate, ...o }); bind(w);
  const a = w.pilots[0].soldier; for (const s of w.soldiers) if (s !== a) s.dormant = true; if (mg) mount(a, w.guns[0], true); for (let i = 0; i < 10; i++) step(w); drainEvents(w); const at = [], jams = [];
  for (let i = 0; i < Math.round(secs / STEP); i++) { if (i % every === 0) setCommand(w, 0, { ...emptyCommand(), aim: [0, 0, 1], fire: true }); step(w); for (const e of drainEvents(w)) { if (e.type === 'shot' && e.id === a.id) at.push(i); if (e.type === 'jam') jams.push(i); } }
  return { at, jams, w, a };
}

test('Each gun fires as many times Normal\'s shots in ten seconds as the battle\'s fire rate says, none of them lost to rounding', () => {
  // (shots in ten seconds, the first at once: the flash gun waits 14 ticks at Normal and the M24 90)
  for (const [kind, want] of [['gun', { 0.5: 22, 1: 43, 1.5: 65, 2: 86 }], ['m24', { 0.5: 4, 1: 7, 1.5: 10, 2: 14 }]]) for (const rate of RATES) {
    const n = hold(kind, rate, 10).at.length; assert.equal(n, want[rate], `${kind} at ${rate}: ${n}`); }
  // the machine gun jams, so it is counted over three seconds, before it can
  for (const rate of RATES) { const n = hold('mg', rate, 3).at.length; assert.ok(Math.abs(n - rate * 3 / MG.cd) <= 1, `mg at ${rate}: ${n}`); }
});

test('A page on a server, whose commands land every second or third tick, gets the shots the fire rate promises too', () => {
  for (const every of [2, 3]) for (const [kind, secs] of [['gun', 10], ['m24', 30], ['mg', 3]]) for (const rate of [0.5, 1.5, 2]) {
    const own = hold(kind, rate, secs).at.length, n = hold(kind, rate, secs, every).at.length, most = secs / STEP / every;
    assert.ok(Math.abs(n - Math.min(own, most)) <= 2, `${kind} at ${rate}, a command every ${every} ticks: ${n}, ${own} at home`); }
});

test('No gun fires twice in one tick, and one that waited does not let off a burst', () => {
  for (const kind of ['gun', 'm24', 'mg']) { const { at } = hold(kind, 2, 3); assert.equal(new Set(at).size, at.length, kind); }
  const { w, a } = hold('gun', 2, 1); for (let i = 0; i < 120; i++) { setCommand(w, 0, emptyCommand()); step(w); } drainEvents(w); let n = 0;
  for (let i = 0; i < 30; i++) { setCommand(w, 0, { ...emptyCommand(), aim: [0, 0, 1], fire: true }); step(w); n += drainEvents(w).filter(e => e.type === 'shot' && e.id === a.id).length; }
  assert.ok(n <= 6, `${n} shots in half a second after two seconds of rest`);
});

test('The machine gun jams after about the same seconds of fire at every rate', () => {
  const t = RATES.map(r => hold('mg', r, 6).jams[0] * STEP); for (const x of t) assert.ok(Math.abs(x - t[RATES.indexOf(1)]) < 0.3, t.map(x => x.toFixed(2)).join());
});

test('A faster rifle empties its magazine sooner, and the change of magazine takes as long as ever', () => {
  const gap = rate => { const { at } = hold('gun', rate, 14, 1, { ammo: 2 }), m = AMMO.gun.mag; assert.ok(at.length > m, String(rate)); return { empty: at[m - 1] * STEP, change: (at[m] - at[m - 1]) * STEP }; };
  const slow = gap(0.5), one = gap(1), fast = gap(2); assert.ok(fast.empty < one.empty && one.empty < slow.empty);
  for (const g of [slow, fast]) assert.ok(Math.abs(g.change - one.change) < 0.06, `${g.change} s, ${one.change} at Normal`);
});

test('Bots follow the fire rate too: more shots at the fastest than at Normal, and fewer at the slowest', () => {
  const shots = rate => { let n = 0; for (let seed = 1; seed <= 4; seed++) { const w = createWorld({ battle: 'tdm', pilots: 0, seed, map: 'steel', arms: 'guns', mind: GAME_MIND, crouch: true, fireRate: rate }); for (let i = 0; i < 40 / STEP; i++) { step(w); n += drainEvents(w).filter(e => e.type === 'shot').length; } } return n; };
  const [slow, one, fast] = [0.5, 1, 2].map(shots); assert.ok(slow < one * 0.8 && fast > one * 1.25, `${slow}, ${one}, ${fast}`);
});

test('A battle at Normal, asked for or not, is the battle it always was, to the hash', () => {
  const run = o => { const w = createWorld({ battle: 'tdm', pilots: 0, seed: 4242, map: 'steel', ...o }); for (let i = 0; i < Math.round(40 / STEP); i++) step(w); return stateHash(w); };
  // (the pin is botrespawn.test.mjs's, taken before there was a fire rate)
  assert.equal(run({}), '4569c70e'); assert.equal(run({ fireRate: 1 }), '4569c70e'); assert.notEqual(run({ fireRate: 2 }), '4569c70e'); assert.equal(run({ fireRate: 2 }), run({ fireRate: 2 }));
});

test('A fire rate that is no choice of the rules\' is Normal, in a world and in a room', () => {
  for (const v of [0, 1, 3, 1000, -1, NaN, Infinity, '2', null, true, [2], {}]) { assert.equal(cleanFireRate(v), 1, String(v)); assert.ok(!('fireRate' in createWorld({ battle: 'tdm', seats: [0], fireRate: v })), String(v));
    assert.ok(!('fireRate' in cleanRoomConfig({ battle: 'tdm', fireRate: v })), String(v)); assert.equal(fireRateOf(v), undefined, String(v)); }
  for (const v of [0.5, 1.5, 2]) { assert.equal(createWorld({ battle: 'tdm', seats: [0], fireRate: v }).fireRate, v); assert.equal(cleanRoomConfig({ battle: 'tdm', fireRate: v }).fireRate, v); }
});

test('The config carries the fire rate to a mirror and to a recording, and at Normal it says nothing', () => {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 3, fireRate: 1.5 }), c = JSON.parse(JSON.stringify(worldConfig(w)));
  assert.equal(c.fireRate, 1.5); assert.equal(createMirror(c).fireRate, 1.5); assert.equal(worldOptions(c).fireRate, 1.5); assert.equal(configOf(w).fireRate, 1.5); assert.equal(createWorld(configOf(w)).fireRate, 1.5);
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 3 }); assert.ok(!('fireRate' in worldConfig(plain))); assert.ok(!('fireRate' in configOf(plain)));
});

test('A room made with a fire rate tells everyone who joins it, and the battle it starts has it on the server and on their mirrors', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }), { port } = await app.listen(0, '127.0.0.1');
  try {
    const is = t => m => m.t === t, a = wsClient(port), b = wsClient(port); await a.open; await b.open; a.send({ t: 'hello', name: 'Alpha' }); b.send({ t: 'hello', name: 'Bravo' }); await a.next(is('welcome')); await b.next(is('welcome'));
    a.send({ t: 'create', battle: 'tdm', fireRate: 2 }); const room = await a.next(m => m.t === 'room' && !!m.code); assert.equal(room.config.fireRate, 2);
    b.send({ t: 'join', code: room.code }); assert.equal((await b.next(is('room'))).config.fireRate, 2);
    a.send({ t: 'start' }); for (const c of [a, b]) { const m = await c.next(is('start')); assert.equal(m.config.fireRate, 2); assert.equal(createMirror(m.config).fireRate, 2); } assert.equal(app.rooms.world(room.code).fireRate, 2);
    a.close(); b.close();
  } finally { await app.close(); }
});

test('The setup screens offer every rate by a name, hide the row where there are only blades, and the arms\' line says the wait the rate gives', () => {
  assert.deepEqual(RATES, FIRE_RATE.rates); for (const r of RATES) assert.equal(typeof WORDS.modes.rates[r], 'string'); assert.equal(new Set(RATES.map(r => WORDS.modes.rates[r])).size, RATES.length);
  assert.equal(rateRow('blades'), false); for (const k of ['standard', 'guns', 'sniper', 'mixed']) assert.equal(rateRow(k), true, k);
  assert.deepEqual(armsCard('guns').facts, [['gun', 0.22]]); assert.deepEqual(armsCard('guns', 2).facts, [['gun', 0.12]]); assert.deepEqual(armsCard('sniper', 0.5).facts[0], ['m24', 3]);
  assert.ok(Math.abs(gunGap({ fireRate: 2 }, 'gun') - 7 * STEP) < 1e-9);
});

test('The mouse button held down keeps the flash gun firing only above Normal, and no other weapon', () => {
  for (const [rate, on] of [[undefined, false], [0.5, false], [1.5, true], [2, true]]) assert.equal(holdFires({ fireRate: rate }, { hand: 'gun' }), on, String(rate));
  for (const hand of ['m24', 'blade', 'grenade', null]) assert.equal(holdFires({ fireRate: 2 }, { hand }), false, String(hand)); assert.equal(holdFires({ fireRate: 2 }, undefined), false);
});
