// Hands and feet at the moments they used to let you down: going over a star's edge, landing with a direction held, pushing off while crawling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LEGS, createWorld, step, setCommand, emptyCommand, stateHash, bind, freezePart, crawlDirection, V3, R, PILOT_CRAWL, KICK_POWER } from '../src/sim/index.js';

function alone(map = 'sphere') { const w = createWorld({ battle: 0, seed: 5, map, team: 1 }); bind(w); const me = w.pilots[0].soldier; for (const s of w.soldiers) if (s !== me) s.dormant = true; w.lastWinCheck = 1e9; w.timeLimit = 1e9; return { w, me }; }
const qFor = (aim, up) => { const z = aim.clone().negate().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).toArray(); };
const send = (w, aim, up, o = {}) => setCommand(w, 0, { ...emptyCommand(), aim: aim.toArray(), q: qFor(aim, up), ...o });
const cmdOf = (aim, up) => ({ aim: aim.toArray(), q: qFor(aim, up) });
const deg = (a, b) => a.angleTo(b) * 180 / Math.PI;

// on a star's face, with the look pitched off it, toward one of the face's edges
function onFace(map = 'sphere') {
  const { w, me } = alone(map), st = w.stars.find(s => map === 'sphere' ? s.s && !s.minor : s.h.x > 2); w.stars = [st];
  const n = map === 'sphere' ? V3(1, 1, 1).normalize() : V3(0, 1, 0), t = map === 'sphere' ? V3(1, 1, -2).normalize() : V3(1, 0, 0);
  me.pos.copy(st.c).addScaledVector(n, (map === 'sphere' ? st.s / Math.sqrt(3) : st.h.y) + R + 0.02); me.vel.set(0, 0, 0); me.grab = true; me.contact = null; step(w);
  return { w, me, st, n, t };
}
const pitched = (t, n, d) => t.clone().multiplyScalar(Math.cos(d * Math.PI / 180)).addScaledVector(n, Math.sin(d * Math.PI / 180));
// the ticks on which the body went back the way it came, and the path it covered
function walk(w, me, ticks, cmd) { let back = 0, path = 0, prev = null; const last = me.pos.clone(); for (let i = 0; i < ticks; i++) { cmd(i); step(w); const v = me.pos.clone().sub(last); path += v.length(); if (prev && v.dot(prev) < -0.3 * v.length() * prev.length()) back++; prev = v; last.copy(me.pos); } return { back, path }; }

// (an octahedral star is held by its edges, staredges.test.mjs: the sphere's crawl is the test below this one)
for (const map of ['steel'])
  test(`${map}: W held goes on round a star's edges, whatever the look, and never turns back`, () => {
    for (const d of [0, 10, 20, 30, 45, 60]) {
      const { w, me, st, n, t } = onFace(map), aim = pitched(t, n, d);
      const { back, path } = walk(w, me, 240, () => send(w, aim, n, { move: [0, 1] }));
      assert.equal(back, 0, `look ${d} deg off the face: turned back ${back} times`);
      assert.ok(path > 18, `kept going: ${path}`); assert.ok(me.contact && me.contact.star === st, 'still on the star');
      assert.ok(me.pos.clone().sub(st.c).dot(n) < 0, `look ${d}: over the edge and round to the far side`);
    }
  });

// on an octahedral star the hands go along its edges and change edges at its corners. Where the time goes, measured: 18 m at the crawl's 4.6 m/s is 3.9 s; two hand changes (EDGE.turn) 0.3 s;
// and until the first corner a crawl goes at its share along the edge, which for a look toward an edge pitched 60 deg off the face is 2 s below the pace: 6.1 s for that look, 4.4 to 4.7 s for most.
// So 6.5 s, and every look, toward one of the face's corners or toward one of its edges, goes over the star and round to the far side
test('sphere: W held goes on round a star along its edges and corners, whatever the look, and never turns back', () => {
  for (const toward of ['corner', 'edge']) for (const d of [0, 10, 20, 30, 45, 60]) {
    const { w, me, st, n } = onFace('sphere'), t = toward === 'corner' ? V3(2, -1, -1).normalize() : V3(1, 1, -2).normalize(), aim = pitched(t, n, d);
    const { back, path } = walk(w, me, 390, () => send(w, aim, n, { move: [0, 1] }));
    assert.equal(back, 0, `look ${d} deg off the face toward a ${toward}: turned back ${back} times`);
    assert.ok(path > 18, `kept going: ${path.toFixed(1)} m`); assert.ok(me.contact && me.contact.star === st, 'still on the star');
    assert.ok(me.pos.clone().sub(st.c).dot(n) < 0, `look ${d} toward a ${toward}: round to the far side`);
  }
});

