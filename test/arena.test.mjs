// Arena modes, the ice blade, and the physics that trades momentum between bodies.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld as newWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, bind, outcome, isActive, STEP, R, BLADE, FLAG, GATE_Z, MODES, HORDE_POOL, REVIVE_TIME, LIMB_THAW, TUNE, ARC, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { createGameServer } from '../server/app.mjs';
import { run, wsClient } from './helpers.mjs';

// these rules were written against the cube's flat walls; a test of another room says so
const createWorld = (o = {}) => newWorld({ map: 'steel', ...o });

const cmd = (w, id, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, id, c); };
const momentum = (...bodies) => bodies.reduce((p, b) => p.addScaledVector(b.vel, b.mass), V3());
// park two soldiers in the middle of the room, free of every surface and everybody else
function pair(w, gap = 2.6) {
  bind(w); const [a, b] = [w.pilots[0].soldier, w.soldiers.find(s => s.army.side === 1)];
  for (const s of w.soldiers) if (s !== a && s !== b && !s.dormant) s.pos.set(40 + s.id * 3, 50, 0);
  a.pos.set(0, 30, 0); b.pos.set(0, 30, -gap); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0); a.grab = b.grab = false; a.contact = b.contact = null;
  b.ai.think = 99; return [a, b];
}

test('every arena mode builds, plays out all-AI to a result, and replays identically from its seed', () => {
  for (const battle of Object.keys(MODES)) {
    const w = createWorld({ battle, pilots: 0, seed: 5 });
    assert.equal(w.arena, MODES[battle].arena);
    if (battle === 'survival') assert.equal(w.armies[1].soldiers.length, HORDE_POOL);
    run(w, 30); assert.ok(w.soldiers.every(s => Number.isFinite(s.pos.x + s.vel.y + s.q.w)), `${battle}: no NaN`);
    const again = run(createWorld({ battle, pilots: 0, seed: 5 }), 30); assert.equal(stateHash(again), stateHash(w), `${battle}: deterministic`);
  }
});

test('when both sides are past the score at the half-second count, the side ahead wins, and level they play on to the next point', () => {
  for (const [map, battle] of [['sphere', 'tdm'], ['steel', 'duel'], ['dojo', 'tdm']]) {
    const to = MODES[battle].scoreTo, w = newWorld({ map, battle, pilots: 0, seed: 4 }); for (const s of w.soldiers) s.dormant = true; // nobody to score while we count
    w.score = [to, to]; run(w, 1.2); assert.equal(w.result, null, `${map}: level, so nobody has won`);
    w.score = [to, to + 1]; run(w, 0.6); assert.equal(w.result.winner, 1, `${map}: ${w.score.join('-')}`); assert.equal(outcome(w, 0), 'loss');
  }
});

test('a cut freezes the part it lands on, shoves the body, and conserves momentum', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = pair(w); a.vel.x = 2 * ARC.fly; // passing it: weightless, a cut from a standstill only reels
  const p0 = momentum(a, b);
  cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], slash: true }); step(w);
  const ev = drainEvents(w), cut = ev.find(e => e.type === 'cut');
  assert.ok(cut && cut.id === b.id, 'the cut landed on the body in front');
  assert.ok(b.fr[cut.part] || b.full, `the ${cut.part} froze`);
  assert.ok(b.vel.z < -1 && a.vel.z > 1, 'they are shoved apart');
  assert.ok(momentum(a, b).distanceTo(p0) < 1e-6, 'momentum conserved');
  cmd(w, 0, { aim: [0, 0, -1], slash: true }); step(w);
  assert.ok(!drainEvents(w).some(e => e.type === 'slash'), 'a cut has a cooldown');
});

test('guns only: nobody is told off for a blade they never had', () => {
  const w = createWorld({ battle: 'duel', seats: [0], arms: 'guns' }); pair(w, 14); drainEvents(w);
  cmd(w, 0, { slash: true }); step(w); cmd(w, 0, { throw: true }); step(w);
  assert.ok(!drainEvents(w).some(e => e.type === 'deny'));
});

