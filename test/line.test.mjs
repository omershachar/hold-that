// The line, the reel and the whip: conservation first, then the rules a fight depends on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, freezePart, tether, cutRopes, releaseLine, sanitizeCommand, stateHash, pickAnchor, canLine, V3, STEP, LINE, WHIP, R, mulberry } from '../src/sim/index.js';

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
  cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null); assert.ok(drainEvents(w).some(e => e.why && /No ropes in this battle/.test(e.why)));
  const b = createWorld({ battle: 'tdm', pilots: 0, seats: [], map: 'sphere', seed: 21, arms: 'blades', lines: false }); bind(b); let fired = 0; for (let i = 0; i < 40 / STEP; i++) { step(b); fired += drainEvents(b).filter(e => e.type === 'line').length; } assert.equal(fired, 0, 'no bot either');
  assert.equal(createWorld({ battle: 'tdm', pilots: 0, seats: [], seed: 1 }).lines, true, 'on by default');
});

test('each hand holds its own rope: a press fires where you look, letting go of one leaves the other', () => {
  const { w, a } = clear(); a.pos.set(0, 0, -30); cmd(w, 0, { line: -1 }); step(w); assert.equal(a.line.side, -1); const first = a.line;
  const up = [0, Math.SQRT1_2, -Math.SQRT1_2]; cmd(w, 0, { line: 2, aim: up }); step(w); assert.equal(a.line, first, 'the first stays where it was'); assert.equal(a.line2.side, 1); assert.ok(a.line2.at.distanceTo(first.at) > 5, 'the second went where the look went'); assert.equal(a.lines, LINE.budget - 2);
  cmd(w, 0, { line: 1, aim: up }); step(w); assert.equal(a.line.side, 1, 'the left let go, the right is held'); assert.equal(a.line2, null); cmd(w, 0, { line: 0 }); step(w); assert.equal(a.line, null); cmd(w, 0, { line: 2 }); step(w); assert.equal(a.line, null, 'none left for a third');
});

test('two reels on one point wind faster than one', () => {
  const zip = line => { const { w, a } = clear(); a.pos.set(0, 0, -20); for (let i = 0; i < 40; i++) { cmd(w, 0, { line }); step(w); } return a.vel.length(); };
  assert.ok(zip(2) > zip(1) * 1.15, `${zip(2)} against ${zip(1)}`);
});

test('ropes on opposite sides hold you still between them, and give no speed for nothing', () => {
  const { w, a } = clear(); a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); a.line = { side: -1, at: V3(-30, 0, 0), body: null, r: 30, u: 0, t: 0, v0: 0 }; a.line2 = { side: 1, at: V3(30, 0, 0), body: null, r: 30, u: 0, t: 0, v0: 0 }; a.wasLine = 2; let top = 0;
  for (let i = 0; i < 2 / STEP; i++) { a.line.t = a.line2.t = 0; cmd(w, 0, { line: 2 }); step(w); top = Math.max(top, a.vel.length()); } assert.ok(a.line && a.line2, 'both still on'); assert.ok(top < 6, `top ${top}`); assert.ok(a.pos.length() < 8, `stays between: ${a.pos.length()}`); assert.ok(a.vel.length() < 2, `at rest: ${a.vel.length()}`);
  // flying through, they stop you, with nothing added
  const o = clear(); o.a.pos.set(0, 0, 0); o.a.vel.set(0, 0, -14); o.a.line = { side: -1, at: V3(-30, 0, 0), body: null, r: 30, u: 0, t: 0, v0: 14 }; o.a.line2 = { side: 1, at: V3(30, 0, 0), body: null, r: 30, u: 0, t: 0, v0: 14 }; o.a.wasLine = 2; let most = 0; for (let i = 0; i < 1.5 / STEP; i++) { cmd(o.w, 0, { line: 2 }); step(o.w); most = Math.max(most, o.a.vel.length()); } assert.ok(most < 20, `most ${most}`); assert.ok(o.a.vel.length() < 14, `braked to ${o.a.vel.length()}`);
});

