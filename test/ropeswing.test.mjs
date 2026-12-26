// The rope to swing on (src/sim/moves.js, the row 'swing'): it keeps its length and gravity swings him, W winds it in and S lets it out, and ropes chain down a street. (test/swing.test.mjs is the blade's swing)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, LINE, MOVES, R } from '../src/sim/index.js';
import { pickAnchor, ropeOn } from '../src/sim/line.js';
import { configOf } from '../src/sandbox/record.js';
import { PLAY } from '../src/sim/playground.js';

const F = PLAY.floor, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, AHEAD = [0, 0, -1], UP = [0, 0.75, -0.6614];
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); return { w, s, o }; };
// (heights are the middle of the body's, over where it stands on the ground)
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); };
const height = s => s.pos.y - F - R;
// over the roofs, under the room's ceiling: nothing to meet, and a rope straight to the ceiling
const hung = () => { const a = world(); put(a.s, -20, 108, 60); tick(a.w, { aim: UP, line: 1 }); assert.ok(a.s.line, 'a rope'); return { ...a, l: a.s.line }; };

test('a rope with no key held keeps its length, and gravity swings him as fast as the height he lost', () => {
  const { w, s, l } = hung(), r = l.r, y = s.pos.y; let low = Infinity, fast = 0; for (let i = 0; i < 180; i++) { tick(w, { aim: UP, line: 1 }); assert.ok(Math.abs(l.r - r) < 0.1 && s.pos.distanceTo(l.at) < r + 0.1, 'length ' + l.r); if (s.pos.y < low) { low = s.pos.y; fast = s.vel.length(); } }
  const want = Math.sqrt(2 * w.gravity * (y - low)); assert.ok(y - low > 5 && Math.abs(fast / want - 1) < 0.05, `${fast} m/s after ${y - low} m, not ${want}`);
});
test('W winds the rope in and S lets it out as far as a rope reaches, and neither fires a jet', () => {
  const { w, s, l } = hung(), trim = s.trim, go = (n, my) => { for (let i = 0; i < n; i++) { tick(w, { aim: UP, line: 1, move: [0, my] }); assert.ok(!s.trimming && s.trim === trim, 'a jet'); } }; let r = l.r;
  go(60, 1); assert.ok(r - l.r > 9 && r - l.r < 15, 'in ' + (r - l.r)); go(30, 0); r = l.r; go(60, -1); assert.ok(l.r - r > 6 && l.r - r <= 8.1, 'out ' + (l.r - r)); go(300, -1); assert.ok(l.r <= LINE.range && l.r > LINE.range - 0.5, 'its range ' + l.r);
  tick(w, { aim: UP, line: 1, move: [1, 0] }); assert.ok(s.trimming, 'A and D are still the jets\'');
});
test('a slack rope stays as long as it is, and where it runs out he keeps his speed along the swing', () => {
  const { w, s, l } = hung(), r = l.r; put(s, -20, 122, l.at.z + 18, [0, 0, 9]); s.line = l; let along = 0, caught = 0; for (let i = 0; i < 180 && !caught; i++) { const e = s.pos.clone().sub(l.at).normalize(), v = s.vel.clone(); v.y -= w.gravity / 60; along = v.addScaledVector(e, -v.dot(e)).length(); tick(w, { aim: UP, line: 1 }); assert.ok(Math.abs(l.r - r) < 1e-6, 'length ' + l.r); if (s.pos.distanceTo(l.at) > r - 1e-4) caught = s.vel.length(); } assert.ok(along > 5 && caught > along * 0.97, `${along} m/s along the swing, then ${caught}`);
});
test('a rope too long for the ground winds in by itself, smoothly, until the swing clears the ground by two metres', () => {
  let n = 0, least = Infinity; for (const seed of [1, 2, 3]) for (let h = 6; h <= 40; h += 4) for (const v of [0, 10, 20]) for (const x of [-0.24, 0, 0.24]) { const { w, s } = world({ seed }), k = Math.hypot(x, 0.9, 1), aim = [x / k, 0.9 / k, -1 / k]; put(s, X, h, 80, [0, 0, -v]); tick(w, { aim, line: 1 }); const l = s.line; if (!l) continue; n++; let u = l.u;
    for (let i = 0; i < 240 && s.line && !s.contact; i++) { tick(w, { aim, line: 1 }); if (s.contact) { assert.ok(s.contact.n.y < 0.7 || height(s) > 6, `on the ground: seed ${seed}, from ${h} m at ${v} m/s`); break; } least = Math.min(least, height(s)); assert.ok(l.u - u < LINE.accel / 60 + 1e-6, 'a jump of the reel'); u = l.u; } }
  assert.ok(n > 200 && least >= 1.95, n + ' ropes, ' + least + ' m');
});
test('a rope caught standing on the street pulls nobody, even as he walks off, until he jumps or holds W', () => {
  const caught = () => { const a = world(); put(a.s, X, 0, 60); for (let i = 0; i < 30; i++) tick(a.w); const at = a.s.pos.clone(); for (let i = 0; i < 180; i++) { tick(a.w, { aim: AHEAD, line: 1 }); assert.ok(a.s.pos.distanceTo(at) < 0.05 && height(a.s) > -0.05, 'moved to ' + a.s.pos.toArray()); } assert.ok(a.s.line); return a; };
  { const { w, s } = caught(), x = s.pos.x; for (let i = 0; i < 35; i++) tick(w, { aim: AHEAD, line: 1, move: [-1, 0] }); assert.ok(x - s.pos.x > 2.5 && Math.abs(height(s)) < 0.05, 'walked ' + (x - s.pos.x)); }
  { const { w, s } = caught(); for (let i = 0; i < 60; i++) tick(w, { aim: AHEAD, line: 1, move: [0, 1] }); assert.ok(height(s) > 3, 'W lifts him: ' + height(s)); }
  { const { w, s } = caught(); let low = 99; for (let i = 0; i < 90; i++) { tick(w, { aim: AHEAD, line: 1, push: i ? null : { dir: UP, power: 1 } }); if (i > 40) low = Math.min(low, height(s)); } assert.ok(low > 1.9, 'after the jump he hangs clear: ' + low); }
});
test('a rope wound in from the street lifts him as soon as it pulls him up, standing or running, and no tick moves him farther than his speed does', () => {
  for (const seed of [1, 7, 99]) for (const side of [1, -1]) for (const run of [0, 45]) { const { w, s } = world({ seed }), say = JSON.stringify([seed, side, run]); put(s, X, 0, PLAY.stops[0].at[2]); for (let i = 0; i < 20; i++) tick(w, { aim: AHEAD }); for (let i = 0; i < run; i++) tick(w, { aim: AHEAD, move: [0, 1] }); if (!run) tick(w, { aim: AHEAD, line: side });
    let up = 0, off = false; for (let i = 0; i < 110; i++) { const p = s.pos.clone(); tick(w, { aim: AHEAD, line: side, move: [0, 1] }); const far = p.distanceTo(s.pos), most = s.vel.length() / 60 + 0.02; assert.ok(far <= most, `${say} tick ${i}: ${far} m, not ${most}`); if (s.vel.y > MOVES.swing.feet.lift) up++; if (height(s) > 0.35 && !s.contact) off = true; assert.ok(off || up < 15, say + ' held down'); } assert.ok(off && height(s) > 5, say + ' ' + height(s)); }
});
test('with Grab held his hands keep him on the street against the rope, and let go he is lifted from there with no jump', () => {
  const { w, s } = world(); put(s, X, 0, PLAY.stops[0].at[2]); for (let i = 0; i < 20; i++) tick(w, { aim: AHEAD }); tick(w, { aim: AHEAD, line: 1 }); for (let i = 0; i < 120; i++) { const p = s.pos.clone(), grab = i < 60; tick(w, { aim: AHEAD, line: 1, move: [0, 1], grab }); assert.ok(p.distanceTo(s.pos) <= s.vel.length() / 60 + 0.02, 'tick ' + i); if (grab) assert.ok(height(s) < 0.05, 'held'); } assert.ok(height(s) > 3);
});
test('with Grab and W held on a rope, all the way or let go or pressed as it winds, no tick moves him farther than his speed does, from the street or a wall', () => {
  const plans = { held: () => true, 'let go': i => i < 40, pressed: i => i >= 25, 'pressed late': i => i >= 45, 'on and off': i => i % 20 < 10, 'fast on and off': i => i % 7 < 4 }, off = [];
  for (const from of ['stand', 'run', 'climb', 'fly']) for (const seed of [1, 7]) for (const side of [1, -1]) for (const look of [AHEAD, [0, 0.6, -0.8], [0.609, 0.508, -0.609], [-0.609, 0.508, -0.609]]) for (const [plan, grab] of Object.entries(plans)) { const { w, s } = world({ seed }), yaw = Math.atan2(-look[0], -look[2]) / 2, c = { aim: look, q: [0, Math.sin(yaw), 0, Math.cos(yaw)] }, wall = PLAY.street.x[0] + R + 0.02;
    if (from === 'climb') { put(s, wall, 10, 60); for (let i = 0; i < 25; i++) tick(w, { ...c, grab: true }); assert.ok(s.grab, 'on the wall'); } else if (from === 'fly') put(s, wall, 10, 60, [-1, 2, -13]); else { put(s, X, 0, PLAY.stops[0].at[2]); for (let i = 0; i < 20; i++) tick(w, c); if (from === 'run') for (let i = 0; i < 45; i++) tick(w, { ...c, move: [0, 1] }); }
    // (the speed he moved at: what he had, what he has after, or his hands' pace, for a tick that meets a surface ends slower than it went)
    for (let i = 0; i < 110; i++) { const p = s.pos.clone(), v = s.vel.length(); tick(w, { ...c, line: side, move: [0, 1], grab: grab(i) }); const far = p.distanceTo(s.pos) - Math.max(v, s.vel.length(), s.crawl ? s.crawl.length() : 0) / 60; if (far > 0.02) off.push([from, seed, side, look, plan, i, far].join(' ')); } }
  assert.deepEqual(off, []);
});
test('running with Grab and W held on a rope, the rope wins and carries him up off the street for good', () => {
  for (const side of [1, -1]) { const { w, s } = world(); put(s, X, 0, PLAY.stops[0].at[2]); for (let i = 0; i < 45; i++) tick(w, { aim: AHEAD, move: [0, 1] }); let up = 0; for (let i = 0; i < 90; i++) { tick(w, { aim: AHEAD, line: side, move: [0, 1], grab: true }); if (height(s) > 3) up = i; if (up) assert.ok(height(s) > 2, 'back down, tick ' + i); } assert.ok(up && s.line, side + ': ' + height(s)); }
});
test('a rope on a body adrift winds by the same keys, keeps its length with none, and stays until he lets go', () => {
  const { w, s, o } = world(); for (const b of [s, o]) put(b, -20, 118, b === s ? 60 : 42); o.grab = false; const aim = () => o.pos.clone().sub(s.pos).normalize().toArray(), go = (n, my) => { const r = s.line ? s.line.r : 0; for (let i = 0; i < n; i++) tick(w, { aim: aim(), line: 1, move: [0, my] }); assert.equal(s.line && s.line.body, o); return s.line.r - r; };
  go(1, 0); assert.ok(Math.abs(go(40, 0)) < 0.1); assert.ok(go(30, 1) < -3); go(25, 0); assert.ok(go(40, -1) > 2); assert.ok(s.line.t > LINE.bodyLife);
});
test('a rope on something straight ahead, below, or wound right in holds him and does not shake', () => {
  const still = (name, w, s, c) => { let most = 0; for (let i = 0; i < 480; i++) tick(w, c); assert.ok(s.line, name + ' holds'); const v = s.vel.clone(); for (let i = 0; i < 120; i++) { tick(w, c); most = Math.max(most, s.vel.distanceTo(v)); v.copy(s.vel); } assert.ok(most < 0.6, `${name}: ${most} m/s in a tick`); };
  { const { w, s } = world(); put(s, X, 30, 95); still('ahead', w, s, { aim: [-1, 0, 0], line: -1 }); }
  { const { w, s } = world(); put(s, X, 20, 70); still('below', w, s, { aim: [0, -0.8, -0.6], line: 1 }); }
  { const { w, s } = world(); put(s, -20, 108, 60); still('wound in', w, s, { aim: UP, line: 1, move: [0, 1] }); }
  { const { w, s } = world(); put(s, X, 20, 60); tick(w, { aim: [-0.7, 0.7, -0.14], line: -1 }); const c = { aim: [0.7, 0.7, -0.14], line: 2 }; still('one each side', w, s, c); assert.ok(s.line2); }
});

