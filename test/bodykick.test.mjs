// The kick (KICK, windup.js): a blow of the legs with a wind-up, one foot or both. Momentum and nothing else decides what it does
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, freezePart, bind, stateHash, KICK, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

// two suits free in the middle of an empty steel room: a looks along -z at b, `gap` metres off
function room(gap = 1.4) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3, crouch: true }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.pos.set(0, 0, 0); b.pos.set(0, 0, -gap); step(w); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0); a.pos.set(0, 0, 0); b.pos.set(0, 0, -gap); drainEvents(w); return { w, a, b };
}
const press = (w, kick, aim = [0, 0, -1]) => { setCommand(w, 0, { ...emptyCommand(), aim, kick }); step(w); setCommand(w, 0, { ...emptyCommand(), aim }); };
const run = (w, s) => { const ev = []; for (let i = 0; i < Math.round(s * 60); i++) { step(w); ev.push(...drainEvents(w)); } return ev; };
const near = (x, y, e = 0.05) => assert.ok(Math.abs(x - y) < e, `${x} is not ${y}`);

test('a kick lands after its wind-up and parts two free suits at KICK.speed, half each', () => {
  const { w, a, b } = room(); press(w, 1); assert.equal(a.windup.act, 'kick'); assert.equal(b.vel.length(), 0);
  const ev = run(w, KICK.windup[0] + 0.05), k = ev.find(e => e.type === 'kick'); assert.equal(k.off, b.id); assert.equal(k.feet, 1);
  near(a.vel.z - b.vel.z, KICK.speed[0], 0.2); near(a.vel.z + b.vel.z, 0, 1e-6);
});
test('held, the same press becomes a kick with both feet, later and harder', () => {
  const { w, a, b } = room(); press(w, 1); run(w, 0.08); press(w, 2); assert.equal(a.windup.act, 'kick2'); run(w, 0.1); assert.equal(b.vel.length(), 0, 'not yet');
  const ev = run(w, KICK.windup[1]), all = ev.filter(e => e.type === 'kick'); assert.equal(all.length, 1); assert.equal(all[0].feet, 2); near(a.vel.z - b.vel.z, KICK.speed[1], 0.3);
});
test('one who gets out of reach before it lands is not touched, and one behind you never is', () => {
  const { w, a, b } = room(); press(w, 1); b.vel.set(0, 0, -9); const ev = run(w, 0.4); assert.equal(ev.find(e => e.type === 'kick').off, -1); near(b.vel.z, -9, 0.01); assert.equal(a.vel.length(), 0);
  const r = room(); press(r.w, 1, [0, 0, 1]); run(r.w, 0.4); assert.equal(r.b.vel.length(), 0);
});
test('frozen legs do not kick, and freezing them calls off one on its way', () => {
  const { w, a, b } = room(); freezePart(a, 'legs', null); press(w, 1); assert.equal(a.windup, null);
  const r = room(); press(r.w, 2); freezePart(r.a, 'legs', null); const ev = run(r.w, 0.6); assert.ok(!ev.some(e => e.type === 'kick')); assert.equal(r.b.vel.length(), 0); assert.equal(b.vel.length(), 0);
});
test('a frozen body flies from a kick too, and one kicked off its middle turns', () => {
  const { w, b } = room(); freezePart(b, 'torso', null); b.vel.set(0, 0, 0); press(w, 2, V3(0, -0.25, -1).normalize().toArray()); run(w, 0.5); assert.ok(b.vel.z < -5, `${b.vel.z}`); assert.ok(b.spin.length() > 0.1);
});
test('a kick at nobody and nothing moves nobody, and a kick at a wall in front bounces you off it', () => {
  const { w, a } = room(20); press(w, 1); run(w, 0.4); assert.equal(a.vel.length(), 0);
  const r = room(20); let y = 0; while (y < 80) { y += 0.25; r.a.pos.set(0, -y, 0); r.a.vel.set(0, 0, 0); step(r.w); if (r.a.contact) break; } r.a.vel.set(0, 0, 0); r.a.grab = false; drainEvents(r.w);
  press(r.w, 2, [0, -1, 0]); const k = run(r.w, 0.5).find(e => e.type === 'kick'); assert.ok(k.wall); assert.ok(r.a.vel.y > 5, `${r.a.vel.y}`);
});
test('any kick on the wire that is not 1 or 2 is no kick, and a mirror is told of one on its way', () => {
  for (const k of [3, -1, true, '2', null, NaN]) assert.equal(sanitizeCommand({ kick: k }).kick, 0); assert.equal(sanitizeCommand({ kick: 2 }).kick, 2);
  const { w, a } = room(); press(w, 2); const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w)))); assert.equal(m.soldiers[a.id].windup.act, 'kick2');
});
test('the same kicks give the same world', () => { const go = () => { const { w } = room(); press(w, 1); run(w, 0.1); press(w, 2); run(w, 1.5); press(w, 1); run(w, 0.5); return stateHash(w); }; assert.equal(go(), go()); });
