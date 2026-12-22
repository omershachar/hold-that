// The last freeze's replay (src/client/lastkill.js): the rolling record a battle keeps, the plan made from it, the replay's own world, and the clip's file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, drainEvents } from '../src/sim/index.js';
import { LASTKILL, makeRecord, recordBegin, ownConfig, recordTick, recordSnap, recordEvents, recordEnd, recordClose, recordSnaps, replayPlan, quickPlan, QUICK, replayRate, replaySeconds, replayShot, replayStart, replayStep, replaySeek, setAside, clipType, clipName, clipSize, clipBits, CLIP_TYPES } from '../src/client/lastkill.js';

// a team fight of bots, recorded as the page records its own battle, until a suit is put out and `more` ticks after it
function fight({ seed = 5, more = 0, most = 6000, ...cfg } = {}) {
  const w = createWorld({ battle: 'tdm', team: 4, seats: [0], seed, map: 'steel', ...cfg }), R = makeRecord(); recordBegin(R, w, ownConfig(w));
  const tick = () => { step(w); recordEvents(R, drainEvents(w), w); recordTick(R, w); };
  for (let i = 0; i < most && !R.kill; i++) tick();
  // (the battle is over at the kill, as the page has it: what is put out in the ticks after is the aftermath)
  if (more) { recordEnd(R, w); for (let i = 0; i < more; i++) tick(); }
  return { w, R };
}

test('the record is a ring of fixed size: eight seconds of snapshots, 20 a second, however long the battle', () => {
  const { w, R } = fight({ more: 1200 }), n = R.snaps.length, snaps = recordSnaps(R);
  assert.equal(n, Math.ceil(LASTKILL.keep * 60 / 3) + 2); assert.equal(R.count, n); assert.equal(snaps.length, n);
  assert.ok(w.tick - snaps[n - 1].tick < 3, 'the newest is this tick or the two before');
  for (let i = 1; i < n; i++) assert.equal(snaps[i].tick - snaps[i - 1].tick, 3);
  assert.ok(snaps[n - 1].tick - snaps[0].tick >= LASTKILL.keep * 60);
});

test('a suit put out is the kill, with who did it and with what, and the plan runs from three seconds before it to a second after', () => {
  const { w, R } = fight({ more: 90 }); recordEnd(R, w); recordClose(R);
  const k = R.kill, p = replayPlan(R); assert.ok(k && p, 'a kill, and a plan for it');
  assert.ok(w.soldiers[k.id] && k.by !== k.id); assert.ok(['gun', 'blade', 'thrown', 'grenade', 'm24', 'mg', 'back', null].includes(k.weapon));
  assert.equal(p.hit, k.tick); assert.ok(p.hit - p.from <= LASTKILL.before * 60 && p.hit - p.from >= LASTKILL.least * 60); assert.equal(p.to - p.hit, LASTKILL.after * 60);
  assert.ok(p.shots.length >= 1 && p.shots[0].t0 === p.from && p.shots[p.shots.length - 1].t1 === p.to);
  for (const s of p.shots) assert.ok(['shoulder', 'impact', 'close'].includes(s.kind));
  if (k.by >= 0 && k.weapon !== 'blade') assert.deepEqual([p.shots[0].on, p.shots[0].look], [k.by, k.id]);
  // slowed round the hit and nowhere else, and never longer than it may be
  assert.equal(replayRate(p, p.hit - 1), LASTKILL.rate); assert.equal(replayRate(p, p.from), 1); assert.equal(replayRate(p, p.to - 1), 1);
  assert.ok(p.seconds > 4 && p.seconds < LASTKILL.most, `${p.seconds} s`); assert.equal(p.seconds, replaySeconds(p));
  // a room on a server: the same replay at one pace, the hit as well, so it is shorter by what the slowing added
  { const e = { ...p, even: true }; assert.equal(replayRate(e, e.hit - 1), 1); assert.ok(replaySeconds(e) < replaySeconds(p));
    const E = replayStart(R, e, w.soldiers); let n = 0, slow = 0; while (replayStep(E, 1 / 60) && n++ < 2000) if (E.rate < 1) slow++; assert.ok(E.done); assert.equal(slow, 0, 'never slowed'); }
  assert.equal(replayShot(p, p.to).kind, p.shots[p.shots.length - 1].kind);
  // what is recorded after the end changes neither the kill nor the ring
  const last = R.last; recordSnap(R, { tick: last + 3, s: [] }); recordEvents(R, [{ type: 'out', id: 0, by: 1, full: true }], w); assert.equal(R.last, last); assert.equal(R.kill, k);
});

