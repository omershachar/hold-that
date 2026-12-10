// Freeze grenades: thrown with the trigger, a thing in the room until the fuse ends or a suit is touched, and a burst that freezes by distance (grenade.js), with the grenadier loadout and the wire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, grabBody, setPilotConnected, nextWeapon, bind, LOADOUTS, GRENADE, BLADE, R, EYE, STEP, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, advanceMirror, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { run, stillBots } from './helpers.mjs';

// an empty steel room: the pilot `a` at the middle looking down -z, four of the other side standing still wherever a test puts them, everyone else asleep far away
function room(o = {}) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3, arms: 'grenadier', ...o }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, others = w.soldiers.filter(s => s.army.side === 1).slice(0, 4);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; if (s !== a && !others.includes(s)) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.pos.set(0, 0, 0); others.forEach((s, i) => { s.pos.set(30, 10 * i, 30); s.ai.cmd.q = [0, 1, 0, 0]; s.ai.cmd.aim = [0, 0, 1]; });
  return { w, a, others };
}
const look = (w, aim, extra = {}) => setCommand(w, 0, { ...emptyCommand(), trim: false, q: [0, 1, 0, 0], aim, ...extra });
// the swap key twice: gun, blade, grenade
const inHand = (w, a) => { look(w, [0, 0, -1], { swap: true }); step(w); look(w, [0, 0, -1], { swap: true }); step(w); assert.equal(a.hand, 'grenade'); drainEvents(w); };
const frozen = s => Object.values(s.fr).filter(Boolean).length;
const untilBurst = w => { for (let i = 0; i < 600; i++) { step(w); const ev = drainEvents(w), b = ev.find(e => e.type === 'burst'); if (b) return { burst: b, ev }; } assert.fail('no burst in 10 s'); };

test('the grenadier loadout carries a gun, a blade and two grenades, and the swap key reaches the grenades', () => {
  assert.deepEqual(LOADOUTS.grenadier, { name: 'Grenadier', carries: ['gun', 'blade', 'grenade'], hand: 'gun', grenades: 2 });
  const { w, a } = room(); assert.equal(a.hand, 'gun'); assert.equal(a.grenades, 2); inHand(w, a);
  assert.equal(room({ arms: 'standard' }).a.grenades, 0);
});

test('the trigger with a grenade in hand throws one: it leaves the eye along the look at the throw speed and pushes a thrower who holds nothing the other way', () => {
  const { w, a } = room(); inHand(w, a);
  look(w, [0, 0, -1], { fire: true }); step(w);
  const [e] = drainEvents(w).filter(e => e.type === 'grenade'), [g] = w.grenades;
  assert.deepEqual({ id: e.id, g: e.g }, { id: a.id, g: g.id }); assert.equal(a.grenades, 1); assert.equal(a.hand, 'grenade');
  assert.ok(Math.abs(g.vel.z + GRENADE.speed) < 1e-9); assert.ok(Math.abs(g.pos.y - EYE) < 1e-9 && g.pos.z < 0);
  assert.ok(Math.abs(a.vel.z - GRENADE.speed * GRENADE.mass / a.mass) < 1e-9, 'the recoil of a thrown blade, for its own mass'); assert.equal(GRENADE.speed <= BLADE.speed, true);
});

test('a grenade bursts when its fuse ends: it locks a suit 1 m away, freezes one part of a suit 3 m away, and touches nobody 5 m away or behind a star', () => {
  const { w, a, others: [near, mid, far, hid] } = room(); inHand(w, a);
  look(w, [0, 0, -1], { fire: true }); step(w); const g = w.grenades[0], t0 = w.time, p = g.pos.clone().addScaledVector(g.vel, GRENADE.fuse - STEP);
  near.pos.set(p.x + R + 1, p.y, p.z); mid.pos.set(p.x - R - 3, p.y, p.z); far.pos.set(p.x, p.y + R + 5, p.z); hid.pos.set(p.x, p.y - R - 2.5, p.z);
  const c = V3(p.x, p.y - 1.2, p.z), h = V3(3, 0.3, 3); w.stars = [{ i: 0, c, h, min: c.clone().sub(h), max: c.clone().add(h) }];
  const { burst, ev } = untilBurst(w);
  assert.ok(Math.abs(w.time - t0 - (GRENADE.fuse - STEP)) < 2 * STEP, 'two seconds after the throw'); assert.ok(V3(...burst.at).distanceTo(p) < 1, 'where it had flown to');
  assert.equal(near.full, true); assert.equal(mid.full, false); assert.equal(frozen(mid), 1); assert.equal(mid.fr.arms, true, 'the part facing the burst');
  assert.equal(frozen(far), 0); assert.equal(frozen(hid), 0);
  assert.deepEqual(burst.hit, [near.id, mid.id]); assert.equal(burst.by, a.id); assert.equal(burst.r, GRENADE.r); assert.equal(burst.g, g.id); assert.equal(w.grenades.length, 0);
  assert.ok(ev.findIndex(e => e.type === 'burst') < ev.findIndex(e => e.type === 'freeze'), 'the burst is told before what it froze');
  assert.equal(a.kills, 1, 'and the thrower has the kill');
});

