// Mixed arms: a battle in which every soldier, a pilot's too, is dealt a loadout of its own (`s.arms`) by the world's dice each time its suit is issued (weapons.js MIXED, dealOf), with the wire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, bind, carries, isMixed, LOADOUTS, MIXED, MODES, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, PROTOCOL } from '../src/net/protocol.js';
import { run } from './helpers.mjs';

// a team fight with mixed arms and nobody thinking: `seats` pilots on side 0, each alone in empty space, every other suit asleep far away
function room(seats = [0], o = {}) {
  const w = createWorld({ battle: 'tdm', seats, map: 'steel', seed: 3, arms: 'mixed', ...o }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const mine = w.pilots.map(p => p.soldier);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; if (!mine.includes(s)) { s.dormant = true; s.pos.set(500, 500, 500); } }
  mine.forEach((s, i) => s.pos.set(12 * i, 0, 0));
  return { w, mine };
}
const send = (w, pilot, extra = {}) => setCommand(w, pilot, { ...emptyCommand(), trim: false, q: [0, 1, 0, 0], aim: [0, 0, -1], ...extra });
const tick = w => { step(w); return drainEvents(w); };
const arms = w => w.soldiers.map(s => s.arms);

test('the mixed loadout is in the data: five loadouts to deal from, none of them mixed itself', () => {
  assert.equal(LOADOUTS.mixed.mixed, true); assert.equal(LOADOUTS.mixed.name, 'Mixed'); assert.deepEqual(MIXED.pick, ['standard', 'guns', 'blades', 'sniper', 'grenadier']); assert.deepEqual([...MIXED.deal].sort(), [...MIXED.pick].sort());
  for (const k of [...MIXED.pick, ...MIXED.deal, ...MIXED.place]) assert.ok(Object.hasOwn(LOADOUTS, k) && !LOADOUTS[k].mixed, k);
  assert.ok(isMixed(createWorld({ arms: 'mixed', pilots: 0 }))); assert.ok(!isMixed(createWorld({ pilots: 0 })));
});

test('at the start of a mixed battle every soldier, the pilots\' too, is dealt one of the five by the world\'s dice: the same from the same seed, and other arms from another', () => {
  const make = seed => createWorld({ battle: 'tdm', seats: [0, 1], arms: 'mixed', seed, team: 8 }), w = make(3);
  for (const s of w.soldiers) { assert.ok(MIXED.deal.includes(s.arms), s.arms); assert.equal(s.hand, LOADOUTS[s.arms].hand); assert.equal(s.grenades, LOADOUTS[s.arms].grenades || 0); }
  assert.ok(new Set(arms(w)).size >= 3, 'not one table for all'); assert.deepEqual(arms(make(3)), arms(w)); assert.notDeepEqual(arms(make(4)), arms(w));
  assert.notDeepEqual([3, 4, 5, 6, 7, 8].map(seed => make(seed).pilots[0].soldier.arms), Array(6).fill('standard'), 'a pilot is dealt as anyone is');
});

test('a pilot frozen whole comes back with other arms every time, never the ones he had, and is told which', () => {
  const { w, mine: [a] } = room(); const had = new Set([a.arms]);
  for (let i = 0; i < 8; i++) { const was = a.arms; a.shieldT = -9; freezePart(a, 'torso', null); assert.ok(a.full); const ev = []; run(w, MODES.tdm.respawn + 0.5, () => ev.push(...drainEvents(w))); ev.push(...drainEvents(w));
    assert.ok(!a.full); assert.notEqual(a.arms, was, `life ${i}`); assert.equal(a.hand, LOADOUTS[a.arms].hand); had.add(a.arms);
    assert.deepEqual(ev.filter(e => e.type === 'arms').map(({ t, ...e }) => e), [{ type: 'arms', id: a.id, pilot: 0, arms: a.arms, hand: a.hand }]); }
  assert.ok(had.size >= 3, `${[...had]}`);
});

test('a pick in a mixed battle changes nothing and says nothing; outside the range and a mixed battle it is still denied, and the range cannot be made or armed mixed', () => {
  const { w, mine: [a] } = room(); const dealt = a.arms, hash = stateHash(room().w);
  for (const arm of ['sniper', 'guns', 'twin', 'mixed', 'cannon']) { send(w, 0, { arm }); const ev = tick(w); assert.ok(!ev.some(e => e.type === 'deny' || e.type === 'arms' || e.type === 'armsNext'), arm); assert.equal(a.arms, dealt); }
  const same = room().w; for (let i = 0; i < 5; i++) { send(same, 0); tick(same); } assert.equal(stateHash(w), stateHash(same), 'a world that was sent picks is the world that was not'); assert.notEqual(stateHash(w), hash);
  const plain = room([0], { arms: 'standard' }); send(plain.w, 0, { arm: 'sniper' });
  assert.deepEqual(tick(plain.w).filter(e => e.type === 'deny').map(e => e.why), ['Weapons are changed only in the range']); assert.ok(plain.w.soldiers.every(s => !('arms' in s) && !('armsT' in s)));
  const r = createWorld({ battle: 'range', seats: [0], arms: 'mixed' }); assert.equal(r.arms, 'twin', 'the range is given what its room issues instead');
  send(r, 0, { arm: 'mixed' }); assert.deepEqual(tick(r).filter(e => e.type === 'deny').map(e => e.why), ['That loadout cannot be picked']); assert.equal(r.arms, 'twin');
  assert.equal(createWorld({ battle: 'tdm', seats: [0], arms: 'mixed', sandbox: true }).arms, 'standard');
});

