// Holding someone at arm's length: your shot and your cut land on him as on anyone that close, and what they push moves the pair as one, so the grip holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, freezePart, fireRay, EYE, V3 } from '../src/sim/index.js';

// a pilot in clear air holding a live enemy who does nothing, the grip settled, looking at his middle (dir: where the enemy was put, from the pilot)
function held(dir = [0, 0, -1]) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  for (const s of w.soldiers) { s.pos.set(30 + s.id * 3, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; s.shieldT = -9; }
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1), d = V3(...dir).normalize();
  a.pos.set(0, 0, 0); b.pos.copy(d).multiplyScalar(1.5); b.puppet = true; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1];
  const look = () => b.pos.clone().sub(a.pos.clone().addScaledVector(a.up, EYE)).normalize().toArray();
  const tick = extra => { setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: look(), grab: true, ...extra }); step(w); };
  tick(); assert.equal(a.hold, b, 'held'); for (let i = 0; i < 10; i++) tick(); drainEvents(w); return { w, a, b, tick };
}
const dirs = [[0, 0, -1], [0.5, 0, -1], [-0.5, 0.4, -1], [0, -0.4, -1]];

test('a shot point blank at the enemy in your grip freezes him, and the grip holds him through the kick', () => {
  for (const dir of dirs) {
    const { w, a, b, tick } = held(dir); a.hand = 'gun'; a.fireCd = 0; tick({ fire: true });
    const shot = drainEvents(w).find(e => e.type === 'shot'); assert.equal(shot && shot.hit, b.id, `${dir}`); assert.ok(!shot.absorbed && Object.values(b.fr).some(Boolean), `${dir}: ${shot.part}`);
    for (let i = 0; i < 30; i++) tick(); assert.equal(a.hold, b, `${dir}: still held`);
  }
});

test('a cut on the enemy in your grip lands: the hand braces it as a flight would, and the grip holds', () => {
  for (const dir of dirs) {
    const { w, a, b, tick } = held(dir); a.hand = 'blade'; a.slashCd = 0; tick({ slash: true });
    const ev = drainEvents(w), cut = ev.find(e => e.type === 'cut'); assert.ok(cut && cut.id === b.id && cut.froze, `${dir}: ${ev.map(e => e.type)}`); assert.ok(!ev.some(e => e.type === 'glance'));
    for (let i = 0; i < 30; i++) tick(); assert.equal(a.hold, b, `${dir}: still held`);
  }
});

test('a body carried as a shield still takes the shots of others, and the carrier is driven back with it', () => {
  const { w, a, b, tick } = held(); freezePart(b, 'torso', null); tick(); const foe = w.soldiers.find(s => s.army.side === 1 && s !== b);
  foe.pos.copy(b.pos).add(V3(0, 0, -12)); const v0 = a.vel.clone(), r = fireRay(foe, foe.pos.clone(), b.pos.clone().sub(foe.pos).normalize(), null);
  assert.equal(r.hit, b); assert.ok(a.vel.z - v0.z > 0.5, `the carrier moved back ${a.vel.z - v0.z} m/s`); assert.ok(Math.abs((a.vel.z - v0.z) - (b.vel.z - v0.z)) < 0.3, 'the two at one speed');
});