test('a thrown blade recoils the thrower, flies straight, freezes what it hits, and stays in the suit', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = pair(w, 14);
  cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], throw: true }); step(w);
  assert.equal(a.blade, false); assert.equal(w.blades.length, 1);
  const bl = w.blades[0]; assert.ok(Math.abs(a.vel.z - BLADE.speed * BLADE.mass / a.mass) < 1e-6, `recoil: ${a.vel.z}`);
  assert.ok(Math.abs(a.mass * a.vel.z + BLADE.mass * bl.vel.z) < 1e-6, 'thrower + blade momentum is zero, as it was');
  let hit = null; run(w, 1, () => { for (const e of drainEvents(w)) if (e.type === 'bladehit') hit = e; });
  assert.ok(hit && hit.id === b.id, 'it hit the target 14 m away');
  assert.ok(b.fr[hit.part] || b.full); assert.equal(w.blades.length, 1); assert.equal(w.blades[0].state, 'in', 'it is in the suit'); assert.ok(hit.stuck);
  run(w, 1); assert.ok(w.blades[0].pos.distanceTo(b.pos) < R, 'and goes where the suit goes');
  cmd(w, 0, { throw: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'deny'), 'nothing left to throw');
  cmd(w, 0, { slash: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'deny'), 'nothing to cut with either');
});

// a throw from 14 m at the height that lands on the legs: under the body's middle, inside its radius
function legShot(w) { const [a, b] = pair(w, 14); b.pos.y = a.pos.y + 0.25 + 0.6; b.ai.cmd.q = [0, 0, 0, 1]; cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], throw: true }); run(w, 1); return [a, b]; }

test('a blade in the legs keeps them frozen until the suit is issued again, and is left where the old suit was', () => {
  const w = createWorld({ battle: 'duel', seats: [0], botRespawn: MODES.duel.respawn }); const [, b] = legShot(w);
  assert.equal(w.blades[0].state, 'in'); assert.equal(w.blades[0].part, 'legs'); assert.ok(b.fr.legs && !b.full);
  run(w, LIMB_THAW + 2); assert.ok(b.fr.legs, 'no thaw with the blade in'); assert.ok(b.spiked);
  bind(w); freezePart(b, 'torso', null); const was = b.pos.clone(); let left = null; run(w, MODES.duel.respawn + 1, () => { if (!left && w.blades[0].state === 'loose') left = w.blades[0].pos.clone(); if (b.full) was.copy(b.pos); });
  assert.ok(!b.full && !b.fr.legs && !b.spiked, 'the new suit has its legs');
  assert.equal(w.blades[0].state, 'loose'); assert.ok(left.distanceTo(was) < 1.5, 'the blade stayed behind');
});

test('a blade in a frozen suit is taken by touching the body, and not out of a living one', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = legShot(w); drainEvents(w);
  a.pos.copy(b.pos).add(V3(0, 0, 1.5)); a.vel.set(0, 0, 0); run(w, 0.2); assert.equal(a.blade, false, 'the suit is alive: it keeps it');
  bind(w); freezePart(b, 'torso', null); a.pos.copy(b.pos).add(V3(0, 0, 1.5)); step(w);
  // (its own blade, on its back, goes first: one a tick)
  step(w); assert.ok(a.blade); assert.ok(drainEvents(w).some(e => e.type === 'pickup' && e.from === b.id));
});

test('two free hands stop a throw from in front, keep it with no blade of their own, and do nothing for a back', () => {
  for (const [facing, own, want] of [[1, false, 'kept'], [1, true, 'aside'], [-1, false, 'hit']]) {
    const w = createWorld({ battle: 'duel', seats: [0] }); const [, b] = pair(w, 14);
    b.stowed = true; b.hand = null; b.blade = own; b.ai.cmd.q = facing > 0 ? [0, 1, 0, 0] : [0, 0, 0, 1]; b.ai.cmd.stow = false; b.ai.cmd.fire = false; // (a camera's quaternion: turned half round, it looks along +Z, at the thrower)
    cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], throw: true }); const ev = []; run(w, 1, () => ev.push(...drainEvents(w)));
    const caught = ev.some(e => e.type === 'catch');
    if (want === 'hit') { assert.ok(!caught && b.full, 'in the back: it lands'); continue; }
    assert.ok(caught && !b.full && !b.fr.torso, `${want}: nothing froze`);
    if (want === 'kept') { assert.ok(b.blade); assert.equal(w.blades.length, 0); } else assert.equal(w.blades[0].state, 'loose');
  }
});

