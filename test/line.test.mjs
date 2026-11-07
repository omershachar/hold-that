// The line, the reel and the whip: conservation first, then the rules a fight depends on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, freezePart, tether, sanitizeCommand, stateHash, pickAnchor, canLine, V3, STEP, LINE, WHIP, R, mulberry } from '../src/sim/index.js';

function clear() { // two pilots in the middle of an empty steel room, no stars
  const w = createWorld({ battle: 'tdm', pilots: 2, seats: [0, 1], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = [];
  const a = w.pilots[0].soldier, b = w.pilots[1].soldier;
  for (const s of w.soldiers) if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); }
  for (const s of [a, b]) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; } a.pos.set(0, 0, 0); b.pos.set(0, 40, 0);
  return { w, a, b };
}
const cmd = (w, i, c) => setCommand(w, i, { ...emptyCommand(), trim: false, autoCatch: true, q: [0, 0, 0, 1], aim: [0, 0, -1], ...c });
const hold = (w, i, secs, c = {}) => { for (let k = 0; k < secs / STEP; k++) { cmd(w, 0, c); if (i != null) cmd(w, i, {}); step(w); } };
const anchorAt = (a, at) => { a.line = { side: 1, at: at.clone(), body: null, r: a.pos.distanceTo(at), u: 0, t: 0, v0: a.vel.length(), e: a.pos.clone().sub(at).normalize() }; };

test('a line conserves angular momentum: as the radius falls the speed rises as 1/r, and only the reel does the work', () => {
  const { w, a } = clear(); a.vel.set(0, 0, -10); const at = V3(20, 0, 0); anchorAt(a, at); a.pos.set(0, 0, 0); const r0 = 20, v0 = 10; let last = 0;
  a.wasLine = 1; let checks = 0;
  for (let i = 0; i < 90 && a.line; i++) { cmd(w, 0, { line: 1 }); step(w); const r = a.pos.distanceTo(at), e = a.pos.clone().sub(at).normalize(), vt = a.vel.clone().addScaledVector(e, -a.vel.dot(e)).length();
    if (a.line.u > 1) { checks++; assert.ok(Math.abs(vt * r - r0 * v0) / (r0 * v0) < 0.03, `${(vt * r).toFixed(1)} at r ${r.toFixed(1)} against ${r0 * v0}`); } last = vt; }
  assert.ok(checks > 30, 'it reeled'); assert.ok(last > 13, `speed rose to ${last.toFixed(1)}`);
});

test('the reel stalls when the turn pulls its limit: no speed is free, however long you hold', () => {
  const { w, a } = clear(); a.vel.set(0, 0, -20); const at = V3(30, 0, 0); anchorAt(a, at); a.wasLine = 1; let worst = 0;
  for (let i = 0; i < 3 / STEP && a.line; i++) { cmd(w, 0, { line: 1 }); step(w); const r = a.pos.distanceTo(at), s = a.vel.length(); worst = Math.max(worst, s * s / r); assert.ok(s < LINE.top + 2, `${s}`); }
  assert.ok(worst < LINE.maxG * 1.35, `pulled ${worst.toFixed(0)} m/s2`);
});

test('what the crosshair promises you get, and a held line stays held: random flights on every map', () => {
  for (const map of ['sphere', 'steel', 'deep']) {
    const w = createWorld({ battle: 'duel', pilots: 1, seats: [0], map, seed: 5 }); bind(w); for (const o of w.soldiers) if (o.pilot == null) { o.dormant = true; o.pos.set(900, 900, 900); } const s = w.pilots[0].soldier, r = mulberry(9), H = map === 'deep' ? 90 : 45;
    let tried = 0, caught = 0, lost = 0;
    for (let f = 0; f < 150; f++) {
      let k = 0; do s.pos.set((r() - 0.5) * H, (r() - 0.5) * H, (r() - 0.5) * H * 1.4); while (++k < 50 && w.stars.some(t => t.c.distanceTo(s.pos) < t.s + 3));
      const aim = V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), dir = aim.clone().applyAxisAngle(V3(0, 1, 0), (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.8)), sp = 8 + r() * 12, a = aim.toArray(), c = line => setCommand(w, 0, { ...emptyCommand(), trim: false, q: [0, 0, 0, 1], aim: a, line });
      s.line = null; s.whip = null; s.lines = 2; s.grab = false; s.contact = null; s.absorb = null; s.swing = null; s.wasLine = 0; s.pushCd = 0; c(0); step(w); s.vel.copy(dir).multiplyScalar(sp); s.aim.copy(aim); drainEvents(w); if (!pickAnchor(s)) continue; tried++;
      c(1); step(w); if (!s.line) continue; caught++;
      for (let i = 0, n = Math.floor((0.4 + r() * 1.4) / STEP); i < n; i++) { c(1); step(w); if (!s.line) { if (!s.absorb && !s.grab) lost++; break; } }
      c(0); step(w);
    }
    assert.ok(tried > 10, `${map}: ${tried} flights`); assert.ok(caught >= tried * 0.97, `${map}: caught ${caught} of ${tried}`); assert.equal(lost, 0, `${map}: a held line went with no landing`);
  }
});

