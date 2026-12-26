// Nothing stops him between two moves where a rope is to swing on (src/sim/moves.js, the row 'swing'): a rope that runs out behind him, the roll that comes by itself, and a climb past a ledge with only the look sent
import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { createWorld, step, setCommand, emptyCommand, bind, drainEvents, stateHash, GRAV, LINE, MOVES, R } from '../src/sim/index.js';
import { viewAhead } from '../src/client/wallview.js';
import { PLAY } from '../src/sim/playground.js';

const F = PLAY.floor, [X0, X1] = PLAY.street.x, SX = (X0 + X1) / 2, AHEAD = [0, 0, -1], G = GRAV.g;
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.puppet = true; o.pos.set(100, F + R, 120); } return { w, s }; };
// (heights are the middle of the body's, over where it stands on the ground)
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; s.run = null; };
const unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, height = s => s.pos.y - F - R, onGround = s => !!s.contact && s.contact.n.y > 0.7, along = s => Math.hypot(s.vel.x, s.vel.z);
const tick = (w, more = {}) => { const c = { ...emptyCommand(), ...more }; c.aim = unit(c.aim); setCommand(w, 0, c); step(w); return c; };
// a rope in the right hand to a point `back` from him, `len` long
const rope = (s, back, len) => { const at = s.pos.clone().add(new Vector3(...back)); s.line = { side: 1, at, body: null, r: len, u: 0, t: 0, v0: 0 }; s.wasLine = 1; return s.line; };
// his speed against the speed his weight alone would give him (a quarter of it as he falls in a run; a rope that swings him up lifts all of it): what the rope took. Followed until he meets something (a wall he runs on is nothing), n ticks at most
const caught = ({ w, s }, c, n = 150, log) => { let free2 = s.vel.lengthSq(); const o = { kept: 1, gain: 1, most: 0, taut: false, off: false, slow: Infinity, ran: 0 };
  for (let i = 0; i < n; i++) { const l = s.line; if (l && s.pos.distanceTo(l.at) > l.r - 0.02) o.taut = true; const y = s.pos.y, run = s.run && s.run.t < MOVES.swing.wall.run.time; const k = tick(w, c); free2 -= 2 * (run && s.pos.y < y ? G * MOVES.swing.wall.run.light : G) * (s.pos.y - y); if (log) log.push(k); if (s.run) o.ran++; if (s.contact && !s.run) break; if (!s.line) o.off = true; const free = Math.sqrt(Math.max(0, free2)), v = s.vel.length(); if (free > 6) { o.kept = Math.min(o.kept, v / free); o.gain = Math.max(o.gain, v / free); o.slow = Math.min(o.slow, v); } if (s.line) o.most = Math.max(o.most, s.pos.distanceTo(s.line.at)); } return o; };

