// Magazines (ammo.js): a world made with `ammo` issues each firearm a magazine and spares, the command's `reload` changes and tops them up, and a frozen body held with Grab hands its fullest over
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, bind, drainEvents, stateHash, freezePart, firearmOf, roundsOf, capOf, missing, changeAt, STEP, AMMO, MAGS, FIRE_CD, V3 } from '../src/sim/index.js';
import { encodeSnapshot, createMirror, applySnapshot, advanceMirror, worldConfig } from '../src/net/protocol.js';

function room(arms = 'standard', o = {}) {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 7, map: 'sphere', arms, ammo: 2, ...o }); bind(w); w.stars = []; w.cover = [];
  w.soldiers.forEach((s, i) => { s.pos.set(-40 + i * 6, 30, 0); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.contact = null; s.grab = false; s.puppet = true; s.ai.cmd = emptyCommand(); });
  const a = w.pilots[0].soldier, foe = w.soldiers.find(s => s.army !== a.army); return { w, a, foe };
}
const run = (w, seconds, c = {}) => { const ev = []; for (let i = 0; i < Math.round(seconds / STEP); i++) { setCommand(w, 0, Object.assign(emptyCommand(), { aim: [0, 1, 0] }, c)); step(w); ev.push(...drainEvents(w)); } return ev; };
const mags = (s, k = 'gun') => [s.am[k].in, ...s.am[k].sp];

test('A world made without ammo is endless and hashes as it always did; one made with it issues the gun 20 rounds and the spares asked for, and the M24 five rounds and never more than one spare', () => {
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); assert.equal(plain.ammo, undefined); assert.equal(plain.soldiers[0].am, undefined);
  const again = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); for (let i = 0; i < 120; i++) { step(plain); step(again); } assert.equal(stateHash(plain), stateHash(again));
  const { a } = room('all'); assert.deepEqual(mags(a), [20, 20, 20]); assert.deepEqual(mags(a, 'm24'), [5, 5]);
  const four = room('all', { ammo: 4 }); assert.deepEqual(mags(four.a), [20, 20, 20, 20, 20]); assert.deepEqual(mags(four.a, 'm24'), [5, 5]);
  for (const bad of [-1, 9, 1.5, '2', true]) assert.equal(createWorld({ battle: 'tdm', seats: [0], ammo: bad }).ammo, undefined, `${bad} is no number of spares`);
  assert.equal(createWorld({ battle: 'duel', seats: [0], map: 'forest', ammo: 2 }).ammo, undefined, 'a room with gravity has no guns');
  assert.equal(room('blades').a.am.gun, undefined, 'no magazines for a weapon he does not carry');
});

test('Every shot is a round out of the magazine in the gun, the last one starts the change by itself, and the gun does not fire while it is changed', () => {
  const { w, a } = room(); const ev = run(w, 20 * FIRE_CD + 1, { fire: true });
  assert.equal(ev.filter(e => e.type === 'shot' && e.id === a.id).length, 20, 'twenty shots and no more'); assert.ok(ev.some(e => e.type === 'reload' && e.id === a.id));
  assert.ok(a.rl > 0, 'changing'); assert.deepEqual(mags(a), [0, 20, 20]);
  const more = run(w, AMMO.gun.drop.t, { fire: true }); assert.ok(more.some(e => e.type === 'loaded' && e.n === 20)); assert.equal(a.am.gun.sp.length, 1, 'the empty one is let go');
});

test('A tap of reload puts the fullest spare in and keeps the one that came out, with its rounds; held on, rounds move from the emptiest magazine into the fullest until one is part full', () => {
  const { w, a } = room(); a.am.gun = { in: 6, sp: [20, 9] };
  run(w, 0.1, { reload: true }); run(w, AMMO.gun.keep.t + 0.1); assert.deepEqual(mags(a), [20, 9, 6], 'nothing lost, nothing merged');
  a.am.gun = { in: 6, sp: [20, 9] }; const ev = run(w, AMMO.gun.keep.t + 6 * AMMO.gun.top + 0.5, { reload: true });
  assert.deepEqual(mags(a), [20, 15]); assert.equal(ev.filter(e => e.type === 'top').length, 6);
  a.am.gun = { in: 3, sp: [5, 2, 8] }; run(w, 12, { reload: true }); assert.deepEqual(mags(a), [18], 'four part-full magazines become one');
  a.am.gun = { in: 20, sp: [20, 4] }; run(w, 3, { reload: true }); assert.deepEqual(mags(a), [20, 20, 4], 'one part-full magazine is as good as it gets');
});

