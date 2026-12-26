// Walls and landings where a rope is to swing on (src/sim/moves.js, the row 'swing': its wall.run and its roll): meeting a wall fast is a run along it or a kick off it, a fast landing rolls, and hands hold only while Grab is held
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, drainEvents, jumpIn, GRAV, MOVES, PUSH_MAX, R } from '../src/sim/index.js';
import { freezePart } from '../src/sim/combat.js';
import { thaw } from '../src/sim/modes.js';
import { fireLine } from '../src/sim/line.js';
import { PLAY } from '../src/sim/playground.js';

const F = PLAY.floor, [X0, X1] = PLAY.street.x, X = (X0 + X1) / 2, AHEAD = [0, 0, -1], RUN = MOVES.swing.wall.run, G = GRAV.g / 60;
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.puppet = true; o.pos.set(100, F + R, 120); } return { w, s }; };
// (heights are the middle of the body's, over where it stands on the ground)
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; s.run = null; };
const unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, height = s => s.pos.y - F - R, onGround = s => !!s.contact && s.contact.n.y > 0.7;
const tick = (w, more = {}) => { const c = { ...emptyCommand(), ...more }; c.aim = unit(c.aim); setCommand(w, 0, c); step(w); return c; };
const pushAt = d => ({ aim: d, push: { dir: unit(d), power: 0 } });
// in the air beside the long wall's face, at a slant into it, until he meets it
const meet = (v = [-5, 0, -13], h = 15, more) => { const { w, s } = world(more); put(s, X0 + R + 0.5, h, -50, v); let i = 0; while (!s.run && !s.absorb && i++ < 60) tick(w, { aim: AHEAD }); return { w, s }; };