test('a battle can have no lines: nobody fires one, the rule is the same for bots, and the world remembers across the wire', () => {
  const w = createWorld({ battle: 'tdm', pilots: 2, seats: [0, 1], map: 'steel', seed: 3, lines: false }); bind(w); w.stars = []; const a = w.pilots[0].soldier; a.pos.set(0, 0, -30); a.grab = false; a.contact = null; assert.equal(canLine(a), false);
  cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null); assert.ok(drainEvents(w).some(e => e.why && /No lines in this battle/.test(e.why)));
  const b = createWorld({ battle: 'tdm', pilots: 0, seats: [], map: 'sphere', seed: 21, arms: 'blades', lines: false }); bind(b); let fired = 0; for (let i = 0; i < 40 / STEP; i++) { step(b); fired += drainEvents(b).filter(e => e.type === 'line').length; } assert.equal(fired, 0, 'no bot either');
  assert.equal(createWorld({ battle: 'tdm', pilots: 0, seats: [], seed: 1 }).lines, true, 'on by default');
});

test('a tether is exact: round a pivot with no reel the speed stays what it was, however tight the turn', () => {
  const { w, a } = clear(); a.vel.set(0, 0, -15); const at = V3(1.85, 0, 0); anchorAt(a, at); a.line.r = 1.85; const lineStay = () => { a.line.t = 0; a.line.r = 1.85; a.line.u = 0; }; a.wasLine = 1;
  for (let i = 0; i < 90; i++) { lineStay(); tether(a, at, 1.85, 0); a.pos.addScaledVector(a.vel, STEP); } assert.ok(Math.abs(a.vel.length() - 15) < 0.05, `${a.vel.length()} after 1.5 s`);
});

test('a body with a line on it that goes home takes nobody with it: the line snaps', () => {
  const { w, a, b } = clear(); b.pos.set(0, 0, -18); cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line.body, b); b.pos.set(0, 50, -50); const p = a.pos.clone(); cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null); assert.ok(a.pos.distanceTo(p) < 1, 'nobody was teleported');
});

test('a key not down is a line not out: a seat that came with one lets it go', () => {
  const { w, a } = clear(); anchorAt(a, V3(25, 0, 0)); a.wasLine = 0; cmd(w, 0, {}); step(w); assert.equal(a.line, null);
});

test('frozen on the way in, the whip only finds who is in front, and no friend', () => {
  { const { w, a, b } = whipUp(), d = a.vel.clone().normalize(); b.pos.copy(a.pos).addScaledVector(d, -3); b.vel.copy(a.vel); freezePart(a, 'torso', b); for (let i = 0; i < 6; i++) { cmd(w, 0, {}); step(w); } assert.equal(b.full, false, 'not the one behind'); }
  { const { w, a, b } = whipUp(), d = a.vel.clone().normalize(), near = w.soldiers.find(s => s.dormant && s.army === a.army); near.dormant = false; near.shieldT = -9; near.pos.copy(a.pos).addScaledVector(d, 3); near.vel.copy(a.vel); b.pos.set(40, 40, 40); freezePart(a, 'arms', null); for (let i = 0; i < 6; i++) { cmd(w, 0, {}); step(w); } assert.equal(near.full, false, 'not a teammate'); }
});

test('the whip is over at a ricochet too', () => {
  const { w, a } = whipUp(); a.pos.set(0, 60 - R - 0.1, 0); a.vel.set(0, 18, 0); for (let i = 0; i < 4; i++) { cmd(w, 0, { autoCatch: false }); step(w); } assert.equal(a.whip, null);
});

test('an anchor that jumps gives no speed: only the reel can', () => {
  const { w, a } = clear(); a.vel.set(0, 0, -12); const at = V3(10, 0, 0); anchorAt(a, at); a.wasLine = 1; cmd(w, 0, { line: 1 }); step(w); const v = a.vel.length(); a.line.at.set(-13, 0, 0); a.pos.set(0, 0, 0); a.line.r = 10; cmd(w, 0, { line: 1 }); step(w); assert.ok(a.vel.length() < v * 1.12, `${v} became ${a.vel.length()}`);
});

