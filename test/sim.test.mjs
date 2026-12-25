// Headless checks of the simulation: the rules that the client and any future server rely on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld as newWorld, step, setCommand, emptyCommand, sanitizeCommand, drainEvents, stateHash, countActive, canTakeover, freezePart, bind, outcome, setPilotConnected, crawlDirection, STEP, TAKEOVER_DELAY, GATE_Z, CORNERS, R, PUSH_MIN, LEGS_DRIFT, V3, TUNE, pilotSpread } from '../src/sim/index.js';
import { run } from './helpers.mjs';

// these rules were written against the cube's flat walls; a test of another room says so
const createWorld = (o = {}) => newWorld({ map: 'steel', ...o });


test('same seed and same commands replay to the same state (lockstep / desync check prerequisite)', () => {
  const script = (w, i) => { const c = emptyCommand(); c.aim = [0, 0, -1]; c.fire = i % 30 === 0; if (i === 90) c.push = { dir: [0, 0.2, -1], power: 0.5 }; setCommand(w, 0, c); };
  const a = run(createWorld({ battle: 0 }), 40, script), b = run(createWorld({ battle: 0 }), 40, script);
  assert.equal(stateHash(a), stateHash(b));
  const c = run(createWorld({ battle: 0, seed: 12345 }), 40, script);
  assert.notEqual(stateHash(a), stateHash(c), 'a different seed should play out differently');
});

test('drift conserves momentum, a push changes velocity, power scales the push', () => {
  const w = createWorld({ battle: 'train' });
  const p = w.pilots[0], s = p.soldier;
  run(w, 0.5);
  assert.ok(s.contact, 'starts touching the gate wall');
  const c = emptyCommand(); c.push = { dir: [0, 0, -1], power: 0 }; setCommand(w, 0, c); step(w);
  const v0 = s.vel.length(); assert.ok(v0 > 6.5 && v0 < 8, `tap push ~7 m/s, got ${v0}`);
  setCommand(w, 0, emptyCommand());
  run(w, 0.5); const v1 = s.vel.clone(); run(w, 0.5);
  assert.ok(s.vel.distanceTo(v1) < 1e-9 || s.contact, 'velocity unchanged while drifting');
  const w2 = createWorld({ battle: 'train' }); run(w2, 0.5);
  const c2 = emptyCommand(); c2.push = { dir: [0, 0, -1], power: 1 }; setCommand(w2, 0, c2); step(w2);
  assert.ok(w2.pilots[0].soldier.vel.length() > 14, 'full charge pushes ~15 m/s');
});

test('a push on the very first tick of a battle works (contacts exist before the first step)', () => {
  const w = createWorld({ battle: 0 });
  assert.ok(w.pilots[0].soldier.contact, 'starts touching the wall');
  const c = emptyCommand(); c.push = { dir: [0, 0, -1], power: 0 }; setCommand(w, 0, c); step(w);
  assert.ok(w.pilots[0].soldier.vel.length() > 5);
});

test('a flash hit freezes the right part; torso freezes the whole suit; frozen legs block pushes', () => {
  const w = createWorld({ battle: 0 }); bind(w);
  const s = w.armies[1].soldiers[0];
  freezePart(s, 'legs', null); assert.ok(s.fr.legs && !s.full);
  freezePart(s, 'torso', null); assert.ok(s.full && s.fr.head && s.fr.arms);
  const ev = drainEvents(w); assert.ok(ev.some(e => e.type === 'out' && e.id === s.id));
  const me = w.pilots[0].soldier; run(w, 0.2); freezePart(me, 'legs', me);
  const c = emptyCommand(); c.push = { dir: [0, 0, -1], power: 1 }; setCommand(w, 0, c); step(w);
  assert.ok(me.vel.length() <= LEGS_DRIFT.speed + 1e-6 && me.pushes === 0, 'no push with frozen legs: at most the hands slow let-go');
});

