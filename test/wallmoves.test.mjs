// The floating rooms' moves at a wall, under gravity (createWorld's wallMoves, moves.js, wall): the fold with no Grab and the kick through it, a rope kept through a pivot
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, stateHash } from '../src/sim/index.js';

// the City, a street 15.4 m wide between two towers (walls at x -29.7 and -14.3, z -146.3 to -135.3, the ground at y -78.93 for a body), nobody in it but the pilot
const GROUND = -78.93, WALL_X = -14.3, CORNER_Z = -135.3;
const city = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'city', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w);
  const s = w.pilots[0].soldier; for (const b of w.soldiers) if (b !== s) { b.pos.set(150, GROUND, 150); b.puppet = true; }
  s.pos.set(-22, GROUND, -141); s.vel.set(0, 0, 0); for (let i = 0; i < 30; i++) { setCommand(w, 0, emptyCommand()); step(w); } drainEvents(w); return { w, s }; };
const UP = [Math.SQRT1_2, Math.SQRT1_2, 0], BACK = [-Math.SQRT1_2, Math.SQRT1_2, 0];
const tick = (w, set) => { const c = emptyCommand(); set(c); setCommand(w, 0, c); step(w); };
// a jump from the street at the wall; kick: push back across the street on the fold's first tick. Returns what the fold was and how he is going a third of a second after it began
const jumpAt = (more, kick) => { const { w, s } = city(more); let folds = 0, at = -1, grabbed = false; const o = { folds: 0, after: null, low: 0 };
  tick(w, c => { c.aim = UP; c.push = { dir: UP, power: 1 }; });
  for (let i = 0; i < 240; i++) { const fold = !!s.absorb; if (fold) { folds++; if (at < 0) at = i; }
    tick(w, c => { c.aim = fold ? BACK : UP; if (fold && kick && at === i) c.push = { dir: BACK, power: 1 }; });
    grabbed = grabbed || s.grab && s.pos.y > GROUND + 0.5; if (at >= 0 && i === at + 20) o.after = s.vel.clone(); }
  return { ...o, folds, grabbed, s, w }; };

test('in the City with wallMoves a soldier who jumps at a wall folds on it with no Grab, and a push during the fold leaves it far faster than no push, back across the street and up', () => {
  const a = jumpAt({ wallMoves: true }, true), b = jumpAt({ wallMoves: true }, false);
  assert.ok(a.folds > 0 && b.folds > 0, 'both folded'); assert.ok(a.after.length() > b.after.length() + 5, a.after.length() + ' against ' + b.after.length());
  assert.ok(a.after.x < -8 && a.after.y > 3, 'back across the street, and up');
});

test('with wallMoves a soldier who folds on a wall and presses nothing is held by nothing: he falls back to the street', () => {
  const b = jumpAt({ wallMoves: true }, false);
  assert.equal(b.grabbed, false); assert.ok(b.s.pos.y < GROUND + 0.1, 'on the street again');
});

test('with wallMoves a soldier who walks or runs into a wall on the street does not fold on it', () => {
  const { w, s } = city({ wallMoves: true }); let folds = 0;
  for (let i = 0; i < 180; i++) { tick(w, c => { c.aim = [1, 0, 0]; c.move = [0, 1]; }); if (s.absorb) folds++; }
  assert.ok(s.pos.x > WALL_X - 2.2, 'he reached the wall: ' + s.pos.x); assert.equal(folds, 0); assert.ok(s.pos.y < GROUND + 0.1);
});

test('with wallMoves a charged push off a wall he holds leaves along his look at a floating room\'s 15 m/s, where the City without it gives 11', () => {
  const off = more => { const { w, s } = city(more); tick(w, c => { c.aim = UP; c.push = { dir: UP, power: 1 }; });
    for (let i = 0; i < 120; i++) tick(w, c => { c.aim = BACK; c.grab = true; }); assert.ok(s.grab && s.pos.y > GROUND + 0.7, 'holding the wall');
    tick(w, c => { c.aim = BACK; c.grab = true; c.push = { dir: BACK, power: 1 }; }); return s.vel.clone(); };
  const a = off({ wallMoves: true }), b = off({});
  assert.ok(Math.abs(a.length() - 15) < 0.4, 'whole: ' + a.length()); assert.ok(Math.abs(b.length() - 11) < 0.4, 'as ever: ' + b.length()); assert.ok(a.x / a.length() < -0.69 && a.y / a.length() > 0.69, 'along the look');
});

// 15 m up, a hand's reach from the wall's face, flying along it past the tower's corner, a rope from his right hand on something far down the street; Grab from just past the corner
const pass = more => { const { w, s } = city(more); s.pos.set(WALL_X - 1.4, GROUND + 15, CORNER_Z - 3); s.vel.set(0, 2, 9); s.grab = false; s.crawl = null; s.contact = null; const ev = []; let roped = false, held = true, vx = 0;
  for (let i = 0; i < 50; i++) { const grab = s.pos.z > CORNER_Z + 0.2; tick(w, c => { c.aim = [-0.2, 0.4, 1]; c.line = 1; c.grab = grab; }); ev.push(...drainEvents(w)); if (!grab) roped = !!s.line; else if (s.swing) { held = held && !!s.line; vx = Math.max(vx, s.vel.x); } }
  return { ev, roped, held, vx, s }; };