test('a rope that runs out as he flies away from it takes no more than a fifth of his speed, level, up, down and at a slant, with W held or not, and gives him none', () => {
  for (const v of [10, 20, 30]) for (const d of [[0, 0, -1], [0, 1, 0], [0, -1, 0], [0, 0.6, -0.8], [0, -0.6, -0.8]]) for (const off of [0, 0.1, 0.4, 1, 2]) { const a = world(), { s } = a, say = JSON.stringify([v, d, off]); put(s, -20, d[1] > 0 ? 40 : 90, 60, d.map(x => x * v)); rope(s, unit([off, -d[1], -d[2]]).map(x => x * 5), 10);
    const o = caught(a, { aim: AHEAD, line: 1 }); assert.ok(o.taut, say + ' ran out'); assert.ok(o.kept > 0.8, say + ' kept ' + o.kept); assert.ok(o.gain < 1.02, say + ' gained ' + o.gain); assert.ok(o.most <= LINE.range + 1, say + ' ' + o.most); }
  for (const v of [10, 20, 30]) for (const d of [[0, 0, -1], [0, -1, 0]]) { const a = world(), { s } = a; put(s, -20, 90, 60, d.map(x => x * v)); rope(s, d.map(x => -x * 5), 10); const o = caught(a, { aim: AHEAD, line: 1, move: [0, 1] }); assert.ok(o.kept > 0.8, JSON.stringify([v, d, 'W', o])); }
});
test('running along a wall past what his rope is on, he runs on with his speed', () => {
  for (const v of [10, 20, 30]) for (const [up, back] of [[0, 4], [1, 8], [6, 4]]) for (const my of [0, 1]) { const a = world(), { w, s } = a, say = JSON.stringify([v, up, back, my]); put(s, X0 + R + 0.3, 16, 40, [-1, 2, -v]); for (let i = 0; i < 30 && !s.run; i++) tick(w, { aim: AHEAD }); assert.ok(s.run, say); rope(s, [X0 - s.pos.x, up, back], 12);
    const o = caught(a, { aim: AHEAD, line: 1, move: [0, my] }, 60); assert.ok(o.kept > 0.8 && o.ran > 30, say + ' ' + JSON.stringify(o)); }
});
test('straight away from the anchor the rope runs out after him and then holds, so that he swings, and at the end of its range it lets him go rather than stop him', () => {
  { const a = world(), { w, s } = a; put(s, -20, 100, 60, [0, -20, 0]); const l = rope(s, [0, 5, 0], 10); let r = 0; for (let i = 0; i < 75; i++) { tick(w, { aim: AHEAD, line: 1 }); assert.equal(s.line, l); } r = l.r; assert.ok(r > 12 && r < 25, 'ran out to ' + r); for (let i = 0; i < 30 && !s.contact; i++) { tick(w, { aim: AHEAD, line: 1 }); assert.ok(Math.abs(l.r - r) < 0.1, 'then holds: ' + l.r); } }
  { const a = world(), { w, s } = a; put(s, -20, 90, 60, [0, 0, -30]); rope(s, [0, 0, 40], 41); let v = 0; for (let i = 0; i < 40 && s.line; i++) { v = s.vel.length(); tick(w, { aim: AHEAD, line: 1 }); } assert.ok(!s.line && s.vel.length() > v * 0.99, 'let go at ' + s.vel.length()); }
});
test('hanging and swinging for twenty seconds a rope keeps its length to 0.1 m and gives him no speed', () => {
  for (const v of [0, 6, 12]) { const { w, s } = world(); put(s, -20, 100, 60, [v, 0, 0]); const l = rope(s, [0, 20, 0], 20), e = v * v / 2 + G * s.pos.y; for (let i = 0; i < 1200; i++) { tick(w, { aim: AHEAD, line: 1 }); assert.ok(s.line === l && Math.abs(l.r - 20) < 0.1, v + ' ' + i + ': ' + l.r); assert.ok(s.vel.lengthSq() / 2 + G * s.pos.y < e + 1.5, v + ' ' + i + ': gained'); } }
});
test('a rope that runs out near the ground never takes him through it, and walking off with one is a walk', () => {
  for (const v of [15, 30]) for (const h of [3, 8, 15]) { const { w, s } = world(); put(s, -20, h, 60, [0, -v, 0]); rope(s, [0, 8, 0], 9); for (let i = 0; i < 200; i++) { tick(w, { aim: AHEAD, line: 1 }); assert.ok(height(s) > -0.05, [v, h, height(s)].join()); } }
  { const { w, s } = world(); put(s, -20, 0, 60); for (let i = 0; i < 20; i++) tick(w, { aim: AHEAD }); rope(s, [0, 5, 0.5], 5.1); const z = s.pos.z; for (let i = 0; i < 60; i++) tick(w, { aim: AHEAD, line: 1, move: [1, 0], q: [0, 0, 0, 1] }); assert.ok(Math.hypot(s.pos.x + 20, s.pos.z - z) > 8 && s.line, 'walked'); }
});
test('a rope running out is in the hash and replays from the commands', () => {
  const go = log => { const a = world(); put(a.s, -20, 90, 60, [0, 0, -25]); rope(a.s, [0, 0, 5], 10); if (log) { caught(a, { aim: AHEAD, line: 1 }, 20, log); } return a; }; const log = [], a = go(log), b = go(); assert.ok(a.s.line.pay >= a.w.tick - 1, 'it is running out'); for (const c of log) { setCommand(b.w, 0, c); step(b.w); } assert.equal(stateHash(b.w), stateHash(a.w)); a.s.line.pay = undefined; assert.notEqual(stateHash(b.w), stateHash(a.w));
});

