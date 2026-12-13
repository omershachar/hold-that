// Weapons as things in a weightless room (loose.js): what frozen arms knock out of a suit's hands floats free, Grab takes it, and a frozen body held with Grab hands over what it carries
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, drainEvents, stateHash, freezePart, kitOf, isBare, STEP, LOOSE, HOLD, BODY_REACH, V3, SPHERE_R } from '../src/sim/index.js';
import { applyImpulse } from '../src/sim/physics.js';
import { encodeSnapshot, createMirror, applySnapshot, worldConfig, PROTOCOL } from '../src/net/protocol.js';

// a team fight in clear air: every bot a puppet that does only what its command says, far from the others
function room(arms = 'all', battle = 'tdm', o = {}) {
  const w = createWorld({ battle, seats: [0], seed: 7, map: 'sphere', arms, ...o }); bind(w); w.stars = []; w.cover = [];
  w.soldiers.forEach((s, i) => { s.pos.set(-40 + i * 6, 30, 0); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.contact = null; s.grab = false; s.puppet = true; s.ai.cmd = emptyCommand(); });
  const a = w.pilots[0].soldier, mate = w.soldiers.find(s => s !== a && s.army === a.army), foe = w.soldiers.find(s => s.army !== a.army); return { w, a, mate, foe };
}
const run = (w, seconds, c = {}) => { const ev = []; for (let i = 0; i < Math.round(seconds / STEP); i++) { setCommand(w, 0, Object.assign(emptyCommand(), c)); step(w); ev.push(...drainEvents(w)); } return ev; };
function disarmed(w, s) { s.fr.arms = false; freezePart(s, 'arms', null); return w.loose.filter(l => l.from === s.id); }

test('Frozen arms in a weightless room knock every weapon he carried out of his hands: each floats loose with his speed and a little scatter, and he carries nothing', () => {
  const { w, a } = room(); a.vel.set(3, 0, 0); const had = kitOf(a), n = a.grenades; assert.deepEqual(had, ['gun', 'blade', 'm24', 'grenade']);
  const loose = disarmed(w, a); assert.deepEqual(loose.map(l => l.kind), had); assert.equal(loose.find(l => l.kind === 'grenade').n, n);
  for (const l of loose) { assert.ok(l.vel.distanceTo(a.vel) < 5 * LOOSE.scatter, `${l.kind} leaves at ${l.vel.toArray()}`); assert.ok(Math.abs(l.pos.distanceTo(a.pos) - LOOSE.out) < 1e-9); }
  assert.ok(isBare(a)); assert.deepEqual(kitOf(a), []); assert.equal(a.hand, null);
});

test('Under gravity frozen arms drop nothing: the forest is left as it was', () => {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 3, map: 'forest' }); bind(w); const a = w.pilots[0].soldier; freezePart(a, 'arms', null); assert.equal(w.loose.length, 0);
});

test('A thawed, unarmed soldier holding Grab with a loose weapon in reach takes it into his empty hand and says so; without Grab he only floats beside it', () => {
  const { w, a } = room('standard'); disarmed(w, a); a.fr.arms = false; for (const l of w.loose) { l.vel.set(0, 0, 0); l.pos.copy(a.pos).add(V3(l.kind === 'gun' ? 1 : 1.5, 0, 0)); } a.vel.set(0, 0, 0);
  run(w, 0.3); assert.ok(isBare(a), 'no Grab: nothing taken');
  const ev = run(w, 0.05, { grab: true }), p = ev.find(e => e.type === 'pickup'); assert.ok(p, 'a pickup'); assert.equal(p.id, a.id); assert.equal(p.weapon, 'gun');
  assert.equal(a.hand, 'gun'); assert.ok(!isBare(a)); assert.deepEqual(kitOf(a), ['gun']); assert.equal(w.loose.length, 1, 'the blade is still there');
  const more = run(w, LOOSE.every + 0.05, { grab: true }); assert.ok(more.some(e => e.type === 'pickup' && e.weapon === 'blade'), 'the next one after LOOSE.every'); assert.deepEqual(kitOf(a), ['gun', 'blade']); assert.equal(w.loose.length, 0);
});

