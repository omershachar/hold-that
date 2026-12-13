// The kick of a shot (SHOT): every shot that lands on a body pushes it along the shot, and turns it by where it landed. One rule for every hit: momentum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, freezePart, fireRay, grabBody, bind, SHOT, SPIN, MASS, MG, V3 } from '../src/sim/index.js';

// an empty steel room, everything still and asleep but the shooter `a` 12 m off down +z and the target `b` at the middle, free in the air, unfrozen, past his spawn grace
function room() {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1), c = w.soldiers.find(s => s.army.side === 1 && s !== b);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.shieldT = -9; if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.pos.set(0, 0, 12); b.pos.set(0, 0, 0); b.ai.cmd.q = [0, 1, 0, 0]; b.ai.cmd.aim = [0, 0, 1]; step(w); drainEvents(w); return { w, a, b, c };
}
// one shot from a's position at the point p of the room (tag 'mg' for a machine-gun bullet)
const shoot = (a, p, tag = null, m24 = false) => fireRay(a, a.pos.clone(), V3(...p).sub(a.pos).normalize(), null, false, m24, tag);

test('a flash shot that freezes the torso of a suit floating free sends him along the shot at SHOT.kick', () => {
  const { a, b } = room(), r = shoot(a, [0, 0, 0]);
  assert.equal(r.part, 'torso'); assert.ok(b.full);
  assert.ok(Math.abs(-b.vel.z - SHOT.kick * MASS / b.mass) < 1e-9, `${b.vel.toArray()}`); assert.ok(Math.hypot(b.vel.x, b.vel.y) < 1e-9); assert.ok(b.spin.length() < 1e-9, 'through the middle: no turn');
});

test('a shot that freezes nothing, on a part already frozen, kicks him just the same', () => {
  const { a, b } = room(); freezePart(b, 'arms', null); const r = shoot(a, [0.45, 0, 0]);
  assert.equal(r.part, 'arms'); assert.equal(r.absorbed, true); assert.ok(Math.abs(-b.vel.z - SHOT.kick) < 0.05, `${b.vel.toArray()}`);
});

test('a suit holding a wall takes the shots on his arms and legs and does not move', () => {
  const { a, b } = room(); b.grab = true; b.contact = { n: V3(0, 0, 1) };
  for (const p of [[0.45, 0, 0], [0, -0.6, 0]]) shoot(a, p);
  assert.equal(b.vel.length(), 0); assert.equal(b.spin.length(), 0); assert.ok(b.fr.arms && b.fr.legs && !b.disabled, 'the hits froze him and he still held on');
});

test('a shot off his middle turns him, and one through it does not', () => {
  const { a, b } = room(); b.shieldT = 1e9; shoot(a, [0.3, 0, 0]); assert.ok(b.spin.length() > 0.1, `${b.spin.length()} rad/s`);
});

test('a suit frozen whole is a lump that flies: the shot kicks it and one off its middle sets it turning, no faster than SPIN.frozen', () => {
  const { a, b } = room(); freezePart(b, 'torso', null); shoot(a, [0.3, 0, 0]);
  assert.ok(-b.vel.z > SHOT.kick * 0.95, `${b.vel.toArray()}`); assert.ok(b.spin.length() > 0.1 && b.spin.length() <= SPIN.frozen + 1e-9, `${b.spin.length()} rad/s`);
});

test('the M24 kicks harder than a flash shot, by SHOT.m24', () => {
  const { a, b } = room(); shoot(a, [0, 0, 0], null, true); assert.ok(b.full); assert.ok(Math.abs(-b.vel.z - SHOT.m24) < 1e-9, `${b.vel.toArray()}`);
});

test('a second of machine-gun fire off his middle drives him off as fast as 14 bullets, each pushing less the faster he already goes, and spins him far faster than a flash shot does', () => {
  const { w, a, b } = room(); b.shieldT = 1e9; let hits = 0;
  for (let t = 0; t < 60; t++) { if (Math.floor((t + 1) * 14 / 60) > Math.floor(t * 14 / 60)) { const r = shoot(a, b.pos.clone().add(V3(0.3, 0, 0)).toArray(), 'mg'); if (r.hit === b) hits++; } step(w); }
  const flash = room(); flash.b.shieldT = 1e9; shoot(flash.a, [0.3, 0, 0]);
  assert.equal(hits, 14); const want = MG.top * (1 - (1 - SHOT.mg / MG.top) ** 14); assert.ok(want > 15 && Math.abs(b.vel.length() - want) < 0.15 * want, `${b.vel.length()} m/s`);
  assert.ok(b.spin.length() > 4 * flash.b.spin.length(), `${b.spin.length()} rad/s against a flash shot's ${flash.b.spin.length()}`);
});

test('a second of machine-gun fire off the middle of a frozen suit turns it no faster than SPIN.frozen, and a pilot flying in to it from a metre away takes hold of it', () => {
  for (const off of [0.1, 0.3, 0.5]) for (const close of [0.5, 1, 2]) {
    const { w, a, b } = room(); freezePart(b, 'torso', null); assert.ok(b.full);
    for (let t = 0; t < 60; t++) { if (t % 4 === 0) shoot(a, b.pos.clone().add(V3(off, 0, 0)).toArray(), 'mg'); step(w); }
    assert.ok(b.vel.length() > 8, `the burst drove it off at ${b.vel.length()} m/s`); assert.ok(b.spin.length() <= SPIN.frozen + 1e-9, `${b.spin.length()} rad/s`);
    // a metre of air between them, the pilot coming in on the body's line at `close` m/s faster than it goes, looking at it, Grab down
    a.pos.copy(b.pos).add(V3(0, 0, 2)); a.vel.copy(b.vel).add(V3(0, 0, -close)); a.spin.set(0, 0, 0);
    let held = false; for (let t = 0; t < 120 && !held; t++) { const c = emptyCommand(); c.grab = true; c.q = [0, 0, 0, 1]; c.aim = [0, 0, -1]; setCommand(w, 0, c); step(w); held = a.hold === b; }
    assert.ok(held, `off ${off} m, closing at ${close} m/s`);
  }
});

test('a shot into a body he carries drives the carrier back with it', () => {
  // the pilot `a` carries the frozen `b` with his grab held, and `c` shoots it from 12 m in front
  const { w, a, b, c } = room(); freezePart(b, 'torso', null); c.dormant = false; c.pos.set(0, 0, 12); a.pos.set(0, 0, -0.9);
  setCommand(w, 0, { ...emptyCommand(), grab: true }); assert.ok(grabBody(a, b)); step(w); const was = a.vel.z;
  shoot(c, [0, 0, 0]); step(w); assert.equal(a.hold, b, 'still held'); assert.ok(was - a.vel.z > SHOT.kick * 0.4, `${was} -> ${a.vel.z}`);
});