// he runs, jumps, and looks down the street all the way: a rope from one hand until he swings up at `up` m/s, then one from the other
const chain = (seed, first, up, log, look = AHEAD) => { const { w, s } = world({ seed }), go = c => { if (log) log.push(c); tick(w, c); }, J = [0, 0.8, -0.6]; put(s, X, 0, 107); for (let i = 0; i < 10; i++) go({ aim: AHEAD }); for (let i = 0; i < 45; i++) go({ aim: AHEAD, move: [0, 1] }); go({ aim: J, push: { dir: J, power: 1 } }); for (let i = 0; i < 20; i++) go({ aim: AHEAD });
  let side = first, ropes = 0, slow = Infinity, fell = false, from = null, touched = null; for (let i = 0; i < 900 && !(from != null && ropes >= 4 && from - s.pos.z >= 120); i++) { const l = ropeOn(s, side); if (l && s.vel.y < -1) fell = true; if (l && fell && s.vel.y > up) { side = -side; fell = false; }
    const had = ropeOn(s, side); go({ aim: look, line: side }); if (!had && ropeOn(s, side)) { ropes++; if (from == null) from = s.pos.z; } if (ropes > 1) slow = Math.min(slow, s.vel.length()); if (s.contact) touched = touched || s.pos.toArray().map(Math.round); }
  return { w, s, ropes, slow, touched, far: from - s.pos.z }; };