test('a part already frozen that faces the burst absorbs it, and a raised guard stops nothing of it', () => {
  const { w, a, others: [shield, guard] } = room(); inHand(w, a);
  look(w, [0, 0, -1], { fire: true }); step(w); const g = w.grenades[0], p = g.pos.clone().addScaledVector(g.vel, GRENADE.fuse - STEP);
  shield.pos.set(p.x - R - 3, p.y, p.z); freezePart(shield, 'arms', null); guard.pos.set(p.x, p.y, p.z - R - 1); guard.ai.cmd.guard = true; run(w, 0.5); assert.equal(guard.guard, true);
  const { ev } = untilBurst(w);
  assert.equal(guard.full, true, 'the guard was up and facing it'); assert.equal(frozen(shield), 1); assert.ok(ev.find(e => e.type === 'absorb' && e.id === shield.id));
  assert.ok(!ev.find(e => e.type === 'guard'));
});

test('a grenade bursts at once on touching an enemy and locks him, and the thrower\'s side scores', () => {
  const { w, a, others: [b] } = room(); b.pos.set(0, EYE, -12); inHand(w, a);
  look(w, [0, 0, -1], { fire: true }); step(w); const t0 = w.time;
  const { burst } = untilBurst(w);
  assert.ok(w.time - t0 < 0.6, 'long before the fuse'); assert.ok(Math.abs(V3(...burst.at).distanceTo(b.pos) - R - GRENADE.size) < 0.01, 'at his suit');
  assert.equal(b.full, true); assert.deepEqual(w.score, [1, 0]);
});

test('a grenade comes back off a wall and freezes its own thrower when it bursts in range', () => {
  const { w, a } = room(); a.pos.set(20, 0, -52); inHand(w, a);
  look(w, [0, 0, -1], { fire: true }); step(w); const t0 = w.time;
  const { burst, ev } = untilBurst(w);
  assert.ok(w.time - t0 > GRENADE.arm, 'its own thrower does not set it off for the first half second'); assert.ok(burst.hit.includes(a.id)); assert.equal(a.full, true); assert.equal(a.kills, 0);
});

test('a bounce is an event, and takes some of the speed', () => {
  const { w, a } = room(); a.pos.set(20, 0, -52); inHand(w, a);
  look(w, [0.6, 0, -0.8], { fire: true }); step(w); const g = w.grenades[0], v0 = g.vel.length(); let b = null;
  for (let i = 0; i < 60 && !b; i++) { step(w); b = drainEvents(w).find(e => e.type === 'bounce'); }
  assert.ok(b && b.g === g.id && Math.abs(b.at[2] + 60 - GRENADE.size) < 0.05, 'at the wall'); assert.ok(g.vel.z > 0, 'it comes back'); assert.ok(g.vel.x > 0, 'and keeps its way along the wall'); assert.ok(Math.abs(g.vel.length() - v0 * GRENADE.keep) < 1e-6);
});

test('when the last grenade is thrown the hand falls back to the gun and the swap key no longer reaches the grenades', () => {
  const { w, a } = room(); inHand(w, a);
  look(w, [0, 1, 0], { fire: true }); step(w); assert.equal(a.grenades, 1); assert.equal(a.hand, 'grenade');
  look(w, [0, 1, 0], { fire: true }); step(w); assert.equal(a.grenades, 1, 'not two in one breath');
  run(w, GRENADE.cd); look(w, [0, 1, 0], { fire: true }); step(w); assert.equal(a.grenades, 0); assert.equal(a.hand, 'gun'); assert.equal(w.grenades.length, 2);
  look(w, [0, 1, 0], { swap: true }); step(w); assert.equal(a.hand, 'blade'); look(w, [0, 1, 0], { swap: true }); step(w); assert.equal(a.hand, 'gun');
});