test('letting go flies off along the tangent, at the speed it had', () => {
  const { w, a } = clear(); a.vel.set(0, 0, -15); anchorAt(a, V3(25, 0, 0)); a.wasLine = 1; hold(w, null, 0.6, { line: 1 });
  const v = a.vel.clone(); cmd(w, 0, { line: 0 }); step(w); assert.equal(a.line, null); assert.ok(a.vel.distanceTo(v) < 1e-9, 'nothing added or taken');
  const p = a.pos.clone(); hold(w, null, 0.5); assert.ok(a.pos.distanceTo(p.addScaledVector(v, 0.5)) < 1e-6, 'a dead straight flight');
});

test('a line goes where you look, whichever hand fires it, and lands where it said it would', () => {
  for (const side of [-1, 1]) { const { w, a, b } = clear(); b.pos.set(0, 0, -18); a.aim.set(0, 0, -1); assert.equal(pickAnchor(a).body, b, 'a body under the crosshair'); cmd(w, 0, { line: side }); step(w); assert.equal(a.line.body, b); assert.equal(a.line.side, side); }
  { const { w, a, b } = clear(); b.pos.set(14, 0, -12); a.pos.set(0, 0, -30); a.aim.set(0, 0, -1); assert.notEqual(pickAnchor(a)?.body, b, 'not one off to the side'); const at = pickAnchor(a).at; cmd(w, 0, { line: 1 }); step(w); assert.ok(a.line.at.distanceTo(at) < 1e-6); assert.ok(Math.abs(at.x) < 1e-6 && Math.abs(at.y) < 1, 'dead ahead, on the wall'); }
  { const { w, a } = clear(); a.pos.set(0, 0, 0); cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null, 'nothing in range under the crosshair: no line'); }
});

test('a line on a floating body shares the pull, with momentum exact; the other one moves', () => {
  const { w, a, b } = clear(); b.pos.set(0, 0, -18); const P0 = a.vel.clone().add(b.vel); cmd(w, 0, { line: 1 }); step(w); cmd(w, 1, {}); hold(w, 1, 0.4, { line: 1 });
  assert.ok(a.line); assert.ok(b.vel.length() > 2, `pulled at ${b.vel.length().toFixed(1)}`); assert.ok(a.vel.clone().add(b.vel).distanceTo(P0) < 1e-6, 'and the total stays what it was');
});

test('a line on someone holding the room is all yours to climb', () => {
  const { w, a, b } = clear(); b.pos.set(0, 0, -18); b.grab = true; b.contact = { n: V3(0, 1, 0), kind: 'wall', star: null }; cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line.body, b);
  const before = b.pos.clone(); for (let i = 0; i < 12; i++) { b.grab = true; b.contact = { n: V3(0, 1, 0), kind: 'wall', star: null }; cmd(w, 0, { line: 1 }); cmd(w, 1, {}); step(w); } assert.ok(a.vel.length() > 2);
  assert.ok(b.pos.distanceTo(before) < 0.2, 'it holds');
});

test('two lines a flight, touching anything refills them, and frozen legs or arms cannot fire one', () => {
  const { w, a } = clear(); a.pos.set(0, 0, -30); assert.equal(a.lines, LINE.budget);
  for (let n = 0; n < LINE.budget; n++) { cmd(w, 0, { line: 1 }); step(w); assert.ok(a.line, `line ${n}`); cmd(w, 0, { line: 0 }); step(w); assert.equal(a.line, null); }
  cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null, 'none left'); assert.ok(drainEvents(w).some(e => e.why && /No lines left/.test(e.why)));
  cmd(w, 0, {}); step(w); a.pos.set(0, -60 + R + 0.1, 0); a.vel.set(0, -1, 0); hold(w, null, 0.2); assert.equal(a.lines, LINE.budget, 'a touch refills them');
  for (const part of ['legs', 'arms']) { const c = clear(); freezePart(c.a, part, null); assert.equal(canLine(c.a), false, part); }
});

function whipUp(side = 1) { // on a fast line, let go: the whip is on
  const o = clear(), { w, a } = o; a.vel.set(0, 0, -18); anchorAt(a, V3(side * 25, 0, 0)); a.wasLine = side; hold(w, null, 0.5, { line: side }); cmd(w, 0, { line: 0 }); step(w); return o;
}
const toward = (a, b) => b.pos.clone().sub(a.pos).normalize().toArray();

