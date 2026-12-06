// Mixed arms: a battle in which every soldier has a loadout of its own (`s.arms`), each pilot picks theirs with the command's `arm`, and suits with no pilot are dealt one by their place (weapons.js MIXED), with the wire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, bind, carries, firearmOf, grenadesOf, loadoutOf, isMixed, LOADOUTS, DEV_LOADOUTS, MIXED, MODES, TAKEOVER_DELAY, V3 } from '../src/sim/index.js';
import { issueLoadout } from '../src/sim/weapons.js';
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
// an event without the time it carries
const bare = ({ t, ...e }) => e;

test('the mixed loadout is in the data: five loadouts to pick, a table to deal from, and five seconds to change your mind', () => {
  assert.equal(LOADOUTS.mixed.mixed, true); assert.equal(LOADOUTS.mixed.name, 'Mixed');
  assert.deepEqual(MIXED.pick, ['standard', 'guns', 'blades', 'sniper', 'grenadier']); assert.equal(MIXED.swapFor, 5); assert.equal(MIXED.unpicked, 'standard');
  for (const k of [...MIXED.pick, ...MIXED.deal]) assert.ok(Object.hasOwn(LOADOUTS, k) && !LOADOUTS[k].mixed, k);
  assert.ok(isMixed(createWorld({ arms: 'mixed', pilots: 0 }))); assert.ok(!isMixed(createWorld({ pilots: 0 })));
});

test('in a mixed battle two pilots who pick sniper and grenadier at the start hold an M24 and a gun with two grenades, and a third who picks nothing has gun and blade', () => {
  const { w, mine: [a, b, c] } = room([0, 0, 0]);
  assert.deepEqual([a.arms, b.arms, c.arms], ['standard', 'standard', 'standard'], 'a pilot who has not picked starts with gun and blade, whatever their place was dealt');
  send(w, 0, { arm: 'sniper' }); send(w, 1, { arm: 'grenadier' }); send(w, 2); const ev = tick(w);
  assert.deepEqual([a.arms, a.hand, a.blade, a.grenades], ['sniper', 'm24', true, 0]);
  assert.deepEqual([b.arms, b.hand, b.blade, b.grenades], ['grenadier', 'gun', true, 2]);
  assert.deepEqual([c.arms, c.hand, c.blade, c.grenades], ['standard', 'gun', true, 0]);
  assert.deepEqual(ev.filter(e => e.type === 'arms').map(bare), [{ type: 'arms', id: a.id, pilot: 0, arms: 'sniper', hand: 'm24' }, { type: 'arms', id: b.id, pilot: 1, arms: 'grenadier', hand: 'gun' }]);
  assert.equal(firearmOf(w, a), 'm24'); assert.equal(firearmOf(w, b), 'gun'); assert.equal(grenadesOf(w, b), 2); assert.equal(grenadesOf(w, a), 0); assert.equal(loadoutOf(w, a), LOADOUTS.sniper);
  send(w, 0, { fire: true }); assert.equal(tick(w).find(e => e.type === 'shot').weapon, 'm24', 'and the trigger fires what is in the hand');
});

test('a pick ten seconds into the battle waits, and is in hand after that suit is frozen whole and issued again', () => {
  const { w, mine: [a] } = room(); run(w, 10); drainEvents(w);
  send(w, 0, { arm: 'sniper' }); const ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'arms' || e.type === 'armsNext').map(bare), [{ type: 'armsNext', id: a.id, pilot: 0, arms: 'sniper' }]);
  assert.deepEqual([a.arms, a.hand, w.pilots[0].arms], ['standard', 'gun', 'sniper']);
  freezePart(a, 'torso', null); assert.ok(a.full); run(w, MODES.tdm.respawn + 0.5);
  assert.ok(!a.full); assert.deepEqual([a.arms, a.hand], ['sniper', 'm24']);
  send(w, 0, { arm: 'grenadier' }); tick(w); assert.deepEqual([a.arms, a.grenades], ['grenadier', 2], 'and just after a thaw the pilot can change again');
});

test('a pick while the legs are frozen waits for the next suit', () => {
  const { w, mine: [a] } = room(); freezePart(a, 'legs', null);
  send(w, 0, { arm: 'sniper' }); const ev = tick(w);
  assert.ok(ev.some(e => e.type === 'armsNext' && e.arms === 'sniper')); assert.ok(!ev.some(e => e.type === 'arms'));
  assert.deepEqual([a.arms, a.hand], ['standard', 'gun']);
});