test('a blade in a suit crosses the wire and rides the mirror\'s body', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [, b] = legShot(w);
  const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  const bl = m.blades[0]; assert.equal(bl.state, 'in'); assert.equal(bl.in.id, b.id); assert.equal(bl.part, 'legs');
  // (the seat is in the suit's own drawn frame: how a live suit is tumbling a mirror works out for itself, and the blade turns with it)
  assert.ok(bl.off.distanceTo(w.blades[0].off) < 0.01 && bl.ldir.distanceTo(w.blades[0].ldir) < 0.01); assert.ok(bl.pos.distanceTo(w.blades[0].pos) < 0.25, `${bl.pos.distanceTo(w.blades[0].pos)}`);
});

test('a thrown blade that misses sticks in the steel and stays there', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a] = pair(w);
  cmd(w, 0, { aim: [0, 1, 0], q: [0, 1, 0, 0], throw: true }); run(w, 2);
  assert.equal(w.blades.length, 1); assert.equal(w.blades[0].state, 'stuck'); assert.ok(w.blades[0].pos.y > 59, 'in the ceiling');
  assert.equal(a.blade, false);
});

test('two frozen bodies collide: momentum conserved, and an off-centre hit sets them tumbling', () => {
  const w = createWorld({ battle: 'duel', pilots: 0 }); bind(w);
  const [a, b] = w.soldiers; for (const s of [a, b]) { freezePart(s, 'torso', null); s.grab = false; s.contact = null; s.spin.set(0, 0, 0); s.respawnAt = null; }
  a.pos.set(0, 0, 10); b.pos.set(0.5, 0.35, 14); a.vel.set(0, 0, 6); b.vel.set(0, 0, -2);
  const p0 = momentum(a, b);
  run(w, 1); drainEvents(w);
  assert.ok(momentum(a, b).distanceTo(p0) < 1e-6, 'linear momentum conserved');
  assert.ok(b.vel.z > -2 + 1 && a.vel.z < 6 - 1, 'they traded velocity');
  assert.ok(a.spin.length() > 0.05 && b.spin.length() > 0.05, `they tumble: ${a.spin.length().toFixed(2)}, ${b.spin.length().toFixed(2)}`);
});

test('catching a drifting frozen body: you share its momentum, carry it, and push off it', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = pair(w, 2.4);
  freezePart(b, 'torso', null); b.respawnAt = null; b.vel.set(0, 0, 4); b.grab = false;
  const p0 = momentum(a, b);
  cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], grab: true }); step(w);
  assert.equal(a.hold, b, 'caught it'); assert.ok(momentum(a, b).distanceTo(p0) < 1e-6, 'momentum shared, not created');
  assert.ok(Math.abs(a.vel.z - 2) < 0.01 && Math.abs(b.vel.z - 2) < 0.01, 'one velocity for both: (72 x 0 + 72 x 4) / 144');
  run(w, 0.5, () => cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], grab: true }));
  assert.equal(a.hold, b, 'still carrying');
  cmd(w, 0, { aim: [0, 0, 1], q: [0, 1, 0, 0], grab: false, push: { dir: [0, 0, 1], power: 1 } }); step(w);
  assert.equal(a.hold, null, 'a push off the carried body lets go of it');
  assert.ok(a.vel.z > 2 && b.vel.z < 2, 'and sends you apart');
});

