// The M24: a bolt-action rifle whose beam goes through frozen suits and locks whole the first live one it meets (weapons.js, combat.fireRay), and the sniper loadout that carries it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, grabBody, bind, m24Spread, LOADOUTS, M24, FIRE_CD, EYE, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, PROTOCOL } from '../src/net/protocol.js';
import { aiAim } from '../src/sim/combat.js';
import { run } from './helpers.mjs';

// an empty steel room: the pilot `a` at the middle looking down -z, `b` and `c` of the other side standing still wherever a test puts them, everyone else asleep far away
function room(arms = 'sniper') {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3, arms }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, [b, c] = w.soldiers.filter(s => s.army.side === 1);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; if (s !== a && s !== b && s !== c) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.pos.set(0, 0, 0); b.pos.set(0, 0, -12); c.pos.set(30, 0, 0); for (const s of [b, c]) { s.ai.cmd.q = [0, 1, 0, 0]; s.ai.cmd.aim = [0, 0, 1]; }
  return { w, a, b, c };
}
// the pilot's command: looking from its eye at a point, and whatever else
const at = (w, a, p, extra = {}) => { const d = V3(...p).sub(V3().copy(a.pos).addScaledVector(V3(0, 1, 0), EYE)).normalize(); setCommand(w, 0, { ...emptyCommand(), trim: false, q: [0, 1, 0, 0], aim: d.toArray(), ...extra }); };
// (on frozen legs a shooter is braced, and a braced M24 has no spread: the beam goes where the test points it)
const rest = a => { a.fr.legs = true; a.hitT = 1e9; };
const shots = w => drainEvents(w).filter(e => e.type === 'shot');

test('the sniper loadout carries an M24 and a blade, with the M24 in hand', () => {
  assert.deepEqual(LOADOUTS.sniper, { name: 'Sniper', carries: ['m24', 'blade'], hand: 'm24' });
  const { a } = room(); assert.equal(a.hand, 'm24'); assert.equal(a.blade, true);
});

test('an M24 locks a suit whole when it hits it on the legs', () => {
  const { w, a, b } = room(); rest(a);
  at(w, a, [0, -0.6, -12], { fire: true }); step(w);
  const [e] = shots(w); assert.equal(e.part, 'legs'); assert.equal(e.hit, b.id); assert.equal(e.full, true); assert.equal(e.absorbed, false); assert.equal(e.weapon, 'm24'); assert.deepEqual(e.through, []);
  assert.equal(b.full, true); assert.equal(a.kills, 1);
});

test('an M24 locks a soldier through his own frozen, tucked legs, which stop a flash gun', () => {
  for (const arms of ['standard', 'sniper']) {
    const { w, a, b } = room(arms); rest(a); freezePart(b, 'legs', null); b.ai.cmd.tuck = true; step(w); drainEvents(w);
    at(w, a, [0, 0, -12], { fire: true }); step(w);
    const [e] = shots(w); assert.equal(e.part, 'legs', arms); assert.equal(e.absorbed, arms === 'standard'); assert.equal(b.full, arms === 'sniper');
  }
});

test('an M24 passes through a frozen suit and locks the live one behind it, and the shot names the frozen suit it passed', () => {
  const { w, a, b, c } = room(); rest(a); c.pos.set(0, 0, -6); freezePart(c, 'torso', null); drainEvents(w);
  at(w, a, [0, 0, -12], { fire: true }); step(w);
  const [e] = shots(w); assert.equal(e.hit, b.id); assert.deepEqual(e.through, [c.id]); assert.ok(e.to[2] < -10, 'the beam ends at the live suit'); assert.equal(b.full, true);
});

test('an M24 that meets only frozen suits goes on to the wall', () => {
  const { w, a, b } = room(); rest(a); freezePart(b, 'torso', null); drainEvents(w);
  at(w, a, [0, 0, -12], { fire: true }); step(w);
  const [e] = shots(w); assert.equal(e.hit, -1); assert.deepEqual(e.through, [b.id]); assert.ok(e.to[2] < -59);
});

