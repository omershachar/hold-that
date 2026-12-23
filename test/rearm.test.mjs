// Frozen arms in a weightless room take the weapons and thaw, frozen legs still fire a rope, and each side's crate on its own gate wall gives him back what he was issued (crate.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, sanitizeCommand, freezePart, bind, isActive, crateAt, hasCrates, isBare, kitOf, missing, issuedTo, canLine, GATE_Z, ARMS, CRATE, MAPS, LOADOUTS, STEP, R, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { gainWeapon, issueLoadout } from '../src/sim/weapons.js';
import { run } from './helpers.mjs';

const cmd = (w, extra = {}) => setCommand(w, 0, { ...emptyCommand(), ...extra });
const hold = (w, seconds, extra) => run(w, seconds, () => cmd(w, extra));
// a weightless duel with one pilot, the bot asleep and far off, unless it is wanted
function duel(o = {}) {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 3, map: 'steel', ...o }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  b.ai.think = 1e9; b.pos.set(30, 30, 0); b.vel.set(0, 0, 0); b.grab = false; b.contact = null; return { w, a, b };
}
// the pilot held on to his own gate wall beside his crate
function atMyCrate(w, a) { const c = crateAt(w, a.army.side); a.pos.set(c.x + 1, c.y, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); hold(w, 0.2, { grab: true }); return c; }

test('weightless, frozen arms leave the suit in the fight, not Out and scoring nothing, with nothing carried', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b); const ev = drainEvents(w);
  assert.ok(a.fr.arms && !a.disabled && !a.full && isActive(a)); assert.equal(a.outT, null); assert.deepEqual(w.score, [0, 0]); assert.ok(!ev.some(e => e.type === 'out'));
  assert.equal(a.hand, null); assert.equal(a.blade, false); assert.equal(a.grenades, 0); assert.ok(isBare(a));
});

test('with frozen arms the trigger, a rope and a grab do nothing, and a push still goes', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b); drainEvents(w);
  hold(w, 0.1, { fire: true, slash: true, line: 1 }); const ev = drainEvents(w); assert.ok(!ev.some(e => e.type === 'shot' || e.type === 'line' || e.type === 'cut'), ev.map(e => e.type).join());
  b.pos.copy(a.pos).add(V3(1.2, 0, 0)); b.contact = null; hold(w, 0.1, { grab: true }); assert.equal(a.hold, null, 'no hands to hold him');
  a.pos.set(0, -5.6, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); b.pos.set(30, 30, 0); hold(w, 0.2); cmd(w, { push: { dir: [0, 0, -1], power: 1 } }); step(w);
  assert.ok(a.vel.z < -3, `pushed off at ${a.vel.z} m/s`);
});

test('frozen arms thaw on their own after ARMS.thaw seconds and the suit is still unarmed', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b);
  hold(w, ARMS.thaw - 0.2); assert.ok(a.fr.arms, 'still frozen'); hold(w, 0.4); assert.ok(!a.fr.arms, 'thawed');
  assert.ok(isBare(a) && a.hand == null && !a.blade); hold(w, 0.1, { fire: true }); assert.ok(!drainEvents(w).some(e => e.type === 'shot'));
});

test('in a weightless room frozen legs still fire a rope', () => {
  const { w, a, b } = duel(); a.pos.set(0, 0, 40); a.vel.set(0, 0, 0); a.grab = false; a.contact = null; freezePart(a, 'legs', b); assert.ok(canLine(a));
  hold(w, 0.05, { q: [0, 1, 0, 0], aim: [0, 0, 1], line: 1 }); assert.ok(a.line, 'the rope is out');
});