test('with wallMoves a fast pass by a corner with Grab held pivots him round it, and the rope in his hand stays', () => {
  const a = pass({ wallMoves: true }), b = pass({});
  assert.ok(a.roped && b.roped, 'the rope was on'); assert.ok(a.ev.some(e => e.type === 'swing' && e.id === a.s.id), 'a pivot'); assert.ok(a.vx > 6, 'round the corner: ' + a.vx);
  assert.equal(a.held, true); assert.ok(b.ev.some(e => e.type === 'swing') && b.held === false, 'without the option the pivot drops the rope, as ever');
});

test('a City world made without wallMoves plays as it did before the option: the same jump at a wall and the same pushes end in the hash pinned before it', () => {
  const { w, s } = city();
  for (let i = 0; i < 300; i++) tick(w, c => { const back = i > 45 && i < 130; c.aim = back ? BACK : UP; if (i % 30 === 0) c.push = { dir: c.aim, power: 1 }; c.move = [0, i > 200 ? 1 : 0]; c.grab = i > 250; });
  assert.equal(s.absorb, null); assert.equal(stateHash(w), PINNED);
});
const PINNED = '4aa8d6a3'; // (the same test run on the commit before the option)

// the tower at 44, -44: its street face is z -32, a ledge 1 m deep round it at y -48.5 to -47.9, its roof's lip at -24 to -23 and a further wall 2 m in from there. A soldier at x 47 on that face from height y, W and Grab held, looking at the wall and
// pitch up from level, until done says so. far: the longest way he went in a tick with his hands on it. deep: how far into a box he ever was. at: his height, tick by tick
const RB = 1.05, FACE_Z = -32 + RB + 0.02, LEDGE = -48.5, ROOF = -23, N = 300;
const climb = (more, y, pitch, done = () => false, ticks = N) => { const { w, s } = city({ reelRope: true, wallMoves: true, ...more }), o = { w, s, far: 0, deep: 0, at: [] }, was = s.pos.clone(), q = [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)], aim = [0, Math.sin(pitch), -Math.cos(pitch)];
  s.pos.set(47, y, FACE_Z); s.vel.set(0, 0, 0);
  for (let i = 0; i < ticks && !done(s); i++) { was.copy(s.pos); tick(w, c => { c.q = q; c.aim = aim; c.move = [0, 1]; c.grab = true; }); if (i > 5 && s.contact && s.contact.n.y < 0.7) o.far = Math.max(o.far, was.distanceTo(s.pos));
    for (const b of w.stars) o.deep = Math.max(o.deep, RB - Math.hypot(Math.max(b.min.x - s.pos.x, 0, s.pos.x - b.max.x), Math.max(b.min.y - s.pos.y, 0, s.pos.y - b.max.y), Math.max(b.min.z - s.pos.z, 0, s.pos.z - b.max.z))); o.at.push(s.pos.y); }
  return o; };
const STEP_MOST = 7 / 60 + 0.03; // (MOVES.city.climb for a tick, and a little for the hands' reach round an edge)

test('with wallMoves a soldier who climbs with the key held goes round a ledge and on up the wall above it, looking level or up, with no jump and through no box', () => {
  for (const pitch of [0, 0.5, 0.9, 1.3]) { const o = climb({}, LEDGE - 6, pitch); assert.ok(o.s.pos.y > LEDGE + 6, pitch + ': he is above the ledge: ' + o.s.pos.y);
    assert.ok(o.far < STEP_MOST, pitch + ': longest tick ' + o.far); assert.ok(o.deep < 1e-6, pitch + ': into a box ' + o.deep);
    const from = o.at.findIndex(y => y > LEDGE - RB - 0.2), to = o.at.findIndex(y => y > LEDGE + 0.6 + RB - 0.1); assert.ok(to - from < 60, pitch + ': under a second from its underside to its top: ' + (to - from)); }
});

test('with wallMoves a soldier who climbs over a roof\'s lip and lets the key go stands on the roof, however steeply he looks up', () => {
  for (const pitch of [0, 0.9, 1.3]) { const o = climb({}, ROOF - 7, pitch, s => s.pos.y > ROOF && s.pos.z < -32.2), s = o.s; assert.ok(o.at.length < N, pitch + ': he got there'); assert.ok(o.far < STEP_MOST && o.deep < 1e-6, pitch + ': ' + o.far + ', ' + o.deep);
    for (let i = 0; i < 60; i++) tick(o.w, () => {}); assert.ok(s.contact && s.contact.n.y > 0.99 && s.vel.length() < 0.01 && Math.abs(s.pos.y - ROOF - RB) < 0.05, pitch + ': standing on it: ' + s.pos.y); }
});

test('without wallMoves the same climb still stops under the ledge, and a steep look still stops it on the roof\'s edge', () => {
  const a = climb({ wallMoves: false }, LEDGE - 6, 0); assert.ok(Math.abs(a.s.pos.y - (LEDGE - RB)) < 0.1, 'under the ledge: ' + a.s.pos.y);
  const b = climb({ wallMoves: false }, ROOF - 7, 1.3, () => false, 900); assert.ok(b.s.pos.y > ROOF && b.s.pos.z > -32, 'on the edge: ' + b.s.pos.z);
});

test('with wallMoves a soldier over a roof\'s lip walks where he looks again as soon as his look says a way', () => {
  const o = climb({}, ROOF - 7, 1.3, s => s.pos.y > ROOF && s.pos.z < -32.2), x = o.s.pos.x; for (let i = 0; i < 30; i++) tick(o.w, c => { c.aim = [1, 0, 0]; c.move = [0, 1]; }); assert.ok(o.s.pos.x > x + 2, 'along the roof: ' + (o.s.pos.x - x));
});