test('freezing every enemy wins; the gate rule wins with four corners and a fifth through', () => {
  const w = createWorld({ battle: 0 }); bind(w);
  for (const s of w.armies[1].soldiers) freezePart(s, 'torso', null);
  run(w, 1); assert.equal(w.result && w.result.how, 'freeze');

  const g = createWorld({ battle: 0 }); bind(g);
  const ours = g.armies[0].soldiers; const cz = GATE_Z[1];
  const hold = () => { CORNERS.forEach(([cx, cy], i) => { const s = ours[10 + i]; s.pos.set(cx - Math.sign(cx) * R, cy - Math.sign(cy) * R, cz - R); s.vel.set(0, 0, 0); }); };
  run(g, TUNE.cornerHold + 0.3, hold);
  assert.ok(g.gates[0].armed, 'four helmets arm the gate');
  const runner = ours[20]; runner.pos.set(0, 0, cz - 3); runner.vel.set(0, 0, -2);
  run(g, 1, hold);
  assert.equal(g.result && g.result.how, 'gate');
  assert.equal(outcome(g, 0), 'win'); assert.equal(outcome(g, 1), 'loss');
});

test('orders reach toons and change their goals', () => {
  const w = createWorld({ battle: 0 });
  const c = emptyCommand(); c.order = { which: 2, kind: 'gate', star: -1 }; setCommand(w, 0, c);
  run(w, 3.5); // AI think timers start staggered up to ~2.7 s
  assert.equal(w.armies[0].orders[2].kind, 'gate');
  const goal = w.armies[0].toons[2][1].ai.goal; assert.ok(goal && goal.z < -50, 'toon 3 heads for the enemy gate');
});

test('a frozen pilot can take over a toonmate after the delay', () => {
  const w = createWorld({ battle: 0 }); bind(w);
  const p = w.pilots[0], first = p.soldier;
  freezePart(first, 'torso', null);
  assert.equal(canTakeover(w, 0), false);
  run(w, TAKEOVER_DELAY + 0.1);
  assert.equal(canTakeover(w, 0), true);
  const c = emptyCommand(); c.takeover = true; setCommand(w, 0, c); step(w);
  assert.notEqual(p.soldier, first); assert.equal(p.soldier.pilot, 0); assert.equal(first.pilot, null);
  assert.equal(p.soldier.toon, first.toon, 'own toon first');
  assert.equal(w.armies[0].lead, p.soldier, 'followers follow the new body');
});

test('an all-AI battle resolves inside the time limit and stays fast', () => {
  const w = createWorld({ battle: 0, pilots: 0 });
  const t0 = process.cpuUsage(); let n = 0; // (the processor's time, not the clock's: other programs on the machine do not count)
  while (!w.result && w.time < 620) { step(w); n++; }
  const { user, system } = process.cpuUsage(t0), ms = (user + system) / 1000 / n;
  assert.ok(w.result, 'battle ended');
  assert.ok(ms < 2, `tick cost ${ms.toFixed(3)} ms`);
  assert.ok(countActive(w, 0) + countActive(w, 1) < 80, 'someone got frozen');
});

/* ---- commands from untrusted peers ---- */
test('malformed commands are coerced to safe values, never thrown on', () => {
  const junk = [null, 42, 'x', { q: [NaN, 1, 2, 3], aim: [Infinity, 0, 0], move: ['a', 9], push: { dir: 'up', power: 77 }, order: { which: 9, kind: 'nuke' } }, { push: { dir: [0, 0, 0], power: -3 } }];
  for (const j of junk) {
    const c = sanitizeCommand(j);
    assert.ok([...c.q, ...c.aim, ...c.move].every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(...c.aim) - 1) < 1e-9);
    assert.ok(c.move.every(v => v >= -1 && v <= 1));
    if (c.push) assert.ok(c.push.power >= 0 && c.push.power <= 1 && Math.abs(Math.hypot(...c.push.dir) - 1) < 1e-9);
    assert.equal(c.order, null);
  }
  const w = createWorld({ battle: 0 }); for (const j of junk) { setCommand(w, 0, j); step(w); }
  assert.ok(w.soldiers.every(s => Number.isFinite(s.pos.x + s.pos.y + s.pos.z)));
});

test('an edge action survives a second command arriving before the next tick', () => {
  const w = createWorld({ battle: 'train' }); step(w);
  const a = emptyCommand(); a.push = { dir: [0, 0, -1], power: 0 }; setCommand(w, 0, a);
  setCommand(w, 0, emptyCommand()); // a newer command with no push, same tick
  step(w);
  assert.ok(w.pilots[0].soldier.vel.length() > 5, 'the push was not dropped');
  setCommand(w, 0, emptyCommand()); step(w);
  const v = w.pilots[0].soldier.vel.length(); setCommand(w, 0, emptyCommand()); step(w);
  assert.ok(Math.abs(w.pilots[0].soldier.vel.length() - v) < 1e-9, 'and it is consumed only once');
});