test('duel: a freeze scores, the suit thaws back at its gate after the respawn time, with a moment of grace', () => {
  const w = createWorld({ battle: 'duel', seats: [0], botRespawn: MODES.duel.respawn }); bind(w); // (the bot back after the mode's respawn, as a pilot is: BOT_RESPAWN.out otherwise)
  const me = w.pilots[0].soldier, foe = w.soldiers.find(s => s.army.side === 1);
  foe.pos.set(5, 5, 5); freezePart(foe, 'torso', me);
  assert.deepEqual(w.score, [1, 0]); assert.ok(foe.respawnAt > w.time);
  run(w, MODES.duel.respawn + 0.2);
  assert.ok(isActive(foe), 'thawed'); assert.ok(Math.abs(foe.pos.z - GATE_Z[1]) < 2, 'back at its own gate'); assert.equal(foe.blade, true, 'with a new blade');
  assert.equal(freezePart(foe, 'torso', me), false, 'spawn grace absorbs the first hit');
  for (let i = 0; i < 4; i++) { foe.shieldT = -99; freezePart(foe, 'torso', me); run(w, MODES.duel.respawn + 0.2); }
  run(w, 1); assert.equal(outcome(w, 0), 'win'); assert.equal(w.result.how, 'score');
});

test('arena: frozen legs thaw on their own, so nobody is stranded', () => {
  const w = createWorld({ battle: 'tdm', seats: [0] }); bind(w); const me = w.pilots[0].soldier;
  freezePart(me, 'legs', null); assert.ok(me.fr.legs);
  run(w, LIMB_THAW + 0.5); assert.ok(!me.fr.legs);
});

test('capture the flag: take it, carry it home, capture; a frozen carrier drops it; the owners send it home; a thrown flag recoils', () => {
  const w = createWorld({ battle: 'ctf', seats: [0] }); bind(w);
  const me = w.pilots[0].soldier, theirs = w.flags[1], mine = w.flags[0];
  me.pos.copy(theirs.home); me.grab = false; me.contact = null; me.vel.set(0, 0, 0); step(w);
  assert.equal(theirs.state, 'carried'); assert.equal(theirs.carrier, me); assert.equal(me.load, FLAG.mass);
  me.pos.copy(mine.home); step(w);
  assert.deepEqual(w.score, [1, 0]); assert.equal(theirs.state, 'home', 'the captured flag goes home');
  // take it again, get frozen: it drops and drifts
  me.pos.copy(theirs.home); step(w); assert.equal(theirs.carrier, me);
  me.vel.set(0, 3, 0); freezePart(me, 'torso', null); step(w);
  assert.equal(theirs.state, 'loose'); assert.ok(theirs.vel.y > 2, 'it keeps the carrier\'s velocity');
  const owner = w.soldiers.find(s => s.army.side === 1 && isActive(s)); owner.pos.copy(theirs.pos); step(w);
  assert.equal(theirs.state, 'home', 'an owner touching it sends it home');
  // a throw: 8 kg one way, the carrier the other
  const w2 = createWorld({ battle: 'ctf', seats: [0] }); bind(w2); const c = w2.pilots[0].soldier;
  c.pos.copy(w2.flags[1].home); c.grab = false; c.contact = null; c.vel.set(0, 0, 0); step(w2);
  cmd(w2, 0, { aim: [0, 0, 1], q: [0, 1, 0, 0], throw: true }); step(w2);
  const f = w2.flags[1]; assert.equal(f.state, 'loose');
  assert.ok(Math.abs(c.mass * c.vel.z + FLAG.mass * f.vel.z) < 0.5, 'carrier and flag momentum still sum to nothing');
  assert.ok(c.vel.z < -1, `the thrower drifts back: ${c.vel.z.toFixed(2)} m/s`);
});

