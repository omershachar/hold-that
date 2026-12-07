// The machine gun on The Hull: taken and left with the action (the command's `use`), or held with Grab, fired with the trigger until the gunner leaves, pushes off or is put Out, by pilots and bots, and its crate refills grenades (mg.js, constants.MG).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, freezePart, setPilotConnected, braced, grenadesOf, HULL, MG, STEP, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, PROTOCOL } from '../src/net/protocol.js';

// two pilots, one a side, alone on the hull: `a` beside the gun, `b` 10 m from it, everyone else asleep outside the room
function hull(o = {}) {
  const w = createWorld({ battle: 'tdm', seats: [0, 1], map: 'hull', seed: 3, ...o }); bind(w); for (const army of w.armies) army.inert = true; const a = w.pilots[0].soldier, b = w.pilots[1].soldier, g = w.guns[0];
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.pos.copy(g.seat).add(V3(0, 0, 1.5)); b.pos.copy(g.seat).add(V3(0, 0, -10)); return { w, a, b, g };
}
const cmd = (w, i, c) => setCommand(w, i, { ...emptyCommand(), trim: false, q: [0, 0, 0, 1], aim: [0, 0, -1], ...c });
// both pilots' commands for n ticks; the events of all of them
const run = (w, n, ca = {}, cb = {}) => { const ev = []; for (let i = 0; i < n; i++) { cmd(w, 0, ca); cmd(w, 1, cb); step(w); ev.push(...drainEvents(w)); } return ev; };
const seated = (w, a) => { const ev = run(w, 2, { grab: true }); assert.equal(a.mount, 0, 'on the gun'); return ev; };
const shots = ev => ev.filter(e => e.type === 'shot');

test('the hull has one machine gun, on top of the bridge tower\'s head at the centre of the room, and its place is in the hull\'s data', () => {
  const { w, g } = hull(); assert.equal(w.guns.length, 1); assert.equal(HULL.guns.length, 1); assert.deepEqual([g.id, g.by, g.heat, g.jam], [0, null, 0, 0]); assert.deepEqual(g.pos.toArray(), [0, 12, 0]); assert.deepEqual(g.up.toArray(), [0, 1, 0]);
  const head = w.stars.find(st => st.part === 'bridge' && st.max.y === 12); assert.ok(head && Math.abs(g.pos.x) < head.h.x && Math.abs(g.pos.z) < head.h.z, 'standing on the head'); assert.ok(Math.abs(g.seat.y - 12 - MG.seat) < 1e-9);
});

test('a soldier beside the gun who holds grab is seated and anchored, and one 10 m away is not', () => {
  const { w, a, b, g } = hull(), ev = run(w, 3, { grab: true }, { grab: true });
  assert.equal(a.mount, 0); assert.equal(g.by, a.id); assert.ok(a.pos.distanceTo(g.seat) < 1e-9, 'at the seat'); assert.equal(a.vel.length(), 0); assert.ok(a.grab && a.contact, 'holding the deck'); assert.ok(braced(a));
  assert.deepEqual(ev.filter(e => e.type === 'mount').map(e => [e.id, e.gun]), [[a.id, 0]]); assert.equal(b.mount, null);
  run(w, 60, { grab: true }); assert.ok(a.pos.distanceTo(g.seat) < 1e-9, 'and stays there');
});

test('a second soldier cannot take a gun that is held', () => {
  const { w, a, b, g } = hull(); seated(w, a); b.pos.copy(g.seat).add(V3(0, 0, -2.2)); const ev = run(w, 3, { grab: true }, { grab: true });
  assert.equal(b.mount, null); assert.equal(g.by, a.id); assert.equal(ev.filter(e => e.type === 'mount').length, 0);
});

test('a bot beside the gun that holds grab does not take it', () => {
  const { w, a, g } = hull(); setPilotConnected(w, 0, false); a.ai.cmd.grab = true; for (let i = 0; i < 5; i++) { a.pos.copy(g.seat).add(V3(0, 0, 1.5)); a.wasGrab = false; step(w); } assert.equal(a.mount, null); assert.equal(g.by, null);
});

