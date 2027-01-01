// A sword as data, one a soldier (src/sim/items.js): it is as long and as heavy for the one who holds it as its item says, and the world without one plays as it did
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, stateHash, writeWorld, readWorld, twins, copyWorld, checkItem, itemOf, bladeFor, swordFor, slowness, heldLen, bind, bladePose, BLADE, GAME_GUNS } from '../src/sim/index.js';

const LONG = { name: 'hold:long_sword', version: 1, length: 1.7, weight: 1.6, does: ['cut', 'stab', 'block'], look: { width: 0.06, color: '#9fb4c8', guard: { width: 0.24 } } }, KEY = 'hold:long_sword@1';
const ask = o => ({ ...emptyCommand(), ...o }), op = o => sanitizeCommand({ sbx: o });
// two players on their feet, `apart` metres from each other, the first looking at the second
function two(apart, more = {}) {
  const w = createWorld({ battle: 'duel', map: 'city', seats: [0, 1], seed: 4, crouch: true, stance: true, freeHands: true, sandbox: true, items: [], ...more }), [a, b] = w.pilots.map(p => p.soldier), at = a.pos.clone();
  setCommand(w, 0, op([{ op: 'clear', keep: [a.id, b.id] }, { op: 'endless' }, { op: 'set', id: b.id, at: [at.x, at.y, at.z - apart], vel: [0, 0, 0] }, { op: 'set', id: a.id, at: at.toArray(), vel: [0, 0, 0] }])); for (let i = 0; i < 40; i++) step(w);
  drainEvents(w); return { w, a, b };
}
const does = (w, o, p = 0) => { setCommand(w, p, op(o)); step(w); return drainEvents(w).filter(e => e.type === 'sbx'); };
const armed = (apart, item = LONG, more) => { const d = two(apart, more); does(d.w, [{ op: 'item', add: item }, { op: 'item', id: d.a.id, give: item.name + '@' + item.version }]); return d; };
const swing = ({ w, a, b }, more = {}, n = 45) => { const out = [], aim = b.pos.clone().sub(a.pos).normalize().toArray(); setCommand(w, 0, ask({ aim, slash: true, ...more })); for (let i = 0; i < n; i++) { step(w); out.push(...drainEvents(w)); setCommand(w, 0, ask({ aim })); } return out; };