/* ---- movement ---- */
const flyInto = (autoCatch, grab, speed, loose = false) => {
  const w = createWorld({ battle: 'train' }); bind(w); const s = w.pilots[0].soldier, st = w.stars[1];
  s.pos.set(st.c.x, st.c.y, st.max.z + 3); s.vel.set(0, 0, -speed); s.contact = null; s.grab = false;
  const c = emptyCommand(); c.autoCatch = autoCatch; c.grab = grab; c.loose = loose;
  for (let i = 0; i < 200; i++) { setCommand(w, 0, c); step(w); }
  return s;
};
test('arriving at a star: auto-catch holds it, otherwise fast arrivals ricochet and slow ones catch, and `loose` holds on to nothing without Grab', () => {
  const a = flyInto(true, false, 10); assert.ok(a.grab && a.vel.length() < 1e-6, 'auto-catch stops you dead on the surface');
  const b = flyInto(false, false, 10); assert.ok(!b.grab && b.vel.z > 2, `ricochet keeps real speed, got ${b.vel.z.toFixed(2)} m/s`);
  const c = flyInto(false, true, 10); assert.ok(c.grab && c.vel.length() < 1e-6, 'holding grab catches');
  const d = flyInto(false, false, 1); assert.ok(d.grab && d.vel.length() < 1e-6, 'a slow arrival just catches: nobody is stranded by a soft landing');
  const e = flyInto(true, false, 1, true); assert.ok(!e.grab && e.vel.z > 0.1, 'loose: a slow one goes off again'); const f = flyInto(true, true, 10, true); assert.ok(f.grab && f.vel.length() < 1e-6, 'loose, with Grab held: caught');
});
test('loose, you hold on while Grab is held: let go in the fold or in a crawl and you fly on, and the move keys alone take hold of nothing', () => {
  const set = (w, o) => { setCommand(w, 0, { ...emptyCommand(), loose: true, trim: false, ...o }); step(w); }, at = vel => { const w = createWorld({ battle: 'train' }); bind(w); const s = w.pilots[0].soldier, st = w.stars[1]; s.pos.set(st.c.x, st.c.y, st.max.z + 0.7); s.vel.set(...vel); s.contact = null; s.grab = false; s.pushCd = 0; return { w, s }; };
  { const { w, s } = at([2, 0, -4]); while (!s.absorb) set(w, { grab: true }); set(w, {}); assert.ok(!s.absorb); for (let i = 0; i < 60; i++) set(w, {}); assert.ok(!s.grab && s.vel.length() > 0.5, 'out of the fold with the slide he had'); }
  { const { w, s } = at([0, 0, 0]); for (let i = 0; i < 30; i++) set(w, { move: [1, 0] }); assert.ok(!s.crawl && !s.grab, 'no crawl with nothing holding him');
    for (let i = 0; i < 30; i++) set(w, { move: [1, 0], grab: true }); assert.ok(s.crawl, 'Grab, and he crawls'); set(w, { move: [1, 0] }); const v = s.vel.length(); assert.ok(!s.crawl && v > 0.5); for (let i = 0; i < 30; i++) set(w, { move: [1, 0] }); assert.ok(!s.grab && !s.crawl && s.vel.length() > 0.5, 'let go, and he flies on'); }
});

test('W crawls where you look along the surface; facing the surface square on, it climbs toward your head', () => {
  const n = V3(0, 0, 1), out = V3(), id = [0, 0, 0, 1];
  // looking along the wall (forward -y in world after pitching down 90 degrees would be complex): look down the wall's surface
  const along = crawlDirection(id, [0, 0.6, -0.8], [0, 1], n, out).clone(); assert.ok(along.y > 0.99 * along.length(), 'projected look direction');
  const facing = crawlDirection(id, [0, 0, -1], [0, 1], n, out).clone(); assert.ok(facing.y > 0.99 * facing.length(), 'square on: toward the head');
  const right = crawlDirection(id, [0, 0, -1], [1, 0], n, out).clone(); assert.ok(right.x > 0.99 * right.length(), 'D goes to your right');
  // back to the wall: camera turned 180 degrees about y, looking out along +z; D still goes to the body's right (-x)
  const back = [0, 1, 0, 0]; const r2 = crawlDirection(back, [0, 0, 1], [1, 0], n, out).clone(); assert.ok(r2.x < -0.99 * r2.length(), 'back to the wall: right is still right');
  const up2 = crawlDirection(back, [0, 0, 1], [0, 1], n, out).clone(); assert.ok(up2.y > 0.99 * up2.length());
  // looking steeply down at the surface, W goes toward the top of the screen, not toward the body's head
  const down = crawlDirection(id, [0, -0.2, -0.98], [0, 1], n, out).clone(); assert.ok(down.y > 0.9 * down.length());
  assert.equal(crawlDirection(id, [0, 0, -1], [0, 0], n, out), null);
});

