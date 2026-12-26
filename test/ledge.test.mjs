// Hands in the room of a body with weight (src/sim/moves.js, the row 'weight'): a bare hand holds no wall, an edge is gone over by itself (src/sim/ledge.js), and grip gloves climb (src/sim/gloves.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, stateHash, freezePart, MOVES, GRAV, R, V3 } from '../src/sim/index.js';
import { worldConfig, worldOptions } from '../src/net/config.js';
import { configOf } from '../src/sandbox/record.js';
import { PLAY } from '../src/sim/playground.js';
import { measure } from '../tools/run-report.mjs';

const F = PLAY.floor, [X0, X1] = PLAY.street.x, X = (X0 + X1) / 2, Z = 60, L = MOVES.weight.ledge, G = MOVES.weight.grip, W = { move: [0, 1] }, FAST = { move: [0, 1], sprint: true, grab: true };
// a look the way (x, z) over the ground, as the page sends it: the aim and the view
const look = (x, z) => { const l = Math.hypot(x, z), k = Math.sqrt((1 - z / l) / 2); return { aim: [x / l, 0, z / l], q: k < 1e-9 ? [0, 0, 0, 1] : [0, x > 0 ? -k : k, 0, Math.sqrt((1 + z / -l) / 2)] }; };
// boxes: [near z, far z, from, to] in metres over the ground, right across the street, or with their own x0, x1 after them
const world = (boxes = [], more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w);
  for (const [z1, z0, y0, y1, x0 = X0, x1 = X1] of boxes) { const min = V3(x0, F + y0, z0), max = V3(x1, F + y1, z1); w.stars.push({ i: w.stars.length, min, max, c: V3((x0 + x1) / 2, F + (y0 + y1) / 2, (z0 + z1) / 2), h: V3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2) }); }
  for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); return { w, s }; };
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = s.crawl = s.absorb = s.run = s.ledge = s.kerb = s.glove = s.hit = s.roll = s.pay = null; s.grab = false; s.pushCd = 0; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); };
const feet = s => s.pos.y - R - F, flat = s => Math.hypot(s.vel.x, s.vel.z);
// how deep his round body is in any box
const deep = (w, p) => { let d = 0; for (const { min, max } of w.stars) d = Math.max(d, R - Math.hypot(Math.max(min.x - p.x, 0, p.x - max.x), Math.max(min.y - p.y, 0, p.y - max.y), Math.max(min.z - p.z, 0, p.z - max.z))); return d; };
// goes on with cmd till he is over, or for two seconds and a half. caught: how he came to it, out: how he left it, dv: the most any tick of it changed his speed by
const over = ({ w, s }, cmd, key = 'ledge', ticks = 150) => { const r = { caught: null, secs: 0, up: 0, dv: 0, deep: 0, out: null, events: [] }; drainEvents(w); for (let i = 0; i < ticks; i++) { const v = s.vel.clone(); tick(w, typeof cmd === 'function' ? cmd(i, s) : cmd); r.deep = Math.max(r.deep, deep(w, s.pos));
  if (s[key] || r.caught && !r.out) { r.caught ||= v; r.secs += 1 / 60; r.dv = Math.max(r.dv, s.vel.distanceTo(v)); r.up = Math.max(r.up, s.vel.y); if (!s[key]) r.out = s.vel.clone(); } r.events.push(...drainEvents(w).filter(e => e.type === 'ledge')); if (r.out) break; } return r; };
const fair = (r, what) => { assert.ok(r.out, what + ': he went over'); assert.ok(r.dv <= 4 && r.up <= 8 && r.deep < 0.01, what + ': ' + JSON.stringify([r.dv, r.up, r.deep])); };

