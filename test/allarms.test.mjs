// All weapons: a loadout that carries every weapon, the command's `slot` (a weapon by its number) and `last` (the one held before), and the team fights' size (weapons.js LOADOUTS.all, SLOTS; battles.js MODES).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, bind, LOADOUTS, WEAPONS, SLOTS, MODES } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

// a pilot alone with the loadout, nobody thinking
function room(arms = 'all') { const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3, arms }); bind(w); for (const army of w.armies) army.inert = true; const a = w.pilots[0].soldier; a.shieldT = -9; return { w, a }; }
const send = (w, extra = {}) => { setCommand(w, 0, { ...emptyCommand(), trim: false, aim: [0, 0, -1], ...extra }); step(w); return drainEvents(w); };

test('the all loadout carries every weapon the game has but the handgun (a proof of concept, the last slot), in the order of the slots, with the gun in hand and two grenades', () => {
  assert.deepEqual(LOADOUTS.all.carries, SLOTS.slice(0, 4)); assert.deepEqual(SLOTS, Object.keys(WEAPONS)); assert.deepEqual(SLOTS, ['gun', 'blade', 'm24', 'grenade', 'pistol']);
  const { w, a } = room(); assert.equal(w.arms, 'all'); assert.deepEqual([a.hand, a.blade, a.grenades], ['gun', true, 2]);
});

test('a slot puts that weapon in the hand whatever was there, a mirror sees it, and a slot not carried or not a slot changes nothing', () => {
  const { w, a } = room();
  for (const [slot, weapon] of [[3, 'm24'], [4, 'grenade'], [2, 'blade'], [1, 'gun']]) { const ev = send(w, { slot }); assert.equal(a.hand, weapon); assert.deepEqual(ev.filter(e => e.type === 'draw').map(e => e.weapon), [weapon]); }
  assert.equal(send(w, { slot: 1 }).filter(e => e.type === 'draw' || e.type === 'deny').length, 0, 'the one in hand already');
  send(w, { slot: 3 }); const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); assert.equal(m.soldiers[a.id].hand, 'm24');
  const plain = room('standard'); assert.deepEqual(send(plain.w, { slot: 3 }).filter(e => e.type === 'deny').map(e => e.why), ['You do not carry that']); assert.equal(plain.a.hand, 'gun');
  assert.deepEqual([9, 2.5, -1, '2', null].map(slot => sanitizeCommand({ slot }).slot), [0, 0, 0, 0, 0]); assert.equal(sanitizeCommand({ slot: 4, last: 1, use: 1 }).slot, 4);
});

test('last puts back the weapon held before, and again the one before that; with none before, it is the next weapon, as the swap gives', () => {
  const { w, a } = room(); send(w, { last: true }); assert.equal(a.hand, 'blade', 'nothing before: the swap');
  send(w, { slot: 3 }); send(w, { last: true }); assert.equal(a.hand, 'blade'); send(w, { last: true }); assert.equal(a.hand, 'm24'); send(w, { last: true }); assert.equal(a.hand, 'blade');
  send(w, { slot: 1 }); send(w, { slash: true }); assert.equal(a.hand, 'blade', 'a cut draws the blade'); send(w, { last: true }); assert.equal(a.hand, 'gun', 'and last goes back to the gun');
});

test('a weapon taken by its slot is no readier than one swapped to: after an M24 shot nothing fires for the bolt\'s wait, whatever is put in the hand', () => {
  const { w } = room(); send(w, { slot: 3 }); assert.equal(send(w, { fire: true }).filter(e => e.type === 'shot').length, 1);
  let shots = 0; for (let i = 0; i < 60; i++) shots += send(w, { slot: 1 + i % 3, fire: true }).filter(e => e.type === 'shot').length; assert.equal(shots, 0);
});

test('bots given every weapon fight with the gun and the blade, and none is left holding a grenade', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, seed: 5, arms: 'all' }); let gun = 0;
  for (let i = 0; i < 1800; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'shot' && !e.weapon) gun++; for (const s of w.soldiers) assert.notEqual(s.hand, 'grenade'); }
  assert.ok(gun > 10, `${gun} shots of the gun`);
});

test('the team fights are four a side unless told, on the Hull too; Dead Orbit keeps its four survivors, a drill its forty, and the scores to reach are as they were', () => {
  const side = (w, k) => w.soldiers.filter(s => s.army.side === k && !s.zombie).length;
  for (const o of [{ battle: 'tdm' }, { battle: 'ctf' }, { battle: 'tdm', map: 'hull' }, { battle: 'ctf', map: 'hull' }]) { const w = createWorld({ ...o, seats: [0] }); assert.deepEqual([side(w, 0), side(w, 1)], [4, 4], JSON.stringify(o)); }
  assert.equal(side(createWorld({ battle: 'survival', seats: [0] }), 0), 4); assert.equal(side(createWorld({ battle: 0, seats: [0] }), 0), 40); assert.deepEqual([side(createWorld({ battle: 'tdm', pilots: 0, team: 6 }), 0)], [6]);
  assert.deepEqual([MODES.tdm.team, MODES.ctf.team, MODES.survival.team, MODES.duel.team, MODES.tdm.scoreTo, MODES.ctf.scoreTo], [4, 4, 4, 1, 30, 3]);
});
