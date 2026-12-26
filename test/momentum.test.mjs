// A body with weight keeps its momentum (src/sim/moves.js, the row 'weight': land, wall.give, wall.run, wall.kick): what a landing, a wall and a kick do to his speed, read tick by tick by the run report's own measure
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, MOVES, R } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';
import { measure, OVER, HEAD_ON } from '../tools/run-report.mjs';

const F = PLAY.floor, X0 = PLAY.street.x[0], AHEAD = [0, 0, -1], { land: L, wall: { run: RUN, kick: K } } = MOVES.weight;
const world = () => { const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); return { w, s }; };
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; s.run = null; };
const unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, flat = s => Math.hypot(s.vel.x, s.vel.z), height = s => s.pos.y - F - R;
const tick = (w, more = {}) => { const c = { ...emptyCommand(), aim: AHEAD, ...more }; c.aim = unit(c.aim); setCommand(w, 0, c); step(w); return c; };
// the run report's measure, and with it what he had over the ground: of a landing and of a kick only that counts, as the ground stops a fall at once and the legs push up against it. lost: every tick that took more than OVER with no head-on hit (a kick off a wall he flies at squarely is one too), and every shake between ground, wall and air
const watch = (w, s) => { const m = measure(w, s), lost = []; let had = flat(s); return { lost, tick() { const n = m.faults.length; m.tick(); const now = flat(s), down = !!s.contact && s.contact.n.y >= 0.7; for (const f of m.faults.slice(n)) if (f.kind === 'shake' || f.kind === 'loss' && (!down && f.cause !== 'kickThrough' || had - now > OVER) && !(f.cause === 'kickThrough' && f.before.into > HEAD_ON * f.before.speed)) lost.push([f.t, f.kind, f.size, f.cause, f.at, f.from, f.to, JSON.stringify([f.before, f.after]), f.places].join(' ')); had = now; }, off: m.off }; };
// down on the open ground, falling at `fall` with `along` over it, in the roll's way as far as the price of the fall goes: his legs are kept out of it, by looking at the price alone
const land = (fall, along, key) => { const { w, s } = world(); put(s, -20, 0.2, 38, [0, -fall, -along]); const m = watch(w, s); let i = 0; while (height(s) > 0.05 && i++ < 60) { tick(w, { tuck: key }); m.tick(); } const on = flat(s), pay = s.pay ? s.pay.k ** s.pay.left : 1, time = s.pay ? s.pay.left / 60 : 0, r = { on, keeps: on * pay, time, roll: !!s.roll, fold: !!s.absorb, w, s, m }; for (let k = 0; k < 60; k++) { tick(w); m.tick(); } return r; };

