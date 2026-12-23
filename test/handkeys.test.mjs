// What the hands do on their keys: a grenade thrown short, and an enemy taken hold of with the sword out (TAKE)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, bind, twoHands, GRENADE } from '../src/sim/index.js';
import { sendNow } from '../src/net/protocol.js';
import { TAKE } from '../src/sim/constants.js';

function room(gap, hand) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3, crouch: true }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.hand = hand; a.blade = true; a.grenades = 3; a.pos.set(0, 0, 0); b.pos.set(0, 0, -gap); drainEvents(w); return { w, a, b };
}
const hold = (r, s, over, first = {}) => { for (let i = 0; i < Math.round(s * 60); i++) { setCommand(r.w, 0, { ...emptyCommand(), aim: [0, 0, -1], ...over, ...(i ? {} : first) }); step(r.w); } };

test('a grenade thrown soft leaves the hand at the short speed, and a plain one at the full one', () => {
  const v = soft => { const r = room(30, 'grenade'); hold(r, 0.02, {}, { fire: true, soft }); assert.equal(r.w.grenades.length, 1); return r.w.grenades[0].vel.length(); };
  assert.ok(Math.abs(v(true) - GRENADE.soft) < 0.5); assert.ok(Math.abs(v(false) - GRENADE.speed) < 0.5); assert.equal(sanitizeCommand({ soft: 1 }).soft, true);
});
test('with the sword out, Grab held on an enemy who touches you takes hold of him', () => {
  const r = room(1, 'blade'); hold(r, TAKE.wait / 2, { grab: true, both: true }); assert.equal(r.a.hold, null); assert.ok(twoHands(r.a), 'at first both hands are on the sword');
  hold(r, TAKE.wait, { grab: true, both: true }); assert.equal(r.a.hold, r.b); hold(r, 0.05, {}); assert.equal(r.a.hold, null, 'let go');
});
test('a strike with both hands is never turned into a grip, and an enemy at the sword\'s distance is not taken', () => {
  const r = room(1, 'blade'); hold(r, 0.05, { grab: true, both: true }); hold(r, 0.6, { grab: true, both: true }, { slash: true }); assert.equal(r.a.hold, null);
  const f = room(1.8, 'blade'); hold(f, 0.6, { grab: true, both: true }); assert.equal(f.a.hold, null); assert.ok(twoHands(f.a));
});
test('every press that is told once is sent at once, and a command with nothing new in it can wait', () => {
  const c = emptyCommand(); assert.equal(sendNow(c, false, 0), false); for (const k of ['kick', 'lay', 'detonate', 'slash', 'use', 'stow']) assert.equal(sendNow({ ...c, [k]: k === 'kick' ? 2 : true }, false, 0), true, k);
  assert.equal(sendNow({ ...c, fire: true }, false, 0), true); assert.equal(sendNow({ ...c, fire: true }, true, 0), false, 'a trigger held is not new'); assert.equal(sendNow({ ...c, line: 1 }, false, 0), true);
});