test('the mounted trigger fires about 14 shots in a second from the gun\'s muzzle, each a shot of the machine gun, and the gunner\'s own gun does not fire', () => {
  const { w, a, g } = hull(); seated(w, a); const own = a.shots, ev = shots(run(w, 60, { grab: true, fire: true }));
  assert.ok(ev.length >= 13 && ev.length <= 15, `${ev.length} shots`); assert.ok(ev.every(e => e.weapon === 'mg' && e.id === a.id), 'all the machine gun\'s'); assert.equal(a.shots - own, ev.length, 'and no other shot left him');
  assert.ok(ev.every(e => Math.abs(e.from[0] - g.muzzle.x) + Math.abs(e.from[1] - g.muzzle.y) + Math.abs(e.from[2] - g.muzzle.z) < 1e-9), 'from the muzzle'); assert.equal(a.hand, 'gun', 'his own weapon is as it was');
  const wide = ev.map(e => { const d = V3().fromArray(e.to).sub(V3().fromArray(e.from)).normalize(); return Math.acos(Math.min(1, -d.z)) * 180 / Math.PI; }); assert.ok(Math.max(...wide) > 0.05 && Math.max(...wide) < MG.spread * 4, `spread up to ${Math.max(...wide).toFixed(2)} degrees`);
});

test('a gunner cannot fire a rope, swap, cut or crawl while he is on the gun', () => {
  const { w, a, g } = hull({ arms: 'grenadier' }); seated(w, a); const hand = a.hand, ev = run(w, 30, { grab: true, line: 1, swap: true, slash: true, throw: true, move: [0, 1], charge: 1, aim: [0, 1, 0] });
  assert.equal(a.line, null); assert.equal(a.hand, hand); assert.equal(a.arc, null); assert.equal(a.crawl, null); assert.equal(a.charge, 0); assert.ok(a.pos.distanceTo(g.seat) < 1e-9); assert.equal(ev.filter(e => e.type === 'line' || e.type === 'grenade').length, 0);
});

test('an aim down through the deck is brought up to the gun\'s limit, the way it was heading', () => {
  for (const aim of [[0, -1, 0], [0.6, -0.8, 0], [0, -0.5, -0.5]]) { const { w, a } = hull(); seated(w, a); const ev = shots(run(w, 30, { grab: true, fire: true, aim })); assert.ok(ev.length > 3);
    for (const e of ev) { const d = V3().fromArray(e.to).sub(V3().fromArray(e.from)).normalize(); assert.ok(d.y > MG.low - 0.04 && d.y < MG.low + 0.04, `${aim}: ${d.y.toFixed(3)}`); if (aim[0]) assert.ok(d.x > 0.9); if (aim[2]) assert.ok(d.z < -0.9); } }
  const { w, a } = hull(); seated(w, a); for (const e of shots(run(w, 30, { grab: true, fire: true, aim: [0, 0.6, -0.8] }))) { const d = V3().fromArray(e.to).sub(V3().fromArray(e.from)).normalize(); assert.ok(Math.abs(d.y - 0.6) < 0.05, 'an aim above the limit is as it was'); }
});

test('the gun jams when the trigger is held, says so once, is silent for the jam and fires again after it', () => {
  const { w, a, g } = hull(); seated(w, a); let jam = null, n = 0;
  for (let i = 0; i < 600 && !jam; i++) { const ev = run(w, 1, { grab: true, fire: true }); n += shots(ev).length; jam = ev.find(e => e.type === 'jam'); }
  assert.ok(jam && jam.gun === 0, 'it jammed'); assert.ok(n > 30 && n < 80, `after ${n} shots`); assert.ok(g.jam > 0);
  const during = run(w, Math.round(MG.jam / STEP) - 2, { grab: true, fire: true }); assert.equal(shots(during).length, 0, 'silent'); assert.equal(during.filter(e => e.type === 'jam').length, 0);
  const after = run(w, 30, { grab: true, fire: true }); assert.ok(shots(after).length >= 5, 'and fires again'); assert.ok(g.heat < 1);
  const cold = run(w, 600, { grab: true }); assert.equal(shots(cold).length, 0); assert.equal(g.heat, 0, 'left alone it cools');
});