test('a landing is judged by the fall alone: the ground takes none of his speed along it at once, and the price comes over a moment', () => {
  for (const [fall, key, keeps, roll] of [[8, false, 1, false], [14, false, 0.82, false], [25, false, 0.5, true], [40, false, 0.5, true], [8, true, 1, true], [14, true, 0.9, true], [25, true, 0.9, true], [40, true, 0.9, true]]) for (const along of [10, 30]) {
    const r = land(fall, along, key), say = JSON.stringify([fall, along, key, r.on, r.keeps, r.time]); assert.ok(Math.abs(r.on - along) < 0.6, say + ' at once'); assert.ok(Math.abs(r.keeps / along - keeps) < 0.04, say); assert.equal(r.roll, roll, say); assert.ok(keeps === 1 || r.time > 0.2, say); assert.deepEqual(r.m.lost, [], say); }
});
test('the roll key held from long before the ground is no roll in time', () => {
  const { w, s } = world(); put(s, -20, 8, 38, [0, -10, -10]); let i = 0; while (height(s) > 0.05 && i++ < 90) tick(w, { tuck: true }); assert.ok(i > L.press * 60 && s.roll && s.pay.k ** s.pay.left < 0.55, 'the hard landing\'s own');
});
test('straight down he folds deep, stays where he is and stands up again, however far he fell', () => {
  for (const fall of [12, 25, 55]) { const { w, s, fold, roll } = land(fall, 0, false); assert.ok(fold && !roll && s.grab && !s.absorb && !s.fr.legs && Math.hypot(s.pos.x + 20, s.pos.z - 38) < 0.01 && Math.abs(height(s)) < 0.05 && w.tick >= s.stunT, fall + ''); }
});
test('a wall met at a slant turns all his speed along it over several ticks, and he keeps nearly all of it', () => {
  for (const v of [13, 26]) for (const deg of [20, 40, 54]) { const { w, s } = world(), a = deg * Math.PI / 180; put(s, X0 + R + 0.6, 15, 40, [-v * Math.sin(a), 2, -v * Math.cos(a)]); const say = v + ' at ' + deg; let ran = 0, most = 0, turned = 0; for (let i = 0; i < 90; i++) { const was = s.vel.clone(); tick(w); most = Math.max(most, was.distanceTo(s.vel)); assert.ok(s.pos.x >= X0 + R - 1e-6, say + ' in the wall'); if (s.run) { ran++; if (s.run.left) turned++; } if (ran === 60) assert.ok(flat(s) > v * 0.94 && Math.abs(s.vel.x) < 0.01, say + ': ' + flat(s)); } assert.ok(ran >= 60 && turned >= 6 && most < OVER, [say, ran, turned, most].join()); }
});
test('on the wall a rise is kept, a fall eases, his weight comes back over a second, and the run is over in time and not begun again', () => {
  const go = vy => { const { w, s } = world(); put(s, X0 + R + 0.2, 36, 60, [-3, vy, -14]); let ran = 0, eased = null, after = 0, g = []; for (let i = 0; i < 150; i++) { const y = s.vel.y; tick(w); if (ran && !s.run && !after) after = flat(s); if (s.run) { ran++; if (!s.run.left) { eased ??= s.vel.y; g.push((y - s.vel.y) * 60 / w.gravity); } } } return { ran, eased, g, after }; };
  const up = go(5), down = go(-12); assert.ok(up.eased > 2.3, 'the rise, less his weight: ' + up.eased); assert.ok(down.eased > -1.5, 'the fall ' + down.eased); assert.ok(up.g[1] < 0.5 && up.g[70] > 0.99); for (const r of [up, down]) { assert.ok(Math.abs(r.ran / 60 - RUN.over) < 0.1, r.ran / 60 + ' s'); assert.ok(r.after > 12.5, 'and flies on with his speed'); }
});
test('a wall met squarely takes what went into it over a few ticks, and he falls down it with his weight', () => {
  for (const v of [13, 26, 40]) { const { w, s } = world(); put(s, X0 + R + 0.6, 20, 40, [-v, 0, -2]); let most = 0, still = 0; for (let i = 0; i < 40; i++) { const was = s.vel.clone(); tick(w); most = Math.max(most, was.distanceTo(s.vel)); if (s.vel.length() < 1e-6) still++; assert.ok(!s.grab && !s.run); } assert.ok(most < OVER && !still && s.vel.y < -10 && Math.abs(s.vel.x) < 0.01, [v, most, s.vel.toArray()].join()); }
});
test('the kick out of a run goes out and up on top of his speed along the wall, wherever he looks', () => {
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, -1, -0.1], [1, 1, -1]]) for (const after of [0, 20]) { const { w, s } = world(); put(s, X0 + R + 0.2, 15, 60, [-6, 1, -14]); const v = flat(s); while (!s.run) tick(w); for (let i = 0; i < after; i++) tick(w); const y = Math.max(0, s.vel.y); tick(w, { aim: d, push: { dir: unit(d), power: 0, kick: true } }); const say = d + ' ' + after + ': ' + s.vel.toArray(); assert.ok(!s.run && -s.vel.z > v * 0.97 - 0.1 && s.vel.x >= K.out - 1e-6 && s.vel.y > y + K.up - 0.5, say); }
});
test('a push across the flight, off a wall he only passes, takes none of his speed along it', () => {
  const { w, s } = world(); put(s, -20, 60, 60); for (let i = 0; i < 20; i++) tick(w); put(s, X0 + R + 0.3, 15, 60, [0.8, 0, -45]); tick(w, { push: { dir: [1, 0, 0], power: 0, kick: true } }); assert.ok(s.vel.x > K.out && -s.vel.z > 44.9, s.vel.toArray().join());
});
test('kicks from wall to wall climb the alley', () => {
  const { w, s } = world(), [z0, z1] = PLAY.alley.z; put(s, PLAY.alley.x[0] + 4, 3, (z0 + z1) / 2, [2, 3, -5]); let kicks = 0, top = 0; for (let i = 0; i < 420; i++) { const side = s.contact && Math.abs(s.contact.n.z) > 0.9 ? s.contact.n.z : 0, d = unit([0, 0.6, side || 1]), n = s.pushes; tick(w, { aim: d, push: side && s.pushCd <= 0 ? { dir: d, power: 0, kick: true } : null }); if (s.pushes > n) kicks++; top = Math.max(top, height(s)); } assert.ok(kicks > 8 && top > 11, kicks + ' kicks, ' + top + ' m');
});
test('walking and standing beside a wall he is on the ground, and no tick is anything else', () => {
  for (const d of [[-1, 0, 0], [-1, 0, -1], [-0.3, 0, -1]]) { const { w, s } = world(); put(s, X0 + R + 1.5, 0, 60); for (let i = 0; i < 10; i++) tick(w); const m = watch(w, s); for (let i = 0; i < 150; i++) { tick(w, { aim: d, move: i < 110 ? [0, 1] : [0, 0] }); m.tick(); assert.ok(s.contact && s.contact.n.y > 0.9 && (s.crawl || s.grab), d + ' ' + i); } assert.deepEqual(m.lost, [], d + ''); assert.ok(s.pos.x < X0 + R + 0.1, 'at the wall'); }
});
test('a jump pressed at any moment of going up an edge leaves it once with all his speed over the ground, is caught by it no second time, and is on no ground till it lands', () => {
  const E = PLAY.edges; E.h.forEach((top, k) => { for (const sprint of [false, true]) for (const after of [1, 4, 7]) for (const hold of [1, 15]) { const { w, s } = world(), x = E.x - k * E.apart, say = [top, sprint, after, hold].join(), c = { aim: [-1, 0, 0], move: [0, 1], sprint }; put(s, x + 9, 0, 119); let up = 0;
    while (up < after) { tick(w, c); if (s.ledge || s.kerb) up++; assert.ok(s.pos.x > x - E.deep, say); } const had = flat(s), n = s.pushes, m = watch(w, s); assert.ok(s.ledge || s.kerb, say + ' going up');
    let air = 0, down = false; for (let i = 0; i < 24; i++) { m.tick(tick(w, { ...c, charge: i < hold ? (i + 1) / 60 : 0 })); if (!i) assert.ok(s.vel.y > 5 && flat(s) > had - 1e-6, say + ': ' + s.vel.toArray()); assert.ok(!s.ledge, say + ' caught again'); if (s.contact && s.contact.n.y >= 0.7) down = true; else { assert.ok(!down, say + ' on the ground and off it at ' + i); air++; } }
    assert.ok(air > 6 && s.pushes === n + 1, say + ': ' + air + ' ticks in the air, ' + (s.pushes - n) + ' jumps'); assert.deepEqual(m.lost, [], say); for (let i = 0; i < 150 && s.pos.x > x - E.deep; i++) { tick(w, c); m.tick(); } assert.ok(s.pos.x <= x - E.deep, say + ' gets over'); assert.deepEqual(m.lost, [], say); m.off(); } });
});
// W held, a jump every second and the way he goes: from each of the ways round, with whatever he meets on it
test('running, jumping and dropping round the Playground no tick takes more than 4 m/s from him that is not a hit head-on, and it replays', () => {
  for (const { id, at, face } of PLAY.stops) for (const turn of [0, 0.5, -0.5]) for (const v of [0, 24]) { const go = () => { const { w, s } = world(), c = Math.cos(turn), n = Math.sin(turn), d = [face[0] * c - face[2] * n, 0, face[0] * n + face[2] * c]; put(s, at[0], at[1] - F - R + (v ? 6 : 0), at[2], d.map(x => x * v)); const m = watch(w, s); for (let i = 0; i < 420; i++) { tick(w, { aim: [d[0], 0.2, d[2]], move: [0, 1], push: i % 60 === 40 ? { dir: unit([d[0], 0.4, d[2]]), power: 0.5, kick: true } : null }); m.tick(); } m.off(); return { m, hash: stateHash(w) }; }; const a = go(); assert.deepEqual(a.m.lost, [], id + ' ' + turn + ' ' + v); if (id === 'wall') assert.equal(go().hash, a.hash); }
});