test('a star stops an M24 as it stops any shot', () => {
  const { w, a, b } = room(); rest(a); const c = V3(0, 0, -6), h = V3(2, 2, 1); w.stars = [{ i: 0, c, h, min: c.clone().sub(h), max: c.clone().add(h) }];
  at(w, a, [0, 0, -12], { fire: true }); step(w);
  const [e] = shots(w); assert.equal(e.hit, -1); assert.ok(Math.abs(e.to[2] + 5) < 0.01, 'the beam ends on the star'); assert.equal(b.full, false);
});

test('a raised blade that covers the hit stops an M24, and a guard just raised sends it back as an M24 beam that locks the shooter', () => {
  let { w, a, b } = room(); rest(a); b.ai.cmd.guard = true; run(w, 0.5); drainEvents(w);
  at(w, a, [0, 0, -12], { fire: true }); step(w);
  let ev = shots(w); assert.equal(ev.length, 1); assert.equal(ev[0].guarded, true); assert.equal(ev[0].weapon, 'm24'); assert.equal(b.full, false); assert.ok(!Object.values(b.fr).some(Boolean));
  ({ w, a, b } = room()); rest(a); b.ai.cmd.guard = true; step(w);
  at(w, a, [0, 0, -12], { fire: true }); step(w);
  ev = shots(w); assert.equal(ev.length, 2); assert.ok(ev[1].back && ev[1].weapon === 'm24' && ev[1].id === b.id && ev[1].hit === a.id); assert.equal(a.full, true, 'whatever part it came back to');
});

test('the spawn grace absorbs an M24 and a chest plate takes it and cracks', () => {
  let { w, a, b } = room(); rest(a); b.shieldT = 1e9;
  at(w, a, [0, -0.6, -12], { fire: true }); step(w); assert.equal(shots(w)[0].absorbed, true); assert.equal(b.full, false);
  ({ w, a, b } = room()); rest(a); b.armor = 1;
  at(w, a, [0, -0.6, -12], { fire: true }); step(w);
  const ev = drainEvents(w); assert.ok(ev.find(e => e.type === 'crack' && e.id === b.id)); assert.equal(b.armor, 0); assert.equal(b.full, false);
});

test('an M24 cannot fire again for 1.5 seconds', () => {
  const { w, a } = room(); rest(a); assert.equal(M24.cd, 1.5); let n = 0;
  run(w, 1.45, () => at(w, a, [0, 30, -12], { fire: true })); n += shots(w).length; assert.equal(n, 1, 'one shot in the first 1.45 s of a held trigger');
  run(w, 0.15, () => at(w, a, [0, 30, -12], { fire: true })); n += shots(w).length; assert.equal(n, 2, 'and the second once the bolt is worked');
});

test('a braced M24 has no spread, a flying one a wide one, and it kicks a shooter who holds nothing 0.8 m/s back along the shot', () => {
  const { w, a } = room(); assert.ok(m24Spread(w, a) >= 0.6); a.vel.set(5, 0, 0); assert.ok(Math.abs(m24Spread(w, a) - 1.6) < 1e-9, '0.6 and 0.2 for each m/s'); a.vel.set(0, 0, 0);
  at(w, a, [0, EYE, -12], { fire: true }); step(w); const [e] = shots(w), d = V3(...e.to).sub(V3(...e.from)).normalize();
  assert.ok(Math.abs(a.vel.length() - M24.recoil) < 1e-9); assert.ok(a.vel.clone().normalize().dot(d) < -0.999999, 'back along the beam');
  const r = room(); rest(r.a); assert.equal(m24Spread(r.w, r.a), 0); r.a.grab = true; r.a.contact = { n: V3(0, 0, 1), kind: 'wall', star: null };
  at(r.w, r.a, [0, EYE, -12], { fire: true }); const before = r.a.vel.clone(); step(r.w);
  const [s] = shots(r.w); assert.ok(Math.abs(s.to[0]) < 1e-6 && Math.abs(s.to[1] - EYE) < 1e-6, 'dead straight'); assert.ok(r.a.vel.distanceTo(before) < 1e-9, 'and a shooter holding on is not moved');
});