test('With both magazines part full a tap of reload switches between them, there and back, whichever holds more, a full one too; a hold only moves rounds', () => {
  const { w, a } = room(), K = AMMO.gun.keep, tap = () => { run(w, 0.1, { reload: true }); return run(w, K.t + 0.1); };
  a.am.gun = { in: 12, sp: [3] }; tap(); assert.deepEqual(mags(a), [3, 12]); tap(); assert.deepEqual(mags(a), [12, 3]); tap(); assert.deepEqual(mags(a), [3, 12], 'and again');
  a.am.gun = { in: 9, sp: [9] }; assert.ok(tap().some(e => e.type === 'loaded'), 'as full as each other: they still change places');
  a.am.gun = { in: 12, sp: [9, 4] }; tap(); assert.deepEqual(mags(a), [9, 12, 4], 'the fullest of the spares');
  a.am.gun = { in: 12, sp: [3] }; const ev = run(w, AMMO.hold + 3 * AMMO.gun.top + 0.2, { reload: true }); ev.push(...run(w, 1)); assert.deepEqual(mags(a), [15]); assert.ok(!ev.some(e => e.type === 'reload'), 'a hold changes nothing first');
  a.am.gun = { in: 12, sp: [8] }; run(w, AMMO.hold + AMMO.gun.top + 0.05, { reload: true }); run(w, 1); assert.equal(a.rl, 0); assert.equal(a.am.gun.in, 13, 'let go after a hold: no change');
  a.am.gun = { in: 20, sp: [7] }; tap(); assert.deepEqual(mags(a), [7, 20], 'a full one comes out when he asks'); a.am.gun = { in: 20, sp: [20] }; assert.ok(tap().some(e => e.type === 'loaded'), 'and for another full one'); a.am.gun = { in: 7, sp: [] }; assert.ok(!tap().some(e => e.type === 'reload'), 'no spare');
  a.am.gun = { in: 12, sp: [3] }; for (const c of [{ reload: true }, {}, { reload: true }, {}]) run(w, 0.05, c); assert.equal(a.rlD, true, 'two taps: the old one is dropped'); run(w, 3); assert.deepEqual(mags(a), [3]);
  a.am.gun = { in: 6, sp: [20] }; run(w, 0.1, { reload: true }); run(w, K.t - 0.2); assert.ok(a.rl > 0); run(w, 0.2, { reload: true }); run(w, 1); assert.deepEqual(mags(a), [20, 6], 'a press at the end of a change does not begin another');
});

test('Letting go of reload keeps what has moved, and another weapon in the hand stops a change', () => {
  const { w, a } = room(); a.am.gun = { in: 20, sp: [10, 6] }; run(w, AMMO.hold + 2 * AMMO.gun.top + 0.05, { reload: true }); run(w, 1);
  assert.deepEqual(mags(a), [20, 12, 4]);
  a.am.gun = { in: 2, sp: [20] }; run(w, 0.5, { reload: true }); assert.ok(a.rl > 0); run(w, 0.1, { slot: 2 }); assert.equal(a.hand, 'blade'); run(w, 3); assert.deepEqual(mags(a), [2, 20], 'the change did not happen');
});