// down on the open ground at v along it, up to the tick his roll has begun
const landed = (v = 15, more = {}, o) => { const { w, s } = world(o); put(s, SX, 8, 95, [0, 0, -v]); let i = 0; while (!s.roll && i++ < 200) tick(w, { aim: AHEAD, ...more }); assert.ok(s.roll && s.roll.own, 'a roll by itself'); drainEvents(w); return { w, s, v: along(s) }; };
const UP = [0, 0.8, -0.6];
test('out of the roll that comes by itself a jump on the next tick goes, with his speed along the ground kept', () => {
  const { w, s, v } = landed(); tick(w, { aim: UP, push: { dir: UP, power: 1 } }); assert.ok(!s.roll && s.vel.y > 5 && along(s) >= v - 1e-6, s.vel.toArray().join()); for (let i = 0; i < 15; i++) tick(w, { aim: UP }); assert.ok(height(s) > 1.5 && !s.contact);
  // (and a push on the very tick he comes down is that jump too)
  for (let h = 0.05; h < 0.4; h += 0.05) { const { w, s } = world(); put(s, SX, h, 95, [0, -12, -15]); s.contact = { n: new Vector3(0, 1, 0), kind: 'star', star: null }; tick(w, { aim: UP, push: { dir: UP, power: 1 } }); assert.ok(s.vel.y > 5 && along(s) > 14.9, h + ': ' + s.vel.toArray()); }
});
test('out of it a rope sent on the next tick catches, and W lifts him off with his speed', () => {
  const { w, s, v } = landed(), c = { aim: [0.3, 1, -1], line: 1, move: [0, 1] }; tick(w, c); assert.ok(s.line && !s.roll && along(s) > v - 0.7, along(s) + ' of ' + v); for (let i = 0; i < 90; i++) { tick(w, c); assert.ok(s.vel.length() > 10, i + ': ' + s.vel.length()); } assert.ok(s.line && height(s) > 1, 'up ' + height(s));
});
test('Grab and a shot work at once in it too, and with no key he rolls through it', () => {
  { const { w, s, v } = landed(); tick(w, { aim: AHEAD, grab: true, move: [0, 1] }); assert.ok(!s.roll && along(s) > v - 0.7); }
  { const { w, s, v } = landed(); s.hand = 'gun'; s.fireCd = 0; tick(w, { aim: AHEAD, fire: true, move: [0, 1] }); assert.ok(!s.roll && along(s) > v - 0.7); assert.ok(drainEvents(w).some(e => e.type === 'shot'), 'a shot'); }
  { const { w, s, v } = landed(); for (let i = 0; i < GRAV.rollLand - 2; i++) { tick(w, { aim: AHEAD }); assert.ok(s.roll && Math.abs(along(s) - v) < 1e-9); } for (let i = 0; i < 40; i++) tick(w, { aim: AHEAD }); assert.ok(!s.roll && s.grab); }
});
test('landing fast with W held he is never slower along the ground than he runs', () => {
  for (const v of [13, 15, 25]) { const { w, s } = landed(v, { move: [0, 1] }); for (let i = 0; i < 120; i++) { tick(w, { aim: AHEAD, move: [0, 1] }); assert.ok(along(s) > MOVES.swing.walk - 1e-6, v + ' ' + i + ': ' + along(s)); } assert.ok(!s.roll && onGround(s)); }
});
test('the roll by the key keeps his hands and legs busy as ever, there too, and which roll it is is in the hash', () => {
  const { w, s } = world(); put(s, SX, 8, 95, [0, 0, -15]); let i = 0; while (!s.roll && i++ < 200) tick(w, { aim: AHEAD, tuck: true }); assert.ok(s.roll && !s.roll.own); for (let k = 0; k < 10; k++) tick(w, { aim: UP, tuck: true, line: k % 2, fire: true, grab: true, push: { dir: UP, power: 1 } }); assert.ok(s.roll && !s.line && onGround(s));
  const a = landed(), h = stateHash(a.w); a.s.roll.own = false; assert.notEqual(stateHash(a.w), h);
});

// W and Grab held on the wall with the ledges, turned `yaw` from it and looking `pitch` up, and nothing sent but that look. wall: with the wall as his floor (wallview.js), where the look is the body's own forward
const rad = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), ROOF = PLAY.climb.top;
const climb = (yaw, pitch, wall = false, sway = 0) => { const { w, s } = world(), out = [], q = new Quaternion().setFromAxisAngle(Y, -Math.PI / 2 + (wall ? 0 : yaw * rad)); put(s, PLAY.climb.x[0] - R - 0.05, 3, -114); if (wall) q.multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2)).multiply(new Quaternion().setFromAxisAngle(Y, yaw * rad));
  let stuck = 0, last = s.pos.clone(); for (let i = 0; i < 420 && !(height(s) > ROOF - 0.1 && onGround(s) && s.pos.x > PLAY.climb.x[0] + 3); i++) { const aim = wall ? viewAhead(q, new Vector3()) : new Vector3(0, 0, -1).applyQuaternion(q.clone().multiply(new Quaternion().setFromAxisAngle(X, (pitch + sway * Math.sin(i / 20)) * rad))); tick(w, { aim: aim.toArray(), q: q.toArray(), move: [0, 1], grab: true }); if (s.contact) out.push(s.contact.n.clone()); stuck = last.distanceTo(s.pos) < 0.02 ? stuck + 1 : 0; last.copy(s.pos); assert.ok(stuck < 20, JSON.stringify([yaw, pitch, wall, i, s.pos.toArray()]) + ' hangs'); } return { s, out }; };
