// Headless checks of the simulation: the rules that the client and any future server rely on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, countActive, canTakeover, freezePart, bind, STEP, TAKEOVER_DELAY, GATE_Z, CORNERS, R } from '../src/sim/index.js';

const run = (w, seconds, each) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { if (each) each(w, i); step(w); } return w; };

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
  const v0 = s.vel.length(); assert.ok(v0 > 5.5 && v0 < 7, `tap push ~6 m/s, got ${v0}`);
  setCommand(w, 0, emptyCommand());
  run(w, 0.5); const v1 = s.vel.clone(); run(w, 0.5);
  assert.ok(s.vel.distanceTo(v1) < 1e-9 || s.contact, 'velocity unchanged while drifting');
  const w2 = createWorld({ battle: 'train' }); run(w2, 0.5);
  const c2 = emptyCommand(); c2.push = { dir: [0, 0, -1], power: 1 }; setCommand(w2, 0, c2); step(w2);
  assert.ok(w2.pilots[0].soldier.vel.length() > 11, 'full charge pushes ~12 m/s');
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
  assert.ok(me.vel.length() < 0.5, 'no push with frozen legs');
  assert.ok(drainEvents(w).some(e => e.type === 'deny'));
});

test('freezing every enemy wins; the gate rule wins with four corners and a fifth through', () => {
  const w = createWorld({ battle: 0 }); bind(w);
  for (const s of w.armies[1].soldiers) freezePart(s, 'torso', null);
  run(w, 1); assert.equal(w.result && w.result.how, 'freeze');

  const g = createWorld({ battle: 0 }); bind(g);
  const ours = g.armies[0].soldiers; const cz = GATE_Z[1];
  const hold = () => { CORNERS.forEach(([cx, cy], i) => { const s = ours[10 + i]; s.pos.set(cx - Math.sign(cx) * R, cy - Math.sign(cy) * R, cz - R); s.vel.set(0, 0, 0); }); };
  run(g, 1, hold);
  assert.ok(g.gates[0].armed, 'four helmets arm the gate');
  const runner = ours[20]; runner.pos.set(0, 0, cz - 3); runner.vel.set(0, 0, -2);
  run(g, 1, hold);
  assert.equal(g.result && g.result.how, 'gate');
  assert.equal(g.result.result, 'win');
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
  const t0 = performance.now(); let n = 0;
  while (!w.result && w.time < 620) { step(w); n++; }
  const ms = (performance.now() - t0) / n;
  assert.ok(w.result, 'battle ended');
  assert.ok(ms < 2, `tick cost ${ms.toFixed(3)} ms`);
  assert.ok(countActive(w, 0) + countActive(w, 1) < 80, 'someone got frozen');
});