test('Frozen arms take nothing, and a hand takes one of each kind: a gun beside a soldier who has one stays loose, grenades add up to LOOSE.grenades', () => {
  const { w, a, mate } = room('grenadier'); disarmed(w, mate); for (const l of w.loose) { l.vel.set(0, 0, 0); l.pos.copy(a.pos).add(V3(0, 1, 0)); }
  a.fr.arms = true; run(w, 0.1, { grab: true }); assert.deepEqual(kitOf(a), ['gun', 'blade', 'grenade'], 'arms frozen: nothing'); a.fr.arms = false;
  const ev = run(w, 2, { grab: true }); assert.ok(!ev.some(e => e.type === 'pickup' && e.weapon !== 'grenade'), 'no second gun or blade'); assert.equal(a.grenades, LOOSE.grenades);
  const g = w.loose.find(l => l.kind === 'grenade'); assert.equal(g.n, 2 - (LOOSE.grenades - 2), 'what had no room stays loose'); assert.equal(w.loose.length, 3);
});

test('A loose weapon drifts in a straight line, bounces off the room\'s wall, and goes when its time is up', () => {
  const { w, a } = room('guns'); const [l] = disarmed(w, a); l.pos.set(SPHERE_R - 3, 0, 0); l.vel.set(4, 0, 0); l.until = w.time + 3;
  run(w, 1.5); assert.ok(l.vel.x < 0, `bounced: ${l.vel.x.toFixed(2)}`); assert.ok(Math.abs(l.vel.length() - 4 * LOOSE.bounce) < 0.3, `with ${LOOSE.bounce} of its speed`); assert.ok(l.pos.length() < SPHERE_R);
  run(w, 2); assert.equal(w.loose.length, 0, 'gone');
});

test('A weapon knocked out of a frozen bot\'s hands floats until that bot is due back and LOOSE.life after, and no more than LOOSE.max float at once, the oldest gone first', () => {
  const { w, foe } = room(); foe.respawnAt = w.time + 60; const [l] = disarmed(w, foe); assert.ok(Math.abs(l.until - (w.time + 60 + LOOSE.life)) < 1e-9);
  for (let i = 0; i < LOOSE.max; i++) { foe.fr.arms = false; foe.arms = null; foe.kit = foe.kitL = null; foe.grenades = 2; foe.blade = true; freezePart(foe, 'arms', null); }
  assert.equal(w.loose.length, LOOSE.max); assert.ok(!w.loose.includes(l), 'the first one went first');
});

test('Holding a frozen body with Grab, a soldier\'s free hand takes what it carries that he has not, one weapon every LOOSE.every, and the body is left without it', () => {
  const { w, a, foe } = room('sniper'); disarmed(w, a); a.fr.arms = false; w.loose.length = 0; foe.pos.copy(a.pos).add(V3(0, 0, -1.5)); freezePart(foe, 'torso', null); foe.respawnAt = w.time + 60;
  const ev = run(w, 0.3, { grab: true, aim: [0, 0, -1] }); assert.equal(a.hold, foe, 'held'); assert.ok(!ev.some(e => e.type === 'loot'), 'not at once: staying is the choice');
  const ev2 = run(w, 0.5, { grab: true, aim: [0, 0, -1] }), l = ev2.filter(e => e.type === 'loot'); assert.equal(l.length, 1); assert.deepEqual([l[0].id, l[0].from, l[0].weapon], [a.id, foe.id, 'm24'], 'his rifle first');
  assert.ok(foe.full && !kitOf(foe).includes('m24') && foe.hand !== 'm24', 'the body is without it');
  run(w, LOOSE.every, { grab: true, aim: [0, 0, -1] }); assert.deepEqual(kitOf(a), ['blade', 'm24']); assert.deepEqual(kitOf(foe), []);
  run(w, 2, { grab: true, aim: [0, 0, -1] }); assert.equal(a.hold, foe, 'still held, nothing more to take');
});