// the same on an octahedral star, where the carry is the hands going on along the edge they took at a corner
test('sphere: going on round a star only lasts while the input does: new keys, a turn, and letting go all count', () => {
  const start = () => { const a = onFace('sphere'), aim = pitched(V3(2, -1, -1).normalize(), a.n, 30); walk(a.w, a.me, 220, () => send(a.w, aim, a.n, { move: [0, 1] })); assert.ok(a.me.edge.carry, 'carried round a corner'); return { ...a, aim, was: a.me.vel.clone() }; };
  const moved = (o, ticks, cmd) => { const p = o.me.pos.clone(); for (let i = 0; i < ticks; i++) { cmd(); step(o.w); } return o.me.pos.clone().sub(p); };
  // new keys ask the look again: S goes the way the look says S goes, whichever way the carry was going
  let o = start(); assert.ok(o.was.length() > 1, 'it was going'); const c = cmdOf(o.aim, o.n);
  send(o.w, o.aim, o.n, { move: [0, -1] }); step(o.w); const want = crawlDirection(c.q, c.aim, [0, -1], o.me.contact.n, V3()); assert.ok(!o.me.edge.carry, 'the carry is over');
  const s1 = moved(o, 6, () => send(o.w, o.aim, o.n, { move: [0, -1] })); assert.ok(s1.dot(want) > 0.3 * s1.length() * want.length(), `S: the look decides: ${s1.toArray().map(v => v.toFixed(2))} for ${want.toArray().map(v => v.toFixed(2))}`);
  // a look turned away: W follows the new look along the edge, not the old way
  o = start(); const look = o.was.clone().negate().normalize(); const s2 = moved(o, 12, () => send(o.w, look, o.me.contact.n, { move: [0, 1] })); assert.ok(s2.dot(look) > 0.5 * s2.length(), `follows the look: ${s2.toArray().map(v => v.toFixed(2))}`);
  // let go, and the hands hold where they are
  o = start(); send(o.w, o.aim, o.n); step(o.w); assert.ok(!o.me.crawl && o.me.grab, 'holds on'); assert.ok(moved(o, 30, () => send(o.w, o.aim, o.n)).length() < 0.6, 'and stays (the hands only finish taking the edge)');
});

// (on a box star: an octahedral one is held by its edges, and a crawl does not go over them)
test('going round an edge only lasts while the input does: new keys, a turn, and letting go all count', () => {
  const start = () => { const a = onFace('steel'), aim = pitched(a.t, a.n, 30); walk(a.w, a.me, 240, () => send(a.w, aim, a.n, { move: [0, 1] })); const was = a.me.crawl.clone(); return { ...a, aim, was }; };
  // new keys ask the look again: by now W was going against it, so S goes on the same way and W, pressed again, comes back
  let o = start(), c = cmdOf(o.aim, o.n); send(o.w, o.aim, o.n, { move: [0, -1] }); const want = crawlDirection(c.q, c.aim, [0, -1], o.me.contact.n, V3()); step(o.w); assert.ok(deg(o.me.crawl, want) < 10, 'S: the look decides');
  send(o.w, o.aim, o.n, { move: [0, 1] }); step(o.w); assert.ok(o.me.crawl.dot(o.was) < 0, 'W again: back the way the look says');
  // a look turned right away: W follows the new look, not the old way
  o = start(); const look = o.me.contact.n.clone().cross(o.was).normalize(); send(o.w, look, o.me.contact.n, { move: [0, 1] }); step(o.w); assert.ok(deg(o.me.crawl, look) < 25, `follows the look: ${deg(o.me.crawl, look)}`);
  // let go, and a fresh W asks the look again
  o = start(); send(o.w, o.aim, o.n); step(o.w); assert.ok(!o.me.crawl && o.me.grab, 'holds on');
  send(o.w, o.aim, o.n, { move: [0, 1] }); step(o.w); assert.ok(o.me.crawl, 'crawling again');
});

test('on a flat wall the look still steers a crawl, and a flick behind you turns it round', () => {
  const { w, me } = alone('steel'); w.stars = []; const n = V3(0, 0, 1), up = n; me.pos.set(0, 0, -60 + R + 0.02); me.pos.y = 20; me.vel.set(0, 0, 0); me.grab = true; me.contact = null; step(w);
  for (let i = 0; i <= 90; i++) { const a = i * Math.PI / 180, aim = V3(Math.sin(a), Math.cos(a), 0.1).normalize(); send(w, aim, up, { move: [0, 1] }); step(w); }
  assert.ok(me.crawl.x > 0.99 * PILOT_CRAWL, `followed a slow turn: ${me.crawl.toArray()}`);
  const aim = V3(-1, 0, 0.1).normalize(); send(w, aim, up, { move: [0, 1] }); step(w); assert.ok(me.crawl.x < -0.99 * PILOT_CRAWL, 'a flick is obeyed at once');
});