test('with bare hands Grab in the air at a wall, at a ledge and under a ceiling changes nothing: he goes as he does without it', () => {
  for (const [h, v] of [[20, [6, 2, -9]], [20, [9, 0, 0]], [23, [1, 6, 0]], [12, [3, 8, -3]]]) { const run = grab => { const { w, s } = world([[75, 55, 26, 27]]); put(s, X1 - R - 1, h, 70, v); let all = ''; for (let i = 0; i < 60; i++) { tick(w, { ...look(0, -1), move: [i % 40 < 20 ? 1 : 0, 0], grab }); all += s.pos.toArray() + '/' + s.vel.toArray() + (s.grab || s.crawl || s.swing ? 'held' : ''); } assert.ok(feet(s) > 1); return all; }; const all = run(true); assert.equal(all, run(false)); assert.ok(!all.includes('held')); }
});
test('against a wall with Grab held he falls down it with his weight', () => {
  const { w, s } = world(); put(s, X1 - R, 40, 70); for (let i = 0; i < 60; i++) tick(w, { ...look(1, 0), move: [0, 1], grab: true }); assert.ok(Math.abs(s.vel.y + 20) < 0.5 && !s.grab, String(s.vel.y));
});
test('sprinting at 11 m/s he vaults a metre of wall in about 0.3 s and has eight tenths of his speed on top', () => {
  const a = world([[Z, Z - 6, 0, 1]]); put(a.s, X, 0, 75, [0, 0, -11]); const r = over(a, FAST); fair(r, 'vault'); assert.ok(r.secs < 0.35 && flat(a.s) >= 0.8 * 11 && Math.abs(feet(a.s) - 1) < 0.05, r.secs + ' s, ' + flat(a.s)); assert.equal(a.s.pace, 0); tick(a.w, FAST); assert.equal(a.s.pace, 2, 'and sprints on');
  assert.deepEqual(r.events.map(e => [e.id, e.h.toFixed(2), e.at.map(x => x.toFixed(2)).join()]), [[a.s.id, '1.00', [X, F + 1, Z].map(x => x.toFixed(2)).join()]]);
});
test('he goes up and over a 2 m ledge from standing, from a run, from a jump and as he falls past it at 10 m/s, in 0.6 s at most', () => {
  for (const [what, h, z, v, top, cmd] of [['standing', 0, Z + R + 0.1, [0, 0, 0], 2, W], ['run', 0, 70, [0, 0, -7], 2, W], ['sprint', 0, 75, [0, 0, -11], 2, FAST], ['jump', 0, 66, [0, 0, -7], 3, i => ({ ...W, charge: i > 5 && i < 25 ? 0.2 : 0 })], ['fall', 6, Z + R + 0.3, [0, -9.5, 0], 5, W], ['fast in the air', 5, Z + 5, [0, 0, -15], 5.5, W]]) {
    const a = world([[Z, Z - 6, 0, top]]); put(a.s, X, h, z, v); const r = over(a, cmd); fair(r, what); assert.ok(r.secs <= 0.62 && Math.abs(feet(a.s) - top) < 0.05 && a.s.pos.z < Z + 0.2 && flat(a.s) >= Math.max(2.9, -r.caught.z * 0.6), what + ': ' + JSON.stringify([r.secs, feet(a.s), flat(a.s), r.caught])); if (what === 'fall') assert.ok(r.caught.y < -9, 'fell at ' + r.caught.y); }
});
test('from under a roof\'s lip in a wall run, and from a rope just let go, he is over it too', () => {
  { const a = world([[80, 20, 0, 9, X0, X0 + 3]]), { w, s } = a; put(s, X0 + 3 + R + 0.02, 7.2, 75, [-1, 3, -9]); for (let i = 0; i < 4; i++) tick(w, { ...look(0, -1), move: [0, 1] }); assert.ok(s.run, 'runs'); const r = over(a, { ...look(-1, -0.8), move: [0, 1] }); fair(r, 'wall run'); assert.ok(Math.abs(feet(s) - 9) < 0.05); }
  { const a = world([[Z, Z - 8, 0, 6]]), { w, s } = a; put(s, X, 6, 66, [0, 0, -8]); tick(w, { ...W, line: 1, aim: [0.4, 0.75, -0.53] }); assert.ok(s.line, 'roped'); for (let i = 0; i < 8; i++) tick(w, { ...W, line: 1 }); const r = over(a, W); fair(r, 'rope'); }
});
test('3 m of wall is not reached from the ground, and with no room for a body over a top nobody goes up to it', () => {
  for (const [boxes, what] of [[[[Z, Z - 6, 0, 3]], '3 m'], [[[Z, Z - 6, 0, 1.5], [Z + 2, Z - 8, 3, 4]], 'no room']]) { const a = world(boxes); put(a.s, X, 0, 70, [0, 0, -7]); assert.equal(over(a, FAST).caught, null, what); assert.ok(feet(a.s) < 0.1); }
});
test('with his back or his side to the wall, with no key, or with frozen arms he does not climb', () => {
  for (const [what, cmd] of [['back', { ...look(0, 1), move: [0, -1] }], ['side', { ...look(1, 0), move: [-1, 0] }], ['no key', {}], ['70 degrees off', { ...look(0.94, -0.34), move: [0, 1] }]]) { const a = world([[Z, Z - 6, 0, 1.5]]); put(a.s, X, 0, Z + R + 0.2, [0, 0, 0]); assert.equal(over(a, cmd, 'ledge', 40).caught, null, what); }
  const a = world([[Z, Z - 6, 0, 1.5]]); a.s.fr.arms = true; put(a.s, X, 0, Z + 3); assert.equal(over(a, W).caught, null, 'arms');
});
test('a jump ends it: straight up, or away from the wall if he looks away; so do frozen arms and a hit', () => {
  const caught = () => { const a = world([[Z, Z - 6, 0, 2]]); put(a.s, X, 0, 68, [0, 0, -7]); for (let i = 0; i < 90 && !(a.s.ledge && a.s.ledge.t > 0.1); i++) tick(a.w, W); assert.ok(a.s.ledge); return a; };
  { const { w, s } = caught(); tick(w, { ...W, charge: 0.1 }); assert.ok(!s.ledge && s.vel.y > 5, 'up at ' + s.vel.y); for (let i = 0; i < 10; i++) { tick(w, { ...W, charge: 0.1 }); assert.ok(!s.ledge); } }
  { const { w, s } = caught(), B = look(0, 1); tick(w, { ...B, push: { dir: [0, 0.5, 0.87], power: 0 } }); assert.ok(!s.ledge && s.vel.z > 4 && s.vel.y > 4, 'away at ' + s.vel.toArray()); }
  { const { w, s } = caught(); freezePart(s, 'arms', null); tick(w, W); assert.equal(s.ledge, null); }
  { const { w, s } = caught(); s.vel.x += 3; tick(w, W); assert.equal(s.ledge, null); }
});
test('a kerb and a stair are walked up at a slant, backward and at half a stick with none of his pace lost and no jump in where he is', () => {
  const STAIR = [0, 1, 2, 3, 4].map(k => [Z - k * 0.8, Z - 9, k * 0.4, (k + 1) * 0.4]);
  for (const [boxes, top] of [[[[Z, Z - 9, 0, 0.5]], 0.5], [[[Z, Z - 9, 0, 0.4]], 0.4], [STAIR, 2]]) for (const [what, cmd, pace] of [['straight', W, 7], ['sprint', FAST, 11], ['slant', { ...look(0.5, -0.87), move: [0, 1] }, 7], ['back', { ...look(0, 1), move: [0, -1] }, 5.5], ['half', { move: [0, 0.5] }, 3.5]]) {
    const { w, s } = world(boxes); put(s, X - 3, 0, Z + 3 + R); for (let i = 0; i < 20 || flat(s) < pace - 0.05 && i < 200; i++) { s.pos.x = X - 3; s.pos.z = Z + 3 + R; tick(w, cmd); } const m = measure(w, s); let low = 99, i = 0; for (; i < 200 && s.pos.z > Z - 4.5; i++) { tick(w, cmd); m.tick(); low = Math.min(low, flat(s)); assert.ok(deep(w, s.pos) < 0.01); assert.ok(!s.ledge); }
    assert.ok(low > pace - 0.1 && Math.abs(feet(s) - top) < 0.05, what + ' ' + top + ': slowest ' + low + ', at ' + feet(s)); assert.deepEqual(m.faults, [], what); }
});
test('in 200 approaches to the edges of the Playground he is never in a box, and nothing of a climb takes more than 4 m/s or 0.25 m in a tick', () => {
  const { w, s } = world(), tops = w.stars.slice(); let r = 12345, n = 0, climbs = 0, worst = 0; const dice = () => (r = r * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff;
  while (n < 200) { const stop = n % 8 === 7 && PLAY.stops[(n >> 3) % PLAY.stops.length], b = tops[Math.floor(dice() * tops.length)], [hx, hz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(dice() * 4)], along = dice() * 2 - 1, off = R + 1.4 + dice() * 3, a = Math.atan2(-hx, hz) + (dice() - 0.5) * 2, dx = Math.sin(a), dz = -Math.cos(a), sp = dice() * 15;
    const at = stop ? V3(...stop.at) : V3(b.c.x + hx * (b.h.x + off) + (hx ? 0 : along * b.h.x), Math.max(F + R, b.max.y + R + 0.8 - dice() * 3.2), b.c.z + hz * (b.h.z + off) + (hz ? 0 : along * b.h.z)); if (Math.abs(at.x) > 126 || Math.abs(at.z) > 126 || deep(w, at) > 1e-6) continue;
    n++; put(s, at.x, at.y - F - R, at.z, [dx * sp, at.y < F + R + 0.6 ? 0 : 4 - dice() * 14, dz * sp]); s.stunT = -1; const m = measure(w, s), cmd = { ...look(dx, dz), move: [0, 1], sprint: dice() < 0.5, grab: dice() < 0.5 }; let up = false;
    for (let i = 0; i < 80; i++) { tick(w, cmd); m.tick(); up ||= !!s.ledge; worst = Math.max(worst, deep(w, s.pos)); } if (up) climbs++; m.off(); assert.deepEqual(m.faults.filter(f => /edgeMove|overStep|physicsStep/.test(f.cause)), [], 'approach ' + n); }
  assert.ok(climbs > 25, climbs + ' climbs'); assert.ok(worst < 0.03, 'deepest ' + worst);
});
test('with grip gloves Grab in the air at a wall takes his speed off over a fifth of a second, holds him, and climbs, and no tick changes his speed by more than 2 m/s', () => {
  const at = look(1, 0); for (const [what, v, cmd, ticks] of [['a slant', [2, 0, -12], {}, 40], ['head-on', [9, -3, 0], {}, 40], ['a fall', [0, -15, 0], {}, 40], ['a climb', [0, 0, 0], { move: [0, 1] }, 90], ['a climb turned', [0, 0, 0], i => ({ move: i < 60 ? [0, 1] : i < 90 ? [1, 0] : [0, -1] }), 130]]) {
    const { w, s } = world([], { gloves: true }); put(s, X1 - R - 0.7, 40, 70, v); let dv = 0, pull = 0; for (let i = 0; i < ticks; i++) { const u = s.vel.clone(), x = s.pos.x; tick(w, { ...at, grab: true, ...(typeof cmd === 'function' ? cmd(i) : cmd) }); dv = Math.max(dv, s.vel.distanceTo(u)); if (i > 6) pull = Math.max(pull, (s.pos.x - x) * 60); if (i === 16) assert.ok(what.startsWith('a climb') || s.vel.length() < 3.5, what + ' after 0.27 s: ' + s.vel.length()); }
    assert.ok(s.glove && s.contact && Math.abs(X1 - R - s.pos.x) < 0.03, what); assert.ok(dv <= 2 && pull <= 3.01, what + ': ' + dv + ', ' + pull); if (what === 'a climb') assert.ok(Math.abs(s.vel.y - G.climb) < 0.01 && s.crawl); else if (!cmd.call) assert.ok(s.vel.length() < 0.05 && s.grab);
    tick(w, at); assert.ok(!s.glove && !s.grab && !s.crawl, 'let go'); }
});
test('climbing in gloves he goes out under a ledge, round it and up over it, and a kick leaves the wall', () => {
  const { w, s } = world([], { gloves: true }), c = { ...look(1, 0), move: [0, 1], grab: true }, x = PLAY.climb.x[0]; put(s, x - R - 0.05, 2.2, PLAY.climb.z - 5); for (let i = 0; i < 150; i++) tick(w, c); assert.ok(Math.abs(feet(s) - PLAY.climb.step) < 0.05 || feet(s) > PLAY.climb.step, 'at ' + feet(s));
  put(s, X1 - R - 0.1, 30, 70); for (let i = 0; i < 20; i++) tick(w, { ...look(1, 0), grab: true }); assert.ok(s.glove); tick(w, { ...look(-1, 0), grab: true, push: { dir: [-1, 0, 0], power: 1 } }); assert.ok(!s.glove || s.vel.x < -3, s.vel.toArray().join()); for (let i = 0; i < 10; i++) tick(w, { ...look(-1, 0), grab: true }); assert.ok(!s.glove && s.vel.x < -3);
});
test('gloves go with the world\'s config and replay, a world that does not ask has none, and in every other room they change nothing', () => {
  const run = (cfg, map = 'playground') => { const w = createWorld({ ...cfg, freeHands: true, roll: true, seats: [0] }); bind(w); const s = w.pilots[0].soldier; if (map === 'playground') put(s, X1 - R - 0.7, 40, 70, [0, 0, -9]); let h = ''; for (let i = 0; i < 90; i++) { tick(w, { ...look(1, 0), grab: true, move: [0, i > 30 ? 1 : 0] }); h += stateHash(w); } return h; };
  const base = { battle: 'duel', map: 'playground', moves: 'weight', crouch: true, seed: 7 }, w = createWorld({ ...base, seats: [0], gloves: true }); assert.equal(w.gloves, true);
  for (const cfg of [worldOptions(worldConfig(w)), configOf(w)]) { assert.equal(cfg.gloves, true); assert.equal(run(cfg), run({ ...base, gloves: true })); } assert.notEqual(run(base), run({ ...base, gloves: true }));
  for (const gloves of [undefined, false, 1, 'yes']) { const o = createWorld({ ...base, seats: [0], gloves }); assert.ok(!('gloves' in o) && !('gloves' in worldConfig(o))); }
  for (const more of [{ moves: 'swing' }, { gravity: 0 }]) assert.equal(run({ ...base, ...more, gloves: true }), run({ ...base, ...more })); assert.equal(MOVES.swing.grip, null); assert.equal(MOVES.swing.ledge, null); assert.ok(GRAV.footing > 0);
});