test('With nothing left the gun clicks dry, a bot has no firearm and goes to its blade, and his own crate is missing something to give back', () => {
  const { w, a, foe } = room(); a.am.gun = { in: 0, sp: [] }; const ev = run(w, 1, { fire: true });
  assert.ok(!ev.some(e => e.type === 'shot' && e.id === a.id)); assert.ok(ev.some(e => e.type === 'dry' && e.id === a.id));
  assert.equal(firearmOf(w, a), null); assert.equal(firearmOf(w, foe), 'gun'); assert.equal(roundsOf(a, 'gun'), 0); assert.ok(missing(w, a), 'the crate has rounds for him');
});

test('The M24 fires five, changes by itself and fires five more', () => {
  const { w, a } = room('sniper'); assert.equal(a.hand, 'm24'); const ev = run(w, 40, { fire: true });
  assert.equal(ev.filter(e => e.type === 'shot' && e.id === a.id).length, 10, 'two magazines of five'); assert.deepEqual(mags(a, 'm24'), [0]);
});

test('A frozen body held with Grab hands over its fullest magazine, exactly as full as it is: into a free place, or for the holder\'s emptiest, and never past what he was issued', () => {
  const { w, a, foe } = room(); foe.pos.copy(a.pos).add(V3(0, 0, -1.5)); freezePart(foe, 'torso', null); foe.respawnAt = w.time + 600;
  a.am.gun = { in: 11, sp: [4] }; foe.am.gun = { in: 7, sp: [20, 13] };
  const ev = run(w, 4, { grab: true, aim: [0, 0, -1] }); assert.equal(a.hold, foe, 'he holds the body');
  const took = ev.filter(e => e.type === 'loot' && e.mag === 'gun').map(e => e.n); assert.deepEqual(took, [20, 13], 'the 20 into the free place, the 13 for his 4, and the 7 is less than anything he has');
  assert.deepEqual(mags(a), [11, 20, 13]); assert.equal(1 + a.am.gun.sp.length, capOf(w, 'gun')); assert.deepEqual(mags(foe).sort((x, y) => x - y), [4, 7], 'his 4 stays on the body, beside the 7 nobody wanted');
});

test('Magazines cross the wire: a mirror made from the config has every suit\'s, and the command keeps reload', () => {
  const { w, a } = room('all'); a.am.gun = { in: 3, sp: [20] }; run(w, 0.2, { reload: true });
  const m = createMirror(worldConfig(w)); assert.equal(m.ammo, 2); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  const b = m.soldiers[a.id]; assert.deepEqual(mags(b), [3, 20]); assert.deepEqual(mags(b, 'm24'), [5, 5]); assert.ok(b.rl > 0);
  assert.equal(sanitizeCommand({ reload: 1 }).reload, true); assert.equal(sanitizeCommand({}).reload, false);
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); assert.equal(encodeSnapshot(plain).am, undefined); assert.equal(worldConfig(plain).ammo, undefined);
});

test('A change goes through its stages: the old magazine out and on the belt, none in the gun, the new one in, and only then does the gun fire', () => {
  const { w, a } = room(), K = AMMO.gun.keep; a.am.gun = { in: 6, sp: [20, 9] };
  const ev = run(w, 0.1, { reload: true }); assert.ok(ev.some(e => e.type === 'reload')); run(w, K.out - 0.15); assert.deepEqual(mags(a), [6, 20, 9], 'still in'); assert.ok(!a.am.gun.no);
  const out = run(w, 0.1); assert.deepEqual(out.filter(e => e.type === 'magout').map(e => [e.n, e.drop, e.l]), [[6, false, -1]]); assert.equal(a.am.gun.no, true); assert.deepEqual(mags(a), [0, 20, 9, 6]);
  const mid = run(w, K.in - K.out - 0.1, { fire: true }); assert.ok(!mid.some(e => e.type === 'shot' && e.id === a.id)); assert.ok(a.am.gun.no, 'none in the gun');
  const home = run(w, 0.1); assert.deepEqual(home.filter(e => e.type === 'magin').map(e => e.n), [20]); assert.equal(a.am.gun.no, false); assert.ok(a.rl > 0, 'in, and not ready');
  assert.ok(!run(w, K.t - K.in - 0.1, { fire: true }).some(e => e.type === 'shot' && e.id === a.id)); assert.ok(run(w, 0.2, { fire: true }).some(e => e.type === 'shot' && e.id === a.id)); assert.equal(w.mags.length, 0);
});