test('A frozen body held with Grab does not slip when the pair slams into the wall, and a live enemy\'s hard shove still slips the hand', () => {
  const { w, a, foe } = room(); a.pos.set(SPHERE_R - 8, 0, 0); foe.pos.set(SPHERE_R - 6.5, 0, 0); freezePart(foe, 'torso', null); foe.respawnAt = w.time + 60;
  run(w, 0.3, { grab: true, aim: [1, 0, 0] }); assert.equal(a.hold, foe); a.vel.set(9, 0, 0); foe.vel.set(9, 0, 0);
  const ev = run(w, 3, { grab: true, aim: [1, 0, 0] }); assert.ok(!ev.some(e => e.type === 'slip'), 'no slip'); assert.equal(a.hold, foe, 'held through the slam');
  const live = room(); live.foe.pos.copy(live.a.pos).add(V3(0, 0, -1.5)); run(live.w, 0.3, { grab: true, aim: [0, 0, -1] }); assert.equal(live.a.hold, live.foe);
  applyImpulse(live.foe, V3(0, 0, -1.6 * 72), V3(0.3, 0.3, 0)); applyImpulse(live.a, V3(0, 0, 1.6 * 72), null); const e2 = run(live.w, STEP, { grab: true, aim: [0, 0, -1] }); assert.ok(e2.some(e => e.type === 'slip'));
});

test('A hand in reach closes on a frozen body leaving faster than a live one could be caught', () => {
  const { w, a, foe } = room(); foe.pos.copy(a.pos).add(V3(0, 0, -1.8)); freezePart(foe, 'torso', null); foe.vel.set(0, 0, -4 * HOLD.chase);
  run(w, STEP, { grab: true, aim: [0, 0, -1] }); assert.equal(a.hold, foe); assert.ok(a.pos.distanceTo(foe.pos) < BODY_REACH);
});

test('An unarmed bot goes for a loose weapon nearer than its crate and takes it with Grab', () => {
  const { w, foe } = room('standard'); foe.puppet = false; foe.ai.think = 0; foe.pos.set(0, 0, 0); disarmed(w, foe); foe.fr.arms = false;
  const [l] = w.loose; w.loose.splice(1); l.pos.set(0, 0, 8); l.vel.set(0, 0, 0); assert.ok(isBare(foe));
  const ev = run(w, 8); assert.ok(ev.some(e => e.type === 'pickup' && e.id === foe.id), 'it took it'); assert.ok(!isBare(foe));
});

test('The loose weapons and each suit\'s kit cross the wire: a mirror has them where the room has them', () => {
  const { w, a, mate } = room('grenadier'); assert.equal(PROTOCOL, 26); disarmed(w, mate); disarmed(w, a); a.fr.arms = false; for (const l of w.loose) if (l.kind === 'grenade') l.pos.copy(a.pos);
  run(w, 0.05, { grab: true }); assert.deepEqual(kitOf(a), ['grenade']);
  const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))), m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))); applySnapshot(m, snap, 1);
  assert.equal(m.loose.length, w.loose.length); m.loose.forEach((l, i) => { assert.equal(l.kind, w.loose[i].kind); assert.ok(l.netPos.distanceTo(w.loose[i].pos) < 0.01); });
  const ma = m.soldiers[a.id]; assert.deepEqual(kitOf(ma, m), ['grenade']); assert.equal(ma.grenades, a.grenades); assert.equal(ma.hand, 'grenade');
});

test('A world where weapons are dropped and taken replays to the same hash', () => {
  const play = () => { const { w, a, foe } = room(); disarmed(w, foe); disarmed(w, a); a.fr.arms = false; run(w, 3, { grab: true }); return stateHash(w); };
  assert.equal(play(), play());
});