test('Dead Orbit: waves crawl out of the vents, a teammate thaws you, a cleared wave thaws everyone, all frozen is overrun', () => {
  const w = createWorld({ battle: 'survival', seats: [0] }); bind(w);
  const survivors = w.armies[0].soldiers, me = w.pilots[0].soldier, horde = w.armies[1].soldiers;
  assert.ok(horde.every(s => s.dormant), 'the pool sleeps until a wave');
  run(w, 8); assert.equal(w.sv.wave, 1); assert.ok(horde.some(s => !s.dormant), 'wave 1 is out');
  // thaw a frozen teammate by holding on beside them
  const mate = survivors.find(s => s !== me); freezePart(mate, 'torso', null);
  me.pos.copy(mate.pos).add(V3(0, 2, 0)); me.vel.set(0, 0, 0);
  run(w, REVIVE_TIME + 0.3, () => { me.pos.copy(mate.pos).add(V3(0, 2, 0)); cmd(w, 0, { grab: true }); });
  assert.ok(isActive(mate), 'thawed by a teammate');
  // shatter the wave: the next one comes, and everyone thaws
  freezePart(mate, 'torso', null);
  for (const z of horde) if (!z.dormant) freezePart(z, 'head', me);
  w.sv.queue = 0; run(w, 2);
  assert.equal(w.sv.phase, 'break'); assert.ok(isActive(mate), 'the end of a wave thaws everyone');
  assert.ok(horde.every(s => s.dormant), 'shattered Drifters go back to the pool');
  for (const s of survivors) freezePart(s, 'torso', null);
  run(w, 1); assert.equal(w.result && w.result.how, 'overrun'); assert.equal(outcome(w, 1), 'win');
});

test('Dead Orbit: a player can join the Drift, with claws on the trigger', () => {
  const w = createWorld({ battle: 'survival', seats: [1] }); bind(w);
  const me = w.pilots[0].soldier; assert.ok(me.zombie && !me.dormant && isActive(me), 'a Drifter of your own, out of a vent');
  const prey = w.armies[0].soldiers[0]; me.pos.copy(prey.pos).add(V3(0, 0, 2.4)); me.grab = false; me.contact = null; prey.shieldT = -99;
  cmd(w, 0, { aim: [0, 0, -1], q: [0, 1, 0, 0], fire: true }); step(w);
  const ev = drainEvents(w); assert.ok(ev.some(e => e.type === 'cut' && e.claw && e.id === prey.id), 'fire is a claw');
  assert.ok(!ev.some(e => e.type === 'shot'), 'the Drift has no gun');
});

test('an arena snapshot rebuilds the same score, flags, blades and frozen spin in a mirror', () => {
  const w = createWorld({ battle: 'ctf', pilots: 0, seed: 9 }); run(w, 40);
  const m = createMirror(worldConfig(w)); applySnapshot(m, encodeSnapshot(w), 0);
  assert.deepEqual(m.score, w.score); assert.equal(m.soldiers.length, w.soldiers.length);
  m.flags.forEach((f, i) => { assert.equal(f.state, w.flags[i].state); assert.ok((f.netPos || f.pos).distanceTo(w.flags[i].pos) < 0.01); });
  assert.equal(m.blades.length, w.blades.length);
  w.soldiers.forEach((s, i) => { assert.equal(m.soldiers[i].full, s.full); assert.equal(m.soldiers[i].blade, s.blade); assert.ok(m.soldiers[i].spin.distanceTo(s.spin) < 0.01); });
  const sw = createWorld({ battle: 'survival', pilots: 0, seed: 9 }); run(sw, 30);
  const sm = createMirror(worldConfig(sw)); applySnapshot(sm, encodeSnapshot(sw), 0);
  assert.equal(sm.sv.wave, sw.sv.wave); assert.equal(sm.soldiers.filter(s => s.dormant).length, sw.soldiers.filter(s => s.dormant).length);
});