test('a suit that has thrown a grenade is not issued again by a second pick: the pick waits', () => {
  const { w, mine: [a] } = room(); send(w, 0, { arm: 'grenadier' }); tick(w);
  send(w, 0, { swap: true }); tick(w); send(w, 0, { swap: true }); tick(w); assert.equal(a.hand, 'grenade'); send(w, 0, { fire: true }); tick(w); assert.equal(a.grenades, 1);
  send(w, 0, { arm: 'sniper' }); const ev = tick(w); assert.ok(ev.some(e => e.type === 'armsNext')); assert.deepEqual([a.arms, a.grenades], ['grenadier', 1]);
});

test('a loadout that is not for picking is denied: two swords and mixed itself with a message, and a name nobody knows is dropped from the command', () => {
  const { w, mine: [a] } = room();
  for (const arm of ['twin', 'mixed']) { send(w, 0, { arm }); const ev = tick(w); assert.deepEqual(ev.filter(e => e.type === 'deny').map(e => e.why), ['That loadout cannot be picked'], arm); assert.equal(a.arms, 'standard'); assert.equal(w.pilots[0].arms, undefined); }
  assert.ok(Object.hasOwn(DEV_LOADOUTS, 'twin'));
  send(w, 0, { arm: 'cannon' }); const ev = tick(w); assert.ok(!ev.some(e => e.type === 'deny' || e.type === 'arms' || e.type === 'armsNext')); assert.equal(a.arms, 'standard'); assert.equal(w.arms, 'mixed');
});

test('outside the range and a mixed battle a pick is still denied, no soldier has a loadout of its own, and the range cannot be made or armed mixed', () => {
  const { w, mine: [a] } = room([0], { arms: 'standard' });
  send(w, 0, { arm: 'sniper' }); const ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'deny').map(e => e.why), ['Weapons are changed only in the range']); assert.equal(a.hand, 'gun');
  assert.ok(w.soldiers.every(s => !('arms' in s) && !('armsT' in s))); assert.equal(w.pilots[0].arms, undefined);
  const r = createWorld({ battle: 'range', seats: [0], arms: 'mixed' }); assert.equal(r.arms, 'twin', 'the range is given what its room issues instead');
  send(r, 0, { arm: 'mixed' }); assert.deepEqual(tick(r).filter(e => e.type === 'deny').map(e => e.why), ['That loadout cannot be picked']); assert.equal(r.arms, 'twin');
  send(r, 0, { arm: 'sniper' }); assert.ok(tick(r).some(e => e.type === 'arm' && e.arms === 'sniper'), 'and the range arms as it did');
  assert.equal(createWorld({ battle: 'tdm', seats: [0], arms: 'mixed', sandbox: true }).arms, 'standard');
});

test('suits with no pilot are dealt the table by their place in their toon, and a bot sniper fires an M24', () => {
  const w = createWorld({ battle: 0, pilots: 0, arms: 'mixed', seed: 11 });
  for (const s of w.soldiers) assert.equal(s.arms, MIXED.deal[s.idx % MIXED.deal.length]);
  const snipers = w.soldiers.filter(s => s.arms === 'sniper'); assert.ok(snipers.length > 0 && snipers.every(s => s.hand === 'm24')); assert.ok(w.soldiers.filter(s => s.arms === 'grenadier').every(s => s.grenades === 2));
  const shots = { m24: 0, gun: 0 };
  for (let i = 0; i < 1500 && !(shots.m24 && shots.gun); i++) for (const e of tick(w)) if (e.type === 'shot') { const by = w.soldiers[e.id]; assert.equal(e.weapon === 'm24', by.arms === 'sniper', `a ${by.arms} fired ${e.weapon || 'the gun'}`); shots[e.weapon || 'gun']++; }
  assert.ok(shots.m24 > 0, 'a bot sniper fired'); assert.ok(shots.gun > 0, 'and a bot with a gun fired it');
});

