// The city (src/sim/city.js): the room to swing and climb in. What it is made of, and that its own rules (moves.js, MOVES.city) stay in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, pickAnchor, rayEnv, MAPS, DEV_MAPS, GRAV, STEP } from '../src/sim/index.js';
import { cityLayout, CITY } from '../src/sim/city.js';

const V = (x, y, z) => new Vector3(x, y, z);
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'city', crouch: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.pos.set(150, -70, 150); o.puppet = true; } return { w, s }; };

test('the city is made from its seed alone, stands inside its room, and no battle offers it', () => {
  assert.deepEqual(cityLayout(3).boxes, cityLayout(3).boxes); assert.notDeepEqual(cityLayout(3).boxes, cityLayout(4).boxes); assert.ok(DEV_MAPS.city && !MAPS.city);
  for (const seed of [1, 7, 99]) for (const [x, y, z, sx, sy, sz, part] of cityLayout(seed).boxes) { assert.ok(Math.abs(x) + sx / 2 <= CITY.size / 2 && Math.abs(z) + sz / 2 <= CITY.size / 2 && y - sy / 2 >= CITY.floor - 1e-6 && y + sy / 2 < CITY.tall / 2, part); }
});
test('a rope sent down an open street finds a wall high up on the side of the hand that sent it', () => {
  const { w, s } = world(); s.pos.set(22, -40, 130); s.aim.set(0, 0.1, -1).normalize(); assert.ok(rayEnv(s.pos, s.aim) > 65, 'nothing under the crosshair');
  for (const side of [1, -1]) { const a = pickAnchor(s, w, 0, side); assert.ok(a && (a.at.x - 22) * side > 0 && a.at.y > s.pos.y + 8, JSON.stringify(a && a.at)); }
});
test('with a wall on one side only, either hand finds it: a rope never misses where the crosshair says it holds', () => {
  const { w, s } = world(); let asked = 0; for (let i = 0; i < 400; i++) { s.pos.set(22, -70 + i % 50, 140 - i * 0.6); s.aim.set(Math.sin(i * 1.7), 0.3, Math.cos(i * 1.7)).normalize(); if (!pickAnchor(s, w)) continue; asked++; for (const side of [1, -1]) assert.ok(pickAnchor(s, w, 0, side), `${i} ${side}`); } assert.ok(asked > 200, asked + ' asked');
});
test('looking down the street and sending one rope after another, a hand each, carries you down it, and a wall hurts nobody', () => {
  // (from several places: one swing alone is luck, and a small change of rope sends it another way)
  let far = 0, fired = 0, caught = 0, n = 0; for (const x of [22, -22, 66]) for (const y of [-60, -44, -30]) {
    const { w, s } = world(); s.pos.set(x, y, 138); s.vel.set(0, 4, -20); s.contact = null; let was = 0;
    for (let i = 0; i * STEP < 8; i++) { const t = i * STEP, k = Math.floor((t - 0.5) / 1.1), on = t > 0.5 && (t - 0.5) % 1.1 < 0.9, c = emptyCommand(); c.aim = V((x - s.pos.x) * 0.02, 0.55, -1).normalize().toArray(); c.line = on ? (k % 2 ? -1 : 1) : 0; setCommand(w, 0, c); step(w); if (c.line && c.line !== was) { fired++; if (s.line || s.line2) caught++; } was = c.line; }
    assert.ok(!s.full && !s.fr.legs, 'hurt by a wall'); far += 138 - s.pos.z; n++; }
  assert.ok(far / n > 140, 'metres in eight seconds, on average: ' + far / n); assert.ok(caught / fired > 0.8, 'ropes that held: ' + caught / fired);
  const { w, s } = world(); s.pos.set(0, 40, 22); s.vel.set(0, -60, 0); s.contact = null; for (let i = 0; i < 240; i++) { setCommand(w, 0, emptyCommand()); step(w); } assert.ok(s.contact && !s.full && !s.fr.legs, 'a fall of 120 m');
});
test('only the city has its own rope: in the forest a fall still hurts and a rope into open air catches nothing', () => {
  const w = createWorld({ battle: 'duel', map: 'forest', crouch: true, seats: [0], seed: 7, noIntro: true }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier;
  s.aim.set(0, 1, 0); assert.equal(pickAnchor(s, w, 0, 1), null); s.vel.set(0, -(GRAV.hurtLegs + 4), 0); s.contact = null; s.pos.y += 3; let hurt = false; for (let i = 0; i < 90; i++) { step(w); hurt ||= !!s.fr.legs || s.full; } assert.ok(hurt);
});
test('a city replays to the same hash', () => { const run = () => { const { w, s } = world(); s.pos.set(22, -44, 130); for (let i = 0; i < 300; i++) { const c = emptyCommand(); c.aim = V(0.1, 0.4, -1).normalize().toArray(); c.line = i % 60 < 40 ? 1 : -1; setCommand(w, 0, c); step(w); } return stateHash(w); }; assert.equal(run(), run()); });