test('a bot dealt the sniper\'s arms fires an M24, and a bot dealt a gun fires the gun', () => {
  const w = createWorld({ battle: 0, pilots: 0, arms: 'mixed', seed: 11 }); assert.ok(w.soldiers.some(s => s.arms === 'sniper' && s.hand === 'm24')); assert.ok(w.soldiers.filter(s => s.arms === 'grenadier').every(s => s.grenades === 2));
  const shots = { m24: 0, gun: 0 };
  for (let i = 0; i < 1500 && !(shots.m24 && shots.gun); i++) for (const e of tick(w)) if (e.type === 'shot') { const by = w.soldiers[e.id]; assert.equal(e.weapon === 'm24', by.arms === 'sniper', `a ${by.arms} fired ${e.weapon || 'the gun'}`); shots[e.weapon || 'gun']++; }
  assert.ok(shots.m24 > 0, 'a bot sniper fired'); assert.ok(shots.gun > 0, 'and a bot with a gun fired it');
});

test('what a soldier carries is its own loadout\'s: beside a pilot with gun and blade, one with guns only cannot throw a blade or pick one up', () => {
  const { w, mine: [a, b] } = room([0, 0]); a.arms = 'guns'; a.blade = false; a.hand = 'gun'; a.grenades = 0; b.arms = 'standard'; b.blade = true; b.hand = 'gun'; b.grenades = 0;
  assert.ok(!carries(w, 'blade', a)); assert.ok(carries(w, 'blade', b));
  send(w, 0, { throw: true, slash: true }); send(w, 1, { throw: true }); let ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'throw').map(e => e.id), [b.id]); assert.ok(!ev.some(e => e.type === 'deny'), 'a suit with no blade in its loadout is told nothing, as in a guns battle');
  run(w, 1); drainEvents(w); // (the thrower's moment of grace, and its blade is far off by now)
  for (const s of [a, b]) w.blades.push({ id: w.bladeSeq++, owner: -1, army: -1, state: 'loose', t: w.time, pos: s.pos.clone(), vel: V3(), dir: V3(0, -1, 0) });
  send(w, 0); send(w, 1); ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'pickup').map(e => e.id), [b.id]); assert.ok(b.blade); assert.ok(!a.blade);
});

test('a mirror shows the loadout each soldier was dealt after one snapshot, a snapshot has no pick, and a battle that is not mixed sends no arms', () => {
  const { w, mine: [a] } = room([0, 0]); freezePart(a, 'torso', null); run(w, MODES.tdm.respawn + 0.5);
  const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))); assert.deepEqual(snap.arms, w.soldiers.map(s => MIXED.pick.indexOf(s.arms))); assert.ok(!('pick' in snap));
  const m = createMirror(worldConfig(w)); assert.ok(isMixed(m)); applySnapshot(m, snap, 0);
  assert.deepEqual(arms(m), arms(w)); assert.deepEqual(m.soldiers.map(s => s.hand), w.soldiers.map(s => s.hand)); assert.deepEqual(m.soldiers.map(s => s.grenades), w.soldiers.map(s => s.grenades));
  const plain = encodeSnapshot(createWorld({ battle: 'tdm', seats: [0] })); assert.ok(!('arms' in plain) && !('pick' in plain) && !('gren' in plain)); assert.ok(PROTOCOL >= 19);
});

test('a mixed battle replays to the same hash from its seed and command log, deals and all, and its hash tells two loadouts apart', () => {
  const play = () => { const w = createWorld({ battle: 'tdm', seats: [0, 1], arms: 'mixed', seed: 77 }); const hs = [];
    for (let i = 0; i < 1200; i++) { const k = i * 0.01; for (const id of [0, 1]) setCommand(w, id, { ...emptyCommand(), q: [0, 1, 0, 0], aim: [Math.sin(k + id), 0.1, -Math.cos(k + id)], fire: i > 30 && i % 11 === id, swap: i === 200 + id, push: i === 20 ? { dir: [0, 0, id ? 1 : -1], power: 0.7 } : null }); step(w); if (i % 150 === 149) hs.push(stateHash(w) + arms(w).join()); }
    return hs.join(' '); };
  assert.equal(play(), play());
  const one = room().w, two = room().w; two.soldiers[0].arms = MIXED.deal.find(k => k !== two.soldiers[0].arms); assert.notEqual(stateHash(one), stateHash(two));
});

