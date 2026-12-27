// The handgun (weapons.js `pistol`, constants.PISTOL, the loadout `sidearm`): a pull is a burst of three, Grab in free flight steadies it in any world, and a mirror sees it in the hand with its rounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, kitOf, loadoutOf, nextWeapon, freezePart, MIXED, setCommand, emptyCommand, drainEvents, bind, stateHash, crateAt, LOADOUTS, SLOTS, PISTOL, AMMO, braceK, gunGap } from '../src/sim/index.js';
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

// the game's own worlds: `handgun` asked for by name
const GAME = { crouch: true, freeHands: true, handgun: true, mind: 'new' };
test('in a world made with the handgun All weapons carries it: slot 5 draws it, last goes back, the swap reaches it, and its magazines are issued', () => {
  const { w, a } = room({ arms: 'all', ammo: 2, ...GAME }); assert.deepEqual(kitOf(a, w), SLOTS); assert.equal(a.hand, 'gun'); assert.equal(a.am.pistol.in, AMMO.pistol.mag);
  send(w, { slot: 5 }); assert.equal(a.hand, 'pistol'); send(w, { last: true }); assert.equal(a.hand, 'gun'); send(w, { last: true }); assert.equal(a.hand, 'pistol');
  send(w, { slot: 4 }); bind(w); assert.equal(nextWeapon(a), 'pistol'); send(w, { swap: true }); assert.equal(a.hand, 'pistol');
});

test('a world that does not ask for the handgun has the lists from before it: none in All weapons, none dealt, and its battles hash as they were recorded', () => {
  const { w, a } = room({ arms: 'all' }); assert.deepEqual(kitOf(a, w), ['gun', 'blade', 'm24', 'grenade']); assert.ok(send(w, { slot: 5 }).some(e => e.type === 'deny')); assert.equal(a.hand, 'gun');
  for (let seed = 1; seed <= 6; seed++) assert.ok(createWorld({ battle: 0, pilots: 0, arms: 'mixed', seed }).soldiers.every(s => s.arms !== 'sidearm'));
  // taken on main before the handgun was in either (bc471b55): 900 ticks of bots, seed 4242
  for (const [arms, hash] of [['all', '5fd8910d'], ['mixed', '1e71ae32']]) { const o = createWorld({ arms, battle: 'tdm', pilots: 0, seed: 4242, crouch: true, freeHands: true, mind: 'new' }); for (let i = 0; i < 900; i++) step(o); assert.equal(stateHash(o), hash, arms); }
});

test('a mixed battle made with the handgun deals it to some, bots and pilots, and a mirror sees who has it', () => {
  const w = createWorld({ battle: 0, arms: 'mixed', seed: 11, ...GAME }), has = w.soldiers.filter(s => s.arms === 'sidearm'); assert.ok(has.length >= 5 && has.length <= 30, `${has.length} of ${w.soldiers.length}`); assert.ok(has.every(s => s.hand === 'pistol' && s.blade));
  const pilots = new Set(); for (let seed = 1; seed <= 40; seed++) pilots.add(createWorld({ battle: 'tdm', seats: [0], arms: 'mixed', seed, ...GAME }).pilots[0].soldier.arms); assert.deepEqual([...pilots].sort(), [...MIXED.deal].sort());
  const cfg = JSON.parse(JSON.stringify(worldConfig(w))); assert.equal(cfg.handgun, true); const m = createMirror(cfg); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); assert.deepEqual(m.soldiers.map(s => [s.arms, s.hand]), w.soldiers.map(s => [s.arms, s.hand]));
  const { w: r } = room({ arms: 'all', ...GAME }), n = createMirror(JSON.parse(JSON.stringify(worldConfig(r)))); assert.deepEqual(loadoutOf(n).carries, SLOTS);
});

