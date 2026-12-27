// A left-hander (s.lefty, the command's `left`; src/sim/twohand.js mainHand): a right-hander seen in a mirror, sword, guard and the hand his ropes leave free.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, bind, step, drainEvents, emptyCommand, sanitizeCommand, setPilotConnected, stateHash, swordOf, bladePose, heldSword, bodyCaps, mainHand, swordSide, freezePart, ropeOn, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { strikeCue } from '../src/client/strikecue.js';

const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} against ${b}`);
// two players in the open, the first looking down -Z at the second, `at` metres off and `off` to his right. m: -1 is the same scene in a mirror through x
function duel({ at = 1.7, off = 0, m = 1, ...more } = {}) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0, 1], seed: 3, lines: 'endless', crouch: true, freeHands: true, ...more }); bind(w); w.stars.length = 0; const [a, b] = w.pilots.map(p => p.soldier);
  a.pos.set(0, 30, 0); b.pos.set(off * m, 30.1, -at); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; s.blade = true; s.shieldT = -99; } drainEvents(w); return { w, a, b };
}
const AT = [{ q: [0, 1, 0, 0], aim: [0, 0, -1] }, { q: [0, 0, 0, 1], aim: [0, 0, 1] }];
const give = (d, i, over) => Object.assign(d.w.pilots[i].cmd, emptyCommand(), AT[i], over);
function hold(d, n, over) { const ev = []; for (let i = 0; i < n; i++) { give(d, 0, i ? { ...over, slash: false } : over); give(d, 1, {}); step(d.w); ev.push(...drainEvents(d.w)); } return ev; }

// the strike pressed on tick 10: every tick's bodies, blades and events, with x turned over in the mirror
const STRIKES = {
  cut: () => ({}), 'cut upward and across': m => ({ move: [0.6 * m, 0.8] }), 'strike with both hands': () => ({ grab: true, both: true }), 'overhead strike': () => ({ grab: true, both: true, thrust: true }), stab: () => ({ guard: true, thrust: true }) };
function strike(kind, m, left, { guard = null, off = 0.15 } = {}) {
  const d = duel({ off, m }), rows = [], tip = { grip: V3(), tip: V3() }, from = V3(), dir = V3(), len = swordOf(d.w);
  for (let i = 0; i < 45; i++) {
    const press = i === 10, k = STRIKES[kind](m); give(d, 0, { left, ...k, guard: !!k.guard && i <= 10, thrust: !!k.thrust && i >= 9, slash: press }); give(d, 1, { left, guard: !!guard, guardAt: guard && [guard[0] * m, guard[1]] });
    step(d.w); const xs = [], v = p => xs.push(p.x * m, p.y, p.z); for (const s of [d.a, d.b]) { v(s.pos); v(s.vel); if (heldSword(s, from, dir)) { v(from); v(dir); } for (const c of bodyCaps(s).slice(0, 4)) { v(c.a); v(c.b); } } if (bladePose(d.a, len, null, tip)) { v(tip.grip); v(tip.tip); }
    const ev = drainEvents(d.w).filter(e => ['slash', 'cut', 'glance', 'guard', 'clang', 'clash'].includes(e.type)).map(e => { if (e.at) xs.push(e.at[0] * m, e.at[1], e.at[2]); return [i, e.type, e.by, e.part, e.froze].join(' '); }); rows.push({ xs, ev });
  }
  return rows;
}
const gap = (a, b) => a.reduce((g, r, i) => r.xs.length !== b[i].xs.length ? Infinity : Math.max(g, ...r.xs.map((x, k) => Math.abs(x - b[i].xs[k]))), 0);

test('every strike of a left-hander is a right-hander\'s in a mirror: the same blade on the other side, landing on the same tick on the same part', () => {
  for (const kind of Object.keys(STRIKES)) for (const off of [0.15, -0.3]) { const r = strike(kind, 1, false, { off }), l = strike(kind, -1, true, { off }), said = r.flatMap(x => x.ev);
    assert.ok(said.some(e => / cut /.test(e)), `${kind} ${off} lands: ${said}`); assert.deepEqual(l.map(x => x.ev), r.map(x => x.ev), kind); assert.ok(gap(r, l) < 1e-9, `${kind} ${off}: ${gap(r, l)}`);
    assert.ok(gap(r, strike(kind, -1, false, { off })) > 0.1, 'and a right-hander there is not'); }
});

test('a left-hander\'s guard is a right-hander\'s in a mirror and stops the same blows, a guard held straight up too', () => {
  for (const guard of [[1, 0], [0, 1], [0.6, 0.8]]) for (const kind of ['cut', 'stab']) { const r = strike(kind, 1, false, { guard }), l = strike(kind, -1, true, { guard });
    assert.ok(r.some(x => x.ev.some(e => / guard /.test(e))), `${kind} ${guard} is stopped`); assert.deepEqual(l.map(x => x.ev), r.map(x => x.ev)); assert.ok(gap(r, l) < 1e-9, `${kind} ${guard}: ${gap(r, l)}`); }
  const g = left => { const d = duel(); hold(d, 2, { left, guard: true }); return d.a.guardG; }; assert.deepEqual(g(false), [1, 0]); assert.deepEqual(g(true), [-1, 0], 'with no side given it is the mirror\'s as well');
});

test('a left-hander who draws his sword with a rope in each hand drops the left one, and with both keys down gets the right one', () => {
  for (const left of [false, true]) { const d = duel({ at: 20 }), hd = left ? -1 : 1; d.a.pos.z = -40; d.b.pos.set(20, 30, 20); d.a.hand = 'gun'; hold(d, 3, { left, line: 2 }); assert.ok(ropeOn(d.a, -1) && ropeOn(d.a, 1));
    d.a.hand = 'blade'; hold(d, 1, { left, line: 2 }); assert.ok(ropeOn(d.a, -hd) && !ropeOn(d.a, hd)); assert.equal(swordSide(d.w, d.a), hd);
    hold(d, 3, { left }); hold(d, 3, { left, line: 2 }); assert.ok(ropeOn(d.a, -hd) && !ropeOn(d.a, hd), 'both keys');
    hold(d, 3, { left }); hold(d, 3, { left, line: hd }); assert.equal(swordSide(d.w, d.a), -hd, 'a rope in the sword\'s hand passes the sword over'); }
});

test('with both hands braced on the sword or the handgun it is the supporting hand that fires no rope, a left-hander\'s right', () => {
  for (const arms of ['blades', 'sidearm']) for (const left of [false, true]) for (const side of [-1, 1]) { const d = duel({ at: 20, brace: arms === 'blades', arms }); d.a.pos.z = -40; d.b.pos.set(20, 30, 20); if (arms === 'sidearm') d.a.hand = 'pistol';
    hold(d, 5, { left, grab: true }); assert.ok(d.a.braceT >= 0); const ev = hold(d, 1, { left, grab: true, line: side });
    assert.equal(ev.some(e => e.type === 'deny' && e.why === 'Both hands are on it'), side === (left ? 1 : -1), `${arms} ${left} ${side}`); }
});

test('a change of hand in the middle of a swing or a stab waits until it is over', () => {
  for (const stab of [false, true]) { const d = duel({ at: 20 }); hold(d, 3, { guard: stab }); hold(d, 1, { guard: stab, thrust: stab, slash: true }); assert.ok(d.a.arc && !!d.a.arc.stab === stab);
    let n = 0; while (d.a.arc && n < 100) { assert.equal(d.a.lefty, false); hold(d, 1, { left: true }); n++; } assert.ok(n > 3 && n < 100); hold(d, 1, { left: true }); assert.equal(d.a.lefty, true); }
});

test('a command that does not say leaves the hand as it was, anything but true or false says nothing, and a soldier with no player is right-handed', () => {
  assert.equal(emptyCommand().left, null); for (const [v, want] of [[true, true], [false, false], [undefined, null], [1, null], ['yes', null], [{}, null]]) assert.equal(sanitizeCommand({ left: v }).left, want);
  const d = duel({ at: 20 }); hold(d, 1, { left: true }); hold(d, 5, {}); assert.equal(mainHand(d.a), -1); hold(d, 1, { left: false }); assert.equal(mainHand(d.a), 1);
  hold(d, 1, { left: true }); setPilotConnected(d.w, 0, false); step(d.w); assert.equal(d.a.lefty, false);
});

test('an Out left-hander whose player leaves keeps his arms where they were, and back in play the hand is the player\'s word, or the right with no player', () => {
  for (const stays of [false, true]) { const d = duel({ at: 20 }); hold(d, 1, { left: true }); freezePart(d.a, 'torso', d.b); assert.ok(d.a.full); hold(d, 1, { left: true });
    const arms = () => bodyCaps(d.a).slice(2, 4).flatMap(c => [c.a, c.b]).map(p => p.clone().sub(d.a.pos)), was = arms();
    if (!stays) setPilotConnected(d.w, 0, false); const over = { left: stays ? false : true }; hold(d, 2, over); assert.equal(d.a.lefty, true); arms().forEach((p, i) => assert.ok(p.distanceTo(was[i]) < 0.05, 'an arm moved ' + p.distanceTo(was[i])));
    let n = 0; while (d.a.full && n++ < 3600) hold(d, 1, over); assert.ok(!d.a.full, 'back in play'); hold(d, 1, over); assert.equal(d.a.lefty, false);
    if (stays) { hold(d, 1, { left: true }); assert.equal(d.a.lefty, true); } }
});

test('the other players\' pages are told who is left-handed, and see his swing where the rules have it', () => {
  const d = duel({ at: 20 }), m = createMirror(worldConfig(d.w)), send = () => applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(d.w)))); hold(d, 1, { left: true }); send(); const his = m.soldiers[d.a.id]; assert.equal(his.lefty, true); assert.equal(m.soldiers[d.b.id].lefty, false);
  hold(d, 6, { left: true, slash: true }); send(); const len = swordOf(d.w), r = bladePose(d.a, len, d.w.tick), s = bladePose(his, len, d.w.tick); assert.ok(r.tip.distanceTo(s.tip) < 0.01 && r.grip.distanceTo(s.grip) < 0.01); assert.ok(r.grip.x < d.a.pos.x, 'from his left shoulder');
  hold(d, 60, { left: false }); send(); assert.equal(his.lefty, false);
});

test('the strike cue reaches from a left-hander\'s own shoulder', () => {
  const cue = (m, left) => { const d = duel({ map: 'forest', at: 1.8, off: 0.6, m }); hold(d, 1, { left }); d.a.pos.set(0, 40, 0); d.b.pos.set(0.6 * m, 40, -1.8); d.a.vel.set(0, 0, 0); d.b.vel.set(0, 0, 0); const c = strikeCue(d.w, d.a); assert.equal(c.kind, 'foe'); return c.d; };
  near(cue(-1, true), cue(1, false), 'the gap'); assert.ok(Math.abs(cue(-1, false) - cue(1, false)) > 0.05);
});

test('a battle where nobody is left-handed hashes as one that never heard of it, and one with a left-hander does not', () => {
  const play = (left, strip) => { const d = duel(); for (let i = 0; i < 5; i++) hold(d, 30, { left, slash: true }); if (strip) for (const s of d.w.soldiers) delete s.lefty; return stateHash(d.w); };
  assert.equal(play(false), play(null)); assert.equal(play(null, true), play(null)); assert.notEqual(play(true), play(null));
});