test('a soldier who meets a wall fast along it runs: he keeps his speed along it, and weighs a quarter for a second and a half and then all of it', () => {
  const { w, s } = meet(); assert.ok(s.run && Math.abs(s.run.n.x - 1) < 1e-9 && !s.absorb && !s.grab); assert.ok(Math.abs(s.vel.z + 13) < 1e-9 && s.vel.x === 0);
  for (let i = 0; i < 110 && s.run; i++) { const y = s.vel.y, t = s.run.t; tick(w, { aim: AHEAD }); if (!s.run) break; assert.ok(Math.abs(s.vel.z + 13) < 1e-9, 'along ' + s.vel.z); assert.ok(Math.abs(y - s.vel.y - (t < RUN.time ? G * RUN.light : G)) < 1e-9, `${t}: ${y - s.vel.y}`); }
  assert.ok(RUN.light === 0.25 && RUN.time === 1.5 && s.run.t > 1.5);
});
test('the City asked for by name has the run too, and the City as it was has none', () => {
  for (const [moves, ran] of [['swing', true], [undefined, false]]) { const { w, s } = world({ map: 'city', moves, wallMoves: true }); s.pos.set(33.5, -60, -30.4); s.vel.set(13, 1, -5); s.contact = null; s.grab = false; let saw = 0; for (let i = 0; i < 50; i++) { tick(w, { aim: [1, 0, 0] }); if (s.run) saw++; } assert.equal(saw > 30, ran, saw + ' ticks'); }
});
test('where the wall ends he flies on with his speed, and nothing turns him', () => {
  const { w, s } = world(); put(s, X1 - R - 0.2, 20, 92, [3, 3, -13]); let ran = 0, off = 0; for (let i = 0; i < 90 && off < 20; i++) { tick(w, { aim: AHEAD }); if (s.run) ran++; else if (ran) { off++; assert.ok(!s.grab && !s.absorb && Math.abs(s.vel.z + 13) < 1e-9 && Math.abs(s.vel.x) < 1e-9, s.vel.toArray().join()); } } assert.ok(ran > 30 && off === 20 && !s.contact);
});
test('at an inside corner he goes on along the new wall, with most of his speed and never slow', () => {
  const { w, s } = world(), H = PLAY.size / 2; put(s, -H + R + 0.3, 20, -H + 10, [-4, 3, -13]); let slow = Infinity, round = 0; for (let i = 0; i < 90; i++) { tick(w, { aim: AHEAD }); if (s.run) slow = Math.min(slow, s.vel.length()); if (s.run && s.run.n.z > 0.99) round++; } assert.ok(round > 20 && slow > 8 && s.vel.x > 8, `${round} ticks, ${slow} m/s`);
});
test('a run ends on the ground, on Grab, on a push, and when he is too slow', () => {
  { const { w, s } = meet([-5, 0, -13], 2); let i = 0; while (s.run && i++ < 200) tick(w, { aim: AHEAD }); assert.ok(i < 200 && onGround(s)); }
  { const { w, s } = meet(); for (let i = 0; i < 2; i++) tick(w, { aim: AHEAD, grab: true }); assert.ok(!s.run && s.absorb); }
  { const { w, s } = meet(); tick(w, pushAt([1, 0.3, -1])); assert.equal(s.run, null); assert.ok(s.vel.x > 3); for (let i = 0; i < 20; i++) tick(w, { aim: AHEAD }); assert.equal(s.run, null); }
  { const { w, s } = meet([-4, 9, 0]); assert.ok(s.run, 'up the wall'); let v = 0; while (s.run) { v = s.vel.length(); tick(w, { aim: AHEAD }); } assert.ok(v < RUN.stay + G && s.vel.length() < RUN.stay); for (let i = 0; i < 100; i++) { tick(w, { aim: AHEAD }); assert.ok(!s.run && !s.grab, 'he falls'); } assert.ok(s.vel.y < -10); }
});
test('met head-on a wall is a fold, and with no push he falls down it and does not stick', () => {
  const { w, s } = meet([-10, 0, -3], 20); assert.ok(s.absorb && !s.run); let n = 0; while (s.absorb) { n++; tick(w, { aim: AHEAD }); } assert.ok(n > 5 && n < 40); const y = s.pos.y; for (let i = 0; i < 60; i++) { tick(w, { aim: AHEAD, move: [0, 1] }); assert.ok(!s.grab && !s.crawl); } assert.ok(y - s.pos.y > 5, 'fell ' + (y - s.pos.y));
});
test('a push out of a run or a fold is a kick at full strength, however short the press, and a run\'s speed along the wall is kept', () => {
  { const { w, s } = meet(), v = s.vel.clone(), d = unit([1, 0.5, 0]); tick(w, pushAt([1, 0.5, 0])); const got = s.vel.clone().sub(v); assert.ok(Math.abs(s.vel.z - v.z) < 1e-6, 'along the wall'); assert.ok(Math.abs(got.dot({ x: d[0], y: d[1], z: d[2] }) - PUSH_MAX) < 0.5, 'the legs gave ' + got.length()); }
  { const { w, s } = meet([-10, 0, 0]); assert.ok(s.absorb); tick(w, pushAt([1, 0.5, 0])); assert.ok(s.vel.x > PUSH_MAX * 0.89 && s.vel.y > 5, s.vel.toArray().join()); }
});
test('a push with the look into the wall sends him off it and not nowhere', () => {
  for (const v of [[-5, 0, -13], [-10, 0, 0]]) for (const d of [[-1, 0, 0], [-1, 0, -1], [-1, 1, -0.2]]) { const { w, s } = meet(v), x = s.pos.x; tick(w, pushAt(d)); assert.ok(s.vel.x > 2, d + ': ' + s.vel.x); for (let i = 0; i < 20; i++) tick(w, { aim: AHEAD }); assert.ok(s.pos.x > x + 0.8, d + ' off by ' + (s.pos.x - x)); }
});
test('a rope that swings him into a wall makes a run and not a stop, and stays in his hand and goes on swinging him', () => {
  const { w, s } = world(), c = { aim: [-0.6, 1.2, -1], line: -1 }; put(s, X, 25, 60, [-3, 0, -14]); let i = 0; while (!s.run && i++ < 200) tick(w, c); const l = s.line; assert.ok(l && s.run && !s.absorb && s.vel.length() > 9, 'met it at ' + s.vel.length());
  let up = 0; for (let k = 0; k < 40; k++) { const v = s.vel.clone(); tick(w, c); assert.ok(s.line === l && s.run && !s.absorb && !s.grab); assert.ok(k === 0 || s.vel.distanceTo(v) < 1, 'a jump of ' + s.vel.distanceTo(v)); assert.ok(s.pos.distanceTo(l.at) < l.r + 0.05 || l.wraps.length); if (s.vel.y > v.y) up++; } assert.ok(up > 5 && s.vel.length() > 6, up + ' ticks turned up by the rope, ' + s.vel.length());
});
test('a fast landing with speed along the ground rolls with no key and keeps that speed, and one straight down ends on his feet, whole', () => {
  const land = (v, more = {}) => { const { w, s } = world(); put(s, -20, 8, -60, v); drainEvents(w); const ev = []; let i = 0; while (!onGround(s) || s.vel.y < -1) { assert.ok(i++ < 200); tick(w, { aim: AHEAD, ...more }); } ev.push(...drainEvents(w).filter(e => e.type === 'roll' && e.id === s.id)); return { w, s, ev }; };
  { const { w, s, ev } = land([8, 0, 0]); assert.equal(ev.length, 1); for (let i = 0; i < GRAV.rollLand - 3; i++) { assert.ok(s.roll && Math.abs(s.vel.x - 8) < 1e-9, 'speed ' + s.vel.x); tick(w, { aim: AHEAD }); } for (let i = 0; i < 60; i++) tick(w, { aim: AHEAD }); assert.ok(!s.roll && s.grab && onGround(s)); }
  { const { w, s, ev } = land([0.5, 0, 0]); assert.equal(ev.length, 0); for (let i = 0; i < 40; i++) tick(w, { aim: AHEAD }); assert.ok(s.grab && onGround(s) && !s.full && !s.fr.legs && !s.roll); }
  { const { s, ev } = land([8, 0, 0], { tuck: true }); assert.equal(ev.length, 1); assert.ok(s.vel.x > 12, 'the key still turns the fall along the ground: ' + s.vel.x); }
});
test('hands hold a wall only while Grab is held: let go he falls, even from a climb with the keys let go on the same tick', () => {
  for (const move of [[0, 0], [0, 1]]) { const { w, s } = world(); put(s, X0 + R + 0.02, 12, -70); for (let i = 0; i < 40; i++) tick(w, { aim: [-0.3, 0.9, 0], move, grab: true }); assert.ok(height(s) > 11.9 && (s.grab || s.crawl), 'he holds'); const y = s.pos.y; for (let i = 0; i < 90; i++) { tick(w, { aim: AHEAD }); assert.ok(!s.grab && !s.crawl); } assert.ok(s.pos.y < y - 4, 'he fell'); }
});
test('Grab, a rope and a wall together never stop him dead: the hands alone brake him over a moment, and with a rope in hand while he is fast he runs on', () => {
  // press: the tick the keys go down, against the tick (about 8) he meets the wall
  for (const [grab, line] of [[true, 0], [false, -1], [true, -1]]) for (const press of [0, 3, 6, 7, 8, 9, 12, 20]) { const { w, s } = world(), say = JSON.stringify([grab, line, press]); put(s, X0 + R + 0.7, 25, 60, [-5, 0, -13]); let ran = 0, most = 0, last = 0;
    for (let i = 0; i < 45; i++) { const on = i >= press; last = Math.hypot(s.vel.y, s.vel.z); tick(w, { aim: [-0.6, 1.2, -1], grab: on && grab, line: on ? line : 0 }); most = Math.max(most, last - Math.hypot(s.vel.y, s.vel.z)); if (s.run) ran++; }
    assert.ok(most < 3.2, say + ' lost in a tick ' + most); if (line) assert.ok(ran > 15 && s.vel.length() > 6 && s.line, say + ' ' + ran + ' ticks, ' + s.vel.length()); else assert.ok(s.grab && s.vel.length() < 0.01, say + ' holds'); }
});
test('at a slant at 14 m/s he runs over 20 m along the long wall, still over 10 m/s, and a kick at the end carries him on', () => {
  const { w, s } = world(), K = [0.5, 0.4, -1]; put(s, X0 + R + 1, 20, -48, [-4, 1, -13.4]); let from = null; for (let i = 0; i < 200 && !(from != null && from - s.pos.z > 21); i++) { tick(w, { aim: AHEAD }); if (s.run && from == null) from = s.pos.z; assert.ok(from == null || s.run && !onGround(s), 'he runs'); }
  assert.ok(s.vel.length() > 10 && s.pos.z > PLAY.wall.end); tick(w, pushAt(K)); assert.ok(s.vel.length() > 18, 'kicked to ' + s.vel.length()); const z = s.pos.z; for (let i = 0; i < 30; i++) tick(w, { aim: AHEAD }); assert.ok(z - s.pos.z > 8 && !s.contact, z - s.pos.z + ' ' + s.pos.toArray() + ' ' + height(s));
});