test('letting go of grab frees the gun and leaves the gunner where he sat', () => {
  const { w, a, b, g } = hull(); seated(w, a); const ev = run(w, 1, {}); assert.equal(a.mount, null); assert.equal(g.by, null); assert.deepEqual(ev.filter(e => e.type === 'dismount').map(e => [e.id, e.gun, e.why]), [[a.id, 0, 'let go']]);
  assert.ok(a.pos.distanceTo(g.seat) < 0.05 && a.vel.length() < 0.05); const mine = shots(run(w, 10, { fire: true, aim: [0, 1, 0] })); assert.ok(mine.length > 0 && mine.every(e => e.weapon !== 'mg'), 'his trigger is his own again');
  b.pos.copy(g.seat).add(V3(0, 0, -2.5)); a.pos.set(0, 13.07, 40); run(w, 2, {}, { grab: true }); assert.equal(b.mount, 0, 'and the next takes it at once');
});

test('a push leaves the gun moving off the deck', () => {
  const { w, a, g } = hull(); run(w, 5, { grab: true }); const ev = run(w, 1, { grab: true, aim: [0, 1, 0], push: { dir: [0, 1, 0], power: 1, kick: false } }).concat(run(w, 20, { grab: true, aim: [0, 1, 0] }));
  assert.deepEqual(ev.filter(e => e.type === 'dismount').map(e => e.why), ['push']); assert.equal(a.mount, null); assert.equal(g.by, null); assert.ok(a.vel.y > 5, `${a.vel.y.toFixed(1)} m/s`); assert.ok(a.pos.y > g.seat.y + 1);
});

test('a gunner frozen whole or in the arms is off the gun where he is, and the next soldier can take it', () => {
  for (const part of ['arms', 'whole']) { const { w, a, b, g } = hull(); seated(w, a); bind(w); if (part === 'arms') freezePart(a, 'arms', b); else for (const k of ['head', 'torso', 'arms', 'legs']) freezePart(a, k, b);
    assert.ok(part === 'arms' ? a.fr.arms && !a.full : a.full); const ev = run(w, 1, { grab: true, fire: true });
    assert.equal(a.mount, null, part); assert.equal(g.by, null); assert.deepEqual(ev.filter(e => e.type === 'dismount').map(e => e.why), ['out']); assert.equal(shots(ev).length, 0); assert.ok(a.pos.distanceTo(g.seat) < 0.1, 'where he was');
    a.pos.set(0, 13.07, 40); b.pos.copy(g.seat).add(V3(0, 0, -2)); run(w, 2, { grab: true }, { grab: true }); assert.equal(g.by, b.id); assert.equal(a.mount, null, 'and he cannot take it back'); }
});

test('a gunner whose arms are frozen by another soldier is off the gun that tick, and the gun is free', () => {
  const { w, a, b, g } = hull(); seated(w, a); bind(w); freezePart(a, 'arms', b); assert.ok(a.fr.arms && !a.full);
  const ev = run(w, 1, { grab: true, fire: true }); assert.equal(a.mount, null); assert.equal(g.by, null);
  assert.ok(ev.some(e => e.type === 'dismount' && e.why === 'out')); assert.equal(shots(ev).filter(e => e.weapon === 'mg').length, 0, 'and he fires nothing from it');
});

test('nobody takes hold of a gunner at his gun, and the gunner keeps it', () => {
  const { w, a, b, g } = hull(); seated(w, a); b.pos.copy(a.pos).add(V3(1.2, 0, 0)); b.vel.set(0, 0, 0);
  run(w, 5, { grab: true }, { grab: true }); assert.equal(a.heldBy ?? null, null); assert.equal(b.hold ?? null, null); assert.equal(a.mount, 0); assert.equal(g.by, a.id);
});