test('a bot\'s swap never puts a grenade in its hand, and a battle of grenadier bots throws none', () => {
  const { others: [b] } = room(); assert.equal(b.grenades, 2); b.hand = 'blade'; assert.equal(nextWeapon(b), 'gun');
  const w = createWorld({ battle: 'tdm', pilots: 0, map: 'steel', seed: 5, arms: 'grenadier' }); let bad = 0;
  for (let i = 0; i < 1200; i++) { step(w); bad += drainEvents(w).filter(e => e.type === 'grenade' || (e.type === 'draw' && e.weapon === 'grenade')).length; }
  assert.equal(bad, 0);
});

test('in a room with gravity a grenade falls', () => {
  const w = stillBots(createWorld({ battle: 'duel', map: 'forest', seats: [0], seed: 3, arms: 'grenadier', giants: false })); const a = w.pilots[0].soldier; assert.equal(a.grenades, 2); a.hand = 'grenade';
  look(w, [0, 0.6, -0.8], { fire: true }); step(w); const g = w.grenades[0], vy = g.vel.y; run(w, 0.25);
  assert.ok(Math.abs(g.vel.y - (vy - w.gravity * 0.25)) < 1e-6);
});

test('a snapshot carries the grenades in the air and the count each soldier has left, and a mirror flies a grenade on between two snapshots', () => {
  const { w, a } = room(); inHand(w, a);
  look(w, [0, 0, -1], { fire: true }); step(w); const g = w.grenades[0];
  const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))), m = createMirror(worldConfig(w));
  assert.deepEqual(snap.grenades, [[g.id, g.pos.x, g.pos.y, g.pos.z, 0, 0, -GRENADE.speed, GRENADE.fuse - STEP, a.id].map(v => Math.round(v * 1000) / 1000)]); assert.equal(snap.gren[a.id], 1);
  applySnapshot(m, snap, 10); const mg = m.grenades[0], ma = m.soldiers[a.id]; assert.equal(ma.grenades, 1); assert.equal(ma.hand, 'grenade'); assert.ok(mg.pos.distanceTo(g.pos) < 0.01);
  advanceMirror(m, 10); const z0 = mg.pos.z, f0 = mg.fuse;
  for (let i = 1; i <= 3; i++) advanceMirror(m, 10 + i * STEP);
  assert.ok(z0 - mg.pos.z > GRENADE.speed * STEP * 2, 'it flew on with no snapshot'); assert.ok(z0 - mg.pos.z < GRENADE.speed * STEP * 3 + 1e-6); assert.ok(Math.abs(f0 - mg.fuse - 3 * STEP) < 1e-6, 'and its fuse ran down');
  bind(w); run(w, 3); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 13); assert.equal(m.grenades.length, 0, 'burst: gone from the mirror');
});

test('a battle with no grenades sends nothing about them', () => {
  const { w } = room({ arms: 'standard' }); const snap = encodeSnapshot(w); assert.ok(!('grenades' in snap) && !('gren' in snap));
});

test('a grenadier world replays to the same hash from its seed and its command log, and the grenades are in the hash', () => {
  const play = (fireAt = 60) => { const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 11, arms: 'grenadier' }); const a = w.pilots[0].soldier, hs = []; let bursts = 0;
    for (let i = 0; i < 600; i++) { const k = i * 0.01; setCommand(w, 0, { ...emptyCommand(), q: [0, 1, 0, 0], aim: [Math.sin(k), 0.1, -Math.cos(k)], fire: i === fireAt || i === 200 || i > 400 && i % 9 === 0, swap: i === 10 || i === 12, push: i === 20 ? { dir: [0, 0, -1], power: 0.8 } : null }); step(w); if (i === fireAt + 30) hs.push(stateHash(w)); bursts += drainEvents(w).filter(e => e.type === 'burst').length; }
    return [stateHash(w), a.grenades, bursts, ...hs]; };
  const one = play(), two = play(); assert.deepEqual(one, two); assert.equal(one[1], 0); assert.equal(one[2], 2, 'both were thrown and burst');
});