// kicks from wall to wall up the alley, looking up and across, from the ground to over the top
const alley = log => { const { w, s } = world(), z = (PLAY.alley.z[0] + PLAY.alley.z[1]) / 2, go = c => { const k = tick(w, c); if (log) log.push(k); }; put(s, -63, 0, z); for (let i = 0; i < 20; i++) go({ aim: AHEAD }); go({ aim: [0, 1.6, 1], push: { dir: unit([0, 1.6, 1]), power: 1 } }); let kicks = 0, i = 0, slow = Infinity;
  for (; i < 600 && height(s) < PLAY.alley.h + 3; i++) { const on = s.run || s.absorb; if (on && s.pushCd <= 0) { kicks++; go(pushAt([0, 1.6, Math.sign(on.n.z)])); } else go({ aim: [0, 1.6, 1] }); slow = Math.min(slow, s.vel.length()); if (i > 5) assert.ok(!onGround(s), 'back on the ground'); } return { w, s, kicks, i, slow }; };
test('kicking from wall to wall he goes up the alley\'s 30 m and comes out over the top', () => {
  const { s, kicks, i, slow } = alley(); assert.ok(height(s) > PLAY.alley.h + 2 && kicks >= 3 && i < 300 && slow > 6, `${height(s)} m, ${kicks} kicks, ${i} ticks, ${slow}`);
});