test('only the last rope off can start a whip', () => {
  const { w, a } = clear(); a.vel.set(0, 0, -18); anchorAt(a, V3(25, 0, 0)); a.line2 = { side: -1, at: V3(25, 20, 0), body: null, r: 40, u: 0, t: 0, v0: 18 }; a.wasLine = 2; for (let i = 0; i < 0.5 / STEP; i++) { cmd(w, 0, { line: 2 }); step(w); }
  cmd(w, 0, { line: 1 }); step(w); assert.equal(a.whip, null, 'one still holding'); assert.ok(a.line); for (let i = 0; i < 0.3 / STEP; i++) { cmd(w, 0, { line: 1 }); step(w); } cmd(w, 0, { line: 0 }); step(w); assert.ok(a.whip, 'the last one off');
});

test('a blade cuts a rope it passes close to: the one on you, your own, and not one it misses', () => {
  { const { w, a, b } = clear(); b.pos.set(0, 0, -18); cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line.body, b); assert.equal(b.hookedBy, a); setCommand(w, 1, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 0, 1], slash: true }); cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null, 'cut by the one it was on'); assert.equal(b.hookedBy, null); assert.ok(drainEvents(w).some(e => e.type === 'ropecut' && e.by === b.id)); assert.equal(w.pilots[1].stats.ropeCuts, 1); }
  { const { w, a } = clear(); a.pos.set(0, 0, -30); cmd(w, 0, { line: 1 }); step(w); assert.ok(a.line); a.fr.arms = false; cmd(w, 0, { line: 1, slash: true }); step(w); assert.equal(a.line, null, 'your own, looking along it'); }
  { const { w, a } = clear(); a.pos.set(0, 0, -30); cmd(w, 0, { line: 1 }); step(w); cmd(w, 0, { line: 1, aim: [1, 0, 0], slash: true }); step(w); assert.ok(a.line, 'swinging the other way does nothing to it'); }
  { const { w, a, b } = clear(); a.pos.set(0, 0, -30); cmd(w, 0, { line: 1 }); step(w); b.pos.set(0, 0, -36); b.vel.set(0, 0, 0); setCommand(w, 1, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [1, 0, 0], slash: true }); cmd(w, 0, { line: 1 }); step(w); assert.ok(a.line, 'facing away from a rope beside it, no cut'); assert.equal(a.line.side, 1); }
  { const { w, a, b } = clear(); a.pos.set(0, 0, -30); cmd(w, 0, { line: 1 }); step(w); b.pos.set(2, 0, -40); b.vel.set(0, 0, 0); b.shieldT = 0; setCommand(w, 1, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [-1, 0, 0], slash: true }); cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null, 'a third party, swinging across it'); }
});

test('a bot cuts a rope on it, a moment later, by the same cut', () => {
  const w = createWorld({ battle: 'duel', seats: [0], map: 'steel', seed: 3, arms: 'blades' }); bind(w); w.stars = []; w.cover = []; const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a && s.army !== a.army); a.grab = false; a.contact = null; a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); a.up.set(0, 1, 0); b.dormant = false; b.pos.set(0, 0, -15); b.vel.set(0, 0, 0); b.shieldT = -9; b.contact = null; b.grab = false; let cut = false;
  for (let i = 0; i < 3 / STEP && !cut; i++) { const to = b.pos.clone().sub(a.pos).normalize().toArray(); cmd(w, 0, { aim: to, line: 1 }); step(w); if (drainEvents(w).some(e => e.type === 'ropecut' && e.by === b.id)) cut = true; if (!a.line && !cut && i > 2) a.wasLine = 0, a.lines = 2; } assert.ok(cut, 'it cut it');
});