test('what a soldier carries is its own loadout\'s: beside a pilot with gun and blade, one with guns only cannot throw a blade or pick one up', () => {
  const { w, mine: [a, b] } = room([0, 0]); send(w, 0, { arm: 'guns' }); send(w, 1); tick(w);
  assert.deepEqual([a.arms, a.blade, b.arms, b.blade], ['guns', false, 'standard', true]); assert.ok(!carries(w, 'blade', a)); assert.ok(carries(w, 'blade', b));
  send(w, 0, { throw: true, slash: true }); send(w, 1, { throw: true }); let ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'throw').map(e => e.id), [b.id]); assert.ok(!ev.some(e => e.type === 'deny'), 'a suit with no blade in its loadout is told nothing, as in a guns battle');
  send(w, 0, { throw: true }); send(w, 1, { throw: true }); ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'deny').map(e => [e.pilot, e.why]), [[1, 'No blade left to throw']]);
  run(w, 1); drainEvents(w); // (the thrower's moment of grace, and its blade is far off by now)
  for (const s of [a, b]) w.blades.push({ id: w.bladeSeq++, owner: -1, army: -1, state: 'loose', t: w.time, pos: s.pos.clone(), vel: V3(), dir: V3(0, -1, 0) });
  send(w, 0); send(w, 1); ev = tick(w);
  assert.deepEqual(ev.filter(e => e.type === 'pickup').map(e => e.id), [b.id]); assert.ok(b.blade); assert.ok(!a.blade);
});

test('a pilot who takes over a suit fights with what that suit carries until it is issued again, and then with their pick', () => {
  const w = createWorld({ battle: 0, seats: [0], arms: 'mixed', seed: 5 }); bind(w); for (const army of w.armies) army.inert = true;
  const p = w.pilots[0], first = p.soldier; send(w, 0, { arm: 'blades' }); tick(w); assert.deepEqual([first.arms, first.hand], ['blades', 'blade']);
  freezePart(first, 'torso', null); run(w, TAKEOVER_DELAY + 0.1); send(w, 0, { takeover: true }); tick(w);
  const next = p.soldier; assert.notEqual(next, first); assert.equal(next.pilot, 0);
  assert.equal(next.arms, MIXED.deal[next.idx % MIXED.deal.length]); assert.notEqual(next.arms, 'blades'); assert.equal(p.arms, 'blades');
  bind(w); issueLoadout(next, w); assert.deepEqual([next.arms, next.hand], ['blades', 'blade']);
  issueLoadout(first, w); assert.equal(first.arms, MIXED.deal[first.idx % MIXED.deal.length], 'and the suit the pilot left is a bot\'s again');
});

test('a mirror shows each soldier\'s loadout and each pilot\'s pick after one snapshot, and a battle that is not mixed sends neither', () => {
  const { w, mine: [a, b] } = room([0, 0]); send(w, 0, { arm: 'blades' }); send(w, 1, { arm: 'sniper' }); tick(w);
  run(w, 6); send(w, 1, { arm: 'grenadier' }); tick(w);
  const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))); assert.deepEqual(snap.arms, w.soldiers.map(s => MIXED.pick.indexOf(s.arms))); assert.deepEqual(snap.pick, [2, 4]);
  const m = createMirror(worldConfig(w)); assert.ok(isMixed(m)); applySnapshot(m, snap, 0);
  assert.deepEqual(m.soldiers.map(s => s.arms), w.soldiers.map(s => s.arms)); assert.deepEqual(m.soldiers.map(s => s.hand), w.soldiers.map(s => s.hand));
  assert.deepEqual([m.soldiers[a.id].arms, m.soldiers[a.id].hand, m.soldiers[b.id].arms, m.soldiers[b.id].hand], ['blades', 'blade', 'sniper', 'm24']);
  assert.deepEqual(m.pilots.map(p => p.arms), ['blades', 'grenadier'], 'the second pilot\'s pick waits for the next suit');
  assert.deepEqual(m.soldiers.map(s => s.grenades), w.soldiers.map(s => s.grenades));
  const plain = encodeSnapshot(createWorld({ battle: 'tdm', seats: [0] })); assert.ok(!('arms' in plain) && !('pick' in plain) && !('gren' in plain));
  assert.ok(PROTOCOL >= 16);
});

