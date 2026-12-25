// The handgun (weapons.js `pistol`, constants.PISTOL, the loadout `sidearm`): a pull is a burst of three, Grab in free flight steadies it in any world, and a mirror sees it in the hand with its rounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, stateHash, LOADOUTS, SLOTS, PISTOL, AMMO, braceK, gunGap } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, ARMS_WIRE } from '../src/net/protocol.js';

// a pilot alone with the loadout, floating in the middle of the room, nobody thinking
function room(more = {}) { const w = createWorld({ battle: 'tdm', seats: [0], map: 'dojo', seed: 3, arms: 'sidearm', ...more }); bind(w); for (const army of w.armies) army.inert = true; const a = w.pilots[0].soldier; a.shieldT = -9; a.pos.set(0, 0, 9); a.vel.set(0, 0, 0); a.contact = null; return { w, a }; }
const send = (w, extra = {}) => { setCommand(w, 0, { ...emptyCommand(), trim: false, aim: [0, 0, -1], ...extra }); step(w); return drainEvents(w); };
const shots = ev => ev.filter(e => e.type === 'shot');

test('the sidearm loadout issues the handgun in the hand and a blade, and the handgun is the fifth slot', () => {
  const { w, a } = room(); assert.deepEqual(LOADOUTS.sidearm.carries, ['pistol', 'blade']); assert.deepEqual([a.hand, a.blade], ['pistol', true]); assert.equal(SLOTS.indexOf('pistol'), 4);
  send(w, { slot: 2 }); assert.equal(a.hand, 'blade'); send(w, { slot: 5 }); assert.equal(a.hand, 'pistol');
});

test('one pull of the trigger is a burst of three rounds, each a tick or two after the last, and the next pull waits its turn', () => {
  const { w } = room(), ev = [send(w, { fire: true })]; for (let i = 0; i < 12; i++) ev.push(send(w));
  const at = ev.map((e, i) => shots(e).length ? i : -1).filter(i => i >= 0); assert.equal(at.length, PISTOL.burst); assert.equal(at[0], 0); assert.ok(at[2] <= Math.ceil(PISTOL.gap * 60 * 2) + 1, `the burst is over within a few ticks: ${at}`);
  assert.ok(shots(ev.flat()).every(e => e.weapon === 'pistol'));
  assert.equal(shots(send(w, { fire: true })).length, 0, 'too soon for another'); let n = 0; for (let i = 0; i < Math.ceil(gunGap(w, 'pistol') * 60); i++) n += shots(send(w, { fire: true })).length; assert.ok(n >= 1, 'and it fires again once its wait is over');
});

test('with magazines a burst spends three rounds, stops when the magazine is empty, and a soldier who changes weapon in a burst fires no more of it', () => {
  const { w, a } = room({ ammo: 1 }); assert.equal(a.am.pistol.in, AMMO.pistol.mag); send(w, { fire: true }); for (let i = 0; i < 10; i++) send(w); assert.equal(a.am.pistol.in, AMMO.pistol.mag - 3);
  a.am.pistol.in = 2; a.fireCd = 0; let n = shots(send(w, { fire: true })).length; for (let i = 0; i < 10; i++) n += shots(send(w)).length; assert.equal(n, 2, 'two rounds were left');
  const b = room(); send(b.w, { fire: true }); let m = shots(send(b.w, { slot: 2 })).length; for (let i = 0; i < 10; i++) m += shots(send(b.w)).length; assert.equal(m, 0); assert.equal(b.a.burst, 0);
});

test('Grab held in free flight puts the other hand on the handgun in a world without the brace draft, and letting go takes it off', () => {
  const { w, a } = room(); assert.equal(w.brace, undefined); const on = [...send(w, { grab: true }), ...send(w, { grab: true })]; assert.ok(a.braceT >= 0, `not braced: contact ${!!a.contact}, grab ${a.grab}, hold ${!!a.hold}`); assert.deepEqual(on.filter(e => e.type === 'brace').map(e => [e.on, e.hand]), [[true, 'pistol']]);
  for (let i = 0; i < 40; i++) send(w, { grab: true }); assert.equal(braceK(w, a), 1); send(w); assert.equal(a.braceT, -1); assert.equal(braceK(w, a), 0);
  const g = room({ arms: 'standard' }); send(g.w, { grab: true }); send(g.w, { grab: true }); assert.equal(g.a.braceT, -1, 'the flash gun braces only where the draft is on');
});

test('a battle with handguns replays to the same hash, bots and all', () => {
  const run = () => { const w = createWorld({ battle: 'tdm', team: 4, map: 'sphere', seed: 5, arms: 'sidearm', crouch: true }); bind(w); let n = 0; for (let i = 0; i < 900; i++) { step(w); n += shots(drainEvents(w)).length; } return [stateHash(w), n]; };
  const a = run(), b = run(); assert.deepEqual(a, b); assert.ok(a[1] > 0, 'the bots fire it');
});

test('a mirror sees the handgun in the hand, its rounds and a change of magazine, and the loadouts before it keep their numbers on the wire', () => {
  const { w, a } = room({ ammo: 2 }); send(w, { fire: true }); for (let i = 0; i < 10; i++) send(w); send(w, { reload: true }); for (let i = 0; i < 30; i++) send(w);
  const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); const s = m.soldiers[a.id];
  assert.equal(s.hand, 'pistol'); assert.deepEqual(s.am.pistol.sp, a.am.pistol.sp); assert.equal(s.am.pistol.in, a.am.pistol.in); assert.equal(s.am.pistol.no, !!a.am.pistol.no); assert.equal(s.am.gun, undefined);
  send(w, { slot: 2 }); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); assert.equal(m.soldiers[a.id].hand, 'blade');
  assert.deepEqual(ARMS_WIRE.slice(0, 7), ['standard', 'guns', 'blades', 'sniper', 'grenadier', 'all', 'bare']); assert.equal(ARMS_WIRE[7], 'sidearm');
});