test('a rope catches a stray blade, wherever it lies: loose, stuck or flying', () => {
  for (const state of ['loose', 'stuck', 'fly']) { const { w, a, b } = clear(); b.dormant = true; b.pos.set(500, 500, 400); a.pos.set(0, 0, -30); cmd(w, 0, { line: 1 }); step(w); w.blades.push({ id: 9, owner: 99, army: 1, state, t: -9, pos: V3(0.4, 0, -40), vel: state === 'fly' ? V3(0, 0.1, 0) : V3(), dir: V3(0, 1, 0) }); cmd(w, 0, { line: 1 }); step(w); assert.equal(w.blades[0].state, 'rope', state); assert.equal(w.blades[0].owner, a.id); assert.equal(w.pilots[0].stats.snags, 1); }
});

function flail(speed, off = [0, 0, -40]) { // a rope with a blade on it swung past someone, off a side anchor at (20, 0, -30): v along the swing is speed at the blade
  const { w, a, b } = clear(); a.pos.set(0, 0, -30); a.vel.set(0, speed * 25 / 20, 0); anchorAt(a, V3(20, 0, -30)); a.line.u = 0; a.wasLine = 1; const u = 0.5, pos = V3(10, 0, -30); w.blades.push({ id: 9, owner: a.id, army: 0, state: 'rope', on: a, side: 1, u, t: -9, pos: pos.clone(), vel: V3(), dir: V3(0, 1, 0) }); b.pos.set(10, 2.5, -30); b.vel.set(0, 0, 0); b.shieldT = -9; b.armor = 0; let hit = null;
  for (let i = 0; i < 40 && !hit; i++) { cmd(w, 0, { line: 1 }); step(w); hit = drainEvents(w).find(e => e.type === 'bladehit'); } return { hit, b, w, a };
}
test('a blade on a rope cuts at the right speed and angle, and only then', () => {
  const fast = flail(24); assert.ok(fast.hit, 'swung fast, straight at them'); assert.equal(fast.hit.by, fast.a.id); assert.ok(fast.b.vel.length() > 0, 'and it shoves them'); assert.equal(fast.w.blades[0].state, 'loose', 'and comes off');
  const slow = flail(6); assert.ok(!slow.hit, 'swung slowly it only nudges');
});

test('let go of the rope and the blade flies on: fast it is a thrown blade, slow it drifts', () => {
  const go = speed => { const { w, a } = clear(); a.pos.set(0, 0, -30); a.vel.set(0, speed, 0); anchorAt(a, V3(20, 0, -30)); a.wasLine = 1; w.blades.push({ id: 9, owner: a.id, army: 0, state: 'rope', on: a, side: 1, u: 0.9, t: -9, pos: V3(2, 0, -30), vel: V3(), dir: V3(0, 1, 0) }); for (let i = 0; i < 6; i++) { cmd(w, 0, { line: 1 }); step(w); } const v = w.blades[0].vel.clone(); cmd(w, 0, { line: 0 }); step(w); step(w); return { b: w.blades[0], v }; };
  const f = go(22); assert.equal(f.b.state, 'fly'); assert.ok(f.b.vel.length() > 15, `${f.b.vel.length()}`); const s = go(3); assert.equal(s.b.state, 'loose');
});

test('a snag is no speed: a still rope and a blade beside it, and letting go leaves it where it is', () => {
  const { w, a, b } = clear(); b.pos.set(500, 500, 400); b.dormant = true; a.pos.set(0, 0, -30); cmd(w, 0, { line: 1 }); step(w); a.vel.set(0, 0, 0); a.line.u = 0; w.blades.push({ id: 9, owner: 99, army: 1, state: 'stuck', t: -9, pos: V3(0.65, 0, -40), vel: V3(), dir: V3(0, 1, 0) });
  let top = 0; for (let i = 0; i < 6; i++) { a.vel.set(0, 0, 0); cmd(w, 0, { line: 1 }); step(w); top = Math.max(top, w.blades[0].vel.length()); } assert.equal(w.blades[0].state, 'rope'); assert.ok(top < 8, `${top} m/s`); a.vel.set(0, 0, 0); a.line.u = 0; cmd(w, 0, { line: 0 }); step(w); step(w); assert.equal(w.blades[0].state, 'loose', 'and off the rope it only drifts');
});