test('crawling face on to a wall keeps going where it set off, into a corner it still turns', () => {
  const { w, me } = alone('steel'); w.stars = []; me.pos.set(53, 0, 60 - R - 0.02); me.vel.set(0, 0, 0); me.grab = true; me.contact = null; step(w);
  const aim = V3(1, 0, 0), up = V3(0, 0, -1); walk(w, me, 180, () => send(w, aim, up, { move: [0, 1] })); // along the wall, into the next one, then whichever way the look says
  assert.ok(me.pos.x > 57 && me.contact, `reached the corner: ${me.pos.toArray()}`); assert.ok(me.pos.z < 58 - R, `and went on along the next wall: ${me.pos.toArray()}`);
});

// a flight into the far wall, 30 deg off square. Hands held down the whole way
function arriving(move) {
  const { w, me } = alone('steel'); w.stars = []; me.pos.set(0, 10, -60 + R + 3); me.vel.set(Math.sin(0.5) * 12, 0, -Math.cos(0.5) * 12); me.grab = false; me.contact = null;
  const aim = V3(0, 1, 0.3).normalize(), up = V3(0, 0, 1); let i = 0;
  for (; i < 60 && !me.absorb && !me.grab; i++) { send(w, aim, up, { move }); step(w); }
  return { w, me, aim, up, move };
}
const kickNow = ({ w, me, aim, up, move }) => { send(w, aim, up, { move, push: { dir: aim.toArray(), power: KICK_POWER, kick: true } }); step(w); return me.vel.length(); };

test('landing with W held: you land first, your speed is not cut dead by your hands, and Space still kicks through', () => {
  const held = arriving([0, 1]), free = arriving([0, 0]);
  assert.ok(held.me.absorb, 'a fold, not a crawl out of nowhere');
  assert.ok(Math.abs(held.me.vel.length() - free.me.vel.length()) < 0.3, `slides the same: ${held.me.vel.length()} vs ${free.me.vel.length()}`);
  const a = kickNow(held), b = kickNow(free);
  assert.ok(a > 12, `kick through at ${a}`); assert.ok(Math.abs(a - b) < 2, `as good as with no key held (W also trimmed the flight in): ${a} vs ${b}`);
});

test('landing with W held: the hands take over from the slide without a jump, and the kick stays open under them', () => {
  const o = arriving([0, 1]), { w, me, aim, up, move } = o; let was = me.vel.length(), worst = 0, took = -1;
  for (let i = 0; i < 30; i++) { send(w, aim, up, { move }); step(w); const v = me.vel.length(); worst = Math.max(worst, was - v); was = v; if (took < 0 && me.crawl) took = i; }
  assert.ok(took >= 0, 'crawling by the end'); assert.ok(was > PILOT_CRAWL * 0.99, 'at crawl speed'); assert.ok(worst < 1.5, `no snap: ${worst} m/s in a tick`);
  const o2 = arriving([0, 1]); for (let i = 0; i < 40 && !o2.me.crawl; i++) { send(o2.w, o2.aim, o2.up, { move: o2.move }); step(o2.w); }
  assert.ok(o2.me.crawl, 'the hands took over'); if (o2.me.absorb) assert.ok(kickNow(o2) > 7, 'a kick from under the hands');
});

test('fast past a wall with W held: hands do not stop a flight they never touched', () => {
  const { w, me } = alone('steel'); w.stars = []; me.pos.set(0, 20, -60 + R + 0.2); me.vel.set(0, 12, 0); me.grab = false; me.contact = null;
  const aim = V3(0, 1, 0), up = V3(0, 0, 1); for (let i = 0; i < 10; i++) { send(w, aim, up, { move: [1, 0], trim: false }); step(w); assert.ok(me.vel.length() > 11.9, `still flying: ${me.vel.length()}`); }
  // a slow arrival is the hands' to take, as ever
  me.pos.set(0, 20, -60 + R + 0.2); me.vel.set(0, 3, 0); send(w, aim, up, { move: [1, 0], trim: false }); step(w); send(w, aim, up, { move: [1, 0], trim: false }); step(w); assert.ok(me.crawl, 'caught by the hands');
});

test('a push off a crawl goes exactly where you aim, like a push off a grip', () => {
  for (const move of [[1, 0], [0, 1], [-1, 0], [0.7, -0.7]]) {
    const { w, me } = alone('steel'); w.stars = []; me.pos.set(0, 10, -60 + R + 0.02); me.vel.set(0, 0, 0); me.grab = true; me.contact = null; step(w);
    const aim = V3(0, 0.5, 1).normalize(), up = V3(0, 1, 0); for (let i = 0; i < 20; i++) { send(w, aim, up, { move }); step(w); }
    assert.ok(me.crawl, 'crawling');
    send(w, aim, up, { move, push: { dir: aim.toArray(), power: 0 } }); step(w);
    assert.ok(deg(me.vel, aim) < 0.01, `${deg(me.vel, aim)} deg off, moving ${move}`); assert.ok(Math.abs(me.vel.length() - 7) < 1e-6, `${me.vel.length()} m/s`);
  }
});