test('frozen legs neither stop a soldier taking the gun nor take him off it', () => {
  const { w, a, b, g } = hull(); bind(w); freezePart(a, 'legs', b); assert.ok(a.fr.legs && !a.full); seated(w, a); assert.ok(shots(run(w, 30, { grab: true, fire: true })).length > 3);
  const two = hull(); seated(two.w, two.a); bind(two.w); freezePart(two.a, 'legs', two.b); run(two.w, 10, { grab: true }); assert.equal(two.a.mount, 0); assert.equal(two.g.by, two.a.id);
});

test('a grenadier with none left is given two on mounting and not again within the crate\'s wait, and a sniper is given none', () => {
  const { w, a } = hull({ arms: 'grenadier' }); assert.equal(grenadesOf(w, a), 2); a.grenades = 0; let ev = seated(w, a);
  assert.equal(a.grenades, 2); assert.deepEqual(ev.filter(e => e.type === 'resupply').map(e => [e.id, e.gun, e.n]), [[a.id, 0, 2]]);
  run(w, 2, {}); a.grenades = 0; ev = seated(w, a); assert.equal(a.grenades, 0, 'not again so soon'); assert.equal(ev.filter(e => e.type === 'resupply').length, 0);
  run(w, Math.round(MG.crate / STEP), {}); a.grenades = 1; ev = seated(w, a); assert.equal(a.grenades, 2); assert.deepEqual(ev.filter(e => e.type === 'resupply').map(e => e.n), [1], 'after the wait, what he is short of');
  const full = hull({ arms: 'grenadier' }); assert.equal(seated(full.w, full.a).filter(e => e.type === 'resupply').length, 0, 'nothing for one who has them all');
  const s = hull({ arms: 'sniper' }), sev = seated(s.w, s.a); assert.equal(grenadesOf(s.w, s.a), 0); assert.equal(s.a.grenades, 0); assert.equal(sev.filter(e => e.type === 'resupply').length, 0);
});

test('a pilot who leaves his seat while on the gun is off it', () => {
  const { w, a, g } = hull(); seated(w, a); setPilotConnected(w, 0, false); const ev = run(w, 1, {}); assert.equal(a.mount, null); assert.equal(g.by, null); assert.deepEqual(ev.filter(e => e.type === 'dismount').map(e => e.why), ['left']);
});

test('the Sphere has no guns: its world, its snapshot and its hash are as before', () => {
  // (six a side: the team fight's size when the hash was taken)
  const w = createWorld({ battle: 'tdm', team: 6, pilots: 0, seed: 5, map: 'sphere' }); assert.ok(!('guns' in w)); assert.ok(!('guns' in encodeSnapshot(w))); for (let i = 0; i < 600; i++) step(w); assert.equal(stateHash(w), '2da91cec');
  assert.ok(!('guns' in createWorld({ battle: 'tdm', pilots: 0, seed: 5, map: 'steel' }))); assert.ok(PROTOCOL >= 18);
});

test('a mirror shows the gunner, the heat and the jam after a snapshot, and the gun free again after the next', () => {
  const { w, a, g } = hull(), m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))); assert.equal(m.guns.length, 1); seated(w, a); run(w, 40, { grab: true, fire: true });
  applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); assert.equal(m.guns[0].by, a.id); assert.equal(m.soldiers[a.id].mount, 0); assert.ok(g.heat > 0.1 && Math.abs(m.guns[0].heat - g.heat) < 0.001); assert.equal(m.guns[0].jam, 0);
  for (let i = 0; i < 600 && g.jam <= 0; i++) run(w, 1, { grab: true, fire: true }); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0.1); assert.ok(m.guns[0].jam > 1, 'jammed');
  run(w, 2, {}); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0.2); assert.equal(m.guns[0].by, null); assert.equal(m.soldiers[a.id].mount, null);
});

test('a hull battle with a pilot on the gun replays to the same hash, and the gun is in the hash', () => {
  const go = fire => { const w = createWorld({ battle: 'tdm', seats: [0], map: 'hull', seed: 12, team: 8 }), a = w.pilots[0].soldier; a.pos.copy(w.guns[0].seat).add(V3(0, 0, 1)); a.vel.set(0, 0, 0); let n = 0;
    for (let i = 0; i < 480; i++) { cmd(w, 0, { grab: i > 2 && i < 420, fire: fire && i % 90 < 60, aim: [Math.sin(i / 40), 0.2, -Math.cos(i / 40)] }); step(w); n += drainEvents(w).filter(e => e.weapon === 'mg').length; } return { hash: stateHash(w), n }; };
  const one = go(true), two = go(true); assert.equal(one.hash, two.hash); assert.ok(one.n > 40, `${one.n} shots`); assert.notEqual(one.hash, go(false).hash);
});

