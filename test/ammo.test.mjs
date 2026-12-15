// Magazines (ammo.js): a world made with `ammo` issues each firearm a magazine and spares, the command's `reload` changes and tops them up, and a frozen body held with Grab hands its fullest over
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, bind, drainEvents, stateHash, freezePart, firearmOf, roundsOf, capOf, missing, STEP, AMMO, FIRE_CD, V3 } from '../src/sim/index.js';
import { encodeSnapshot, createMirror, applySnapshot, worldConfig } from '../src/net/protocol.js';

function room(arms = 'standard', o = {}) {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 7, map: 'sphere', arms, ammo: 2, ...o }); bind(w); w.stars = []; w.cover = [];
  w.soldiers.forEach((s, i) => { s.pos.set(-40 + i * 6, 30, 0); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.contact = null; s.grab = false; s.puppet = true; s.ai.cmd = emptyCommand(); });
  const a = w.pilots[0].soldier, foe = w.soldiers.find(s => s.army !== a.army); return { w, a, foe };
}
const run = (w, seconds, c = {}) => { const ev = []; for (let i = 0; i < Math.round(seconds / STEP); i++) { setCommand(w, 0, Object.assign(emptyCommand(), { aim: [0, 1, 0] }, c)); step(w); ev.push(...drainEvents(w)); } return ev; };
const mags = (s, k = 'gun') => [s.am[k].in, ...s.am[k].sp];

test('A world made without ammo is endless and hashes as it always did; one made with it issues the gun 20 rounds and the spares asked for, and the M24 five rounds and never more than one spare', () => {
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); assert.equal(plain.ammo, undefined); assert.equal(plain.soldiers[0].am, undefined);
  const again = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); for (let i = 0; i < 120; i++) { step(plain); step(again); } assert.equal(stateHash(plain), stateHash(again));
  const { a } = room('all'); assert.deepEqual(mags(a), [20, 20, 20]); assert.deepEqual(mags(a, 'm24'), [5, 5]);
  const four = room('all', { ammo: 4 }); assert.deepEqual(mags(four.a), [20, 20, 20, 20, 20]); assert.deepEqual(mags(four.a, 'm24'), [5, 5]);
  for (const bad of [-1, 9, 1.5, '2', true]) assert.equal(createWorld({ battle: 'tdm', seats: [0], ammo: bad }).ammo, undefined, `${bad} is no number of spares`);
  assert.equal(createWorld({ battle: 'duel', seats: [0], map: 'forest', ammo: 2 }).ammo, undefined, 'a room with gravity has no guns');
  assert.equal(room('blades').a.am.gun, undefined, 'no magazines for a weapon he does not carry');
});

test('Every shot is a round out of the magazine in the gun, the last one starts the change by itself, and the gun does not fire while it is changed', () => {
  const { w, a } = room(); const ev = run(w, 20 * FIRE_CD + 1, { fire: true });
  assert.equal(ev.filter(e => e.type === 'shot' && e.id === a.id).length, 20, 'twenty shots and no more'); assert.ok(ev.some(e => e.type === 'reload' && e.id === a.id));
  assert.ok(a.rl > 0, 'changing'); assert.deepEqual(mags(a), [0, 20, 20]);
  const more = run(w, AMMO.gun.swap, { fire: true }); assert.ok(more.some(e => e.type === 'loaded' && e.n === 20)); assert.equal(a.am.gun.sp.length, 1, 'the empty one is let go');
});

test('A tap of reload puts the fullest spare in and keeps the one that came out, with its rounds; held on, rounds move from the emptiest magazine into the fullest until one is part full', () => {
  const { w, a } = room(); a.am.gun = { in: 6, sp: [20, 9] };
  run(w, 0.1, { reload: true }); run(w, AMMO.gun.swap + 0.1); assert.deepEqual(mags(a), [20, 9, 6], 'nothing lost, nothing merged');
  a.am.gun = { in: 6, sp: [20, 9] }; const ev = run(w, AMMO.gun.swap + 6 * AMMO.gun.top + 0.5, { reload: true });
  assert.deepEqual(mags(a), [20, 15]); assert.equal(ev.filter(e => e.type === 'top').length, 6);
  a.am.gun = { in: 3, sp: [5, 2, 8] }; run(w, 12, { reload: true }); assert.deepEqual(mags(a), [18], 'four part-full magazines become one');
  a.am.gun = { in: 20, sp: [20, 4] }; run(w, 3, { reload: true }); assert.deepEqual(mags(a), [20, 20, 4], 'one part-full magazine is as good as it gets');
  a.am.gun = { in: 12, sp: [3] }; run(w, 0.1, { reload: true }); assert.equal(a.rl, 0, 'the gun has the fullest: no change');
});