test('Reload pressed again before the old magazine is out drops it: quicker, and it floats off with its rounds; pressed again after, nothing changes', () => {
  const { w, a } = room(), D = AMMO.gun.drop; a.am.gun = { in: 12, sp: [20] };
  run(w, 0.1, { reload: true }); run(w, 0.05); run(w, 0.05, { reload: true }); assert.equal(a.rlD, true); const at = changeAt(a); assert.ok(at > 0.1 && at < D.out, `${at}`);
  let t = 0.2, n = 0; while (a.rl > 0 && n++ < 300) { run(w, STEP); t += STEP; } assert.ok(t < AMMO.gun.keep.t - 0.3, `${t} s, quicker than keeping it`);
  assert.deepEqual(mags(a), [20], 'the twelve are gone from him'); assert.equal(w.mags.length, 1); assert.equal(w.mags[0].n, 12); assert.equal(w.mags[0].kind, 'gun'); assert.ok(w.mags[0].vel.length() > 0.5, 'and drift away');
  const late = room(); late.a.am.gun = { in: 12, sp: [20] }; run(late.w, 0.1, { reload: true }); run(late.w, AMMO.gun.keep.out); run(late.w, 0.1, { reload: true }); assert.equal(late.a.rlD, false); run(late.w, 3); assert.deepEqual(mags(late.a), [20, 12]); assert.equal(late.w.mags.length, 0);
});

test('An empty magazine is let go and is nothing to the rules; a change stopped after the old one is out leaves none in the gun, and starts again from there when the gun is back in the hand', () => {
  const { w, a } = room(); a.am.gun = { in: 0, sp: [20] }; const ev = run(w, AMMO.gun.drop.out + 0.1); assert.deepEqual(ev.filter(e => e.type === 'magout').map(e => [e.n, e.drop, e.l]), [[0, true, 0]]); assert.equal(w.mags.length, 0);
  run(w, 0.1, { slot: 2 }); assert.equal(a.rl, 0); assert.equal(a.am.gun.no, true); run(w, 1); assert.deepEqual(mags(a), [0, 20]);
  const back = run(w, 0.1, { slot: 1 }); assert.ok(back.some(e => e.type === 'reload')); let n = 0; while (a.rl > 0 && n++ < 300) run(w, STEP);
  assert.deepEqual(mags(a), [20]); assert.ok(n * STEP < AMMO.gun.drop.t - AMMO.gun.drop.out + 0.1, 'shorter: the old one is already out');
});

test('A kept change broken off after the old one is out goes on as a kept one: putting the gun away and back is no way to change faster', () => {
  const { w, a } = room(); a.am.gun = { in: 6, sp: [20, 9] }; const K = AMMO.gun.keep; run(w, 0.1, { reload: true }); run(w, K.out); assert.equal(a.am.gun.no, true); run(w, 0.1, { slot: 2 }); assert.equal(a.rl, 0); run(w, 0.05, { slot: 1 });
  run(w, 0.05, { reload: true }); assert.equal(a.rlD, false); assert.ok(a.rl > K.t - K.out - 0.2, `${a.rl}`);
});