test('let go fast and the whip is on, for its window; a slow line gives none, and neither does a landing or a kick keep it', () => {
  const { w, a } = whipUp(); assert.ok(a.whip, 'on'); assert.ok(a.vel.length() >= WHIP.min);
  hold(w, null, WHIP.window + 0.1); assert.equal(a.whip, null, 'and over');
  const slow = clear(); slow.a.vel.set(0, 0, -5); anchorAt(slow.a, V3(25, 0, 0)); slow.a.wasLine = 1; hold(slow.w, null, 0.3, { line: 1 }); cmd(slow.w, 0, { line: 0 }); step(slow.w); assert.equal(slow.a.whip, null);
  const flick = clear(); flick.a.vel.set(0, 0, -18); anchorAt(flick.a, V3(0, 0, -30)); flick.a.wasLine = 1; hold(flick.w, null, 0.3, { line: 1 }); cmd(flick.w, 0, { line: 0 }); step(flick.w); assert.equal(flick.a.whip, null, 'a fast flight and a flick of the key: the reel added nothing');
  const noBlade = clear(); noBlade.a.blade = false; noBlade.a.vel.set(0, 0, -18); anchorAt(noBlade.a, V3(25, 0, 0)); noBlade.a.wasLine = 1; hold(noBlade.w, null, 0.5, { line: 1 }); cmd(noBlade.w, 0, { line: 0 }); step(noBlade.w); assert.equal(noBlade.a.whip, null, 'nothing to whip with');
});

test('a whip cannot be absorbed: a frozen limb, a plate, a held-up frozen body or a tuck does not stop it', () => {
  const place = o => { const { a, b } = o, d = a.vel.clone().normalize(); b.pos.copy(a.pos).addScaledVector(d, 3.2); b.vel.set(0, 0, 0); return o; };
  { const o = place(whipUp()), { w, a, b } = o; freezePart(b, 'arms', null); freezePart(b, 'legs', null); b.tucked = true; b.armor = 1; cmd(w, 0, { aim: toward(a, b), slash: true }); step(w); assert.equal(b.full, true, 'through limbs, knee and plate'); assert.equal(w.pilots[0].stats.whipCuts, 1); }
  { const o = place(whipUp()), { w, a, b } = o, shield = w.soldiers.find(s => s.dormant); shield.dormant = false; freezePart(shield, 'torso', null); shield.respawnAt = null; shield.pos.copy(a.pos).lerp(b.pos, 0.5); shield.vel.set(0, 0, 0); cmd(w, 0, { aim: toward(a, b), slash: true }); step(w); assert.equal(b.full, true, 'past the frozen body between them'); }
  // the same cut with no whip on: the limb takes it
  { const o = clear(), { w, a, b } = o; b.pos.set(0, 0, -2.5); freezePart(b, 'torso', null); b.armor = 0; cmd(w, 0, { aim: [0, 0, -1], slash: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'absorb')); }
});

test('a whip cannot be stopped: shot on the way in, frozen arms or a frozen suit, the blade still arrives', () => {
  for (const part of ['arms', 'torso']) {
    const { w, a, b } = whipUp(), d = a.vel.clone().normalize(); b.pos.copy(a.pos).addScaledVector(d, 9); b.vel.set(0, 0, 0); freezePart(a, part, b);
    for (let i = 0; i < 30 && !b.full; i++) { cmd(w, 0, {}); step(w); } assert.equal(b.full, true, `${part} frozen, the cut still lands`);
  }
});

test('a whip can be dodged: it is a fixed line, with no jets, and a miss spends it', () => {
  const { w, a, b } = whipUp(); const v = a.vel.clone(); hold(w, null, 0.1, { move: [1, 1], trim: true }); assert.ok(a.vel.distanceTo(v) < 1e-9, 'no jets on a whip'); b.pos.set(30, 30, 30);
  cmd(w, 0, { slash: true }); step(w); assert.equal(a.whip, null, 'the swing was the whip'); assert.equal(b.full, false);
});

test('the whip hands the speed over, both ways, and the total is what it was', () => {
  const { w, a, b } = whipUp(); const d = a.vel.clone().normalize(); b.pos.copy(a.pos).addScaledVector(d, 3.2); b.vel.set(0, 0, 0); const v0 = a.vel.clone(), P = v0.clone();
  cmd(w, 0, { aim: d.toArray(), slash: true }); step(w); assert.ok(b.vel.length() > 3, `sent off at ${b.vel.length().toFixed(1)}`); assert.ok(a.vel.length() < v0.length()); assert.ok(a.vel.clone().add(b.vel).distanceTo(P) < 1e-6);
});

test('lines are deterministic, and a bad command is no command', () => {
  const once = () => { const { w, a } = clear(); a.vel.set(0, 0, -15); anchorAt(a, V3(25, 0, 0)); a.wasLine = 1; hold(w, null, 1, { line: 1 }); hold(w, null, 0.5); return stateHash(w); }; assert.equal(once(), once());
  for (const line of [2, '1', null, NaN, {}]) assert.equal(sanitizeCommand({ line }).line, 0); assert.equal(sanitizeCommand({ line: -1 }).line, -1);
});
