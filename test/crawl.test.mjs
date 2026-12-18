// Hand over hand in a room with no weight (a player's note, 2026-12-18): it takes a moment to get going, and the hands that pull cannot shoot. Only in a world that asks for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld, setCommand, emptyCommand, step, drainEvents, bind, V3, R, STEP, CRAWL, PILOT_CRAWL } from '../src/sim/index.js';

const qFor = (aim, up) => { const z = aim.clone().negate().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).toArray(); };
// the pilot alone, holding the flat face of a star in the Steel Cube, looking along it
function onStar(hands) { const w = createWorld({ battle: 0, seed: 5, map: 'steel', team: 1, hands }); bind(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) o.dormant = true; w.lastWinCheck = 1e9; w.timeLimit = 1e9;
  const st = w.stars.find(x => x.h.x > 2); w.stars = [st]; const n = V3(0, 1, 0), t = V3(1, 0, 0); s.pos.copy(st.c).addScaledVector(n, st.h.y + R + 0.02); s.vel.set(0, 0, 0); s.grab = true; s.contact = null; step(w);
  const go = (k, o = {}) => { let ev = []; for (let i = 0; i < k; i++) { setCommand(w, 0, { ...emptyCommand(), aim: t.toArray(), q: qFor(t, n), ...o }); step(w); ev = ev.concat(drainEvents(w)); } return ev; }; assert.ok(s.contact, 'on the star'); return { w, s, go }; }

test('with the hands rule, a crawl starts slowly and is at full pace within a second; without it, at once', () => {
  const a = onStar(true); a.go(3, { move: [0, 1] }); assert.ok(a.s.crawl, 'crawling'); const slow = a.s.crawl.length(); assert.ok(slow < PILOT_CRAWL * 0.45, `it starts slowly: ${slow.toFixed(2)}`); a.go(Math.ceil(CRAWL.up / STEP) + 3, { move: [0, 1] }); assert.ok(a.s.crawl.length() > PILOT_CRAWL * 0.95, 'at full pace');
  const b = onStar(false); b.go(3, { move: [0, 1] }); assert.ok(b.s.crawl.length() > PILOT_CRAWL * 0.95, 'a world that does not ask crawls as it always did');
});
test('with the hands rule, the trigger does nothing while the hands pull, says so, and works again on a hold', () => {
  const shots = ev => ev.filter(e => e.type === 'shot').length, a = onStar(true); a.go(10, { move: [0, 1] }); const ev = a.go(40, { move: [0, 1], fire: true }); assert.equal(shots(ev), 0, 'no shot hand over hand'); const told = ev.filter(e => e.type === 'busy'); assert.ok(told.length >= 1 && told.length <= 2, `told, and not every tick: ${told.length}`);
  a.go(20); assert.ok(shots(a.go(30, { fire: true })) > 0, 'a hold shoots');
  const b = onStar(false); b.go(10, { move: [0, 1] }); assert.ok(shots(b.go(40, { move: [0, 1], fire: true })) > 0, 'a world that does not ask shoots as it always did');
});

// the four ways to choose from (CRAWL): each asked for by its letter
const shotsIn = ev => ev.filter(e => e.type === 'shot').length;
test("hands 'a' is the rule as it was: a slow start, and no shot while the hands pull", () => {
  const a = onStar('a'); a.go(3, { move: [0, 1] }); assert.ok(a.s.crawl.length() < PILOT_CRAWL * 0.45, 'a slow start'); a.go(5, { move: [0, 1] });
  assert.equal(shotsIn(a.go(40, { move: [0, 1], fire: true })), 0, 'no shot hand over hand');
});
test("hands 'b' moves in reaches of about a metre, two a second, still between them, and shoots only in the still beat", () => {
  const b = onStar('b'), x0 = b.s.pos.x, speeds = []; for (let i = 0; i < 60; i++) { b.go(1, { move: [0, 1] }); speeds.push(b.s.vel.length()); }
  const went = b.s.pos.x - x0; assert.ok(went > 1.6 && went < 2.4, `about two metres a second: ${went.toFixed(2)}`);
  const still = speeds.filter(v => v < 0.01).length; assert.ok(still >= 12 && still <= 24, `a still beat in every reach: ${still} ticks of 60`);
  assert.ok(Math.max(...speeds) < PILOT_CRAWL * 1.05 && Math.max(...speeds) > 3, 'each reach eases up to about the old pace');
  const ev = b.go(60, { move: [0, 1], fire: true }), shots = ev.filter(e => e.type === 'shot').length; assert.ok(shots > 0, 'it shoots in the beats'); assert.ok(ev.some(e => e.type === 'busy'), 'and says the hands are busy in the reaches');
});
test("hands 'c': a weapon in hand crawls at half pace and shoots; both hands free crawl fast, and the trigger takes the weapon out first", () => {
  const c = onStar('c'); c.go(5, { move: [0, 1] }); assert.ok(Math.abs(c.s.crawl.length() - PILOT_CRAWL * CRAWL.oneHand) < 0.05, `half pace: ${c.s.crawl.length().toFixed(2)}`);
  assert.ok(shotsIn(c.go(40, { move: [0, 1], fire: true })) > 0, 'shoots while crawling');
  c.go(1, { stow: true }); c.go(5, { move: [0, 1] }); assert.ok(c.s.stowed && c.s.crawl.length() > PILOT_CRAWL * 1.2, `hands free, fast: ${c.s.crawl.length().toFixed(2)}`);
  assert.equal(shotsIn(c.go(1, { move: [0, 1], fire: true })), 0, 'the first press takes the weapon out'); assert.ok(!c.s.stowed, 'drawn');
});
test("hands 'd' swings from grip point to grip point, about 1.5 m apart, cannot stop between two, and shoots at one", () => {
  const d = onStar('d'), x0 = d.s.pos.x; d.go(6, { move: [0, 1] }); const ev = d.go(6, { move: [0, 1], fire: true }); assert.equal(shotsIn(ev), 0, 'no shot in a swing'); d.go(30);
  const at = d.s.pos.x - x0; assert.ok(at > 0.7 && at < 2.3, `it went on to the point and stopped there: ${at.toFixed(2)}`); assert.ok(d.s.vel.length() < 1e-6, 'held still');
  assert.ok(shotsIn(d.go(30, { fire: true })) > 0, 'shoots from a point');
  const e = onStar('d'), y0 = e.s.pos.x; let most = 0; for (let i = 0; i < 90; i++) { e.go(1, { move: [0, 1] }); most = Math.max(most, e.s.vel.length()); } const g = e.s.pos.x - y0; assert.ok(g > 2.5 && g < 5.5, `held, it goes on point by point: ${g.toFixed(2)}`);
});
test('a world asked for no hands rule, or for one it does not know, crawls as it always did', () => {
  for (const h of [undefined, false, 'z']) { const w = onStar(h); assert.equal(w.w.hands, undefined); w.go(3, { move: [0, 1] }); assert.ok(w.s.crawl.length() > PILOT_CRAWL * 0.95); }
});