test('with W and Grab held and only the look sent he goes up the wall, out under each ledge, round its edge, up over it and in over the roof, however steeply he looks', () => {
  for (const pitch of [0, 20, 40, 60, 75, 85]) for (const sway of [0, 8]) { const { s, out } = climb(0, pitch, false, sway), say = pitch + ' ' + sway; assert.ok(height(s) > ROOF - 0.1 && s.pos.x > PLAY.climb.x[0] + 3, say + ': ' + s.pos.toArray()); assert.ok(out.some(n => n.y < -0.9) && out.some(n => n.x < -0.9), say + ': by the underside'); }
  for (const yaw of [-15, 15]) { const { s } = climb(yaw, 60); assert.ok(height(s) > ROOF - 0.1, yaw + ': ' + s.pos.toArray()); }
});
test('the same with the wall as his floor, where the look is his own forward', () => {
  for (const yaw of [0, 15, -15]) { const { s } = climb(yaw, 0, true); assert.ok(height(s) > ROOF - 0.1 && s.pos.x > PLAY.climb.x[0] + 3, yaw + ': ' + s.pos.toArray()); }
});

// W held from the middle of the ledge house's roof to its edge and on: his level speed on the last tick on the roof and the least of it after, over n ticks
const LIP = PLAY.climb.z + PLAY.lip[0], over = (dir, more = {}, n = 20, z = -114) => { const { w, s } = world(), d = unit(dir), yaw = Math.atan2(-d[0], -d[2]) / 2, c = { aim: d, q: [0, Math.sin(yaw), 0, Math.cos(yaw)], move: [0, 1], ...more }; put(s, 6, PLAY.climb.top, z); let i = 0, on = 0, least = Infinity, round = false; for (; i < 300 && s.pos.z <= LIP; i++) { on = along(s); tick(w, c); }
  for (let k = 0; k < n; k++) { least = Math.min(least, along(s)); tick(w, c); if (s.crawl && s.contact && s.contact.n.y < 0.5) round = true; } return { s, on, least, round }; };
test('running off a roof with W held he flies on with his level speed, straight or at a slant, and only his weight bends him down', () => {
  for (const d of [[0, 0, 1], [1, 0, 1], [-1, 0, 2]]) { const { s, on, least, round } = over(d), say = JSON.stringify([d, on, least]); assert.ok(on > 12.4 && least >= 0.95 * on && !round, say); const fell = PLAY.climb.top - height(s); assert.ok(!s.contact && !s.crawl && fell > 0.3 && fell < G * (21 / 60) ** 2 / 2 + 0.1, say + ' fell ' + fell); }
});
test('running off a roof with Grab held his hands go round the lip as ever', () => {
  const { s, on, round } = over([0, 0, 1], { grab: true }, 60); assert.ok(on > 12.4 && round && s.crawl && s.pos.z < LIP + R + 0.1, s.pos.toArray().join());
});
test('a jump pressed just past the edge still leaves from the roof', () => {
  const { w, s } = world(), c = { aim: [0, 0, 1], q: [0, 1, 0, 0], move: [0, 1] }; put(s, 6, PLAY.climb.top, -110); for (let i = 0; i < 300 && s.pos.z <= LIP + 0.3; i++) tick(w, c); tick(w, { ...c, push: { dir: unit([0, 0.8, 0.6]), power: 1 } }); assert.ok(s.vel.y > 5, 'up ' + s.vel.y);
});
test('over the low steps of the open ground he stays on his feet: no step is a flight', () => {
  for (const seed of [1, 2, 3, 7]) { const { w, s } = world({ seed }), low = w.stars.filter(b => !b.s && b.max.y < F + 1 && b.max.y > F + 0.1); assert.ok(low.length > 5); for (const b of low.slice(0, 6)) { put(s, b.c.x, 0, b.min.z - 3); s.roll = null; for (let i = 0; i < 90; i++) { tick(w, { aim: [0, 0, 1], q: [0, 1, 0, 0], move: [0, 1] }); if (s.pos.z > b.min.z - 1.5 && s.pos.z < b.max.z + 1.5 && Math.abs(s.pos.x - b.c.x) < 0.1) assert.ok(s.contact && (s.crawl || s.roll || s.grab || s.absorb), JSON.stringify([seed, b.c.toArray(), s.pos.toArray()])); } } }
});
