// botRespawn: a battle's setting for how long a frozen bot's suit stays out, floating in the room, before it thaws at its gate. A pilot keeps the mode's respawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, drainEvents, stateHash, freezePart, bind, addPilot, isActive, STEP, GATE_Z, MODES, BOT_RESPAWN } from '../src/sim/index.js';
import { createMirror, worldConfig } from '../src/net/protocol.js';

// the seconds from now until the soldier's `respawn` event, stepping at most `limit` seconds
function backAfter(w, s, limit = 30) {
  const t0 = w.time; drainEvents(w);
  for (let i = 0; i < Math.round(limit / STEP); i++) { step(w); if (drainEvents(w).some(e => e.type === 'respawn' && e.id === s.id)) return w.time - t0; }
  return null;
}
const tdm = o => createWorld({ battle: 'tdm', seats: [0], seed: 11, map: 'steel', ...o });
const foeOf = w => w.soldiers.find(s => s.army.side === 1);

test('With botRespawn 15 a frozen bot in a team fight thaws back at its gate after 15 seconds, not the mode\'s 4', () => {
  const w = tdm({ botRespawn: 15 }); bind(w); const foe = foeOf(w); assert.equal(MODES.tdm.respawn, 4);
  freezePart(foe, 'torso', w.pilots[0].soldier); assert.ok(foe.full);
  const t = backAfter(w, foe); assert.ok(Math.abs(t - 15) < 0.05, `back after ${t} s`);
  assert.ok(isActive(foe) && Math.abs(foe.pos.z - GATE_Z[1]) < 2, 'thawed, at its own gate');
});

test('A frozen pilot in the same battle comes back after the mode\'s 4 seconds', () => {
  const w = tdm({ botRespawn: 15 }); bind(w); const me = w.pilots[0].soldier;
  freezePart(me, 'torso', foeOf(w)); const t = backAfter(w, me); assert.ok(Math.abs(t - 4) < 0.05, `back after ${t} s`);
});

test('A pilot who takes over a frozen bot comes back after the mode\'s respawn, not the bot\'s', () => {
  const w = tdm({ botRespawn: 15 }); bind(w); const them = w.soldiers.filter(s => s.army.side === 1);
  for (const s of them) freezePart(s, 'torso', null);
  const p = addPilot(w, 1); assert.ok(p && them.includes(p.soldier) && p.soldier.full, 'the new pilot is in a frozen suit');
  const t = backAfter(w, p.soldier); assert.ok(t <= 4.05, `back after ${t} s`);
});

test('A team fight without botRespawn keeps a frozen bot out for BOT_RESPAWN.out, 20 seconds, and a frozen pilot for the mode\'s respawn', () => {
  assert.equal(BOT_RESPAWN.out, 20);
  for (const battle of ['tdm', 'ctf']) { const w = createWorld({ battle, seats: [0], seed: 11, map: 'steel' }); bind(w); const foe = foeOf(w); assert.ok(!('botRespawn' in w), battle);
    freezePart(foe, 'torso', null); const t = backAfter(w, foe, 65); assert.ok(Math.abs(t - BOT_RESPAWN.out) < 0.05, `${battle}: back after ${t} s`); }
  const w = tdm(); bind(w); const me = w.pilots[0].soldier; freezePart(me, 'torso', foeOf(w)); const t = backAfter(w, me); assert.ok(Math.abs(t - 4) < 0.05, `the pilot back after ${t} s`);
});

test('A duel\'s one foe is still back after the mode\'s respawn when the battle sets none: bodies stay longer only in the team fights', () => {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 11, map: 'steel' }); bind(w); const foe = foeOf(w); assert.equal(w.botOut, undefined);
  freezePart(foe, 'torso', null); const t = backAfter(w, foe, 65); assert.ok(Math.abs(t - MODES.duel.respawn) < 0.05, `back after ${t} s`);
});

test('A bots-only team fight without botRespawn steps to the same hash every time', () => {
  // re-taken when weapons came loose (loose.js) and a frozen bot to stay out 60 s (BOT_RESPAWN.out): it was a9f999dc, [2, 1]; re-taken when frozen bots started staying out 20 s by default and a frozen suit's spin was capped (SPIN.frozen); before: f177d852, [2, 3]; re-taken when a thrown blade came to weigh 5 kg (BLADE.mass); before: 232f8d7b, [4, 1]
  const w = createWorld({ battle: 'tdm', pilots: 0, seed: 4242, map: 'steel' }); for (let i = 0; i < Math.round(40 / STEP); i++) step(w);
  assert.equal(stateHash(w), '4569c70e'); assert.deepEqual(w.score, [1, 1]); assert.ok(!('botRespawn' in w)); // (re-taken when the long knife became the one melee weapon: it was 988c96f6, [3, 3])
});

test('A botRespawn out of range or not a number is unset, and the giants\' hunt and Dead Orbit ignore it', () => {
  for (const v of [0, 0.5, 121, -3, NaN, Infinity, '15', null, true]) assert.ok(!('botRespawn' in tdm({ botRespawn: v })), String(v));
  assert.equal(tdm({ botRespawn: 1 }).botRespawn, 1); assert.equal(tdm({ botRespawn: 120 }).botRespawn, 120);
  assert.ok(!('botRespawn' in createWorld({ battle: 'hunt', seats: [0], botRespawn: 15 })));
  assert.ok(!('botRespawn' in createWorld({ battle: 'survival', seats: [0], botRespawn: 15 })));
});

test('A room\'s config carries botRespawn to the mirror, and a world without it sends none', () => {
  const w = tdm({ botRespawn: 20 }), c = JSON.parse(JSON.stringify(worldConfig(w)));
  assert.equal(c.botRespawn, 20); assert.equal(createMirror(c).botRespawn, 20);
  assert.ok(!('botRespawn' in worldConfig(tdm())));
});

test('A duel keeps its one bot out only the mode\'s respawn unless the battle asks for longer', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); assert.equal(w.botOut, undefined);
  assert.equal(createWorld({ battle: 'duel', seats: [0], botRespawn: 20 }).botOut, 20); assert.equal(createWorld({ battle: 'tdm', seats: [0] }).botOut, BOT_RESPAWN.out);
});