test('the replay is a world of its own that goes where the battle went: at the hit every suit is where it was, and the one put out is out', () => {
  const { w, R } = fight({ more: 60 }), at = new Map(); recordEnd(R, w); recordClose(R);
  const p = replayPlan(R), P = replayStart(R, p, w.soldiers); assert.ok(P && P.world !== w && P.world.soldiers.length === w.soldiers.length);
  const seen = []; let n = 0, slow = 0;
  while (replayStep(P, 1 / 60) && n++ < 2000) { seen.push(...P.world.events.splice(0)); if (P.rate < 1) slow++; if (!at.size && P.t >= p.hit + 3) for (const s of P.world.soldiers) at.set(s.id, s.pos.clone()); }
  assert.ok(P.done && n < LASTKILL.most * 60, `${n} frames`); assert.ok(slow > 60, 'the hit is slowed');
  assert.ok(seen.some(e => e.type === 'out' && e.id === p.kill.id), 'the Out is played again'); assert.ok(P.world.soldiers[p.kill.id].full || P.world.soldiers[p.kill.id].disabled);
  // the last snapshot is the battle's own state
  for (const s of w.soldiers) assert.ok(P.world.soldiers[s.id].pos.distanceTo(s.pos) < 1, `suit ${s.id} is ${P.world.soldiers[s.id].pos.distanceTo(s.pos).toFixed(2)} m off`);
  assert.equal(w.soldiers.filter(s => s.full).length, P.world.soldiers.filter(s => s.full).length);
});

test('a freeze long before the end is still shown: a battle that goes on more than ten seconds without another keeps the seconds round that freeze, and calls it the last freeze, not the final one', () => {
  // (one bot a side on Steel, seed 3: one suit is put out at about 50 s, and nobody else for the next 30)
  const w = createWorld({ battle: 'tdm', team: 1, seats: [0], seed: 3, map: 'steel' }), R = makeRecord(); recordBegin(R, w, ownConfig(w)); let outs = 0;
  const tick = () => { step(w); const ev = drainEvents(w); outs += ev.filter(e => e.type === 'out').length; recordEvents(R, ev, w); recordTick(R, w); };
  for (let i = 0; i < 6000 && !R.kill; i++) tick(); const k = R.kill; assert.ok(k, 'a suit is put out');
  outs = 0; for (let i = 0; i < 660; i++) tick(); assert.equal(outs, 0, 'nobody else is put out'); assert.equal(R.kill, k);
  assert.ok(recordSnaps(R)[0].tick > k.tick, 'the ring itself has let the freeze go');
  recordEnd(R, w); recordClose(R);
  const p = replayPlan(R); assert.ok(p, 'a plan'); assert.equal(p.hit, k.tick); assert.equal(p.final, false); assert.equal(p.hit - p.from, LASTKILL.before * 60); assert.equal(p.to - p.hit, LASTKILL.after * 60);
  assert.ok(R.kept.snaps.length <= (LASTKILL.before + LASTKILL.after) * 20 + 3, `only the freeze's own seconds are kept: ${R.kept.snaps.length}`);
  const P = replayStart(R, p, w.soldiers); assert.ok(P, 'and a replay of it'); const seen = []; let n = 0;
  while (replayStep(P, 1 / 60) && n++ < 2000) seen.push(...P.world.events.splice(0));
  assert.ok(P.done && seen.some(e => e.type === 'out' && e.id === k.id), 'the Out is played again');
});