test('a bot with the handgun answers an enemy past the handgun\'s reach from the star or the flag it was told to keep, and waits longer between its pulls there than close in', () => {
  const waits = [[], []], from = new Set();
  for (const [battle, seed] of [[0, 1], ['ctf', 3], ['ctf', 4], ['ctf', 7]]) { const w = createWorld({ battle, map: 'sphere', pilots: 0, arms: 'mixed', seed, ...GAME });
    for (let i = 0; i < (battle ? 7200 : 2400) && !w.result && !(battle && from.has('guard-flag')); i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'shot' && e.weapon === 'pistol' && !e.back) { const s = w.soldiers[e.id], t = s.ai.target; if (!t || s.burst < PISTOL.burst - 1) continue; const far = t.pos.distanceTo(s.pos) > PISTOL.far + 2; if (!far && t.pos.distanceTo(s.pos) > PISTOL.far - 2) continue; waits[+far].push(s.ai.cd); if (far) from.add(s.ai.why); } } }
  const mean = l => l.reduce((a, b) => a + b, 0) / l.length; assert.ok(waits[1].length > 20, `${waits[1].length} pulls past its reach`); assert.ok(from.has('squad-star') && from.has('guard-flag'), [...from].join()); assert.ok(mean(waits[1]) > mean(waits[0]) * 1.4, `${mean(waits[1])} s and ${mean(waits[0])} s`);
});

test('a bot with every weapon goes between its gun and its blade with no stop at the others', () => {
  const all = createWorld({ battle: 'tdm', pilots: 0, arms: 'all', seed: 5, ...GAME }), drawn = new Set(); for (let i = 0; i < 1800; i++) { step(all); for (const e of drainEvents(all)) if (e.type === 'draw') drawn.add(e.weapon); } assert.deepEqual([...drawn].sort(), ['blade', 'gun']);
});

test('a handgun out of All weapons falls out of frozen hands, is picked up, and the crate gives it back', () => {
  const { w, a } = room({ arms: 'all', map: 'sphere', ...GAME }); freezePart(a, 'arms', null); assert.deepEqual(kitOf(a, w), []); const l = w.loose.find(x => x.kind === 'pistol'); assert.ok(l, 'it floats loose');
  a.fr.arms = false; for (const o of w.loose) if (o !== l) o.pos.set(300, 0, 0); l.pos.copy(a.pos); l.vel.set(0, 0, 0); l.t = -9; let got = []; for (let i = 0; i < 60 && !got.length; i++) got = send(w, { grab: i % 20 > 2 }).filter(e => e.type === 'pickup'); assert.deepEqual(got.map(e => e.weapon), ['pistol']); assert.deepEqual(kitOf(a, w), ['pistol']); assert.equal(a.hand, 'pistol');
  crateAt(w, 0, a.pos); a.vel.set(0, 0, 0); send(w); assert.ok(send(w, { use: true }).some(e => e.type === 'rearm')); assert.deepEqual(kitOf(a, w), SLOTS);
});

test('a mirror sees the handgun in the hand, its rounds and a change of magazine, and the loadouts before it keep their numbers on the wire', () => {
  const { w, a } = room({ ammo: 2 }); send(w, { fire: true }); for (let i = 0; i < 10; i++) send(w); send(w, { reload: true }); for (let i = 0; i < 30; i++) send(w);
  const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); const s = m.soldiers[a.id];
  assert.equal(s.hand, 'pistol'); assert.deepEqual(s.am.pistol.sp, a.am.pistol.sp); assert.equal(s.am.pistol.in, a.am.pistol.in); assert.equal(s.am.pistol.no, !!a.am.pistol.no); assert.equal(s.am.gun, undefined);
  send(w, { slot: 2 }); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); assert.equal(m.soldiers[a.id].hand, 'blade');
  assert.deepEqual(ARMS_WIRE.slice(0, 7), ['standard', 'guns', 'blades', 'sniper', 'grenadier', 'all', 'bare']); assert.equal(ARMS_WIRE[7], 'sidearm');
});