test('two ropes at an angle give no speed one rope would not: from rest, any spread', () => {
  const top = c => { const { w, a } = clear(); a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); for (let k = 0; k < 2; k++) { const at = c[k], l = { side: k ? 1 : -1, at: V3(...at), body: null, r: Math.hypot(...at), u: 0, t: 0, v0: 0 }; if (k) a.line2 = l; else a.line = l; } a.wasLine = 2; let most = 0; for (let i = 0; i < 1.6 / STEP && a.line; i++) { a.line.t = 0; if (a.line2) a.line2.t = 0; cmd(w, 0, { line: 2 }); step(w); most = Math.max(most, a.vel.length()); } return most; };
  for (const c of [[[30, 30, 0], [-30, 30, 0]], [[40, 15, 0], [-40, 15, 0]], [[15, 40, 0], [-15, 40, 0]]]) assert.ok(top(c) < LINE.reel * 1.08, `${JSON.stringify(c)}: ${top(c).toFixed(1)} m/s`);
});

test('a bot with a blade cuts a rope on it in a drill too, not only in an arena', () => {
  const w = createWorld({ battle: 'versus', seats: [0], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = []; const a = w.pilots[0].soldier, o = w.soldiers.find(s => s.army !== a.army && s.blade && !s.dormant); for (const s of w.soldiers) if (s !== a && s !== o) { s.dormant = true; s.pos.set(500, 500, 500); } a.grab = false; a.contact = null; a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); o.pos.set(0, 0, -15); o.vel.set(0, 0, 0); o.contact = null; o.grab = false; let cut = false; const to = o.pos.clone().normalize().toArray();
  for (let i = 0; i < 3 / STEP && !cut; i++) { cmd(w, 0, { aim: to, line: 1 }); step(w); if (drainEvents(w).some(e => e.type === 'ropecut' && e.by === o.id)) cut = true; } assert.ok(cut);
});

test('holders come and go: a second rope on someone still counts when the first lets go', () => {
  const { w, a, b } = clear(); const c = w.soldiers.find(s => s.dormant); c.dormant = false; b.pos.set(0, 0, -18); a.line = { side: 1, at: b.pos.clone(), body: b, r: 18, u: 0, t: 0, v0: 0 }; c.line = { side: 1, at: b.pos.clone(), body: b, r: 18, u: 0, t: 0, v0: 0 }; b.hookedBy = a; releaseLine(a, false, a.line); assert.equal(b.hookedBy, c); releaseLine(c, false, c.line); assert.equal(b.hookedBy, null);
});

test('the long reach of a whip has no gaps in it: a rope across the swing is cut anywhere along it', () => {
  for (const z of [1.9, 2.9, 3.8, 4.8]) { const { w, a, b } = clear(); a.pos.set(0, 0, 0); const e = a.pos.clone().addScaledVector(a.up, 0.62); a.line = { side: 1, at: V3(9, 0.62, -z), body: null, r: 30, u: 0, t: 0, v0: 0 }; b.pos.set(-9, 0.62, -z); b.line = { side: 1, at: V3(9, 0.62, -z), body: null, r: 30, u: 0, t: 0, v0: 0 }; const n = cutRopes(a, V3(0, 0, -1), 5); assert.ok(n >= 1, `at ${z} m`); }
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

test('two lines a flight, touching anything refills them, frozen arms cannot fire one and frozen legs can', () => {
  const { w, a } = clear(); a.pos.set(0, 0, -30); assert.equal(a.lines, LINE.budget);
  for (let n = 0; n < LINE.budget; n++) { cmd(w, 0, { line: 1 }); step(w); assert.ok(a.line, `line ${n}`); cmd(w, 0, { line: 0 }); step(w); assert.equal(a.line, null); }
  cmd(w, 0, { line: 1 }); step(w); assert.equal(a.line, null, 'none left'); assert.ok(drainEvents(w).some(e => e.why && /No ropes left/.test(e.why)));
  cmd(w, 0, {}); step(w); a.pos.set(0, -60 + R + 0.1, 0); a.vel.set(0, -1, 0); hold(w, null, 0.2); assert.equal(a.lines, LINE.budget, 'a touch refills them');
  { const c = clear(); freezePart(c.a, 'arms', null); assert.equal(canLine(c.a), false, 'arms'); }
  { const c = clear(); freezePart(c.a, 'legs', null); assert.equal(canLine(c.a), true, 'frozen legs still fire one'); }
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
  { const o = clear(), { w, a, b } = o; b.pos.set(0, 0, -2.5); a.vel.set(4, 0, 0); freezePart(b, 'torso', null); b.armor = 0; cmd(w, 0, { aim: [0, 0, -1], slash: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'absorb')); }
});

test('a whip cannot be stopped by a shot that freezes the suit whole: the blade still arrives', () => {
  for (const part of ['torso']) {
    const { w, a, b } = whipUp(), d = a.vel.clone().normalize(); b.pos.copy(a.pos).addScaledVector(d, 9); b.vel.set(0, 0, 0); freezePart(a, part, b);
    for (let i = 0; i < 30 && !b.full; i++) { cmd(w, 0, {}); step(w); } assert.equal(b.full, true, `${part} frozen, the cut still lands`);
  }
});

test('weightless, frozen arms in a whip take the blade out of the hand, and the whip ends with no cut', () => {
  const { w, a, b } = whipUp(), d = a.vel.clone().normalize(); b.pos.copy(a.pos).addScaledVector(d, 9); b.vel.set(0, 0, 0); freezePart(a, 'arms', b);
  assert.equal(a.whip, null); assert.equal(a.blade, false); for (let i = 0; i < 30; i++) { cmd(w, 0, {}); step(w); } assert.equal(b.full, false);
});

test('with the real swing on, a suit shot frozen during its whip lands no cut: the whip just ends', () => {
  for (const part of ['arms', 'torso']) {
    const { w, a, b } = whipUp(), d = a.vel.clone().normalize(); w.swing = true; b.pos.copy(a.pos).addScaledVector(d, 3); b.vel.copy(a.vel); freezePart(a, part, null); drainEvents(w);
    const ev = []; for (let i = 0; i < 30; i++) { cmd(w, 0, {}); step(w); ev.push(...drainEvents(w)); }
    assert.equal(a.whip, null, `${part}: the whip is gone`); assert.ok(!ev.some(e => e.type === 'cut' || e.type === 'slash'), `${part}: ${ev.map(e => e.type)}`); assert.equal(b.full, false); assert.ok(!Object.values(b.fr).some(Boolean), 'not a part of the enemy frozen');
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
  for (const line of [3, '1', null, NaN, {}]) assert.equal(sanitizeCommand({ line }).line, 0); assert.equal(sanitizeCommand({ line: -1 }).line, -1);
});

test('weightless, a held rope stays on: ten seconds of holding, a guard, a cut and a kick out past its length do not take it, letting go does', () => {
  const { w, a } = clear(); const at = V3(20, 0, 0); anchorAt(a, at); a.wasLine = 1;
  hold(w, null, 10, { line: 1 }); assert.ok(a.line, 'still on after 10 s');
  hold(w, null, 0.5, { line: 1, guard: true }); assert.ok(a.line, 'still on through a guard');
  a.vel.set(-30, 0, 0); hold(w, null, 0.3, { line: 1 }); assert.ok(a.line, 'a kick out past its length pays it out');
  hold(w, null, 0.2, {}); assert.ok(!a.line, 'letting go takes it');
});