test('nothing is kept for a sandbox, the training or a room with giants, and no plan is made with nobody put out', () => {
  const R = makeRecord(), w = createWorld({ battle: 'tdm', team: 2, seats: [0], seed: 2, map: 'steel' });
  recordBegin(R, { ...w, sandbox: true }, ownConfig(w)); assert.equal(R.on, false); recordBegin(R, { ...w, giants: [{}] }, ownConfig(w)); assert.equal(R.on, false); recordBegin(R, { ...w, training: true }, ownConfig(w)); assert.equal(R.on, false);
  recordBegin(R, null, null); assert.equal(R.on, false); recordTick(R, w); assert.equal(R.count, 0);
  recordBegin(R, w, ownConfig(w)); assert.equal(R.on, true); for (let i = 0; i < 30; i++) { step(w); recordEvents(R, drainEvents(w).filter(e => e.type !== 'out'), w); recordTick(R, w); } assert.equal(replayPlan(R), null);
  // a kill too near the start of what is kept is not shown
  R.kill = { tick: recordSnaps(R)[0].tick + 6, id: 0, by: 1, full: true, weapon: 'gun', range: 20 }; assert.equal(replayPlan(R), null);
});

test('a far shot is cut to from beside its victim just before it lands, a blade is filmed close, and a suit nobody put out is alone in the picture', () => {
  const { R } = fight({ more: 60 }), k = R.kill, shots = o => { R.kill = { ...k, ...o }; return replayPlan(R).shots.map(s => [s.kind, s.on, s.look]); };
  assert.deepEqual(shots({ by: 1, id: 5, weapon: 'm24', range: 40 }), [['shoulder', 1, 5], ['impact', 5, 1]]);
  assert.deepEqual(shots({ by: 1, id: 5, weapon: 'gun', range: 6 }), [['shoulder', 1, 5]]);
  assert.deepEqual(shots({ by: 1, id: 5, weapon: 'blade', range: 2 }), [['close', 1, 5]]);
  assert.deepEqual(shots({ by: -1, id: 5, weapon: null, range: 0 }), [['shoulder', 5, null]]);
});

test('the clip: the first kind of file the browser records, an MP4 of H.264 first on a phone, none where it records nothing; its name, its size and its bitrate', () => {
  assert.equal(clipType(null), null); assert.equal(clipType(() => false), null);
  assert.equal(clipType(() => true), CLIP_TYPES[0]); assert.match(clipType(() => true, true), /^video\/mp4;codecs=avc1/); assert.equal(clipType(t => !/avc1/.test(t), true), CLIP_TYPES[0]); assert.equal(clipType(t => t === 'video/mp4', false), 'video/mp4');
  assert.equal(clipType(() => true, false, false), 'video/webm;codecs=vp9'); assert.equal(clipType(t => { if (/vp9/.test(t)) throw new Error('no'); return /vp8/.test(t); }), 'video/webm;codecs=vp8,opus');
  assert.equal(clipName('video/webm;codecs=vp9', new Date(2026, 11, 7)), 'hold-that-final-freeze-2026-12-07.webm'); assert.equal(clipName('video/mp4', new Date(2027, 0, 3)), 'hold-that-final-freeze-2027-01-03.mp4');
  assert.deepEqual(clipSize(1920, 1080), { w: 1280, h: 720 }); assert.deepEqual(clipSize(844, 390), { w: 844, h: 390 }); assert.deepEqual(clipSize(1170, 2532), { w: 592, h: 1280 }); assert.deepEqual(clipSize(801, 451), { w: 802, h: 452 });
  assert.equal(clipBits(1280, 720), Math.round(1280 * 720 * 30 * 0.11)); assert.equal(clipBits(320, 180), 1.5e6); assert.equal(clipBits(4000, 3000), 6e6);
});