test('the action beside his own crate gives back what he was issued and nothing else, says so, and once he has it all says that', () => {
  const { w, a, b } = duel({ arms: 'grenadier' }); freezePart(a, 'arms', b); hold(w, ARMS.thaw + 0.1); atMyCrate(w, a); drainEvents(w);
  cmd(w, { use: true }); step(w); const e = drainEvents(w).find(x => x.type === 'rearm');
  assert.deepEqual([e.id, e.loadout], [a.id, 'grenadier']); assert.deepEqual([...kitOf(a, w)].sort(), [...LOADOUTS.grenadier.carries].sort()); assert.equal(a.grenades, LOADOUTS.grenadier.grenades); assert.equal(a.hand, 'gun');
  cmd(w, { use: true }); step(w); const ev = drainEvents(w); assert.ok(!ev.some(x => x.type === 'rearm')); assert.ok(ev.some(x => x.type === 'deny' && /all your weapons/.test(x.why)));
  hold(w, 0.1, { fire: true }); assert.ok(drainEvents(w).some(x => x.type === 'shot'), 'and he fights with it');
});

test('a command cannot name a loadout at the crate any more', () => { assert.ok(!('take' in sanitizeCommand({ take: 'sniper' }))); });

test('the crate fills up what is short and leaves what he picked up, and the weapon in his hand, as they are', () => {
  const { w, a } = duel({ arms: 'grenadier' }); atMyCrate(w, a); a.grenades = 0; gainWeapon(a, 'm24', 1, w); a.hand = 'm24'; cmd(w, { use: true }); step(w);
  assert.equal(a.grenades, LOADOUTS.grenadier.grenades); assert.ok(kitOf(a, w).includes('m24') && kitOf(a, w).includes('gun') && a.blade); assert.equal(a.hand, 'm24');
});

test('in a mixed battle the crate gives back what he was dealt', () => {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 5, map: 'steel', arms: 'mixed' }); bind(w); const a = w.pilots[0].soldier, dealt = a.arms; for (const s of w.soldiers) if (s !== a) { s.dormant = true; }
  freezePart(a, 'arms', null); hold(w, ARMS.thaw + 0.1); atMyCrate(w, a); cmd(w, { use: true }); step(w); assert.equal(a.arms, dealt); assert.deepEqual([...kitOf(a, w)], LOADOUTS[dealt].carries.filter(k => k !== 'grenade' || a.grenades));
});

test('the action away from his crate, at the other side\'s, or with frozen arms gives nothing', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b);
  const refused = () => { drainEvents(w); cmd(w, { use: true }); step(w); return !drainEvents(w).some(e => e.type === 'rearm') && isBare(a); };
  atMyCrate(w, a); assert.ok(refused(), 'arms frozen'); hold(w, ARMS.thaw); const far = crateAt(w, 1); a.pos.set(far.x + 1, far.y, GATE_Z[1] + R + 0.05); a.vel.set(0, 0, 0); assert.ok(refused(), 'their crate');
  a.pos.set(0, 0, 0); assert.ok(refused(), 'in the middle of the room');
});

test('once his arms thaw he takes any weapon floating by, a gun with Grab and a thrown blade by touching it, as anyone does', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b); hold(w, ARMS.thaw + 0.2); a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); w.loose.length = 0;
  w.loose.push({ id: 90, kind: 'gun', n: 1, pos: V3(1.2, 0, 0), vel: V3(), from: b.id, until: w.time + 60 }); hold(w, 0.1, { grab: true }); assert.ok(kitOf(a, w).includes('gun')); assert.equal(a.hand, 'gun');
  w.blades.push({ id: 91, owner: b.id, army: b.army.id, state: 'loose', t: w.time - 2, pos: V3(1, 0, 0), vel: V3(), dir: V3(0, 0, 1) }); hold(w, 0.1); assert.ok(a.blade && kitOf(a, w).includes('blade'), 'the blade too'); assert.equal(w.blades.length, 0);
});

test('every weightless room with gates has a crate on each gate wall, inside the room, and a room with gravity has none', () => {
  for (const map of Object.keys(MAPS)) { const w = createWorld({ battle: 'tdm', pilots: 0, map }); assert.ok(hasCrates(w), map);
    for (const side of [0, 1]) { const c = crateAt(w, side); assert.ok(Math.sign(c.z) === Math.sign(GATE_Z[side]) && Math.abs(c.z) < Math.abs(GATE_Z[side]) && Math.abs(GATE_Z[side]) - Math.abs(c.z) < CRATE.reach, `${map} ${side}`); } }
  assert.equal(crateAt(createWorld({ battle: 'duel', pilots: 0, map: 'forest' }), 0), null);
});