test('rooms: a duel seats one per side and turns a third away; Dead Orbit lets you pick the Drift; a big team grows the arena', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const client = () => wsClient(port);
  const [a, b, c] = [client(), client(), client()]; await Promise.all([a.open, b.open, c.open]);
  for (const x of [a, b, c]) await x.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 'duel' }); const room = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code: room.code }); const two = await b.next(m => m.t === 'room' && m.players.length === 2);
  assert.deepEqual(two.players.map(p => p.side).sort(), [0, 1]);
  c.send({ t: 'join', code: room.code }); const err = await c.next(m => m.t === 'error'); assert.match(err.msg, /full/);
  a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'); assert.equal(sa.config.battle, 'duel'); assert.deepEqual(sa.config.team, [1, 1]);
  // Dead Orbit: switch to the Drift in the lobby
  c.send({ t: 'create', battle: 'survival' }); const r2 = await c.next(m => m.t === 'room'); assert.equal(r2.players[0].side, 0, 'newcomers are survivors');
  c.send({ t: 'side', side: 1 }); const r3 = await c.next(m => m.t === 'room' && m.players[0].side === 1); assert.ok(r3);
  c.send({ t: 'start' }); const sc = await c.next(m => m.t === 'start');
  const mirror = createMirror(sc.config); const snap = await c.next(m => m.t === 'snap'); applySnapshot(mirror, snap, 0);
  assert.ok(mirror.pilots[sc.pilot].soldier.zombie, 'seated in the Drift');
  for (const x of [a, b, c]) x.close();
});

// the blade duel: a (the pilot) and b (a bot whose command the test writes) face each other, blades out
function duel(w, gap = 2.6) { const [a, b] = pair(w, gap); a.hand = b.hand = 'blade'; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; return [a, b]; }
const face = { aim: [0, 0, -1], q: [0, 1, 0, 0] };
const types = w => drainEvents(w).map(e => e.type);

test('a guard stops a cut: nobody freezes, both are shoved apart, and the blade is knocked down for a while', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w);
  b.ai.cmd.guard = true; run(w, 0.5); const p0 = momentum(a, b); drainEvents(w); // long past its first moment
  cmd(w, 0, { ...face, slash: true }); step(w);
  const g = drainEvents(w).find(e => e.type === 'guard');
  assert.ok(g && g.id === b.id && g.kind === 'cut' && !g.keen); assert.ok(!b.fr.arms && !b.fr.torso && !b.fr.legs && !b.fr.head, 'nothing froze');
  assert.ok(b.vel.z < -1 && a.vel.z > 1, 'shoved apart'); assert.ok(momentum(a, b).distanceTo(p0) < 1e-6, 'momentum conserved');
  step(w); assert.equal(b.guard, false, 'the guard is down though the button is held'); run(w, 0.7); assert.equal(b.guard, true, 'and comes back');
});

test('a guard just raised parries: the cutter is staggered and cannot cut, and the guard stays up', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w);
  b.ai.cmd.guard = true; step(w); cmd(w, 0, { ...face, slash: true }); step(w);
  assert.ok(drainEvents(w).find(e => e.type === 'guard').keen); assert.ok(a.staggerT > w.time + 0.5 && a.slashCd > 0.7); step(w); assert.equal(b.guard, true);
});

test('a guard stops nothing from behind, and holding or hammering the button opens no window', () => {
  let w = createWorld({ battle: 'duel', seats: [0] }), [a, b] = duel(w); a.vel.x = 2 * ARC.fly;
  b.ai.cmd.aim = [0, 0, -1]; b.ai.cmd.guard = true; step(w); cmd(w, 0, { ...face, slash: true }); step(w);
  assert.ok(types(w).includes('cut'), 'a guard facing away is cut');
  w = createWorld({ battle: 'duel', seats: [0] }); [a, b] = duel(w);
  for (let i = 0; i < 12; i++) { b.ai.cmd.guard = i % 2 === 0; run(w, 0.1); } b.ai.cmd.guard = true; step(w); // up, down, up... and up again
  cmd(w, 0, { ...face, slash: true }); step(w); assert.equal(drainEvents(w).find(e => e.type === 'guard').keen, false);
});

test('a shot into a guard is stopped; into a guard just raised it goes back along the look and freezes the shooter', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w, 12); a.hand = 'gun';
  b.ai.cmd.guard = true; step(w); cmd(w, 0, { ...face, fire: true }); step(w);
  let ev = drainEvents(w); const shots = ev.filter(e => e.type === 'shot');
  assert.ok(ev.find(e => e.type === 'guard' && e.kind === 'shot' && e.keen)); assert.equal(shots.length, 2); assert.ok(shots[0].guarded && shots[1].back && shots[1].id === b.id && shots[1].hit === a.id);
  assert.ok(Object.values(a.fr).some(Boolean) || a.full, 'the shooter froze where it came back'); assert.ok(!Object.values(b.fr).some(Boolean));
});