test('the action takes the gun in reach with no button held, the gunner stays on it and fires, the action again leaves it, and with no gun in reach it says so', () => {
  const { w, a, g } = hull(); let ev = run(w, 1, { use: true }); assert.equal(a.mount, 0); assert.equal(g.by, a.id); assert.equal(ev.filter(e => e.type === 'mount').length, 1);
  ev = run(w, 60, { fire: true }); assert.equal(a.mount, 0, 'no button held, still on it'); assert.ok(shots(ev).filter(e => e.weapon === 'mg').length >= 13);
  ev = run(w, 1, { use: true }); assert.equal(a.mount, null); assert.equal(g.by, null); assert.deepEqual(ev.filter(e => e.type === 'dismount').map(e => e.why), ['let go']);
  a.pos.set(0, 13.07, 40); ev = run(w, 1, { use: true }); assert.equal(a.mount, null); assert.deepEqual(ev.filter(e => e.type === 'deny').map(e => e.why), ['No machine gun in reach']);
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 3 }); setCommand(plain, 0, { ...emptyCommand(), use: true }); step(plain); assert.ok(!drainEvents(plain).some(e => e.type === 'deny'), 'a room with no guns says nothing');
});

test('a soldier who came to the gun already holding Grab is not on it until the action, and then stays on it when Grab is let go', () => {
  const { w, a, g } = hull(); a.pos.set(0, 13.07, 40); run(w, 2, { grab: true }); a.pos.copy(g.seat).add(V3(0, 0, 1.5)); a.vel.set(0, 0, 0);
  run(w, 5, { grab: true }); assert.equal(a.mount, null, 'a Grab held from before is no press');
  run(w, 1, { grab: true, use: true }); assert.equal(a.mount, 0); run(w, 5, {}); assert.equal(a.mount, 0, 'the action keeps him there');
});

test('the machine gun\'s shots freeze the part they land on, and one on the torso puts the suit Out, to its gunner\'s count', () => {
  const { w, a, b, g } = hull(); b.pos.copy(g.muzzle).add(V3(0, 0, -25)); run(w, 1, { use: true }); const kills = a.kills;
  const ev = run(w, 90, { fire: true }), hits = shots(ev).filter(e => e.weapon === 'mg' && e.hit === b.id);
  assert.ok(hits.length >= 5, `${hits.length} hits`); assert.ok(ev.some(e => e.type === 'freeze' && e.id === b.id && e.by === a.id)); assert.ok(b.full, 'Out'); assert.equal(a.kills, kills + 1);
});

test('in a bot battle on the hull a bot takes the gun, fires it and freezes suits with it, and the battle still ends', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, map: 'hull', seed: 5 }); let mounts = 0, fired = 0, froze = 0;
  while (!w.result && w.time < w.timeLimit + 1) { step(w); for (const e of drainEvents(w)) { if (e.type === 'mount') { mounts++; assert.equal(w.soldiers[e.id].pilot, null); } if (e.type === 'shot' && e.weapon === 'mg') { fired++; if (e.hit >= 0 && !e.absorbed) froze++; } } }
  assert.ok(mounts >= 1, `${mounts} mounts`); assert.ok(fired >= 50, `${fired} shots`); assert.ok(froze >= 1, `${froze} freezes`); assert.ok(w.result, `ended at ${w.time.toFixed(0)} s`);
});

test('a pilot who leaves a gun taken with the action hands no bot the seat: the gun is free', () => {
  const { w, a, g } = hull(); run(w, 1, { use: true }); assert.equal(a.mount, 0); setPilotConnected(w, 0, false); assert.equal(a.mount, null); assert.equal(g.by, null);
});