test('a mixed battle replays to the same hash from its seed and command log, and its hash tells two loadouts apart', () => {
  const play = (picks = ['sniper', 'grenadier']) => { const w = createWorld({ battle: 'tdm', seats: [0, 1], arms: 'mixed', seed: 77 }); const hs = [];
    for (let i = 0; i < 600; i++) { const k = i * 0.01; for (const id of [0, 1]) setCommand(w, id, { ...emptyCommand(), q: [0, 1, 0, 0], aim: [Math.sin(k + id), 0.1, -Math.cos(k + id)], arm: i === 2 || i === 400 ? picks[(id + (i > 2)) % 2] : null, fire: i > 30 && i % 11 === id, swap: i === 200 + id, push: i === 20 ? { dir: [0, 0, id ? 1 : -1], power: 0.7 } : null }); step(w); if (i % 150 === 149) hs.push(stateHash(w)); }
    return hs.join(' '); };
  assert.equal(play(), play());
  const still = arm => { const { w } = room(); send(w, 0, { arm }); tick(w); return stateHash(w); };
  assert.notEqual(still('guns'), still('blades')); assert.equal(still('sniper'), still('sniper'));
});

// taken on main before mixed arms (df86942): 600 ticks of bots, seed 4242. The world's hash, how many events, a digest of every event and a digest of every third tick's snapshot
const PINS = {
  standard: [{ battle: 0, arms: 'standard' }, '866f5b44', 406, '201af5f7ec45', '1fdfd6dca421'],
  sniper: [{ battle: 0, arms: 'sniper' }, '7797d413', 405, '2273ffb4016f', '3802325e610b'],
  grenadier: [{ battle: 'tdm', arms: 'grenadier' }, 'cda810f6', 108, 'a29e3db618e8', '1b6d78441c5b'],
  twin: [{ battle: 'duel', map: 'forest', arms: 'twin' }, '6bd9e76f', 169, 'aa291c3184ca', '25e12fb0600f'],
};
for (const [name, [cfg, hash, count, events, snaps]] of Object.entries(PINS)) test(`a ${name} battle is as it was before mixed arms: the same hash, events and snapshots over 600 ticks of bots`, () => {
  const w = createWorld({ ...cfg, diff: 1, pilots: 0, seed: 4242 }), ev = createHash('sha1'), sn = createHash('sha1'); let n = 0; assert.equal(w.arms, name);
  for (let i = 0; i < 600; i++) { step(w); for (const e of drainEvents(w)) { ev.update(JSON.stringify(e)); n++; } if (i % 3 === 0) sn.update(JSON.stringify(encodeSnapshot(w))); }
  assert.deepEqual([stateHash(w), n, ev.digest('hex').slice(0, 12), sn.digest('hex').slice(0, 12)], [hash, count, events, snaps]);
});

test('a pick does not clear the bolt: a sniper who picks another loadout and back cannot fire again before the M24 allows it', () => {
  const { w } = room([0]); send(w, 0, { arm: 'sniper' }); tick(w);
  send(w, 0, { fire: true }); assert.equal(tick(w).filter(e => e.type === 'shot').length, 1);
  send(w, 0, { arm: 'standard' }); tick(w); send(w, 0, { arm: 'sniper', fire: true });
  let shots = 0; for (let i = 0; i < 30; i++) { shots += tick(w).filter(e => e.type === 'shot').length; send(w, 0, { fire: true }); }
  assert.equal(shots, 0, 'no shot of any kind in the half second after the first');
});

test('a pick does not make the suit new again: after five seconds a pick waits, however many were made before', () => {
  const { w, mine } = room([0]);
  for (let i = 0; i < 60 * 6; i++) { if (i % 30 === 0) send(w, 0, { arm: i % 60 ? 'sniper' : 'guns' }); tick(w); }
  const was = mine[0].arms; send(w, 0, { arm: was === 'grenadier' ? 'blades' : 'grenadier' });
  const ev = tick(w); assert.ok(ev.some(e => e.type === 'armsNext'), 'the pick waits'); assert.equal(mine[0].arms, was);
});

test('two mixed worlds that differ only in a pick that is waiting do not hash the same', () => {
  const a = room([0]).w, b = room([0]).w;
  for (let i = 0; i < 60 * 6; i++) { tick(a); tick(b); }
  send(a, 0, { arm: 'sniper' }); send(b, 0, {}); tick(a); tick(b);
  assert.notEqual(stateHash(a), stateHash(b));
});
