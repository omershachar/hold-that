// The machine gun's prompt and its HUD wording, against a real Hull world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, MG } from '../src/sim/index.js';
import { mountable, gunOf, gunState, heatWord, tracerSpan, TRACER, gunMark, MARK, weaponStrip } from '../src/client/mgview.js';

const hull = () => createWorld({ map: 'hull', seed: 3 });

test('the gun is offered only to a soldier within reach of its seat whose hands are free', () => {
  const w = hull(), g = w.guns[0], s = w.soldiers[0];
  assert.equal(mountable(w, s), null, 'at the gate the gun is far away');
  s.pos.copy(g.seat).x += MG.reach - 0.2; assert.equal(mountable(w, s), g);
  s.pos.copy(g.seat).x += MG.reach + 0.2; assert.equal(mountable(w, s), null);
  s.pos.copy(g.seat); s.fr.arms = true; assert.equal(mountable(w, s), null, 'frozen arms cannot take it');
  s.fr.arms = false; g.by = 5; assert.equal(mountable(w, s), null, 'a gun somebody is on is not offered');
});

test('a world with no guns offers none and names none', () => {
  const w = createWorld({ seed: 3 }); assert.equal(w.guns, undefined);
  assert.equal(mountable(w, w.soldiers[0]), null); assert.equal(gunOf(w, w.soldiers[0]), null);
});

test('the gun a soldier is on is the one his mount names', () => {
  const w = hull(), s = w.soldiers[0]; assert.equal(gunOf(w, s), null); s.mount = 0; assert.equal(gunOf(w, s), w.guns[0]);
});

test('heat reads cool, warm, then hot in the last third, and a jam counts down in tenths', () => {
  assert.equal(heatWord(0), 'cool'); assert.equal(heatWord(0.4), 'warm'); assert.equal(heatWord(0.7), 'hot');
  assert.deepEqual(gunState({ heat: 0.5, jam: 0 }), { jam: 0, pct: 50, word: 'warm', warn: false });
  assert.deepEqual(gunState({ heat: 1, jam: 1.31 }), { jam: 1.4, pct: 100, word: 'hot', warn: true });
  assert.equal(gunState({ heat: 0.9, jam: 0 }).warn, true);
});

test('a tracer is a short piece of the shot and never longer than it', () => {
  assert.deepEqual(tracerSpan(50, 0), [0, TRACER]); assert.deepEqual(tracerSpan(50, 1), [50 - TRACER, 50]); assert.deepEqual(tracerSpan(3, 0.5), [0, 3]);
});

test('the gun is marked for a soldier within the marker\'s distance who is not on one, and the marker says whether it is free', () => {
  const w = hull(), g = w.guns[0], s = w.soldiers[0];
  s.pos.copy(g.seat).x += MARK + 5; assert.equal(gunMark(w, s), null, 'too far to mark');
  s.pos.copy(g.seat).x += MARK - 5; const m = gunMark(w, s); assert.equal(m.gun, g); assert.equal(m.free, true); assert.ok(Math.abs(m.d - (MARK - 5)) < 1e-6);
  g.by = 5; assert.equal(gunMark(w, s).free, false); g.by = null;
  s.mount = 0; assert.equal(gunMark(w, s), null, 'on the gun there is nothing to find');
  assert.equal(gunMark(createWorld({ seed: 3 }), s), null);
});

test('the weapon strip numbers what is carried by the rules\' slots, lights the one in hand, and is empty with one weapon', () => {
  const all = createWorld({ battle: 'tdm', arms: 'all', seed: 3 }), s = all.soldiers[0];
  assert.deepEqual(weaponStrip(all, s).map(e => [e.n, e.weapon, e.inHand, e.count]), [[1, 'gun', true, null], [2, 'blade', false, null], [3, 'm24', false, null], [4, 'grenade', false, 2]]);
  s.hand = 'm24'; s.blade = false; s.grenades = 0; const t = weaponStrip(all, s); assert.equal(t[2].inHand, true); assert.equal(t[1].has, false, 'a thrown blade is dimmed'); assert.equal(t[3].has, false); assert.equal(t[3].count, 0);
  const sn = createWorld({ battle: 'tdm', arms: 'sniper', seed: 3 }); assert.deepEqual(weaponStrip(sn, sn.soldiers[0]).map(e => e.n), [2, 3], 'a sniper answers to 2 and 3');
  const guns = createWorld({ battle: 'tdm', arms: 'guns', seed: 3 }); assert.deepEqual(weaponStrip(guns, guns.soldiers[0]), []);
  assert.deepEqual(weaponStrip(null, null), []);
});