test('a bot whose frozen arms took its weapons arms itself again within 40 seconds of a duel, at its crate or with what floats loose, unless it is put Out on the way', () => {
  for (const seed of [1, 2, 3]) {
    const w = createWorld({ battle: 'duel', pilots: 0, seed, map: 'steel' }); bind(w); run(w, 3); const s = w.soldiers.find(m => m.army.side === 1); freezePart(s, 'arms', null); drainEvents(w);
    let t = null, out = false, hand = null; run(w, 40, () => { for (const e of drainEvents(w)) if (e.id === s.id && t == null && !out) { if (e.type === 'rearm' || e.type === 'pickup' || e.type === 'loot') { t = w.time; hand = s.hand; } if (e.type === 'out') out = true; } });
    // (the hand is read as it rearms: in the rest of the 40 s the fight may freeze those arms again)
    assert.ok(t != null || out, `seed ${seed}: never rearmed, and never put Out on the way`); if (t != null) assert.ok(hand, `seed ${seed}: a weapon in hand`);
  }
});

test('a torso hit still locks the suit whole: Out, and a point to the other side', () => {
  const { w, a, b } = duel(); freezePart(a, 'torso', b); const ev = drainEvents(w);
  assert.ok(a.full && !isActive(a) && a.outT != null); assert.ok(ev.some(e => e.type === 'out' && e.id === a.id)); assert.deepEqual(w.score, [0, 1]);
});

test('under gravity frozen arms are still an Out, as they were', () => {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 3, map: 'forest' }); bind(w); const a = w.pilots[0].soldier; freezePart(a, 'arms', null);
  assert.ok(a.disabled && !isActive(a) && !isBare(a)); assert.deepEqual(w.score, [0, 1]);
});

test('a mirror shows a disarmed suit with nothing in his hand, and his weapons back once he has been to his crate', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b); const m = createMirror(worldConfig(w));
  applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); const ma = m.soldiers[a.id]; assert.equal(ma.hand, null); assert.ok(isBare(ma));
  hold(w, ARMS.thaw + 0.1); atMyCrate(w, a); cmd(w, { use: true }); step(w);
  applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 1); assert.equal(ma.hand, 'gun'); assert.ok(!isBare(ma) && ma.blade);
});

test('a mirror of a mixed battle knows what a disarmed suit was dealt, so it offers him his crate when the server would, and not otherwise', () => {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 5, map: 'steel', arms: 'mixed' }); bind(w); const a = w.pilots[0].soldier; for (const s of w.soldiers) if (s !== a) s.dormant = true; const m = createMirror(worldConfig(w)), ma = m.soldiers[a.id];
  const sync = t => { applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), t); return missing(m, ma); };
  for (const [id, has] of [['sniper', ['gun', 'blade']], ['guns', ['gun']]]) { bind(w); issueLoadout(a, w, id); freezePart(a, 'arms', null); hold(w, ARMS.thaw + 0.1); atMyCrate(w, a); for (const k of has) gainWeapon(a, k);
    assert.equal(sync(w.time), missing(w, a), id); assert.equal(issuedTo(m, ma), id); assert.equal(missing(w, a), id === 'sniper'); }
});

test('a thrown blade caught with free hands by a man living off what he picked up is his to draw', () => {
  const { w, a, b } = duel(); freezePart(a, 'arms', b); hold(w, ARMS.thaw + 0.2); a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); w.loose.length = 0; gainWeapon(a, 'gun'); a.hand = null; a.stowed = true;
  w.blades.push({ id: 92, owner: b.id, army: b.army.id, state: 'fly', t: w.time, pos: V3(0, 0, -4), vel: V3(0, 0, 26), dir: V3(0, 0, 1) }); let caught = false;
  run(w, 0.4, () => { cmd(w, { q: [0, 0, 0, 1], aim: [0, 0, -1] }); for (const e of drainEvents(w)) if (e.type === 'catch') caught = e.keep; }); assert.ok(caught, 'caught'); assert.ok(a.blade && kitOf(a, w).includes('blade'));
});