test('a guard long up only stops a shot, is knocked down by it, and the next shot gets through', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w, 12); a.hand = 'gun';
  b.ai.cmd.guard = true; run(w, 0.5); drainEvents(w); cmd(w, 0, { ...face, fire: true }); step(w);
  assert.equal(drainEvents(w).filter(e => e.type === 'shot').length, 1, 'nothing comes back'); assert.ok(!Object.values(a.fr).some(Boolean) && !Object.values(b.fr).some(Boolean)); step(w); assert.equal(b.guard, false);
  run(w, 0.25); cmd(w, 0, { ...face, fire: true }); step(w); assert.ok(Object.values(b.fr).some(Boolean) || b.full, 'and the next shot gets through');
});

test('guarding, you cannot cut, shoot or throw; and a guard needs the blade in a working hand', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w);
  cmd(w, 0, { ...face, guard: true, slash: true, throw: true }); step(w); assert.equal(a.guard, true); assert.ok(!types(w).some(t => t === 'slash' || t === 'throw')); assert.ok(a.blade);
  a.fr.arms = true; cmd(w, 0, { ...face, guard: true }); step(w); assert.equal(a.guard, false, 'not on frozen arms');
  a.fr.arms = false; a.hand = 'gun'; cmd(w, 0, { ...face, guard: true }); step(w); assert.equal(a.hand, 'blade', 'the guard draws the blade'); assert.equal(a.guard, true);
});

test('two cuts on the same tick clash: nobody freezes, both drift apart, whoever is stepped first', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w); const p0 = momentum(a, b);
  b.ai.cmd.slash = true; cmd(w, 0, { ...face, slash: true }); step(w); const ev = drainEvents(w);
  assert.equal(ev.filter(e => e.type === 'clash').length, 1); assert.equal(ev.filter(e => e.type === 'slash').length, 2); assert.ok(!ev.some(e => e.type === 'cut'));
  assert.ok(!Object.values(a.fr).some(Boolean) && !Object.values(b.fr).some(Boolean)); assert.ok(b.vel.z < -1 && a.vel.z > 1); assert.ok(momentum(a, b).distanceTo(p0) < 1e-6);
  assert.ok(a.slashCd > 0 && b.slashCd > 0, 'both cuts are spent');
});

test('a thrown blade is knocked aside by a guard and pushes the one who stopped it', () => {
  const w = createWorld({ battle: 'duel', seats: [0] }); const [a, b] = duel(w, 10);
  b.ai.cmd.guard = true; cmd(w, 0, { ...face, throw: true }); let g = null; run(w, 1, () => { for (const e of drainEvents(w)) if (e.type === 'guard') g = e; });
  assert.ok(g && g.kind === 'blade'); assert.ok(!Object.values(b.fr).some(Boolean)); assert.equal(w.blades[0].state, 'loose'); assert.ok(b.vel.z < -0.3, `pushed back: ${b.vel.z}`);
});

test('with a wind-up set, a cut that was on its way when the suit froze whole is not made when it thaws', () => {
  const was = TUNE.cutWindup; TUNE.cutWindup = 12;
  try {
    const w = createWorld({ battle: 'duel', seats: [0] }); const [a] = duel(w, 30);
    cmd(w, 0, { ...face, slash: true }); step(w); assert.ok(a.windT >= 0, 'the cut is on its way'); drainEvents(w);
    bind(w); freezePart(a, 'torso', null); let cuts = 0; const count = () => { for (const e of drainEvents(w)) if (e.type === 'slash' && e.id === a.id) cuts++; };
    run(w, MODES.duel.respawn + 1, count); count();
    assert.equal(a.full, false, 'thawed back in'); assert.equal(cuts, 0, 'and it does not cut by itself');
  } finally { TUNE.cutWindup = was; }
});