test('a flash-gun shot is the event it always was, with no new keys', () => {
  const { w, a, b } = room('standard'); rest(a);
  at(w, a, [0, 0, -12], { fire: true }); step(w);
  const [e] = shots(w); assert.deepEqual(Object.keys(e), ['type', 't', 'id', 'army', 'from', 'to', 'hit', 'part', 'absorbed', 'full']); assert.equal(e.hit, b.id); assert.equal(a.fireCd, FIRE_CD);
});

test('the swap key goes from the M24 to the blade and back, and only the blade counts as a draw', () => {
  const { w, a } = room();
  at(w, a, [0, 0, -12], { swap: true }); step(w); assert.equal(a.hand, 'blade'); assert.equal(w.pilots[0].stats.draws, 1);
  at(w, a, [0, 0, -12], { swap: true }); step(w); assert.equal(a.hand, 'm24'); assert.equal(w.pilots[0].stats.draws, 1);
  at(w, a, [0, 0, -12], { throw: true }); step(w); assert.equal(a.blade, false); assert.equal(a.hand, 'm24', 'the blade thrown, the rifle stays in hand');
});

test('a mirror shows the M24 in a soldier\'s hand, since protocol 15', () => {
  const { w, a } = room(); assert.ok(PROTOCOL >= 15);
  const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); bind(w);
  assert.equal(m.soldiers[a.id].hand, 'm24');
  at(w, a, [0, 0, -12], { swap: true }); step(w); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0.05); assert.equal(m.soldiers[a.id].hand, 'blade');
});

test('a bot holding an M24 fires it', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, map: 'steel', seed: 5, arms: 'sniper' }); let fired = null;
  for (let i = 0; i < 60 * 40 && !fired; i++) { step(w); fired = drainEvents(w).find(e => e.type === 'shot' && e.weapon === 'm24') || null; }
  assert.ok(fired, 'an M24 shot within 40 s of a bot fight');
});

test('a sniper world replays to the same hash from its seed and its command log', () => {
  const play = () => { const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 11, arms: 'sniper' }); const a = w.pilots[0].soldier;
    for (let i = 0; i < 600; i++) { const k = i * 0.01; setCommand(w, 0, { ...emptyCommand(), q: [0, 1, 0, 0], aim: [Math.sin(k), 0.1, -Math.cos(k)], fire: i % 7 === 0, swap: i === 300 || i === 330, push: i === 20 ? { dir: [0, 0, -1], power: 0.8 } : null }); step(w); }
    return [stateHash(w), a.shots]; };
  const [h1, n1] = play(), [h2, n2] = play(); assert.equal(h1, h2); assert.equal(n1, n2); assert.ok(n1 >= 3, 'the pilot fired');
});

// taken on main before the new weapons were written: a battle that carries neither is the battle it was
test('a standard world hashes over 600 ticks of bot play as it did before the new weapons', () => {
  const hash = cfg => { const w = createWorld(cfg); for (let i = 0; i < 600; i++) step(w); return [stateHash(w), Object.keys(encodeSnapshot(w)).sort().join()]; };
  const keys = 'arena,blades,called,gates,mop,pilots,result,s,tick,time';
  assert.deepEqual(hash({ battle: 0, pilots: 0, seed: 7 }), ['e6a0cc22', keys]);
  assert.deepEqual(hash({ battle: 0, pilots: 0, seed: 7, arms: 'blades' }), ['08eba7a6', keys]);
  assert.equal(hash({ battle: 'tdm', team: 6, pilots: 0, seed: 7 })[0], '3bc397a4'); // (taken again when the one sword became a 1 m blade 0.75 m from the shoulder and its swing went wide, 110 degrees: it was 9dbf0b9d) (six a side: the team fight's size when this was taken. Taken again when a hand came to refuse a catch it could not hold (catchLoad): it was 43112bad. Taken again when a grip that ends came to let the two go with the angular momentum it held and a clinch that runs out to shove nobody apart: it was 8b07fa68. Taken again when a grip came to close on the drawn suit and slip under more than a hand holds: it was 300ba4d4. Taken again when a grip came to join the two suits at the hand (physics.holdStep): it was 2496c357. Taken again when a weightless cut from a standstill or a grip came to reel and not freeze (ARC.fly): it was b6a1487e. Taken again when tucked legs came to cover a cone, constants.TUCK, and not the whole front: it was a7a2d4a9; and when a shot they stop came to shove their holder: it was 52ab5269. taken again when every shot came to kick the body it hits, constants.SHOT: it was 24194605. taken again when a frozen suit's turn came to be capped (SPIN.frozen) and a frozen bot to stay out 20 s (BOT_RESPAWN.out): it was 86b20da7) (Taken again when a thrown blade came to weigh 5 kg, BLADE.mass: it was 3bcd8e0e)
  assert.equal(hash({ battle: 'duel', map: 'forest', pilots: 0, seed: 7, giants: true })[0], 'd56cdceb'); // (taken again when the one sword became a 1 m blade 0.75 m from the shoulder and its swing went wide, 110 degrees: it was 724256e0; the roll went and the walk with the guard up slowed the same day)
});