test('looking down the street and changing hands at each upswing, ropes carry him 120 m, never slow and touching nothing', () => {
  for (const seed of [1, 2, 3, 7, 99]) for (const first of [1, -1]) for (const up of [3, 5]) { const c = chain(seed, first, up), say = JSON.stringify([seed, first, up, c.ropes, c.slow, c.far, c.touched]); assert.ok(!c.touched && c.ropes >= 4 && c.far >= 120 && c.slow >= 10, say); }
});
// a look down the street, so many degrees under the horizon
const under = deg => { const a = deg * Math.PI / 180; return [0, -Math.sin(a), -Math.cos(a)]; };
test('the chain down the street works as well with the look 10 and 20 degrees under the horizon, on the street itself', () => {
  for (const deg of [10, 20]) for (const seed of [1, 2, 3, 7, 99]) for (const first of [1, -1]) for (const up of [3, 5]) { const c = chain(seed, first, up, null, under(deg)), say = JSON.stringify([deg, seed, first, up, c.ropes, c.slow, c.far, c.touched]); assert.ok(!c.touched && c.ropes >= 4 && c.far >= 120 && c.slow >= 10, say); }
});
test('a look a little under the horizon ropes a high hold, and a steep one the street, a look at a wall that wall, and a look at a body that body, each where the mark is', () => {
  const at = (aim, prep) => { const { w, s, o } = world(); put(s, X, 10, 60); if (prep) prep(o); s.aim.set(...aim); const mark = pickAnchor(s, w), eye = s.pos.y; tick(w, { aim, line: 1 }); assert.ok(s.line); return { l: s.line, mark, eye, s, o }; };
  for (const deg of [15, 25, 34]) { const { l, mark, eye } = at(under(deg)); assert.ok(l.at.y > eye + 10 && mark.at.y > eye + 10, deg + ' down: ' + l.at.y); }
  for (const deg of [37, 60]) { const { l, mark } = at(under(deg)); assert.ok(Math.abs(l.at.y - F) < 0.01 && Math.abs(mark.at.y - F) < 0.01, deg + ' down: ' + l.at.y); }
  { const { l, mark, s } = at([0.8, -0.3, -0.52]); assert.ok(Math.abs(l.at.x - PLAY.street.x[1]) < 0.01 && l.at.y < s.pos.y && l.at.distanceTo(mark.at) < 0.1, 'the wall, ' + l.at.toArray()); }
  { const { l, mark, o } = at(under(20), b => { const d = under(20); put(b, X, 10.62 + d[1] * 15, 60 + d[2] * 15); }); assert.ok(l.body === o && mark.body === o, 'the body'); }
});
test('a chain of ropes replays from its commands to the same hash', () => {
  const log = [], a = chain(3, 1, 3, log), { w } = world({ ...configOf(a.w), sandbox: true, lines: 'endless', noIntro: true }); put(w.pilots[0].soldier, X, 0, 107); for (const c of log) tick(w, c); assert.equal(stateHash(w), stateHash(a.w)); a.s.line.r += 0.5; assert.notEqual(stateHash(w), stateHash(a.w), 'the length is in the hash');
});
test('down an open street a hand finds a hold high and ahead on its own side, and the swing goes past it before any wall', () => {
  let n = 0, past = 0; for (const seed of [1, 7]) for (const h of [8, 15, 25]) for (const v of [15, 25]) for (const z of [80, 50, 20]) for (const side of [1, -1]) { const { w, s } = world({ seed }); put(s, X, h, z, [0, 0, -v]); tick(w, { aim: AHEAD, line: side }); const { at } = s.line, say = JSON.stringify([seed, h, v, z, side, at]);
    assert.ok((at.x - s.pos.x) * side > 0 && at.y > s.pos.y + 12 && at.z < s.pos.z - 5, say); n++; for (let i = 0; i < 240 && !s.contact && s.pos.z > at.z; i++) tick(w, { aim: AHEAD, line: side }); if (s.pos.z <= at.z) past++; }
  assert.ok(past >= n * 0.9, past + ' of ' + n);
});
test('the City asked for by name swings too, and without gravity the Playground\'s ropes and jets are a floating room\'s', () => {
  { const { w, s } = world({ map: 'city', moves: 'swing' }); s.pos.set(22, -40, 60); s.vel.set(0, 0, -12); s.contact = null; s.grab = false; tick(w, { aim: AHEAD, line: 1 }); const l = s.line; for (let i = 0; i < 60; i++) tick(w, { aim: AHEAD, line: 1 }); const r = l.r; for (let i = 0; i < 30; i++) tick(w, { aim: AHEAD, line: 1 }); assert.ok(s.line === l && !s.contact && Math.abs(l.r - r) < 0.1, 'length ' + (l.r - r)); }
  { const { w, s } = world({ gravity: 0 }); put(s, X, 40, 60); tick(w, { aim: AHEAD, line: 1 }); assert.ok(s.line, 'a wall is found'); const r = s.line.r; for (let i = 0; i < 40; i++) tick(w, { aim: AHEAD, line: 1, move: [0, 1] }); assert.ok(s.line.r < r - 4 && s.trimming, 'it winds by itself, and W is the jets\''); }
});