test('W no longer launches you off a wall you have your back to', () => {
  const w = createWorld({ battle: 0 }); step(w); const s = w.pilots[0].soldier;
  const c = emptyCommand(); c.q = [0, 1, 0, 0]; c.aim = [0, 0, 1]; c.move = [0, 1]; // look out of the own-gate wall... into it: the wall is at +z
  c.aim = [0, 0, -1]; c.q = [0, 0, 0, 1];   // facing the room, back to the wall
  for (let i = 0; i < 30; i++) { setCommand(w, 0, c); step(w); }
  assert.ok(s.contact, 'still on the wall'); assert.ok(s.vel.length() <= 4.7, `crawling, not launched: ${s.vel.length().toFixed(2)} m/s`);
});

test('crawling over the edge of a star wraps round it instead of drifting off into the room', () => {
  const w = createWorld({ battle: 'train' }); bind(w); const s = w.pilots[0].soldier, st = w.stars[2];
  s.pos.set(st.c.x, st.c.y, st.max.z + R + 0.02); s.vel.set(0, 0, 0); s.grab = true; step(w);
  const c = emptyCommand(); c.aim = [0, 1, 0]; c.q = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; c.move = [0, 1]; // look up the face, crawl up it
  let top = -Infinity; for (let i = 0; i < 240; i++) { setCommand(w, 0, c); step(w); top = Math.max(top, s.pos.y); } // (W is still held at the end, so by then the hands have gone on past the top)
  assert.ok(s.contact && s.contact.star === st, 'still on the same star');
  assert.ok(top > st.max.y, 'went over the top edge onto the top face');
});

test('the rim of a gate opening is a surface you can catch and crawl into', () => {
  const w = createWorld({ battle: 'train' }); bind(w); const s = w.pilots[0].soldier;
  s.pos.set(0, -3.3, 60 - R - 0.02); s.vel.set(0, 0, 0); s.contact = null; s.grab = false; step(w);
  assert.ok(s.contact && s.contact.kind === 'gate', 'touching the rim');
});

test('pushing off another body shares the impulse and conserves momentum', () => {
  const w = createWorld({ battle: 'train' }); bind(w); const s = w.pilots[0].soldier, o = w.armies[0].soldiers.find(x => x !== s);
  s.pos.set(0, 0, 0); o.pos.set(0, 0, -2.2); s.vel.set(0, 0, 0); o.vel.set(0, 0, 0); s.contact = o.contact = null; s.grab = o.grab = false; o.ai.think = 99;
  const c = emptyCommand(); c.push = { dir: [0, 0, 1], power: 1 }; setCommand(w, 0, c); step(w);
  assert.ok(s.vel.z > 5.5, `you move off, ${s.vel.z.toFixed(2)}`); assert.ok(o.vel.z < -5.5, 'they move the other way');
  assert.ok(Math.abs(s.vel.z + o.vel.z) < 1e-6, 'total momentum unchanged');
});

/* ---- multiplayer rules ---- */
test('versus: both sides are human-commanded, either side can win by the gate rule', () => {
  const w = createWorld({ battle: 'versus', seats: [0, 1] }); bind(w);
  assert.equal(w.armies.length, 2); assert.ok(w.armies.every(a => a.commander === 'human'));
  assert.equal(w.pilots[1].side, 1); assert.equal(w.pilots[1].soldier.army.side, 1);
  const theirs = w.armies[1].soldiers.filter(s => s.pilot == null), cz = GATE_Z[0];
  const hold = () => CORNERS.forEach(([cx, cy], i) => { const s = theirs[i]; s.pos.set(cx - Math.sign(cx) * R, cy - Math.sign(cy) * R, cz + R); s.vel.set(0, 0, 0); });
  run(w, TUNE.cornerHold + 0.3, hold); assert.ok(w.gates[1].armed, 'side 1 armed the +z gate');
  const runner = theirs[6]; runner.pos.set(0, 0, cz + 3); runner.vel.set(0, 0, 2);
  run(w, 1, hold);
  assert.equal(w.result && w.result.how, 'gate'); assert.equal(outcome(w, 1), 'win'); assert.equal(outcome(w, 0), 'loss');
});