test('a push off a surface you are only sliding past keeps the slide, by the one rule for legs', () => {
  const { w, me } = alone('steel'); w.stars = []; me.pos.set(0, 20, -60 + R + 0.2); me.vel.set(0, 8, 0); me.grab = false; me.contact = null;
  const aim = V3(0, 0, 1), up = V3(0, 1, 0); send(w, aim, up); step(w); assert.ok(me.contact && !me.crawl);
  send(w, aim, up, { push: { dir: aim.toArray(), power: 0 } }); step(w); assert.ok(me.vel.y > 0 && me.vel.y < 8, `${me.vel.y}`); assert.ok(me.vel.z >= 7 * LEGS.least - 1e-6, `it leaves: ${me.vel.z}`);
});

test('hands a pilot no longer has: frozen arms still crawl slowly, and the carry does not make them faster', () => {
  const { w, me, n, t } = onFace(), aim = pitched(t, n, 30); freezePart(me, 'arms', null);
  const { path } = walk(w, me, 120, () => send(w, aim, n, { move: [0, 1] })); assert.ok(path <= PILOT_CRAWL * 0.5 * 2 + 0.2, `${path}`);
});

test('a crawl round a star and a landing are the same every run', () => {
  const once = () => { const { w, me, n, t } = onFace(), aim = pitched(t, n, 30); walk(w, me, 240, i => send(w, aim, n, { move: [0, i % 100 < 80 ? 1 : 0] })); return stateHash(w); };
  assert.equal(once(), once());
});

// at a battle's start a player stands on his own gate's wall, looking out: a mouse moved across straight out with W held used to reverse the crawl in one tick, and the climb it made stopped for good in the gate tunnel's corner
test('W held on a wall while the look crosses straight out from it never turns the crawl by more than a few degrees a tick', () => {
  for (const map of ['sphere', 'steel']) for (const axis of [0, 1]) for (const from of [40, -40]) {
    const w = createWorld({ battle: 0, seed: 3, map }); for (let i = 0; i < 30; i++) step(w); const me = w.pilots[0].soldier; let prev = null, pn = null, still = 0, worst = 0;
    for (let i = 0; i <= 240; i++) { const a = (from - from * i / 120) * Math.PI / 180, aim = axis ? V3(0, Math.sin(a), -Math.cos(a)) : V3(Math.sin(a), 0, -Math.cos(a));
      send(w, aim, V3(0, 1, 0), { move: [0, 1] }); step(w); const n = me.contact && me.contact.n.clone(), v = me.crawl && me.crawl.clone();
      still = n && pn && deg(n, pn) < 1 ? still + 1 : 0; if (v && prev && still >= 2 && v.lengthSq() > 0.01 && prev.lengthSq() > 0.01) worst = Math.max(worst, deg(v, prev)); prev = v; pn = n; } // (over an edge or into a corner the way turns with the surface, a tick after it: that is right)
    assert.ok(worst < 10, `${map}, look swept ${axis ? 'up-down' : 'sideways'} from ${from}: turned ${worst.toFixed(0)} deg in a tick`);
  }
});

test('a crawl goes out of a gate tunnel over its lip and round its far corner, in the round room and the square one', () => {
  for (const map of ['sphere', 'steel']) for (const side of [-1, 1]) {
    const w = createWorld({ battle: 0, seed: 3, map }); for (let i = 0; i < 30; i++) step(w); bind(w); const me = w.pilots[0].soldier;
    me.pos.set(0, side * (map === 'sphere' ? 4.607 : 3.6), 63); me.vel.set(0, 0, 0); me.grab = true; me.crawl = null; step(w);
    for (let i = 0; i < 240; i++) { send(w, V3(0, 0, -1), V3(0, -side, 0), { move: [0, 1] }); step(w); }
    assert.ok(me.contact && me.contact.kind === 'wall' && Math.abs(me.pos.y) > 10, `${map} ${side}: out and on up the room's wall, at y ${me.pos.y.toFixed(1)}`);
  }
  const w = createWorld({ battle: 0, seed: 3, map: 'sphere' }); for (let i = 0; i < 30; i++) step(w); const me = w.pilots[0].soldier; // W from the start, looking straight out: up, into the tunnel, round its corner, out again
  for (let i = 0; i < 600; i++) { send(w, V3(0, 0, -1), V3(0, 1, 0), { move: [0, 1] }); step(w); }
  assert.ok(me.pos.y > 15 && me.pos.z < 60, `went round and on: ${me.pos.toArray().map(v => v.toFixed(1))}`);
});