// a rope from one hand; into the wall it swings him to, a short run, a kick off across the street, and a rope from the other hand (which he also takes at an upswing that met no wall)
const chain = seed => { const { w, s } = world({ seed }); put(s, X, 25, 100, [-6, 0, -13]); let side = -1, ropes = 0, runs = 0, kicks = 0, n = 0, air = 99, fell = false, slow = Infinity; const from = s.pos.z;
  for (let i = 0; i < 900 && ropes < 5; i++) { let c = { aim: [side * 0.45, 1.1, -1], line: 0 };
    if (s.run) { if (++n === 1) runs++; if (n >= 10 && s.pushCd <= 0) { side = Math.sign(s.run.n.x) || -side; c = pushAt([side * 0.7, 0.55, -1]); air = n = 0; kicks++; fell = false; } else c.line = s.line ? side : 0; }
    else { n = 0; if (air++ >= 14) { if (s.line && s.vel.y < -1) fell = true; if (s.line && fell && s.vel.y > 4) { side = -side; fell = false; c.aim[0] *= -1; } c.line = side; } }
    const had = s.line; tick(w, c); if (s.line && s.line !== had) ropes++; if (ropes) slow = Math.min(slow, s.vel.length()); assert.ok(!onGround(s), 'on the ground'); }
  return { ropes, runs, kicks, slow, far: from - s.pos.z }; };
test('swing, run along the wall it swings him into, kick off it, next rope: down the street he is never under 6 m/s', () => {
  for (const seed of [1, 2, 3, 7, 99]) { const c = chain(seed); assert.ok(c.ropes === 5 && c.runs >= 2 && c.kicks >= 2 && c.slow > 6 && c.far > 60, seed + ' ' + JSON.stringify(c)); }
});
test('through a run his speed changes smoothly: no tick jumps but the arrival, the kick and the landing', () => {
  let ran = 0; for (const vx of [-1, -4, -8]) for (const vz of [-7, -13, -20]) for (const vy of [-6, 0, 6]) for (const rope of [0, -1]) { const { w, s } = world(); put(s, X0 + R + 0.4, 20, 70, [vx, vy, vz]); let was = null, held = 0; for (let i = 0; i < 160 && !onGround(s); i++) { const run = !!s.run, v = s.vel.clone(), taut = !!s.line && s.pos.distanceTo(s.line.at) > s.line.r - 0.05; tick(w, { aim: [-0.6, 1.2, -1], line: i > 5 ? rope : 0 }); held = taut ? held + 1 : 0; const near = !!s.line && s.pos.distanceTo(s.line.at) > s.line.r - 0.05; /* (the rope running out catches him, as in any swing: that tick is its own) */ if (run && s.run && !(near && held < 3)) { ran++; const d = s.vel.distanceTo(v), most = near ? G * 1.1 + 1.2 * v.lengthSq() / 60 / s.line.r : G + 1e-6; /* gravity, and the turn the rope makes of him */ assert.ok(d <= most, `${[vx, vy, vz, rope, i, taut]}: ${d}`); } if (was && !was.run && s.run && was.out < 3) assert.fail('the run flickers'); was = { run: !!s.run, out: s.run ? 99 : (was ? was.run ? 0 : was.out + 1 : 99) }; } } assert.ok(ran > 1500, ran + ' ticks');
});
test('a run is in the world\'s hash and replays from its commands, and a body that is frozen, held, put back, taken over or sends a rope starts clean', () => {
  const log = [], a = alley(log), { w, s } = world(); put(s, -63, 0, (PLAY.alley.z[0] + PLAY.alley.z[1]) / 2); let ran = 0; for (const c of log) { setCommand(w, 0, c); step(w); if (s.run) ran++; } assert.ok(ran > 5); assert.equal(stateHash(w), stateHash(a.w));
  const on = () => { const o = meet(); assert.ok(o.s.run); return o; };
  { const { w, s } = on(), h = stateHash(w); s.run.t += 0.5; assert.notEqual(stateHash(w), h); s.run = null; assert.notEqual(stateHash(w), h); }
  { const { w, s } = on(); freezePart(s, 'torso', null); tick(w); assert.ok(s.full && !s.run); }
  { const { w, s } = on(), o = w.soldiers.find(x => x !== s); s.heldBy = o; tick(w); assert.equal(s.run, null); }
  { const { s } = on(); thaw(s); assert.equal(s.run, null); }
  { const { w, s } = on(); s.aim.set(...unit([0.6, 1.2, -1])); bind(w); assert.ok(fireLine(s, 1)); assert.equal(s.run, null); }
  { const { w, s } = on(); w.own = true; jumpIn(w, s.id); assert.equal(s.run, null); }
});