test('A magazine floating in reach is taken with Grab: into a free place, or for the emptiest spare, which floats on in its place; never by who just dropped it, by busy hands, or by one it is no use to', () => {
  const put = (w, a, n, o = {}) => { const l = { id: ++w.magSeq, kind: 'gun', n, pos: a.pos.clone().add(V3(0, 0, -1)), vel: V3(), from: -1, t: w.time, until: w.time + 60, ...o }; w.mags = [l]; return l; };
  { const { w, a } = room(); a.am.gun = { in: 5, sp: [9] }; put(w, a, 14); const ev = run(w, 0.2, { grab: true }); assert.deepEqual(ev.filter(e => e.type === 'pickup').map(e => [e.mag, e.n]), [['gun', 14]]); assert.deepEqual(mags(a), [5, 14, 9]); assert.equal(w.mags.length, 0); }
  { const { w, a } = room(); a.am.gun = { in: 5, sp: [20, 3] }; put(w, a, 14); run(w, 1.5, { grab: true }); assert.deepEqual(mags(a), [5, 20, 14]); assert.equal(w.mags.length, 1); assert.equal(w.mags[0].n, 3, 'his three float where it was'); }
  { const { w, a } = room(); a.am.gun = { in: 5, sp: [20, 18] }; put(w, a, 14); run(w, 1, { grab: true }); assert.equal(w.mags[0].n, 14, 'no use to him'); }
  { const { w, a } = room(); a.am.gun = { in: 5, sp: [] }; put(w, a, 14, { from: a.id }); run(w, MAGS.mine - 0.1, { grab: true }); assert.equal(w.mags.length, 1); run(w, 0.3, { grab: true }); assert.equal(w.mags.length, 0); }
  { const { w, a } = room(); a.am.gun = { in: 0, sp: [] }; put(w, a, 14); run(w, 0.2, { grab: true }); run(w, AMMO.gun.drop.t); assert.deepEqual(mags(a), [14], 'an empty gun takes it at once'); }
  { const { w, a } = room('blades'); put(w, a, 14); run(w, 1, { grab: true }); assert.equal(w.mags.length, 1, 'he has no gun'); }
});

test('A dropped magazine floats off where its owner looks, whichever way his body faces', () => {
  for (const aim of [[0, 0, 1], [1, 0, 0], [0, 0.6, -0.8]]) { const { w, a } = room(); a.am.gun = { in: 12, sp: [20] }; run(w, 0.1, { reload: true, aim }); run(w, 0.05, { aim }); run(w, 0.05, { reload: true, aim }); run(w, 0.6, { aim });
    assert.equal(w.mags.length, 1); const v = w.mags[0].vel.clone().sub(a.vel); assert.ok(v.x * aim[0] + v.y * aim[1] + v.z * aim[2] > 0.3, `${aim}: ${v.toArray()}`); }
});

test('Never more than MAGS.max magazines float, the oldest gone first, and a world without magazines has none', () => {
  const { w, a } = room(); for (let i = 0; i < MAGS.max + 3; i++) { a.am.gun = { in: 10, sp: [20] }; run(w, STEP, { reload: true }); run(w, STEP); run(w, STEP, { reload: true }); run(w, AMMO.gun.drop.t + 0.1); }
  assert.equal(w.mags.length, MAGS.max); assert.equal(w.mags[0].id, 4); const p = createWorld({ battle: 'tdm', seats: [0], seed: 7 }); assert.equal(p.mags.length, 0); assert.equal(encodeSnapshot(p).mags, undefined);
});

test('The stages and the floating magazines cross the wire, and a change runs on between two snapshots', () => {
  const { w, a } = room(); a.am.gun = { in: 12, sp: [20] }; run(w, 0.1, { reload: true }); run(w, 0.05); run(w, 0.05, { reload: true }); run(w, 0.4);
  const m = createMirror(worldConfig(w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 10); const b = m.soldiers[a.id];
  assert.equal(b.rlD, true); assert.equal(b.am.gun.no, true); assert.equal(m.mags.length, 1); assert.equal(m.mags[0].n, 12); assert.equal(m.mags[0].kind, 'gun');
  advanceMirror(m, 10); const was = changeAt(b); advanceMirror(m, 10.04); assert.ok(Math.abs(changeAt(b) - was - 0.04) < 1e-6); assert.ok(Math.abs(was - changeAt(a)) < 0.01);
});

test('A battle with magazines replays to the same hash, dropped ones and all', () => {
  const play = () => { const { w, a } = room(); a.am.gun = { in: 12, sp: [20] }; for (const c of [{ reload: true }, {}, { reload: true }, {}]) run(w, 0.08, c); run(w, 2, { fire: true }); return stateHash(w); }; assert.equal(play(), play());
});