test('Letting go of reload keeps what has moved, and another weapon in the hand stops a change', () => {
  const { w, a } = room(); a.am.gun = { in: 20, sp: [10, 6] }; run(w, AMMO.hold + 2 * AMMO.gun.top + 0.05, { reload: true }); run(w, 1);
  assert.deepEqual(mags(a), [20, 12, 4]);
  a.am.gun = { in: 2, sp: [20] }; run(w, 0.5, { reload: true }); assert.ok(a.rl > 0); run(w, 0.1, { slot: 2 }); assert.equal(a.hand, 'blade'); run(w, 3); assert.deepEqual(mags(a), [2, 20], 'the change did not happen');
});

test('With nothing left the gun clicks dry, a bot has no firearm and goes to its blade, and his own crate is missing something to give back', () => {
  const { w, a, foe } = room(); a.am.gun = { in: 0, sp: [] }; const ev = run(w, 1, { fire: true });
  assert.ok(!ev.some(e => e.type === 'shot' && e.id === a.id)); assert.ok(ev.some(e => e.type === 'dry' && e.id === a.id));
  assert.equal(firearmOf(w, a), null); assert.equal(firearmOf(w, foe), 'gun'); assert.equal(roundsOf(a, 'gun'), 0); assert.ok(missing(w, a), 'the crate has rounds for him');
});

test('The M24 fires five and changes in three seconds', () => {
  const { w, a } = room('sniper'); assert.equal(a.hand, 'm24'); const ev = run(w, 40, { fire: true });
  assert.equal(ev.filter(e => e.type === 'shot' && e.id === a.id).length, 10, 'two magazines of five'); assert.deepEqual(mags(a, 'm24'), [0]);
});

test('A frozen body held with Grab hands over its fullest magazine, exactly as full as it is: into a free place, or for the holder\'s emptiest, and never past what he was issued', () => {
  const { w, a, foe } = room(); foe.pos.copy(a.pos).add(V3(0, 0, -1.5)); freezePart(foe, 'torso', null); foe.respawnAt = w.time + 600;
  a.am.gun = { in: 11, sp: [4] }; foe.am.gun = { in: 7, sp: [20, 13] };
  const ev = run(w, 4, { grab: true, aim: [0, 0, -1] }); assert.equal(a.hold, foe, 'he holds the body');
  const took = ev.filter(e => e.type === 'loot' && e.mag === 'gun').map(e => e.n); assert.deepEqual(took, [20, 13], 'the 20 into the free place, the 13 for his 4, and the 7 is less than anything he has');
  assert.deepEqual(mags(a), [11, 20, 13]); assert.equal(1 + a.am.gun.sp.length, capOf(w, 'gun')); assert.deepEqual(mags(foe).sort((x, y) => x - y), [4, 7], 'his 4 stays on the body, beside the 7 nobody wanted');
});

test('Magazines cross the wire: a mirror made from the config has every suit\'s, and the command keeps reload', () => {
  const { w, a } = room('all'); a.am.gun = { in: 3, sp: [20] }; run(w, 0.2, { reload: true });
  const m = createMirror(worldConfig(w)); assert.equal(m.ammo, 2); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  const b = m.soldiers[a.id]; assert.deepEqual(mags(b), [3, 20]); assert.deepEqual(mags(b, 'm24'), [5, 5]); assert.ok(b.rl > 0);
  assert.equal(sanitizeCommand({ reload: 1 }).reload, true); assert.equal(sanitizeCommand({}).reload, false);
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); assert.equal(encodeSnapshot(plain).am, undefined); assert.equal(worldConfig(plain).ammo, undefined);
});