test('a grenade thrown into a gate comes back out of the corridor behind it', () => {
  const { w, a } = room(); a.pos.set(0, 0, -52); inHand(w, a);
  look(w, [0.1, 0, -1], { fire: true }); step(w); const g = w.grenades[0]; let deepest = 0, bounces = 0;
  for (let i = 0; i < 70; i++) { step(w); deepest = Math.min(deepest, g.pos.z); bounces += drainEvents(w).filter(e => e.type === 'bounce').length; }
  assert.ok(deepest < -62 && deepest > -67, 'into the corridor and no further than its end'); assert.ok(bounces >= 1); assert.ok(Math.abs(g.pos.x) < 4 + 1e-9 || g.pos.z > -60, 'never through the corridor\'s walls');
});

test('a thrower holding a frozen body throws past it: the grenade does not burst on his own shield', () => {
  const { w, a, others: [c] } = room(); c.pos.set(0, EYE, -2.2); freezePart(c, 'torso', null); assert.ok(grabBody(a, c)); a.hand = 'grenade'; drainEvents(w);
  look(w, [0, 0, -1], { fire: true, grab: true }); step(w); const g = w.grenades[0]; let burst = 0;
  for (let i = 0; i < 20; i++) { look(w, [0, 0, -1], { grab: true }); step(w); burst += drainEvents(w).filter(e => e.type === 'burst').length; }
  assert.equal(a.hold, c, 'still held'); assert.equal(burst, 0); assert.ok(g.pos.z < c.pos.z - 3, 'it flew on past the body'); assert.equal(a.full, false);
});

test('a grenade comes back off a star as it does off a wall', () => {
  const { w, a } = room(); const c = V3(0, 0, -12), h = V3(12, 3, 1); w.stars = [{ i: 0, c, h, min: c.clone().sub(h), max: c.clone().add(h) }]; a.pos.set(0, 0, 0); inHand(w, a);
  look(w, [0.6, 0, -0.8], { fire: true }); step(w); const g = w.grenades[0]; let b = null;
  for (let i = 0; i < 60 && !b; i++) { step(w); b = drainEvents(w).find(e => e.type === 'bounce'); }
  assert.ok(b && Math.abs(b.at[2] + 11 - GRENADE.size) < 0.05, 'at the star\'s face'); assert.ok(g.vel.z > 0 && g.vel.x > 0);
});

test('drawing a grenade is not counted as a blade draw', () => {
  const { w, a } = room(); inHand(w, a); assert.equal(w.pilots[0].stats.draws, 1, 'the blade on the way, and no more');
});

test('a suit its pilot leaves with a grenade in hand has the gun in hand on the next tick, and as a bot throws nothing', () => {
  for (const o of [{ battle: 'tdm', map: 'steel' }, { battle: 'duel', map: 'forest' }]) {
    const w = createWorld({ ...o, seats: [0], seed: 5, arms: 'grenadier' }), a = w.pilots[0].soldier; assert.equal(a.grenades, 2, o.map);
    look(w, [0, 0, -1], { swap: true }); step(w); look(w, [0, 0, -1], { swap: true }); step(w); assert.equal(a.hand, 'grenade');
    setPilotConnected(w, 0, false); step(w); assert.equal(a.hand, 'gun', o.map); let bad = 0;
    for (let i = 0; i < 600; i++) { step(w); bad += drainEvents(w).filter(e => e.type === 'grenade').length; if (a.hand === 'grenade') bad++; }
    assert.equal(bad, 0, o.map); assert.equal(a.grenades, 2);
  }
});

test('a pilot who takes over another soldier leaves the suit he was in with the gun in hand, not the grenade', () => {
  const w = createWorld({ battle: 0, seats: [0], seed: 5, arms: 'grenadier' }), a = w.pilots[0].soldier;
  look(w, [0, 0, -1], { swap: true }); step(w); look(w, [0, 0, -1], { swap: true }); step(w); assert.equal(a.hand, 'grenade');
  bind(w); freezePart(a, 'torso', null); run(w, 1.5); look(w, [0, 0, -1], { takeover: true }); step(w);
  assert.notEqual(w.pilots[0].soldier, a, 'in another suit'); step(w); assert.equal(a.hand, 'gun'); assert.equal(a.pilot, null);
});