test('a mixed world made for a star, the showreel\'s, still issues arms by place, as its battles were recorded', () => {
  const w = createWorld({ battle: 'tdm', arms: 'mixed', seats: [], seed: 5, star: true }); assert.ok(w.star != null);
  for (const s of w.soldiers) if (s.id !== w.star) assert.equal(s.arms, MIXED.place[s.idx % MIXED.place.length]);
});

// taken on main before mixed arms (df86942): 600 ticks of bots, seed 4242. The world's hash, how many events, a digest of every event and a digest of every third tick's snapshot
// (the team fight was six a side then)
// (fewer events: bots that crawled into each other on an octahedral star's face bumped on every tick, 224 and 239 bumps here; held by its edges a crawl does not drive into a body it touches (physics.js crawlTouch): 85 and 85, and pushes, swings and shots went up.
// all three taken again when an octahedral star came to be held by its edges (physics.js: edgeCrawl, edgeGlue, #3): standard f76310a1, 349 events, ef0a1e49c512, 3067911296b6; sniper c8c8e259, 374, 7b93a0e13482, 286425c38fac; grenadier b102b495, 100, 4e55af8e9ca3, 661fb6a82e2b)
const PINS = {
  standard: [{ battle: 0, arms: 'standard' }, 'b10b328a', 251, 'baed1e5c1eb8', '584f9feb01b6'], // (taken again when every shot came to kick the body it hits, constants.SHOT: it was 866f5b44, 406 events, 201af5f7ec45, 1fdfd6dca421)
  // (the sniper's events were taken again when tucked legs came to cover a cone, constants.TUCK: an M24's shot names the part it lands on, and beside the knees that is no longer the legs. The world's hash did not move; the events were 2273ffb4016f)
  sniper: [{ battle: 0, arms: 'sniper' }, 'df18c949', 268, '587b759d69ff', 'b60f3524c75b'], // (taken again when every shot came to kick the body it hits, constants.SHOT: it was 7797d413, 543ced12efb2, 3802325e610b)
  grenadier: [{ battle: 'tdm', team: 6, arms: 'grenadier' }, '3d9579d4', 121, '70412fed1150', 'c7657173998c'], // (taken again when weapons came loose (loose.js) and a frozen bot to stay out 60 s (BOT_RESPAWN.out), one arms freeze in it now dropping its weapons: it was 1578aba7, 100 events, f11a872c62e2, aa89dc4c5972. Taken again when every shot came to kick the body it hits, constants.SHOT: it was 3884339b, 107 events, 64c28a756bbc, 432499319d79. taken again when a hand came to refuse a catch it could not hold (catchLoad): it was a7eb08ba, 111 events, c392c2158865, d6958862fc4e. taken again when a grip came to close on the drawn suit and slip under more than a hand holds: it was 51f35017, 106 events, 5b3f7979a5c7, f3de8caffa8a. Before that when a grip came to join the two suits at the hand (physics.holdStep): it was cda810f6, 108 events) (The snapshots taken again when they came to say what a disarmed suit was issued, `was`: they were 42401307fad7)
  twin: [{ battle: 'duel', map: 'forest', arms: 'twin' }, '3d3538ce', 169, 'aa291c3184ca', 'fff5d638c542'],
  // (PROTOCOL 23: every snapshot was taken again when a suit's flags came to say his hand is empty (bit 30); they were a890aba9a113, c543bc72a7e3, 555edd33c046, 25e12fb0600f. The grenadier's world and events too, when frozen arms stopped being an Out
  // and took the weapons instead (combat.freezePart): one arms freeze in it; they were d71422b1, 102 events, add634a0398e)
  // (every world and snapshot taken again when a frozen suit's turn came to be capped (SPIN.frozen) and a frozen bot to stay out 20 s (BOT_RESPAWN.out): the events did not move; the worlds were f3a7360e, e293c150, 07a59e86, 6bd9e76f, the snapshots 70e7626178e1, 7a1a2c4eaa79, 79523e823495, 9eb85475a5b9)
  // (all four taken again when a live suit came to steady itself (SPIN.settle), a hit to count for the part of the drawn suit it is on (combat.zoneAlong) and a cut to land through its sweep (blade.followCut))
};
for (const [name, [cfg, hash, count, events, snaps]] of Object.entries(PINS)) test(`a ${name} battle is as it was before mixed arms: the same hash, events and snapshots over 600 ticks of bots`, () => {
  const w = createWorld({ ...cfg, diff: 1, pilots: 0, seed: 4242 }), ev = createHash('sha1'), sn = createHash('sha1'); let n = 0; assert.equal(w.arms, name);
  for (let i = 0; i < 600; i++) { step(w); for (const e of drainEvents(w)) { ev.update(JSON.stringify(e)); n++; } if (i % 3 === 0) sn.update(JSON.stringify(encodeSnapshot(w))); }
  assert.deepEqual([stateHash(w), n, ev.digest('hex').slice(0, 12), sn.digest('hex').slice(0, 12)], [hash, count, events, snaps]);
});
