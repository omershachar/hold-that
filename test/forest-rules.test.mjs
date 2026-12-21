// The rules of a room with gravity (src/sim/gravity.js): the rope that pulls, its tank, the hands' waits, the impact, the roll, sticking, and whose blade cuts whose rope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canLine as canLineOf, createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, probe, cutRopes, hitR, bind, GRAV, FOREST, BLADE, ARC, LINE, EYE, STEP, R, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';

const forest = (o = {}) => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7, ...o }));
const FLOOR = FOREST.floor + R, G = GRAV.g;
const pilotAt = (x, y, z, o) => { const w = forest(o), s = w.pilots[0].soldier; s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; return { w, s }; };
// n ticks: the command cmd writes, a step, then each. Returns every event of them
const ticks = (w, n, cmd, each) => { const ev = []; for (let i = 0; i < n; i++) { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); step(w); ev.push(...drainEvents(w)); if (each) each(i); } return ev; };
const rope = (s, at, side = 1) => { const l = { side, at, body: null, r: at.distanceTo(s.pos), u: 0, t: 0, v0: 0 }; if (s.line) { s.line2 = l; s.wasLine = 2; } else { s.line = l; s.wasLine = side; } };
const UP = c => { c.aim = [0, 1, 0]; c.q = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; };
const trunkOf = w => w.stars.filter(st => st.part === 'trunk').sort((a, b) => Math.hypot(a.c.x, a.c.z) - Math.hypot(b.c.x, b.c.z))[0];
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a}, wanted ${b}`);

test('a rope that catches kicks the pilot 12 m/s toward the anchor and costs a fifth of a second of gas', () => {
  const { w, s } = pilotAt(0, 10, 0); ticks(w, 1, c => { UP(c); c.line = 1; });
  assert.ok(s.line, 'it caught the roof'); const want = s.line.at.clone().sub(V3(0, 10, 0)).normalize().multiplyScalar(GRAV.kick + GRAV.pull * STEP); want.y -= G * STEP; // the kick, and the tick's pull and gravity
  near(s.vel.distanceTo(want), 0, 1e-4, 'after a tick'); assert.ok(s.vel.y > 8.4);
  near(s.gas, GRAV.gas - GRAV.kick / GRAV.pull - STEP, 1e-9, 'gas');
});

test('a held rope pulls at 40 m/s2, and at 1200 W/kg over the speed along it once that is less', () => {
  const { w, s } = pilotAt(0, -30, 0); rope(s, V3(0, 44, 0)); let slow = 0, fast = 0, was = 0;
  ticks(w, 70, c => { c.line = 1; was = s.vel.y - G * STEP; }, () => { if (was >= GRAV.soft - 1) return; const a = was > 0 ? Math.min(GRAV.pull, GRAV.power / was) : GRAV.pull; near(s.vel.y, was + a * STEP, 1e-9, 'pull'); if (a < GRAV.pull) fast++; else slow++; });
  assert.ok(slow > 20 && fast > 5, `${slow} ticks at the full pull, ${fast} on the power limit`); assert.ok(s.line.r < 70, 'the rope is shorter by what was flown');
});

test('two ropes pull as the sum of the two and never more than 50 m/s2 together, and burn the tank twice as fast', () => {
  let m = pilotAt(0, 0, 0); rope(m.s, V3(30, 30, 0)); rope(m.s, V3(-30, 30, 0), -1); ticks(m.w, 1, c => { c.line = 2; });
  near(m.s.vel.y, (GRAV.pullMost - G) * STEP, 1e-9, 'two at 45 degrees would be 56.6'); near(m.s.vel.x, 0, 1e-9); near(m.s.gas, GRAV.gas - 2 * STEP, 1e-9, 'gas');
  m = pilotAt(0, 0, 0); const c60 = Math.cos(Math.PI / 3), s60 = Math.sin(Math.PI / 3); rope(m.s, V3(40 * s60, 40 * c60, 0)); rope(m.s, V3(-40 * s60, 40 * c60, 0), -1); ticks(m.w, 1, c => { c.line = 2; });
  near(m.s.vel.y, (2 * GRAV.pull * c60 - G) * STEP, 1e-9, 'two at 60 degrees from up are 40');
});

test('letting go of a rope keeps all the speed it gave', () => {
  const { w, s } = pilotAt(0, -20, 0); rope(s, V3(25, 40, 0)); ticks(w, 40, c => { c.line = 1; }); const v = s.vel.clone(); assert.ok(v.length() > 20, `flying at ${v.length()}`);
  const ev = ticks(w, 1); assert.equal(s.line, null); assert.ok(ev.some(e => e.type === 'lineoff')); near(s.vel.x, v.x, 1e-9); near(s.vel.y, v.y - G * STEP, 1e-9);
});

test('with an empty tank a rope holds its length and does not pull, and the tank fills only with footing, at 3 s of pull a second', () => {
  let m = pilotAt(0, 0, 0); m.s.gas = 0; rope(m.s, V3(0, 20, 0)); ticks(m.w, 120, c => { c.line = 1; }); near(m.s.pos.y, 0, 0.01, 'hanging'); assert.equal(m.s.gas, 0); assert.ok(m.s.line);
  m = pilotAt(0, 20, 0); m.s.gas = 1; ticks(m.w, 60); assert.equal(m.s.gas, 1, 'falling fills nothing');
  m = pilotAt(0, FLOOR, 0); ticks(m.w, 30); m.s.gas = 0; ticks(m.w, 60); near(m.s.gas, GRAV.refill, 0.06, 'a second standing');
  ticks(m.w, 300); assert.equal(m.s.gas, GRAV.gas, 'and no more than a tank');
  const t = trunkOf(m.w); m = pilotAt(t.max.x + R + 0.3, FLOOR + 30, t.c.z); m.s.gas = 0; ticks(m.w, 90, c => { c.grab = true; }); assert.ok(m.s.grab && m.s.gas > 2, `holding a trunk: ${m.s.gas}`);
});

test('a pilot holding a trunk or standing on a bough fills the tank three times as fast as one standing on the ground, and a full tank is 11.5 s of pull', () => {
  assert.equal(GRAV.gas, 11.5); assert.equal(GRAV.perch, 3 * GRAV.refill);
  const t = trunkOf(forest()); let m = pilotAt(t.max.x + R + 0.3, FLOOR + 30, t.c.z); ticks(m.w, 30, c => { c.grab = true; }); assert.ok(m.s.grab, 'holding the trunk');
  m.s.gas = 0; ticks(m.w, 30, c => { c.grab = true; }); near(m.s.gas, GRAV.perch / 2, 0.2, 'half a second holding a trunk');
  const w = forest(), b = w.stars.filter(st => st.part === 'bough' && st.max.y - st.min.y < 3).sort((p, q) => Math.hypot(p.c.x, p.c.z) - Math.hypot(q.c.x, q.c.z))[0], s = w.pilots[0].soldier;
  s.pos.set(b.c.x, b.max.y + R, b.c.z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; ticks(w, 30);
  assert.equal(s.contact && s.contact.star && s.contact.star.part, 'bough', 'standing on the bough'); s.gas = 0; ticks(w, 30); near(s.gas, GRAV.perch / 2, 0.2, 'half a second on a bough');
  m = pilotAt(0, FLOOR, 0); ticks(m.w, 30); m.s.gas = 0; ticks(m.w, 30); near(m.s.gas, GRAV.refill / 2, 0.06, 'half a second on the ground');
});

test('a hand fires again 0.2 s after its rope comes off, with no count of ropes a flight, and a shot that catches nothing costs that hand GRAV.miss', () => {
  const { w, s } = pilotAt(0, 20, 0); let off = -1, on = -1;
  ticks(w, 40, (c, i) => { UP(c); c.line = i === 1 ? 0 : 1; }, i => { if (i === 1) { assert.equal(s.line, null); off = w.time; } if (i > 1 && s.line && on < 0) on = w.time; });
  near(on - off, GRAV.refire, STEP * 1.01, 'the key held from the next tick: the rope went');
  const m4 = pilotAt(0, 0, 0), n = ticks(m4.w, 120, (c, i) => { UP(c); c.line = i % 30 < 4 ? 1 : 0; }).filter(e => e.type === 'line').length; assert.equal(n, 4, 'ropes in one flight, with nothing touched');
  const m = pilotAt(0, FLOOR, 0); ticks(m.w, 30); const t = trunkOf(m.w), to = V3(t.c.x, m.s.pos.y + EYE + 12, t.c.z).sub(V3(0, m.s.pos.y + EYE, 0)).normalize().toArray(); let miss = -1, hit = -1;
  const ev = ticks(m.w, 90, (c, i) => { if (i < 10) UP(c); else c.aim = to; c.line = i === 5 ? 0 : 1; }, i => { if (i === 0) { assert.equal(m.s.line, null); miss = m.w.time; } if (m.s.line && hit < 0) hit = m.w.time; });
  assert.ok(ev.some(e => e.type === 'linemiss' && e.side === 1)); near(hit - miss, GRAV.miss, STEP * 1.01, 'pressed again at once: it went GRAV.miss after the miss');
});

// a body one tick from a surface, moving into it at v: onto the ground, or into the side of a trunk
const into = (where, v, o = {}) => {
  const w = forest(), s = w.pilots[0].soldier, t = trunkOf(w); s.grab = false; s.contact = null;
  if (where === 'ground') { s.pos.set(0, FLOOR + v * STEP * 0.5, 0); s.vel.set(o.along || 0, -(v - G * STEP), 0); } else { s.pos.set(t.max.x + R + v * STEP * 0.5, FLOOR + 30, t.c.z); s.vel.set(-v, o.along || 0, 0); }
  const ev = ticks(w, o.ticks || 12, (c, i) => { c.grab = !!o.grab; if (o.move) { UP(c); c.move = o.move; } c.tuck = o.press != null && [].concat(o.press).includes(i); }, o.each && (i => o.each(s, i)));
  return { w, s, ev, impact: ev.find(e => e.type === 'impact'), rolls: ev.filter(e => e.type === 'roll') };
};
for (const where of ['ground', 'trunk']) test(`into the ${where}: under 25 m/s nothing, from 25 a stagger, from 36.5 the legs freeze, from 50 the whole suit`, () => {
  const d = 0.05; let m = into(where, GRAV.hurt - d); assert.equal(m.impact, undefined); assert.ok(m.s.stunT < 0 && !m.s.fr.legs);
  m = into(where, GRAV.hurt + d); assert.equal(m.impact.tier, 'stagger'); near(m.impact.speed, GRAV.hurt + d, 1e-6); assert.ok(m.s.stunT > m.w.tick && !m.s.fr.legs);
  m = into(where, GRAV.hurtLegs - d); assert.equal(m.impact.tier, 'stagger'); assert.ok(!m.s.fr.legs);
  m = into(where, GRAV.hurtLegs + d); assert.equal(m.impact.tier, 'legs'); assert.ok(m.s.fr.legs && !m.s.full); assert.ok(m.ev.some(e => e.type === 'freeze' && e.part === 'legs'));
  m = into(where, GRAV.hurtFull - d); assert.equal(m.impact.tier, 'legs'); assert.ok(!m.s.full);
  m = into(where, GRAV.hurtFull + d); assert.equal(m.impact.tier, 'full'); assert.ok(m.s.full); assert.equal(m.ev.filter(e => e.type === 'impact').length, 1, 'a frozen suit takes no more');
});

test('a stagger lasts 30 ticks: no rope, no push and no cut in it, and the ropes in hand come off', () => {
  const v = (GRAV.hurt + GRAV.hurtLegs) / 2, { w, s } = pilotAt(0, FLOOR + v * STEP * 0.5 + 0.05, 0); s.vel.set(0, -v, 0); rope(s, V3(0, FLOOR + 30, 0)); s.line.r = 40;
  let ev = ticks(w, 10, c => { c.line = 1; }); assert.ok(ev.some(e => e.type === 'impact' && e.tier === 'stagger')); assert.equal(s.line, null); const until = s.stunT;
  ev = ticks(w, until - w.tick - 1, (c, i) => { UP(c); c.line = i % 2 ? 1 : 0; c.slash = true; c.push = { dir: [0, 1, 0], power: 1 }; });
  assert.ok(!ev.some(e => e.type === 'line' || e.type === 'slash' || e.type === 'push'), 'nothing in the stagger'); assert.equal(until - (w.tick - ev.length - 0) > 0, true);
  ev = ticks(w, 3, c => { c.push = { dir: [0, 1, 0], power: 1 }; }); assert.ok(ev.some(e => e.type === 'push'), 'and after it the legs work');
});

test('a Tuck press up to 12 ticks before a landing, or 8 after, makes it one tier less and keeps 85% of the speed along the ground; a press outside that does neither, and locks the roll', () => {
  const V = (GRAV.hurtLegs + GRAV.hurtFull) / 2; // (a landing that freezes the legs, under rollMost)
  const fall = press => into('ground', V, { along: 10, press, ticks: 24, each: (s, i) => { if (i === fall.at) fall.vx = s.vel.x; } }); fall.at = 99;
  let m = fall(null); assert.equal(m.impact.tier, 'legs'); assert.ok(m.s.fr.legs); assert.equal(m.rolls.length, 0);
  // the landing is on the first tick, so presses before it are staged by starting higher: a fall of k ticks more
  const high = (k, press) => { const w = forest(), s = w.pilots[0].soldier; s.grab = false; s.contact = null; let y = FLOOR + V * STEP * 0.5, vy = -(V - G * STEP); for (let i = 0; i < k; i++) { y -= vy * STEP; vy += G * STEP; } s.pos.set(0, y, 0); s.vel.set(10, vy, 0); let vx = 0;
    const ev = ticks(w, k + 16, (c, i) => { c.tuck = [].concat(press).includes(i); }, i => { if (i === k + 10) vx = s.vel.x; }); return { s, vx, impact: ev.find(e => e.type === 'impact'), rolls: ev.filter(e => e.type === 'roll') }; };
  for (const before of [12, 1]) { m = high(20, 20 - before); assert.equal(m.impact.tier, 'stagger', `${before} ticks before`); assert.ok(m.impact.rolled && !m.s.fr.legs); assert.equal(m.rolls[0].kind, 'land'); near(m.vx, 10 * GRAV.rollKeep, 1e-6, 'along the ground'); }
  m = high(20, 28); assert.equal(m.impact.tier, 'stagger', '8 ticks after'); assert.ok(!m.s.fr.legs); near(m.vx, 10 * GRAV.rollKeep, 1e-6);
  m = high(20, 29); assert.equal(m.impact.tier, 'legs', '9 ticks after is too late'); assert.ok(m.s.fr.legs);
  m = high(20, 7); assert.equal(m.impact.tier, 'legs', '13 ticks before is too early'); assert.equal(m.rolls.length, 0);
  m = high(20, [7, 15]); assert.equal(m.impact.tier, 'legs', 'and the press after it, inside the window, is locked out'); assert.ok(m.s.fr.legs);
  m = into('trunk', GRAV.rollMost + 1, { press: 1, ticks: 8 }); assert.equal(m.impact.tier, 'full', 'at rollMost m/s a roll does nothing'); assert.ok(m.s.full && !m.impact.rolled);
  m = into('trunk', V, { along: -10, press: 2, ticks: 6 }); assert.equal(m.impact.tier, 'stagger'); near(m.s.vel.x, 0, 1e-6, 'off a trunk it leaves along it'); assert.ok(m.s.vel.y < -8 && !m.s.grab);
});

test('an air roll is a 6 m/s burst along the move keys with a 0.7 m body for 12 ticks, once every 2 s, and with no move key the press moves nobody', () => {
  const { w, s } = pilotAt(0, 30, 0); let ev = ticks(w, 1, c => { c.tuck = true; c.trim = false; c.move = [1, 0]; });
  near(s.vel.x, GRAV.rollBurst, 1e-9); assert.equal(ev.find(e => e.type === 'roll').kind, 'air'); assert.equal(hitR(w, s), GRAV.rollR);
  const grazes = () => !!probe(w, V3(s.pos.x + 0.9, s.pos.y, s.pos.z + 10), V3(0, 0, -1), 99).hit; assert.equal(grazes(), false, 'a shot 0.9 m off the centre passes');
  ticks(w, 11); assert.equal(hitR(w, s), GRAV.rollR); ticks(w, 1); assert.equal(hitR(w, s), R); assert.equal(grazes(), true, 'and after 12 ticks it hits');
  s.gas = 0; const vx = s.vel.x; ev = ticks(w, 60, (c, i) => { c.tuck = i > 50; c.trim = false; c.move = [1, 0]; }); assert.equal(ev.filter(e => e.type === 'roll').length, 0, 'not again inside 2 s (with no gas for a dash)'); assert.equal(s.vel.x, vx);
  ev = ticks(w, 100, (c, i) => { c.tuck = i > 90; c.trim = false; c.move = [1, 0]; }); assert.equal(ev.filter(e => e.type === 'roll').length, 1, 'and again after it');
  const m = pilotAt(0, 30, 0); ev = ticks(m.w, 2, c => { c.tuck = true; }); assert.equal(ev.length, 0); assert.equal(m.s.vel.x, 0);
});

test('a Tuck press in the air while the roll waits is a dash: the same burst for GRAV.dashGas of gas, kept from hammering by rollLock, and with too little gas nothing', () => {
  const { w, s } = pilotAt(0, 30, 0), press = (n, at) => ticks(w, n, (c, i) => { c.tuck = i === at; c.trim = false; c.move = [0.6, 0]; }).filter(e => e.type === 'roll');
  assert.equal(press(1, 0)[0].kind, 'air'); const gas = s.gas;
  let vx = s.vel.x, ev = press(GRAV.rollLock + 1, GRAV.rollLock); assert.deepEqual(ev.map(e => e.kind), ['dash']); near(s.vel.x - vx, GRAV.rollBurst, 1e-9); near(gas - s.gas, GRAV.dashGas, 1e-9);
  vx = s.vel.x; ev = press(GRAV.rollLock, 10); assert.equal(ev.length, 0, 'a press inside rollLock'); assert.equal(s.vel.x, vx);
  s.gas = GRAV.dashGas * 0.9; vx = s.vel.x; ev = press(GRAV.rollLock + 1, GRAV.rollLock); assert.equal(ev.length, 0, 'too little gas'); assert.equal(s.vel.x, vx); assert.equal(s.gas, GRAV.dashGas * 0.9);
});

test('a roll on the ground goes 4 m along the move keys and ends standing', () => {
  const { w, s } = pilotAt(0, FLOOR, 0); ticks(w, 30); const from = s.pos.clone();
  const ev = ticks(w, 90, (c, i) => { c.tuck = i === 0; c.move = i === 0 ? [0, 1] : [0, 0]; }); assert.equal(ev.find(e => e.type === 'roll').kind, 'ground');
  near(from.z - s.pos.z, GRAV.rollGround, 0.25, 'metres along the look'); assert.ok(s.grab && s.vel.length() === 0 && Math.abs(s.pos.y - FLOOR) < 0.05);
});

test('touching a trunk holds nobody by itself: Grab held holds an arrival under 25 m/s, and from 25 m/s the impact is taken and Grab holds nobody', () => {
  let m = into('trunk', 1, { ticks: 120 }); assert.ok(!m.s.grab && m.s.pos.y < FLOOR + 20, `a slow touch with no Grab falls: ${m.s.pos.y - FLOOR} m up`);
  m = into('trunk', 8, { ticks: 120 }); assert.ok(!m.s.grab && m.s.pos.y < FLOOR + 20);
  for (const v of [8, GRAV.hurt - 1]) { m = into('trunk', v, { grab: true, ticks: 120 }); assert.ok(m.s.grab && m.s.pos.y > FLOOR + 29 && !m.impact && m.s.stunT < 0, `Grab holds at ${v} m/s, unhurt`); }
  for (const [v, tier] of [[GRAV.hurt + 1, 'stagger'], [GRAV.hurtLegs - 1, 'stagger'], [GRAV.hurtLegs + 1, 'legs'], [GRAV.hurtFull + 1, 'full']]) for (const grab of [true, false]) {
    m = into('trunk', v, { grab, ticks: 120 }); assert.equal(m.impact.tier, tier, `${v} m/s`); assert.ok(!m.s.grab && m.s.pos.y < FLOOR + 20, `at ${v} m/s ${grab ? 'Grab holds nobody' : 'nobody holds'}: ${m.s.pos.y - FLOOR} m up`);
    assert.equal(!!m.s.fr.legs, v > GRAV.hurtLegs); assert.equal(m.s.full, v > GRAV.hurtFull); }
});

test('the move keys hold nobody to a trunk: a touch at 2 m/s with a move key down falls, and with Grab too it holds and climbs at 2 m/s', () => {
  let m = into('trunk', 2, { move: [0, 1], ticks: 120 }); assert.ok(!m.s.crawl && !m.s.grab && m.s.pos.y < FLOOR + 20, `no Grab: ${m.s.pos.y - FLOOR} m up`);
  m = into('trunk', 2, { move: [0, 1], grab: true, ticks: 120 }); assert.ok(m.s.crawl && m.s.contact, 'climbing'); near(m.s.vel.y, GRAV.climb, 1e-6, 'up the trunk'); assert.ok(m.s.pos.y > FLOOR + 32, `${m.s.pos.y - FLOOR} m up`);
  ticks(m.w, 60, c => { UP(c); c.move = [0, 1]; }); assert.ok(!m.s.crawl && m.s.vel.y < -5, 'and letting Grab go lets go');
  const g = pilotAt(0, FLOOR, 0); ticks(g.w, 30); ticks(g.w, 60, c => { c.move = [0, 1]; }); near(g.s.vel.length(), GRAV.walk, 1e-6, 'on the ground walking needs no Grab');
});

test('how big a body is to a shot is read from the world it is given, not the one stepped last', () => {
  const a = pilotAt(0, 30, 0), b = pilotAt(0, 30, 0); a.s.smallT = a.w.tick + 5; ticks(b.w, 20);
  assert.equal(hitR(a.w, a.s), GRAV.rollR, 'rolling in its own world, whatever was stepped since'); assert.equal(hitR(b.w, a.s), R); assert.equal(hitR(b.w, b.s), R);
});

test('under gravity a pilot\'s own blade does not cut their own rope, and an enemy\'s does', () => {
  const { w, s } = pilotAt(0, 0, 0), o = w.soldiers.find(x => x.army.side !== s.army.side); s.gas = 0; rope(s, V3(0, 20, 0));
  const ev = ticks(w, 3 + ARC.wind, (c, i) => { UP(c); c.line = 1; c.slash = i === 0; }); assert.ok(ev.some(e => e.type === 'slash' && e.ropes === 0), 'the cut was made, straight up the rope'); assert.ok(s.line);
  bind(w); assert.equal(cutRopes(s, V3(0, 1, 0), BLADE.reach + R), 0); o.pos.set(1.5, 10, 0);
  assert.equal(cutRopes(o, V3(-1, 0, 0), BLADE.reach + R), 1); assert.equal(s.line, null);
  const z = createWorld({ map: 'dojo', battle: 'duel', seats: [0], seed: 7 }), p = z.pilots[0].soldier; p.pos.set(0, 0, 0); p.grab = false; p.contact = null; rope(p, V3(0, 10, 0)); bind(z);
  assert.equal(cutRopes(p, V3(0, 1, 0), BLADE.reach + R), 1, 'with no gravity it is as it was');
});

test('a scripted 60 s flight from trunk to trunk never passes 60 m/s, gains no energy while no rope pulls, never goes through a trunk, and replays to the same hash', () => {
  const fly = check => {
    const w = forest(), s = w.pilots[0].soldier, trunks = w.stars.filter(st => st.part === 'trunk'), eye = V3(), to = V3(); let aim = [0, 1, 0], top = 0, ropes = 0, gain = 0, pulled = 0;
    for (let i = 0; i < 3600; i++) {
      const k = Math.floor(i / 80), ph = i % 80, hand = k % 2 ? -1 : 1, c = emptyCommand();
      if (ph === 0) { eye.copy(s.pos); eye.y += EYE; let best = null, bd = Infinity; // the nearest trunk some way ahead and above, a different one each time
        for (const t of trunks) { to.set(t.c.x, Math.min(t.max.y - 3, s.pos.y + 14), t.c.z).sub(eye); const d = to.length(); if (d < 14 || d > LINE.range - 4 || (t.i + k) % 3 === 0) continue; if (d < bd) { bd = d; best = to.clone().divideScalar(d).toArray(); } }
        if (best) aim = best; }
      c.aim = aim; c.line = ph < 55 ? hand : 0;
      const E0 = s.vel.lengthSq() / 2 + G * s.pos.y; setCommand(w, 0, c); step(w); const ev = drainEvents(w).filter(e => e.id === s.id || e.type === 'respawn');
      if (!check) continue;
      const sp = s.vel.length(); top = Math.max(top, sp); assert.ok(sp <= GRAV.hard + 1e-9, `${sp} m/s at tick ${i}`); ropes += ev.filter(e => e.type === 'line').length; if (s.pulling) pulled++;
      for (const t of w.stars) assert.ok(Math.max(t.min.x - s.pos.x, s.pos.x - t.max.x, t.min.y - s.pos.y, s.pos.y - t.max.y, t.min.z - s.pos.z, s.pos.z - t.max.z) > R * 0.5, `inside star ${t.i} at tick ${i}`);
      assert.ok(s.pos.y >= FLOOR - 1e-6 && s.pos.toArray().every(Number.isFinite));
      if (!s.pulling && !ev.length && !s.grab) gain = Math.max(gain, s.vel.lengthSq() / 2 + G * s.pos.y - E0);
    }
    return { hash: stateHash(w), top, ropes, gain, pulled };
  };
  const a = fly(true); assert.ok(a.ropes >= 12 && a.top > 30 && a.pulled > 350, `${a.ropes} ropes, ${a.top} m/s at most, ${a.pulled} ticks of pull`);
  assert.ok(a.gain < 0.5, `a tick with no pull gained ${a.gain} J/kg (the rope puts back what a tick of turning loses: 0.05 at most here, where a flight has 500 or more)`); assert.equal(fly(false).hash, a.hash);
});

// a rope's swing, held for n ticks: the most a tick gained with no pull and no event, and how often the rope bent round a trunk and came off it again
const quietGain = (w, s, n) => { let gain = -Infinity, bent = 0, unbent = 0, was = 0, touched = 0, pulled = 0;
  for (let i = 0; i < n; i++) { const E0 = s.vel.lengthSq() / 2 + G * s.pos.y, ev = ticks(w, 1, c => { c.line = 1; }).filter(e => e.id === s.id); assert.ok(s.line, `the rope held to tick ${i}`);
    const k = s.line.wraps ? s.line.wraps.length : 0; if (k > was) bent++; if (k < was) unbent++; was = k; if (s.contact && s.contact.kind === 'star') touched++; if (s.pulling) pulled++;
    if (!ev.length && !s.pulling) gain = Math.max(gain, s.vel.lengthSq() / 2 + G * s.pos.y - E0); }
  return { gain, bent, unbent, touched, pulled }; };

test('a swing on a rope with an empty tank that bends round a trunk and comes off it again never gains more than 0.05 J/kg in a tick', () => {
  const { w, s } = pilotAt(0, 30, 0), t = trunkOf(w); s.pos.set(t.min.x - 8, 30, t.c.z); s.vel.set(0, 0, 14 * Math.sqrt(G / 9.81)); s.gas = 0; // (14 m/s at 9.81 m/s2, scaled so the swing takes the same path under this g)
  rope(s, V3(t.min.x, 30, t.c.z));
  const q = quietGain(w, s, 240); assert.ok(q.bent >= 1 && q.unbent >= 1, `bent ${q.bent} times, came off ${q.unbent}`); assert.ok(q.gain <= 0.05, `a tick gained ${q.gain} J/kg`);
});

test('a fold whose slide a second surface has cut short goes on from what is left and never hands the speed back', () => {
  // the scripted flight's tick 3432: the fold began at 10.9 m/s, a second face in the same collision left 2.3, and the next tick put it back to 10.9 (57 J/kg from nothing)
  const { w, s } = pilotAt(0, FLOOR, 0), n = V3(0, 1, 0); s.contact = { n: n.clone(), kind: 'floor', star: null }; s.vel.set(2.3, 0, 0); s.absorb = { t: 0, T: 0.36, v0: 10.9, vn: 5, n };
  let was = s.vel.length(); ticks(w, 10, null, () => { const sp = s.vel.length(); assert.ok(sp <= was + 1e-9, `${was} m/s became ${sp}`); was = sp; });
});

test('sliding along a trunk on a rope too short to pull, the rope gains the pilot no energy', () => {
  const { w, s } = pilotAt(0, 30, 0), t = trunkOf(w); s.pos.set(t.min.x - R - 0.01, 30, t.c.z - 4.5); s.vel.set(0.5, 0, 9); s.gas = 4.5; rope(s, V3(t.min.x, 30, t.c.z));
  const q = quietGain(w, s, 75); assert.ok(q.touched > 30 && q.pulled === 0, // (75 ticks: the slide, short of the rope's least length, LINE.min, where it stops)
    `touching ${q.touched} ticks, pulled ${q.pulled}`); assert.ok(q.gain <= 1e-9, `a tick gained ${q.gain} J/kg`);
});

test('a bot holding Tuck in the forest rolls nowhere and stands unhurt for 60 s', () => {
  const w = forest({ seats: undefined, pilots: 0 }); for (const s of w.soldiers) s.ai.cmd.tuck = true; const ev = [];
  for (let i = 0; i < 3600; i++) { step(w); ev.push(...drainEvents(w).filter(e => e.type === 'roll' || e.type === 'impact' || e.type === 'freeze')); }
  assert.deepEqual(ev, []); for (const s of w.soldiers) assert.ok(!s.full && !s.fr.legs && s.grab && s.gas === GRAV.gas && Math.abs(s.pos.y - FLOOR) < 0.05);
});

test('a roll on the ground that is jumped out of, or roped out of, is over: it stops nobody later', () => {
  let m = pilotAt(0, FLOOR, 0); ticks(m.w, 30); ticks(m.w, 3, (c, i) => { c.tuck = i === 0; c.move = i === 0 ? [0, 1] : [0, 0]; }); assert.ok(m.s.roll && m.s.roll.kind === 'ground');
  ticks(m.w, 1, c => { c.push = { dir: [0, 1, 0], power: 1 }; }); assert.equal(m.s.roll, null, 'jumped'); assert.ok(m.s.vel.y > 4, `up at ${m.s.vel.y}`);
  m = pilotAt(0, FLOOR, 0); ticks(m.w, 30); ticks(m.w, 3, (c, i) => { c.tuck = i === 0; c.move = i === 0 ? [0, 1] : [0, 0]; }); assert.ok(m.s.roll);
  const t = trunkOf(m.w); ticks(m.w, 1, c => { c.aim = V3(t.c.x - m.s.pos.x, 5, t.c.z - m.s.pos.z).normalize().toArray(); c.line = 1; }); assert.ok(m.s.line); assert.equal(m.s.roll, null, 'roped');
});

test('the hash sees a hand that is waiting and a stagger', () => {
  const { w, s } = pilotAt(0, 10, 0), h = stateHash(w); s.handT[0] = 5; assert.notEqual(stateHash(w), h); s.handT[0] = 0; assert.equal(stateHash(w), h); s.stunT = 40; assert.notEqual(stateHash(w), h);
});

test('under gravity a pilot with frozen legs still fires a rope and is pulled by it; frozen arms fire none, and in a weightless room frozen legs fire one too', () => {
  const t = trunkOf(forest()), fire = (w, s) => { const at = V3(t.c.x, 30, t.c.z); s.pos.set(t.c.x + 20, 30, t.c.z); s.vel.set(0, 0, 0); const d = at.clone().sub(V3(s.pos.x, s.pos.y + EYE, s.pos.z)).normalize(); ticks(w, 3, c => { c.aim = d.toArray(); c.line = 1; }); return s.line; };
  let { w, s } = pilotAt(0, 30, 0); s.fr.legs = true; const l = fire(w, s); assert.ok(l, 'legs frozen: the rope is out'); assert.ok(s.vel.x < -1, `and it pulls toward the trunk: ${s.vel.x}`);
  ({ w, s } = pilotAt(0, 30, 0)); s.fr.arms = true; assert.equal(fire(w, s), null, 'arms frozen: no rope');
  const z = createWorld({ battle: 'duel', seats: [0], seed: 7 }), p = z.pilots[0].soldier; p.fr.legs = true; bind(z); assert.equal(canLineOf(p), true, 'weightless: frozen legs fire a rope as well');
});

// a pilot 30 m up, at rest, on a rope to a point 30 m along the open line between the gates, held for n ticks with the move keys at my
const reeled = (my, n, grab = false, trim = false) => { const { w, s } = pilotAt(0, 30, 0); rope(s, V3(0, 30, -30)); const gas = s.gas; ticks(w, n, c => { c.line = 1; c.trim = trim; c.grab = grab; c.move = [0, my]; }); return { s, used: gas - s.gas, inward: -s.vel.z }; };
test('holding S on a rope that pulls stops the pull: the rope holds its length like a pendulum and burns no gas', () => {
  const m = reeled(-0.7, 30); assert.equal(m.used, 0); near(m.s.line.r, 30, 1e-6, 'the rope is as long as it was'); assert.ok(m.inward < 0.5, `${m.inward} m/s toward the anchor`);
  assert.ok(reeled(0, 30).inward > 5, 'and with no key the rope pulls as before');
});
test('holding W on a rope pulls GRAV.reelHard times as hard and burns gas that much faster, and with Grab held W and S change nothing', () => {
  const plain = reeled(0, 12), hard = reeled(1, 12); near(hard.used / plain.used, GRAV.reelHard, 1e-6, 'gas'); near(hard.inward / plain.inward, GRAV.reelHard, 0.02, 'speed toward the anchor');
  near(reeled(0.7, 12).used, hard.used, 1e-9, 'a stick tilted 0.7 reels as W does'); near(reeled(0.4, 12).used, plain.used, 1e-9, 'and one under GRAV.reelDead not at all');
  const g = reeled(0, 12, true); for (const my of [1, -1]) { const k = reeled(my, 12, true); near(k.inward, g.inward, 1e-9); near(k.used, g.used, 1e-9); }
});
test('with the trim jets firing as well, W on a rope still pulls harder and S still stops the pull', () => {
  const w_ = reeled(1, 12, false, true), s_ = reeled(-0.7, 12, false, true); assert.ok(w_.s.trimming && s_.s.trimming, 'the jets fire');
  near(w_.used, reeled(1, 12).used, 1e-9, 'W burns as W does without jets'); assert.equal(s_.used, 0, 'S burns nothing');
});
