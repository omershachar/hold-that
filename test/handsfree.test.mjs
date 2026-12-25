// Free hands (src/sim/twohand.js handsFree): one state, however the hands came to be empty, with the same catch, crawl, push and stop of a throw. Old recordings (a world without `freeHands`) keep their rule: only a weapon on its clip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, freezePart, bind, handsFree, kitOf, canLine, stateHash, GATE_Z, R, ARMS, PUSH_MAX, SWING, V3 } from '../src/sim/index.js';
import { gainWeapon, loseWeapon } from '../src/sim/weapons.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { worldOptions } from '../src/net/config.js';
import { configOf } from '../src/sandbox/record.js';
import { run } from './helpers.mjs';

const cmd = (w, extra = {}) => setCommand(w, 0, { ...emptyCommand(), ...extra }), hold = (w, seconds, extra) => run(w, seconds, () => cmd(w, extra));
function duel(o = {}) {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 3, map: 'steel', crouch: true, freeHands: true, ...o }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  b.dormant = true; b.pos.set(30, 30, 0); return { w, a, b };
}
const flat = { q: [0, 0, 0, 1], aim: [0, 0, -1] };
// every way to empty hands: what the battle issues, and what happens to him
const WAYS = {
  'put away with the Hands key': [{}, (w, a) => { cmd(w, { stow: true }); step(w); }],
  'the sword thrown with nothing else to hold': [{ arms: 'blades' }, (w, a) => { a.grab = false; a.contact = null; a.pos.set(0, 0, 0); cmd(w, { ...flat, throw: true }); step(w); hold(w, 0.5, flat); }],
  'the sword thrown off its clip': [{ arms: 'blades' }, (w, a) => { cmd(w, { stow: true }); step(w); a.grab = false; a.contact = null; a.pos.set(0, 0, 0); cmd(w, { ...flat, throw: true }); step(w); hold(w, 0.5, flat); }],
  'arms frozen and thawed': [{}, (w, a, b) => { freezePart(a, 'arms', b); assert.equal(handsFree(a), false, 'frozen arms are not free hands'); a.pos.set(0, 0, 0); hold(w, ARMS.thaw + 0.2); w.loose.length = 0; }],
  'every weapon taken off him': [{}, (w, a) => { for (const k of kitOf(a, w)) loseWeapon(a, k, 9, w); }],
};
const each = fn => { for (const [why, [o, go]] of Object.entries(WAYS)) { const d = duel(o); go(d.w, d.a, d.b); drainEvents(d.w); fn(d, why); } };

test('hands are free when nothing is in them and the arms move, whatever emptied them', () => {
  each(({ a }, why) => assert.ok(handsFree(a) && a.hand === null, why));
  const { a } = duel(); assert.equal(handsFree(a), false, 'a gun in the hand'); assert.equal(handsFree(null), false);
  for (const no of [{ zombie: true }, { carry: {} }, { fr: { arms: true } }]) assert.equal(handsFree({ hand: null, fr: {}, ...no }), false, Object.keys(no)[0]);
});

test('only a weapon still on its clip is stowed: with nothing left there the next weapon he takes comes into his hand', () => {
  each(({ w, a }, why) => { assert.equal(a.stowed, kitOf(a, w).length > 0, why); if (a.stowed) return; gainWeapon(a, 'blade', 1, w); assert.equal(a.hand, 'blade', why); });
});

test('a man whose weapon is taken holds what he has left, or keeps it on the clip', () => {
  const x = duel(); loseWeapon(x.a, 'gun', 1, x.w); assert.equal(x.a.hand, 'blade');
  const y = duel(); cmd(y.w, { stow: true }); step(y.w); loseWeapon(y.a, 'gun', 1, y.w); assert.ok(y.a.stowed && y.a.hand === null); cmd(y.w, { stow: true }); step(y.w); assert.equal(y.a.hand, 'blade');
});

test('free hands crawl, push off and throw ropes the same, whatever emptied them', () => {
  const crawl = [], push = [];
  each(({ w, a }, why) => {
    assert.ok(canLine(a), `a rope: ${why}`);
    a.pos.set(6, 0, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); a.spin.set(0, 0, 0); hold(w, 0.3, { ...flat, grab: true }); assert.ok(a.grab, why);
    hold(w, 0.5, { ...flat, grab: true, move: [1, 0] }); crawl.push(a.vel.length()); hold(w, 0.5, { ...flat, grab: true });
    cmd(w, { ...flat, grab: true, push: { dir: [0, 0, -1], power: 1 } }); step(w); push.push(a.vel.length());
  });
  for (const v of crawl) assert.ok(Math.abs(v - crawl[0]) < 1e-6 && v > 4.6, crawl.join()); for (const v of push) assert.ok(Math.abs(v - PUSH_MAX * SWING.pushFree) < 1e-6, push.join());
});

test('free hands stop a throw from in front and keep the blade, after a throw of their own too', () => {
  for (const freeHands of [true, false]) {
    const { w, a, b } = duel({ arms: 'blades', freeHands }); b.dormant = false; b.ai.think = 1e9; b.blade = false; b.hand = null; b.grab = false; b.contact = null; a.grab = false; a.contact = null;
    a.pos.set(0, 0, 7); b.pos.set(0, 0, -7); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0); b.ai.cmd.q = [0, 1, 0, 0]; b.ai.cmd.aim = [0, 0, 1]; hold(w, 0.1, flat); drainEvents(w);
    cmd(w, { ...flat, throw: true }); const ev = []; run(w, 1, () => ev.push(...drainEvents(w))); assert.equal(ev.some(e => e.type === 'catch'), freeHands, `freeHands ${freeHands}`);
  }
});

test('a world that does not ask for it plays as it was recorded: empty hands get nothing, a weapon on its clip does', () => {
  const pushOff = (freeHands, go) => { const { w, a, b } = duel({ freeHands }); go(w, a, b); a.pos.set(6, 0, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); hold(w, 0.3, { ...flat, grab: true }); cmd(w, { ...flat, grab: true, push: { dir: [0, 0, -1], power: 1 } }); step(w); return a.vel.length(); };
  const lost = WAYS['arms frozen and thawed'][1], away = WAYS['put away with the Hands key'][1];
  assert.ok(Math.abs(pushOff(false, lost) - PUSH_MAX) < 1e-6); assert.ok(Math.abs(pushOff(false, away) - PUSH_MAX * SWING.pushFree) < 1e-6); assert.ok(Math.abs(pushOff(true, lost) - PUSH_MAX * SWING.pushFree) < 1e-6);
  assert.equal(createWorld({ battle: 'duel' }).freeHands, undefined);
});

test('the option goes with a recorded battle, and every mirror has it without being told: nothing of it crosses the wire', () => {
  const { w, a, b } = duel(); assert.equal(configOf(w).freeHands, true); assert.equal(createWorld(worldOptions(configOf(w))).freeHands, true);
  const c = worldConfig(w); assert.ok(!('freeHands' in c)); const m = createMirror(JSON.parse(JSON.stringify(c))); assert.equal(m.freeHands, true); bind(w); assert.equal(stateHash(createMirror(c)), stateHash(createWorld({ ...worldOptions(c), pilots: 0 })));
  bind(w); freezePart(a, 'arms', b); a.pos.set(0, 0, 0); hold(w, ARMS.thaw + 0.2); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w)))); assert.ok(handsFree(m.soldiers[a.id]), 'the mirror sees free hands');
});