test('the quick replay shows your own last strike, or the last one on you, whichever is later, and the battle goes on being kept', () => {
  const { w, R } = fight({ more: 0 }); for (let i = 0; i < 70; i++) { step(w); recordEvents(R, drainEvents(w), w); recordTick(R, w); }
  const h = [...R.struck.values()].sort((a, b) => b.tick - a.tick)[0], by = quickPlan(R, h.by), on = quickPlan(R, h.id); assert.ok(by && on);
  assert.equal(by.hit, h.tick); assert.equal(by.kill.by, h.by); assert.equal(on.kill.id, h.id); assert.equal(by.final, false); assert.ok(by.hit - by.from <= QUICK.before * 60 && by.seconds < 5);
  const P = replayStart(R, by, w.soldiers); let n = 0; while (replayStep(P, 1 / 60, QUICK) && n++ < 1000); assert.ok(P.done);
  const last = R.last; for (let i = 0; i < 6; i++) { step(w); recordTick(R, w); } assert.ok(R.last > last, 'still recording');
  const e = makeRecord(); recordBegin(e, w, ownConfig(w)); assert.equal(quickPlan(e, 0), null, 'nothing yet, nothing shown'); });

test('a held replay stands at any tick of its plan, either way, with the bodies where they were, and plays on from there', () => {
  const { w, R } = fight({ more: 90 }); recordEnd(R, w); recordClose(R); const plan = replayPlan(R), P = replayStart(R, plan, w.soldiers), at = () => P.world.soldiers.map(s => s.pos.toArray());
  replaySeek(P, plan.hit); const a = at(); replaySeek(P, plan.from); assert.equal(P.t, plan.from); assert.notDeepEqual(at(), a); replaySeek(P, plan.hit); assert.deepEqual(at(), a, 'the same moment twice');
  replaySeek(P, 1e9); assert.equal(P.t, plan.to); replaySeek(P, plan.from); assert.ok(replayStep(P, 0.1)); assert.ok(P.t > plan.from); assert.equal(P.world.events.length, P.world.events.filter(e => e).length);
});

test('the replay wears what the battle wears: each suit its own clothes and each army its own colour, not the ready ones', () => {
  const { w, R } = fight({ more: 90 }); recordEnd(R, w); recordClose(R);
  w.armies[0].color = 0x12ab34; w.armies[1].color = 0xfedc10; for (const s of w.soldiers) s.suit = { id: 'worn-' + s.id };
  const P = replayStart(R, replayPlan(R), w.soldiers); assert.ok(P);
  for (const [i, s] of P.world.soldiers.entries()) { assert.equal(s.suit, w.soldiers[i].suit); assert.equal(s.army.color, w.soldiers[i].army.color); }
  assert.equal(P.world.armies[0].color, 0x12ab34);
});

test('a suit between the replay\'s camera and the hit is left out of the picture; the two it is about, and whoever stands behind them or well to the side, are not', () => {
  const at = (id, x, y, z) => ({ id, pos: { x, y, z } }), S = [at(0, 0, 0, -6), at(1, 0.5, 0, -4), at(2, 0.3, 0.6, -1.5), at(3, 0, 0, -9), at(4, 4, 0, -3)];
  assert.equal(setAside(S, [0, 1], { x: 0, y: 0, z: 0 }, S[0].pos), 1); assert.deepEqual(S.map(s => !!s.aside), [false, false, true, false, false]);
  S[2].pos.x = 5; assert.equal(setAside(S, [0, 1], { x: 0, y: 0, z: 0 }, S[0].pos), 0); assert.equal(S[2].aside, false, 'back in the picture once he is out of the way');
});

test('a battle played by today\'s sword is replayed by it: the crouch and the recoil are in the film', () => {
  const w = createWorld({ battle: 'tdm', team: 1, seats: [0], seed: 3, map: 'steel', crouch: true }); assert.equal(ownConfig(w).crouch, true); assert.equal('crouch' in ownConfig(createWorld({ battle: 'tdm', team: 1, seats: [0], seed: 3, map: 'steel' })), false);
});