test('an M24 shoots past the frozen body its shooter carries, as a flash gun does, and does not name it', () => {
  const { w, a, b, c } = room(); rest(a); c.pos.set(0, EYE, -2.2); freezePart(c, 'torso', null); assert.ok(grabBody(a, c)); drainEvents(w);
  at(w, a, [0, EYE, -12], { fire: true, grab: true }); step(w);
  const [e] = shots(w); assert.equal(a.hold, c, 'still carried'); assert.equal(e.hit, b.id); assert.deepEqual(e.through, []); assert.equal(b.full, true);
});

test('with the blade stowed and then thrown, what comes back out of the sniper\'s clip is the M24', () => {
  const { w, a } = room();
  at(w, a, [0, 0, -12], { swap: true }); step(w); at(w, a, [0, 30, -12], { stow: true }); step(w); assert.equal(a.stowed, true); assert.equal(a.handWas, 'blade');
  at(w, a, [0, 30, -12], { throw: true }); step(w); assert.equal(a.blade, false); assert.equal(a.hand, null, 'the hands stay free'); assert.equal(a.handWas, 'm24');
  at(w, a, [0, 30, -12], { stow: true }); step(w); assert.equal(a.hand, 'm24'); assert.equal(a.stowed, false);
});

// a bot `s` with two of its own side in front of it and an enemy beyond: whether it would shoot
function lineUp(arms) {
  const w = createWorld({ battle: 'tdm', pilots: 0, map: 'steel', seed: 3, arms }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const [s, f1, f2] = w.soldiers.filter(m => m.army.side === 0), t = w.soldiers.find(m => m.army.side === 1);
  for (const m of w.soldiers) { m.grab = false; m.contact = null; m.vel.set(0, 0, 0); m.shieldT = -9; if (![s, f1, f2, t].includes(m)) { m.dormant = true; m.pos.set(500, 500, 500); } }
  s.pos.set(0, -EYE, 0); f1.pos.set(0, 0, -2.2); f2.pos.set(30, 0, 0); t.pos.set(0, 0, -10);
  const fires = () => { let n = 0; for (let i = 0; i < 40; i++) { bind(w); if (aiAim(s, t, { aim: [0, 0, -1], fire: false })) n++; } return n; };
  return { w, s, f1, f2, t, fires };
}
test('a bot with an M24 does not hold its fire behind a frozen friend, and holds it for a live friend behind a frozen suit', () => {
  let r = lineUp('sniper'); assert.equal(r.fires(), 0, 'a live friend in the line: no shot');
  freezePart(r.f1, 'torso', null); assert.equal(r.fires(), 40, 'frozen, the beam goes through him');
  r.f2.pos.set(0, 0, -4.6); assert.equal(r.fires(), 0, 'a live friend behind the frozen one: no shot');
  r = lineUp('standard'); freezePart(r.f1, 'torso', null); assert.equal(r.fires(), 0, 'a flash gun is as it was: it holds for a friend in the line, frozen or not');
});
