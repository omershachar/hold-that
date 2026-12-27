// Where a rope goes in a room of the row 'weight' (src/sim/line.js, aimedAt; the numbers are moves.js, rope.find.aim): to what is under the crosshair, or to a hold close round it, and never to the sky. And what must not take it out of his hand again
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, MOVES, EYE, R } from '../src/sim/index.js';
import { pickAnchor, ropeOn } from '../src/sim/line.js';
import { PLAY } from '../src/sim/playground.js';

const F = PLAY.floor, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, A = MOVES.weight.rope.find.aim, DEG = Math.PI / 180;
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); return { w, s, o }; };
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); };
const look = (up, yaw = 0) => [Math.sin(yaw * DEG) * Math.cos(up * DEG), Math.sin(up * DEG), -Math.cos(yaw * DEG) * Math.cos(up * DEG)];
const height = s => s.pos.y - F - R;
// the angle between his look and a place, from his eye, in degrees
const off = (s, at) => { const d = at.clone().sub(s.pos); d.y -= EYE; return Math.acos(Math.min(1, d.normalize().dot(s.aim))) / DEG; };

test('a rope never catches the sky or a side of the room nobody sees, in the Playground and the City, wherever he is and looks', () => {
  for (const map of ['playground', 'city']) { const { w, s } = world({ map }), half = map === 'city' ? 80 : 70, wide = map === 'city' ? 150 : 120; let n = 0, r = 5; const dice = () => (r = Math.imul(r, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 1500; i++) { s.pos.set((dice() - 0.5) * 2 * wide, (dice() - 0.5) * 2 * (half - 2), (dice() - 0.5) * 2 * wide); s.aim.fromArray(look(dice() * 130 - 50, dice() * 360)); s.contact = null; if (w.stars.some(({ min, max }) => s.pos.x > min.x - 1 && s.pos.x < max.x + 1 && s.pos.y > min.y - 1 && s.pos.y < max.y + 1 && s.pos.z > min.z - 1 && s.pos.z < max.z + 1)) continue;
      const a = pickAnchor(s, w, 3, [-1, 0, 1][i % 3]); if (!a) continue; n++; const p = a.at; assert.ok(p.y < half - 0.01 && (Math.abs(p.y + half) < 0.01 || a.star && p.x > a.star.min.x - 0.01 && p.x < a.star.max.x + 0.01 && p.z > a.star.min.z - 0.01 && p.z < a.star.max.z + 0.01), map + ' ' + p.toArray()); }
    assert.ok(n > 250, n + ' ropes'); }
  const { w, s } = world(); put(s, X, 100, 60); s.aim.set(0, 1, 0); assert.equal(pickAnchor(s, w), null, 'straight up is sky');
});
test('a wall under the crosshair in range is what the rope catches, at that very point, from either hand', () => {
  for (const [up, yaw] of [[0, 30], [20, -40], [-10, 25], [45, 60], [-3, -20]]) for (const side of [1, -1]) { const { w, s } = world(), aim = look(up, yaw); put(s, X, 15, 60); tick(w, { aim, line: side }); assert.ok(s.line && off(s, s.line.at) < 1, [up, yaw, side].join()); }
});
test('with nothing under the crosshair it catches a wall at most 35 degrees round it, never behind him, and with none there it does not fly', () => {
  let n = 0, none = 0; for (const map of ['playground', 'city']) { const { w, s } = world({ map }); for (let i = 0; i < 900; i++) { s.pos.set(map === 'city' ? 22 : X, F + 5 + i % 40, 90 - (i * 7) % 130); s.contact = null; s.aim.fromArray(look((i * 13) % 45 - 10, (i * 37) % 360)); const a = pickAnchor(s, w, 0, i % 2 ? 1 : -1); if (!a) { none++; continue; } n++; assert.ok(off(s, a.at) < 35.1, i + ': ' + off(s, a.at)); if (off(s, a.at) > 1) assert.ok((a.at.x - s.pos.x) * s.aim.x + (a.at.z - s.pos.z) * s.aim.z > 0 && a.at.y > s.pos.y, 'behind him or under him'); } }
  assert.ok(n > 500 && none > 0, n + ' and ' + none);
  const { w, s } = world(); put(s, X, 90, 60); const aim = look(10); s.aim.fromArray(aim); assert.equal(pickAnchor(s, w, 0, 1), null, 'no mark'); tick(w, { aim, line: 1 }); assert.equal(s.line, null, 'no rope');
});
test('a look on to the street ahead finds a hold over it no more than 40 degrees from the look, and standing on the street no rope ever goes to the street', () => {
  for (const up of [-5, -10, -20]) { const { w, s } = world(); put(s, X, 10, 60); s.aim.fromArray(look(up)); const a = pickAnchor(s, w, 0, 1); assert.ok(a && a.at.y > s.pos.y + 4 && off(s, a.at) < 40.1, up + ': ' + (a && off(s, a.at))); }
  { const { w, s } = world(); put(s, X, 0, 60); for (let i = 0; i < 20; i++) tick(w); for (let up = -80; up < 0; up += 4) { s.aim.fromArray(look(up)); const a = pickAnchor(s, w, 0, 1); assert.ok(!a || a.at.y > F + 3, up + ': ' + (a && a.at.y)); } }
  { const { w, s } = world(); put(s, X, 30, 60); s.aim.fromArray(look(-50)); assert.ok(Math.abs(pickAnchor(s, w).at.y - F) < 0.01, 'from the air a steep look has the street itself'); }
});
test('the mark of each hand is the very place its rope then catches, a late press too', () => {
  const { w, s } = world(); let n = 0; for (let i = 0; i < 400; i++) { put(s, X + i % 7 - 3, 2 + i % 45, 100 - (i * 3) % 130); const aim = look((i * 11) % 60 - 25, (i * 29) % 120 - 60), side = i % 2 ? 1 : -1; s.aim.fromArray(aim); const mark = pickAnchor(s, w, 0, side); s.handT[0] = s.handT[1] = -1; s.vel.set(0, 0, 0); tick(w); put(s, X + i % 7 - 3, 2 + i % 45, 100 - (i * 3) % 130); tick(w, { aim, line: side }); const l = ropeOn(s, side); if (mark) { n++; assert.ok(l && l.at.distanceTo(mark.at) < 1e-6, i + ''); } tick(w); }
  assert.ok(n > 200, n + '');
});
// he runs, jumps, and swings with W held, a rope from one hand until he comes up again, then one from the other
const chain = (seed, first, up) => { const { w, s } = world({ seed }), aim = look(up); put(s, X, 0, 107); for (let i = 0; i < 70; i++) tick(w, { aim, move: [0, 1], sprint: true, charge: i > 55 ? 0.1 : 0 }); let side = first, ropes = 0, fell = false, ground = 0, wide = 0, t = 0; const from = s.pos.z;
  for (; t < 900 && s.pos.z > -40; t++) { const l = ropeOn(s, side); if (l && s.vel.y < -1) fell = true; if (l && (fell && s.vel.y > 2 || l.t > 2.2)) { side = -side; fell = false; tick(w, { aim }); } const had = ropeOn(s, side); tick(w, { aim, line: side, sprint: true, move: [0, s.contact ? 1 : 0] }); const now = ropeOn(s, side); if (now && !had) { ropes++; wide = Math.max(wide, off(s, now.at)); } if (s.contact && s.contact.n.y > 0.7) ground++; }
  return { ropes, ground, wide, pace: (from - s.pos.z) / (t / 60), end: s.pos.z }; };
test('ropes alone carry him down the whole street at 18 m/s or more, with the look level, a little down or up, and hardly touching the ground', () => {
  for (const up of [-15, 0, 10, 20]) for (const seed of [1, 2, 7]) for (const first of [1, -1]) { const c = chain(seed, first, up), say = JSON.stringify([up, seed, first, c]); assert.ok(c.end <= -40 && c.pace > 18 && c.ropes >= 2 && c.ground < 60, say); }
});
test('W on a rope caught from the street lifts him clear of it at once, and he is not dragged along it', () => {
  for (const up of [0, 10, 20]) for (const side of [1, -1]) { const { w, s } = world(), c = { aim: look(up), move: [0, 1] }; put(s, X, 0, 95); for (let i = 0; i < 40; i++) tick(w, c); let ground = 0; for (let i = 0; i < 60; i++) { tick(w, { ...c, line: side }); if (i > 3 && s.contact && s.contact.n.y > 0.7) ground++; } assert.ok(s.line && ground === 0 && height(s) > 1, [up, side, ground, height(s)].join()); }
});
test('a slack rope is taken up as he comes nearer, so a fall on it is caught well over the street and with no jerk', () => {
  for (const h of [35, 50]) for (const side of [1, -1]) { const { w, s } = world(); put(s, X, h, 90, [0, 0, -10]); const c = { aim: look(5), line: side }; let low = 99; for (let i = 0; i < 160; i++) { const was = s.vel.clone(), wall = !!s.contact; tick(w, c); if (!s.contact && !wall) assert.ok(was.distanceTo(s.vel) < 4, 'tick ' + i); low = Math.min(low, height(s)); } assert.ok(s.line && low > 2, h + ': ' + low); }
});
test('a hard landing with a rope in hand does not take the rope, and without one it is a roll', () => {
  const land = rope => { const { w, s } = world(); put(s, X, 6, 60, [0, -22, -10]); if (rope) { s.line = { side: 1, at: s.pos.clone().add({ x: 7, y: 20, z: -40 }), body: null, r: 60, u: 0, t: 0, v0: 0 }; s.wasLine = 1; s.pos.y = F + R + 0.3; } let rolled = false; for (let i = 0; i < 40; i++) { tick(w, { aim: look(0), line: rope ? 1 : 0 }); rolled ||= !!s.roll; } return { rolled, line: !!s.line }; };
  assert.deepEqual(land(true), { rolled: false, line: true }); assert.deepEqual(land(false), { rolled: true, line: false });
});
test('a rope that meets a thin thing it cannot bend round stays in his hand', () => {
  const { w, s } = world({ map: 'city' }), slab = w.stars.filter(b => b.part === 'bridge')[0], x = (slab.min.x + slab.max.x) / 2, z = (slab.min.z + slab.max.z) / 2; s.pos.set(x, slab.min.y - 6, z); s.vel.set(0, 0, 0); s.contact = null; s.line = { side: 1, at: s.pos.clone().setY(slab.max.y + 12), body: null, r: 20, u: 0, t: 0, v0: 0 }; s.wasLine = 1; const l = s.line; for (let i = 0; i < 30; i++) tick(w, { line: 1 }); assert.equal(s.line, l);
});
test('wound up to the edge a rope hangs from, with W held he goes over it on to the roof and lets the rope go', () => {
  const { w, s } = world(), top = PLAY.wall.h, x = PLAY.street.x[0]; put(s, x + R + 0.02, top - 9, -80); s.line = { side: 1, at: s.pos.clone().set(x, F + top - 1, -80), body: null, r: 8, u: 0, t: 0, v0: 0 }; s.wasLine = 1; const c = { aim: look(60, -90), line: 1, move: [0, 1] }; let i = 0; while (i++ < 240 && !(s.contact && s.contact.n.y > 0.7)) tick(w, c); assert.ok(i < 240 && !s.line && s.pos.y > F + top, [i, s.pos.toArray()].join());
});
test('with a wall in his face the rope goes up that same wall, wherever on it he looks, and its mark is there', () => {
  const x = PLAY.street.x[0]; for (const d of [0.05, 1, 2.5]) for (const up of [-20, 0, 20]) for (const side of [1, -1]) { const { w, s } = world(), aim = look(up, -90); put(s, x + R + d, 3, -80); s.aim.fromArray(aim); const a = pickAnchor(s, w, 0, side), say = [d, up, side].join(); assert.ok(a && Math.abs(a.at.x - x) < 0.05 && a.at.y > s.pos.y + 3 && a.at.y < s.pos.y + 16, say); tick(w, { aim, line: side }); assert.ok(s.line && s.line.at.distanceTo(a.at) < 0.5, say); }
  { const { w, s } = world(); put(s, x + R + 1, PLAY.wall.h - 2, -80); s.aim.fromArray(look(0, -90)); assert.equal(pickAnchor(s, w, 0, 1), null, 'near the top it is his hands and feet that go over'); }
});
test('ropes alone, a second each, take him from the foot of a wall on to its roof, walking or sprinting, whatever part of it he looks at', () => {
  const x = PLAY.street.x[0]; for (const sprint of [false, true]) for (const d of [1.5, 8]) for (const up of [-10, 0, 20]) { const { w, s } = world(), aim = look(up, -90); put(s, x + R + d, 0, -80); let i = 0; while (i++ < 360 && !(s.contact && s.contact.n.y > 0.7 && s.pos.y > F + PLAY.wall.h)) tick(w, { aim, move: [0, 1], sprint, line: i % 67 ? (i / 67 | 0) % 2 ? -1 : 1 : 0 }); assert.ok(i < 360, [sprint, d, up, i, height(s)].join()); }
});
test('swung on to a wall and held too long, with W down, the rope never drags him back: he runs on past what it hangs from at the speed he came with', () => {
  for (const v of [16, 24]) for (const up of [15, 30]) { const { w, s } = world(), aim = look(up, 25); put(s, X, 16, 90, [0, -2, -v]); let hit = 0, came = 0, least = Infinity, i = 0; for (; i < 160 && !(hit && i > hit + 14); i++) { const was = Math.hypot(s.vel.x, s.vel.z); tick(w, { aim, move: [0, 1], sprint: true, line: 1 }); if (!hit && s.run) { hit = i; came = was; } if (hit && s.run) least = Math.min(least, -s.vel.z); } assert.ok(hit && least > came * 0.6, [v, up, hit, came, least].join()); }
});
test('from any height on a wall ropes take him over its edge: there is no place under it where he hangs or falls', () => {
  const x = PLAY.street.x[0]; for (let from = 0; from < PLAY.wall.h - 0.3; from += 0.7) { const { w, s } = world(), aim = look(0, -90); put(s, x + R + 0.05, from, -80); let i = 0; while (i++ < 400 && !(s.contact && s.contact.n.y > 0.7 && s.pos.y > F + PLAY.wall.h)) tick(w, { aim, move: [0, 1], line: i % 95 < 89 ? (i / 95 | 0) % 2 ? -1 : 1 : 0 }); assert.ok(i < 400, from.toFixed(1) + ' m up: ' + height(s)); }
});
test('a hand that let a rope go has the next one a tenth of a second later', () => {
  const { w, s } = world(), aim = look(20, 40); put(s, X, 20, 60); tick(w, { aim, line: 1 }); assert.ok(s.line); tick(w, { aim }); let i = 0; while (!s.line && i++ < 30) tick(w, { aim, line: 1 }); assert.ok(i <= 7, i + ' ticks');
});
test('the rows swing and playground still find their holds high over the street, as they did', () => {
  assert.ok(!MOVES.swing.rope.find.aim && MOVES.swing.rope.refire === MOVES.forest.rope.refire); const { w, s } = world({ moves: 'swing' }); put(s, X, 10, 60); s.aim.fromArray(look(0)); assert.ok(pickAnchor(s, w, 0, 1).at.y > s.pos.y + 12 && off(s, pickAnchor(s, w, 0, 1).at) > 40);
});
test('it plays the same from the same commands', () => {
  const run = () => { const { w, s } = world(); put(s, X, 5, 100, [0, 0, -12]); for (let i = 0; i < 400; i++) tick(w, { aim: look(i % 50 - 15, Math.round(i / 9) - 20), line: [1, 0, -1, 2][(i / 45 | 0) % 4], move: [0, i % 80 < 50 ? 1 : 0], sprint: true }); return stateHash(w); }; assert.equal(run(), run());
});