test('an item that is right comes back clean, and a wrong one says which field is wrong and what it may be', () => {
  const { item, faults } = checkItem(LONG); assert.deepEqual(faults, []); assert.equal(item.look.pommel.size, 0.03); assert.deepEqual(checkItem(item).item, item);
  const of = o => checkItem({ ...LONG, ...o }).faults.map(f => f.field); assert.deepEqual(of({ length: 9 }), ['length']); assert.deepEqual(of({ length: '1' }), ['length']); assert.deepEqual(of({ weight: NaN }), ['weight']); assert.deepEqual(of({ name: 'Sword' }), ['name']); assert.deepEqual(of({ version: 1.5 }), ['version']);
  assert.deepEqual(of({ does: ['cut', 'fly'] }), ['does[1]']); assert.deepEqual(of({ does: ['block'] }), ['does']); assert.deepEqual(of({ does: ['cut', 'cut'] }), ['does']); assert.deepEqual(of({ look: { color: 'red', glow: 1, guard: { width: 3 } } }), ['look.glow', 'look.color', 'look.guard.width']); assert.deepEqual(of({ sharp: true }), ['sharp']);
  assert.match(checkItem({ ...LONG, length: 9 }).faults[0].why, /is 9: it must be from 0.4 to 2.2 metres/); for (const x of [null, 7, [], 'x']) assert.equal(checkItem(x).item, null);
});
test('a world with an empty table, and one whose items nobody holds, play as the one without', () => {
  const run = more => { const d = two(1.9, more); swing(d); return d; }, a = run({ items: null }), b = run({}); assert.equal(a.w.items, undefined); assert.equal(stateHash(a.w), stateHash(b.w));
  const c = run({ items: [LONG] }); assert.deepEqual(c.b.pos.toArray(), a.b.pos.toArray()); assert.notEqual(stateHash(c.w), stateHash(a.w));
});
test('a cut from where only the long sword reaches lands with it, and not with the usual one', () => {
  const short = two(2.6), long = armed(2.6); assert.equal(bladeFor(short.w, short.a), BLADE.len); assert.equal(bladeFor(long.w, long.a), 1.7); assert.equal(bladeFor(long.w, long.b), BLADE.len);
  assert.ok(!swing(short).some(e => e.type === 'cut')); const cut = swing(long).find(e => e.type === 'cut'); assert.ok(cut, 'the long one lands'); assert.equal(cut.id, long.b.id);
  const far = armed(3.6); assert.ok(!swing(far).some(e => e.type === 'cut'), 'and no farther than it is long');
});
test('the other one in the same world keeps his own length, held still and swung', () => {
  const { w, a, b } = armed(6); bind(w); assert.ok(Math.abs(heldLen(a) - heldLen(b) - 0.7) < 1e-9); for (const p of [0, 1]) setCommand(w, p, ask({ slash: true, aim: [0, 0, p ? 1 : -1] })); for (let i = 0; i < 4; i++) step(w);
  const len = s => { const p = bladePose(s, swordFor(w, s)); return p.grip.distanceTo(p.tip); }; assert.ok(Math.abs(len(a) - len(b) - 0.7) < 1e-9);
});
test('a heavy sword is slower than a light one, and both take the same arm', () => {
  const t = weight => { const { w, a } = armed(6, { ...LONG, weight }); setCommand(w, 0, ask({ slash: true })); step(w); return a.arc.ticks + a.arc.t0 - a.arc.w0; }; assert.ok(t(4) > t(1)); assert.ok(t(1) > 9);
  const { w, a } = armed(6, { ...LONG, length: 1, weight: 1 }); assert.equal(slowness(w, a), 1);
});
test('an item does only what it says: no guard without block, no stab without stab, and one that only stabs stabs', () => {
  const guard = does2 => { const { w, a } = armed(6, { ...LONG, does: does2 }); setCommand(w, 0, ask({ guard: true })); step(w); const up = a.guard; setCommand(w, 0, ask({ guard: true, thrust: true, slash: true })); step(w); return [up, a.arc ? a.arc.stab ? 'stab' : 'cut' : null]; };
  assert.deepEqual(guard(['cut', 'stab', 'block']), [true, 'stab']); assert.deepEqual(guard(['cut', 'block']), [true, null]); assert.equal(guard(['cut'])[0], false); const { w, a } = armed(6, { ...LONG, does: ['stab'] }); setCommand(w, 0, ask({ slash: true })); step(w); assert.equal(a.arc.stab, true);
});
test('a new version leaves the sword in a hand as it was, and the same version can not become another sword', () => {
  const { w, a } = armed(6), v2 = { ...LONG, version: 2, length: 1.2 }; assert.match(does(w, { op: 'item', add: { ...LONG, length: 2 } })[0].why, /as version 2/); assert.equal(does(w, { op: 'item', add: LONG })[0].ok, true);
  does(w, { op: 'item', add: v2 }); assert.equal(itemOf(w, a).length, 1.7); does(w, { op: 'item', id: a.id, give: 'hold:long_sword@2' }); assert.equal(itemOf(w, a).length, 1.2); does(w, { op: 'item', id: a.id, give: null }); assert.equal(itemOf(w, a), null);
  assert.equal(does(w, { op: 'item', id: a.id, give: 'hold:none@1' })[0].ok, false); assert.equal(two(6, { items: null }).w.items, undefined); assert.equal(does(two(6, { items: null }).w, { op: 'item', add: LONG })[0].ok, false);
});
test('a sword thrown is the same sword for whoever takes it, and his own comes back to the one who chose it', () => {
  const { w, a, b } = armed(6); setCommand(w, 0, ask({ throw: true, aim: [0, 1, 0] })); step(w); assert.equal(w.blades[0].item, KEY); assert.equal(itemOf(w, a), null);
  b.blade = false; b.hand = null; const s = w.blades[0]; s.state = 'loose'; s.vel.set(0, 0, 0); s.pos.copy(b.pos); for (let i = 0; i < 5; i++) step(w); assert.equal(itemOf(w, b) && itemOf(w, b).length, 1.7); assert.equal(b.mine, undefined);
  does(w, { op: 'set', id: a.id, weapon: 'blades' }); assert.equal(itemOf(w, a) && itemOf(w, a).length, 1.7);
});
test('a world with swords of its own is written, read and copied whole, and steps on the same', () => {
  const a = armed(2.6), b = two(2.6), c = two(2.6), T = twins(a.w, c.w); readWorld(b.w, writeWorld(a.w)); copyWorld(a.w, c.w, T); for (const d of [b, c]) { assert.equal(stateHash(d.w), stateHash(a.w)); assert.equal(itemOf(d.w, d.w.pilots[0].soldier).length, 1.7); }
  for (const d of [a, b, c]) swing({ w: d.w, a: d.w.pilots[0].soldier, b: d.w.pilots[1].soldier }); assert.equal(stateHash(b.w), stateHash(a.w)); assert.equal(stateHash(c.w), stateHash(a.w));
});
test('the longsword\'s world takes items too', () => { const short = two(2.9, GAME_GUNS), long = armed(2.9, { ...LONG, length: 2 }, GAME_GUNS); assert.ok(!swing(two(2.9, GAME_GUNS)).some(e => e.type === 'cut')); assert.ok(swing(long).some(e => e.type === 'cut')); assert.equal(itemOf(short.w, short.a), null); });
