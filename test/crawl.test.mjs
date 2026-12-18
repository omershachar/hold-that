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