test('co-op: each pilot gets its own toon, and "follow me" follows whoever gave it', () => {
  const w = createWorld({ battle: 0, seats: [0, 0] }); bind(w);
  const [a, b] = w.pilots; assert.notEqual(a.soldier.toon, b.soldier.toon);
  b.soldier.pos.set(20, 20, 0);
  const c = emptyCommand(); c.order = { which: 3, kind: 'follow', star: -1 }; setCommand(w, 1, c);
  run(w, 3.5);
  const g = w.armies[0].toons[3].find(s => s.pilot == null).ai.goal;
  assert.ok(g && g.distanceTo(b.soldier.pos) < 9, 'toon 4 rings pilot 2, not pilot 1');
});

test('a dropped player\'s soldier fights on as AI, and the player gets it back', () => {
  const w = createWorld({ battle: 0, seats: [0, 0] }); bind(w); const p = w.pilots[1], s = p.soldier;
  setPilotConnected(w, 1, false); assert.equal(s.pilot, null);
  run(w, 3); assert.ok(s.ai.goal, 'the AI took the soldier');
  setPilotConnected(w, 1, true); assert.equal(s.pilot, 1); assert.equal(p.soldier, s);
});

test('holding on while pushing still pushes: the push lets go of the surface', () => {
  const w = createWorld({ battle: 'train' }); step(w); const s = w.pilots[0].soldier;
  const c = emptyCommand(); c.grab = true; setCommand(w, 0, c); step(w); assert.ok(s.grab);
  const p = emptyCommand(); p.grab = true; p.push = { dir: [0, 0, -1], power: 1 }; setCommand(w, 0, p); step(w);
  for (let i = 0; i < 30; i++) { const h = emptyCommand(); h.grab = true; setCommand(w, 0, h); step(w); }
  assert.ok(s.vel.length() > 11, `still flying with grab held: ${s.vel.length().toFixed(2)} m/s`);
});

test('crawling round a star: over the edge, across the top, onto the far face', () => {
  const w = createWorld({ battle: 'train' }); bind(w); const s = w.pilots[0].soldier, st = w.stars[0];
  s.pos.set(st.c.x, st.c.y, st.max.z + R); s.vel.set(0, 0, 0); s.grab = true; step(w);
  const c = emptyCommand(); c.move = [0, 1]; // facing the star square on: W climbs toward the top of the screen
  for (let i = 0; i < 60 * 6; i++) { setCommand(w, 0, c); step(w); if (s.contact && s.contact.n.z < -0.9) break; }
  assert.ok(s.contact && s.contact.star === st && s.contact.n.z < -0.9, `reached the far face, normal ${s.contact && s.contact.n.toArray()}`);
});

test('a pilot\'s gun: half the old spread in every state, steady still better than moving', () => {
  const w = createWorld({ battle: 0, seed: 5 }); bind(w); const s = w.pilots[0].soldier, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  const set = (o = {}) => { s.grab = !!o.grab; s.contact = o.grab ? { n: V3(0, 1, 0), kind: 'wall', star: null } : null; s.fr.legs = !!o.legs; s.hold = null; s.vel.set(o.v || 0, 0, 0); s.spin.set(o.w || 0, 0, 0); s.staggerT = o.stagger ? w.time + 1 : -99; return pilotSpread(s); };
  near(set(), 0.15); near(set({ grab: true }), 0.06); near(set({ legs: true }), 0.06);
  near(set({ v: 10 }), 0.15 + 0.3); near(set({ w: 2 }), 0.15 + 0.15); near(set({ stagger: true }), 0.15 + 0.75);
  assert.ok(set({ grab: true }) < set() && set() < set({ v: 10 }), 'braced, then adrift, then flying fast');
});
