// The real swing, an experiment behind TUNE.swing: a cut is a blade that sweeps an arc over time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, bladePose, swordOf, TUNE, ARC, STYLES, BLADE, GUARD } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const face = { aim: [0, 0, -1], q: [0, 1, 0, 0] };
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, face, extra); setCommand(w, 0, c); };
const frozen = s => Object.values(s.fr).some(Boolean);
// two suits with blades out in the middle of the cube, facing each other: `a` is the seat, looking down -z at `b`, still or flying at it at `fly` m/s
function duel(at = [0, 30, -2.6], fly = 0) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0] }); bind(w);
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, 30, 0); b.pos.set(...at); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; }
  b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; if (fly) a.vel.subVectors(b.pos, a.pos).setLength(fly); return { w, a, b };
}
// weightless, a bite freezes a part only with a flight behind it (ARC.fly): a slow pass, twice that
const PASS = 2 * ARC.fly;
// with the swing on, step until `type` happens (or `ticks` pass): the event and the tick it came on
function until(w, type, ticks = 40) { for (let i = 0; i < ticks; i++) { step(w); const e = drainEvents(w).find(x => x.type === type); if (e) return { e, tick: w.tick }; } return { e: null, tick: w.tick }; }
const swinging = fn => () => { const was = TUNE.swing; TUNE.swing = 1; try { fn(); } finally { TUNE.swing = was; } };

test('with the swing off, a cut still lands on the tick it is asked for', () => {
  assert.equal(TUNE.swing, 0, 'off by default'); const { w, a, b } = duel(undefined, PASS);
  cmd(w, { slash: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'cut' && e.id === b.id)); assert.ok(frozen(b)); assert.equal(a.arc, null);
});

test('with the swing on, a cut lands some ticks after the press and not on the press', swinging(() => {
  const { w, a, b } = duel(undefined, PASS); cmd(w, { slash: true }); step(w); const press = w.tick, ev = drainEvents(w);
  assert.ok(ev.some(e => e.type === 'slash' && e.arc) && !ev.some(e => e.type === 'cut'), 'the press only starts the blade'); assert.ok(a.arc && !frozen(b));
  const { e, tick } = until(w, 'cut'); assert.ok(e && e.id === b.id && e.by === a.id && !e.whip); assert.ok(tick > press + 2 && tick <= press + ARC.ticks, `landed ${tick - press} ticks later`);
  assert.ok(frozen(b)); assert.equal(a.arc, null, 'a swing ends on what it hits'); assert.ok(a.slashCd > 0 && a.slashCd <= ARC.cd);
}));

test('a body the arc of the blade never reaches is not hit', swinging(() => {
  const { w, a, b } = duel([0, 30, 2.6]); cmd(w, { slash: true }); let hit = false; // it is right behind the cutter
  for (let i = 0; i < ARC.ticks + 5; i++) { step(w); if (drainEvents(w).some(e => e.type === 'cut' || e.type === 'glance')) hit = true; }
  assert.equal(hit, false); assert.ok(!frozen(b)); assert.equal(a.arc, null, 'the swing ran out');
}));

test('the blade sweeps from the right of the look to the left with no keys, and the other way with the right key', swinging(() => {
  for (const [move, from] of [[[0, 0], 1], [[1, 0], -1]]) {
    const { w, a } = duel([0, 30, 40]); cmd(w, { slash: true, move }); step(w); const L = swordOf(w), p = bladePose(a, L), x0 = p.tip.x;
    assert.ok(Math.abs(p.grip.distanceTo(p.tip) - BLADE.reach) < 1e-9); assert.ok(x0 * from > 1, `starts at x ${x0}`);
    assert.ok(bladePose(a, L, w.tick).tip.distanceTo(p.tip) < 1e-9, 'the pose at a tick is the pose the rules had'); assert.ok(bladePose(a, L, w.tick + 0.5).tip.distanceTo(p.tip) > 0.1, 'and half a tick on it has moved');
    for (let i = 0; i < ARC.ticks - 1; i++) step(w); assert.ok(bladePose(a, L).tip.x * from < -1, 'and ends on the other side'); step(w); assert.equal(bladePose(a, L), null);
    assert.throws(() => bladePose(a), /required/, 'with no length it says so, and does not borrow another world\'s');
  }
}));

test('a fast pass reaches the strong band where a standing cut does not', swinging(() => {
  const standing = duel(); cmd(standing.w, { slash: true }); const s = until(standing.w, 'glance').e;
  assert.ok(s && s.speed >= ARC.weak, `standing: ${s && s.speed}`); assert.ok(!frozen(standing.b) && standing.b.staggerT > standing.w.time, 'it bites, and with no flight behind it only reels');
  const pass = duel([0, 30, -6]); pass.b.armor = 1; pass.a.vel.set(0, 0, -ARC.strong); cmd(pass.w, { slash: true }); const p = until(pass.w, 'cut').e;
  assert.ok(p && p.whip, `passing: ${p && p.speed}`); assert.equal(p.part, 'torso'); assert.ok(pass.b.full, 'no plate stops it');
}));

test('two swings that cross clash with nobody frozen', swinging(() => {
  const { w, a, b } = duel(); b.ai.cmd.move = [1, 0]; b.ai.cmd.slash = true; cmd(w, { slash: true }); // both blades come round the same side of the room
  let clash = null, cut = false; for (let i = 0; i < ARC.ticks + 5; i++) { step(w); for (const e of drainEvents(w)) { if (e.type === 'clash') clash = e; if (e.type === 'cut') cut = true; } }
  assert.ok(clash && clash.won === -1, 'an even clash'); assert.equal(cut, false); assert.ok(!frozen(a) && !frozen(b)); assert.ok(a.vel.z > 1 && b.vel.z < -1, 'both driven apart');
}));

test('a faster blade wins a clash: the slower swing ends and its owner is staggered', swinging(() => {
  const { w, a, b } = duel([1.2, 30, -2.6]); b.ai.cmd.move = [1, 0]; b.ai.cmd.slash = true; cmd(w, { slash: true }); // the blades meet near b's hand and far along a's
  const { e } = until(w, 'clash'); assert.ok(e && e.won === a.id, `won: ${e && e.won}`);
  assert.equal(b.arc, null); assert.ok(b.staggerT > w.time && b.slashCd >= GUARD.stagger - 1e-9); assert.ok(a.arc, 'the winner swings on'); assert.ok(!frozen(a) && !frozen(b));
}));

test('two suits that hit each other on the same tick are hit alike, whichever is stepped first', swinging(() => {
  const { w, a, b } = duel(); a.vel.set(0, 0, -PASS / 2); b.vel.set(0, 0, PASS / 2); b.ai.cmd.slash = true; cmd(w, { slash: true }); let cuts = []; // mirrored swings: each blade comes round its own side, the two closing
  for (let i = 0; i < ARC.ticks && !cuts.length; i++) { step(w); cuts = drainEvents(w).filter(e => e.type === 'cut'); }
  assert.equal(cuts.length, 2); assert.ok(Math.abs(cuts[0].speed - cuts[1].speed) < 1e-9, `${cuts[0].speed} and ${cuts[1].speed}`); assert.equal(cuts[0].part, cuts[1].part); assert.equal(cuts[0].froze, cuts[1].froze);
  assert.ok(Math.abs(a.vel.x + b.vel.x) < 1e-9 && Math.abs(a.vel.z + b.vel.z) < 1e-9, 'and shoved alike');
}));

test('a raised guard stops a swing: nobody freezes and the held guard stays up', swinging(() => {
  const { w, a, b } = duel(); b.ai.cmd.guard = true; run(w, 0.5); cmd(w, { slash: true }); const { e } = until(w, 'guard');
  assert.ok(e && e.kind === 'cut' && !e.keen); assert.ok(!frozen(b)); assert.equal(b.guard, true); assert.equal(a.arc, null); assert.ok(a.vel.z > 1 && b.vel.z < -1, 'both shoved apart');
}));

test('a guard raised just before the blade arrives parries the swing and staggers the cutter', swinging(() => {
  const { w, a, b } = duel(); cmd(w, { slash: true }); step(w); step(w); b.ai.cmd.guard = true; const { e } = until(w, 'guard');
  assert.ok(e && e.keen); assert.ok(!frozen(b)); assert.equal(b.guard, true); assert.ok(a.staggerT > w.time && a.slashCd >= GUARD.stagger - 1e-9);
}));

test('a touch too slow to bite only shoves, and does not trouble a guard', swinging(() => {
  for (const guard of [false, true]) {
    const { w, a, b } = duel([2, 30, -2.4]); b.vel.set(-18, 0, 0); b.ai.cmd.guard = guard; cmd(w, { slash: true }); let glance = null, other = false; // it is going the way the blade is, nearly as fast
    for (let i = 0; i < ARC.ticks + 2; i++) { step(w); for (const e of drainEvents(w)) { if (e.type === 'glance') glance = e; if (e.type === 'cut' || e.type === 'guard') other = true; } }
    assert.ok(glance && glance.id === b.id && glance.speed < ARC.weak, `glance: ${glance && glance.speed}`); assert.equal(other, false); assert.ok(!frozen(b)); assert.equal(b.guard, guard); assert.equal(a.arc, null);
  }
}));

test('a swing bites an enemy close enough to bump, where the blade first touches near the hand', swinging(() => {
  const { w, a, b } = duel([0, 30, -1.1]); a.vel.set(PASS, 0, 0); cmd(w, { slash: true }); const { e } = until(w, 'cut');
  assert.ok(e && e.id === b.id && e.speed >= ARC.weak, `speed: ${e && e.speed}`); assert.ok(frozen(b));
}));

test('a swing ends when the blade leaves the hand', swinging(() => {
  const { w, a, b } = duel(); cmd(w, { slash: true }); step(w); assert.ok(a.arc); cmd(w, { stow: true }); step(w); assert.equal(a.stowed, true); assert.equal(a.arc, null);
  run(w, 0.5); assert.ok(!frozen(b), 'and it cuts nothing after');
}));

test('a world with the swing on replays to the same state from the same seed and commands', swinging(() => {
  // (seed 12 since suits steady themselves: seed 1 then had one swing. Over 20 seeds 83 swings and 77 hits against 57 and 55, most of them in a handful of duels.)
  // (seed 1: seed 2's swings were all in one clinch, gone since a grip joins the suits at the hand)
  const once = () => { const w = createWorld({ map: 'steel', battle: 'duel', pilots: 0, seed: 12 }); let arcs = 0, hits = 0;
    run(w, 45, w => { for (const e of drainEvents(w)) { if (e.type === 'slash' && e.arc) arcs++; if (e.type === 'cut' || e.type === 'glance') hits++; } }); return [stateHash(w), arcs, hits]; };
  const [h1, n1, k1] = once(), [h2, n2, k2] = once(); assert.ok(n1 >= 3, `${n1} swings`); assert.ok(k1 > 0, 'at least one blade landed'); assert.equal(h1, h2); assert.equal(n1, n2); assert.equal(k1, k2);
}));

/* the fighting styles, and swings that chain */
// press, then step until the swing is over: every event on the way, and the ticks it took. `again`: press once more this many ticks in
function swing(d, style, again = -1) { const { w, a } = d, ev = []; a.style = style; cmd(w, { slash: true }); step(w); const t0 = w.tick; ev.push(...drainEvents(w)); const first = a.arc;
  while (a.arc === first && w.tick < t0 + 60) { if (w.tick - t0 + 1 === again) cmd(w, { slash: true }); step(w); ev.push(...drainEvents(w)); } return { ev, ticks: w.tick - t0, first }; }

test('the medium style is the swing as it was, and it is the style a soldier has', swinging(() => {
  assert.deepEqual(STYLES.medium, { ticks: 18, angle: 140, weight: 1, cd: 0.3, chain: 2, break: 0 }); assert.equal(ARC.weak, 5, 'the easier bite is the default');
  const d = duel([0, 30, 40]); assert.equal(d.a.style, 'medium'); const { ev, ticks, first } = swing(d, 'medium'), e = ev.find(x => x.type === 'slash');
  assert.equal(ticks, 18); assert.equal(e.ticks, 18); assert.equal(e.style, 'medium'); assert.equal(e.chain, 0); assert.ok(Math.abs(first.ang - 140 * Math.PI / 180) < 1e-12); assert.ok(Math.abs(d.a.slashCd - 0.3) < 1e-9);
}));

test('a fast swing ends sooner than a strong one, and a style changed in the middle of a swing changes nothing', swinging(() => {
  const fast = swing(duel([0, 30, 40]), 'fast').ticks, strong = swing(duel([0, 30, 40]), 'strong').ticks; assert.equal(fast, STYLES.fast.ticks); assert.equal(strong, STYLES.strong.ticks); assert.ok(fast < strong);
  const { w, a } = duel([0, 30, 40]); a.style = 'fast'; cmd(w, { slash: true }); step(w); a.style = 'strong'; for (let i = 0; i < STYLES.fast.ticks; i++) step(w); assert.equal(a.arc, null, 'it ended as the fast swing it was');
}));

test('at the same closing speed a strong swing bites where a fast one glances', swinging(() => {
  // the body goes the way the blade goes, so the blade closes on it slowly: at about 7 m/s for both styles (the speed in the event is that times the weight)
  const hit = (style, x, v) => { const d = duel([x, 30, -2.4]); d.b.vel.set(v, 0, 0); return swing(d, style).ev.find(e => e.type === 'cut' || e.type === 'glance'); };
  const f = hit('fast', 1, -20.5), s = hit('strong', 2, -12), rf = f.speed / STYLES.fast.weight, rs = s.speed / STYLES.strong.weight;
  assert.ok(Math.abs(rf - rs) < 0.5 && rs <= rf, `closing at ${rf} and ${rs}`); assert.equal(f.type, 'glance'); assert.equal(s.type, 'cut'); assert.ok(f.speed < ARC.weak && s.speed >= ARC.weak);
}));

test('a press late in a swing starts a second swing the moment the first ends, sweeping back the other way', swinging(() => {
  const d = duel([0, 30, 40]), { w, a } = d, { ev, first } = swing(d, 'medium', 12), sl = ev.filter(e => e.type === 'slash');
  assert.equal(sl.length, 2); assert.equal(sl[1].chain, 1); assert.ok(a.arc && a.arc !== first && a.arc.t0 === w.tick, 'no wait between the two'); assert.ok(sl[0].sweep[0] * sl[1].sweep[0] < -0.99, 'the backswing');
  cmd(w, { slash: true, move: [0, 1] }); for (let i = 0; i < 12; i++) step(w); cmd(w, { slash: true }); for (let i = 0; i < 6; i++) step(w); // medium chains two: a third press is not remembered
  assert.equal(a.arc, null); assert.ok(Math.abs(a.slashCd - (STYLES.medium.cd + ARC.chainRec)) < 1e-9, 'and the wait after a chain is longer'); assert.equal(drainEvents(w).filter(e => e.type === 'slash').length, 0);
}));

test('a press early in a swing that misses is forgotten', swinging(() => {
  const d = duel([0, 30, 40]), { ev } = swing(d, 'medium', 4); assert.equal(ev.filter(e => e.type === 'slash').length, 1); assert.equal(d.a.arc, null); assert.ok(d.a.slashCd > 0);
}));

test('a fast swing chains three and a strong swing does not chain', swinging(() => {
  const s = duel([0, 30, 40]); assert.equal(swing(s, 'strong', 25).ev.filter(e => e.type === 'slash').length, 1); assert.equal(s.a.arc, null);
  const f = duel([0, 30, 40]); let n = swing(f, 'fast', 8).ev.filter(e => e.type === 'slash').length; for (let i = 0; i < 60; i++) { cmd(f.w, { slash: true }); step(f.w); n += drainEvents(f.w).filter(e => e.type === 'slash').length; if (!f.a.arc) break; } // pressing on every tick
  assert.equal(n, 3); assert.equal(f.a.arc, null);
}));

test('a swing that lands or is stopped by a plain guard chains, and a parried swing does not', swinging(() => {
  const land = duel([-1.6, 30, -1.8], PASS), l = swing(land, 'medium', 8); assert.ok(l.ev.some(e => e.type === 'cut')); assert.ok(l.ticks < 18 && land.a.arc && land.a.arc.n === 1, 'the hit ended the first and the second began');
  for (const early of [0.5, 0]) { const d = duel([-1.6, 30, -1.8], PASS); d.b.ai.cmd.guard = true; run(d.w, early); const { ev } = swing(d, 'medium', 8);
    assert.ok(ev.some(e => e.type === 'guard' && e.keen === !early), 'the guard met it'); assert.equal(ev.filter(e => e.type === 'slash').length, early ? 2 : 1); assert.equal(!!d.a.arc, !!early); }
}));

test('a press early in a swing that then lands starts a second swing', swinging(() => {
  const d = duel([-1.6, 30, -1.8], PASS), { ev, ticks } = swing(d, 'medium', 2); assert.ok(2 < ARC.chainFrom * ARC.ticks, 'the press was early'); assert.ok(ev.some(e => e.type === 'cut') && ticks < 18);
  assert.equal(ev.filter(e => e.type === 'slash').length, 2); assert.ok(d.a.arc && d.a.arc.n === 1 && d.a.arc.t0 === d.w.tick, 'with no wait');
}));

test('a press just after a swing lands starts the next within the grace, and not after it', swinging(() => {
  const grace = Math.round(ARC.grace * 60); assert.ok(ARC.grace < STYLES.medium.cd, 'the wait outlasts the grace');
  for (const [wait, chains] of [[grace - 3, true], [grace + 3, false]]) { const d = duel([-1.6, 30, -1.8], PASS), { w, a } = d; assert.ok(swing(d, 'medium').ev.some(e => e.type === 'cut')); assert.equal(a.arc, null);
    for (let i = 0; i < wait; i++) step(w); drainEvents(w); cmd(w, { slash: true }); step(w); const e = drainEvents(w).find(x => x.type === 'slash');
    assert.equal(!!a.arc, chains, `${wait} ticks after`); if (chains) { assert.equal(e.chain, 1); assert.equal(a.arc.n, 1); } }
}));

test('a strong swing that lands still does not chain, pressed early or just after', swinging(() => {
  const d = duel(undefined, PASS), { w, a } = d, { ev } = swing(d, 'strong', 2); assert.ok(ev.some(e => e.type === 'cut')); assert.equal(ev.filter(e => e.type === 'slash').length, 1); assert.equal(a.arc, null);
  step(w); cmd(w, { slash: true }); step(w); assert.equal(a.arc, null);
}));

test('a strong swing on a slow pass freezes a limb and not the whole suit', swinging(() => {
  const d = duel(undefined, PASS), e = swing(d, 'strong').ev.find(x => x.type === 'cut'); assert.ok(e && !e.whip && e.speed > 25, `heavy as it lands: ${e && e.speed}`); assert.ok(frozen(d.b) && !d.b.full);
}));

test('a strong swing into a plain guard drops the guard and staggers its holder with nobody frozen', swinging(() => {
  const d = duel(), { a, b, w } = d; b.ai.cmd.guard = true; run(w, 0.5); const { ev } = swing(d, 'strong'), st = ev.find(e => e.type === 'stagger');
  assert.ok(ev.some(e => e.type === 'guard' && !e.keen) && !ev.some(e => e.type === 'cut')); assert.ok(st && st.id === b.id && st.by === a.id); assert.equal(b.guard, false); assert.ok(b.staggerT > w.time && a.staggerT < w.time); assert.ok(!frozen(a) && !frozen(b));
  const m = duel(); m.b.ai.cmd.guard = true; run(m.w, 0.5); assert.ok(!swing(m, 'medium').ev.some(e => e.type === 'stagger'), 'a medium swing only knocks the guard down'); assert.ok(m.b.staggerT < m.w.time);
}));

test('a strong swing into a parry staggers the cutter', swinging(() => {
  const d = duel(), { a, b, w } = d; b.ai.cmd.guard = true; const { ev } = swing(d, 'strong');
  assert.ok(ev.some(e => e.type === 'guard' && e.keen) && !ev.some(e => e.type === 'stagger')); assert.equal(b.guard, true); assert.ok(a.staggerT > w.time && b.staggerT < w.time); assert.ok(!frozen(b));
}));

/* three in the room: what a tick with more than one meeting, or more than one hit, must not depend on */
// the seat `a` and two enemies `b` and `c` with blades out, each at its place; everyone else is parked
function trio(pa, pb, pc) {
  const w = createWorld({ map: 'steel', battle: 'tdm', seats: [0] }); bind(w); const a = w.pilots[0].soldier, [b, c] = w.soldiers.filter(s => s.army.side !== a.army.side);
  for (const s of w.soldiers) { s.dormant = true; s.pos.set(40, 5 + s.id * 2, 40); }
  for (const [s, at] of [[a, pa], [b, pb], [c, pc]]) { s.dormant = false; s.pos.set(...at); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.blade = true; s.hand = 'blade'; }
  for (const s of [b, c]) { s.ai.think = 1e9; s.ai.cmd = emptyCommand(); } return { w, a, b, c };
}
const bot = (s, q, aim, extra) => Object.assign(s.ai.cmd, { q, aim }, extra);

test('a blade that meets two others on the same tick ends once and nothing breaks', swinging(() => {
  // the seat and b face each other and c hangs over the middle looking down: b's blade meets the seat's and c's at once, both even
  const { w, a, b, c } = trio([0, 30, 0], [0, 30, -2.6], [0, 31.5, -1.3]); bot(b, [0, 0, 0, 1], [0, 0, 1], { slash: true, move: [1, 0] }); bot(c, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], [0, -1, 0], { slash: true }); cmd(w, { slash: true });
  let both = null; for (let i = 0; i < 20 && !both; i++) { step(w); const ev = drainEvents(w).filter(e => e.type === 'clash'); if (ev.length >= 2) both = ev; }
  assert.ok(both && both.every(e => e.won === -1 && (e.a === b.id || e.b === b.id)), 'b met two blades in one tick'); assert.equal(b.arc, null); assert.ok(b.slashCd > 0); assert.ok(!frozen(a) && !frozen(b) && !frozen(c));
}));

test('two swings into one guard on the same tick are both stopped, whichever soldier is first', swinging(() => {
  // the seat and b are side by side and sweep inward, mirrored, into c, who has had its guard up a while
  const { w, a, b, c } = trio([-1.2, 30, 0], [1.2, 30, 0], [0, 30, -2.4]); bot(b, [0, 1, 0, 0], [0, 0, -1], {}); bot(c, [0, 0, 0, 1], [0, 0, 1], { guard: true }); run(w, 0.5); assert.ok(c.guard);
  b.ai.cmd.slash = true; cmd(w, { slash: true, move: [1, 0] }); let ev = []; for (let i = 0; i < 20 && !ev.length; i++) { step(w); ev = drainEvents(w).filter(e => e.type === 'guard' || e.type === 'cut' || e.type === 'glance'); }
  assert.deepEqual(ev.map(e => e.type), ['guard', 'guard']); assert.deepEqual(ev.map(e => e.by).sort(), [a.id, b.id].sort()); assert.ok(!frozen(c)); assert.equal(a.arc, null); assert.equal(b.arc, null);
}));

test('a staggered soldier cannot start a swing', swinging(() => {
  const { w, a } = duel([0, 30, 40]); a.staggerT = w.time + 0.2; cmd(w, { slash: true }); step(w); assert.equal(a.arc, null); assert.ok(!drainEvents(w).some(e => e.type === 'slash'));
  run(w, 0.25); cmd(w, { slash: true }); step(w); assert.ok(a.arc, 'and can when it is over');
}));

/* the guard with the swing on: one rule, where it lands */
test('a sideways sweep that lands on the chest of a guarding suit is stopped, and the same sweep landing on its back is not', swinging(() => {
  for (const [aim, stopped] of [[[0, 0, 1], true], [[0, 0, -1], false]]) for (const move of [[1, 0], [-1, 0], [0, 1]]) { // b looks at the cutter, then away from it
    const d = duel(); d.b.ai.cmd.aim = aim; d.b.ai.cmd.guard = true; run(d.w, 0.5); d.a.vel.set(0, 0, -PASS); d.a.style = 'medium'; cmd(d.w, { slash: true, move }); let e = null; for (let i = 0; i < 20 && !e; i++) { step(d.w); e = drainEvents(d.w).find(x => x.type === 'guard' || x.type === 'cut'); }
    assert.equal(e && e.type, stopped ? 'guard' : 'cut', `sweep ${move}, looking ${aim}`); assert.equal(frozen(d.b), !stopped);
  }
}));

test('a swing made while closing on a guard is stopped like one made standing: the arc alone never makes a whip', swinging(() => {
  const d = duel([0, 30, -3.4]); d.b.ai.cmd.guard = true; run(d.w, 0.5); d.a.vel.set(0, 0, -6); const { ev } = swing(d, 'fast');
  assert.ok(ev.some(e => e.type === 'guard') && !ev.some(e => e.type === 'cut')); assert.ok(!frozen(d.b));
}));

test('a held guard stops all three swings of a fast chain', swinging(() => {
  const { w, a, b } = duel(); b.ai.cmd.guard = true; run(w, 0.5); a.style = 'fast'; let guards = 0, swings = 0, cut = false;
  for (let i = 0; i < 45; i++) { a.pos.set(0, 30, 0); b.pos.set(0, 30, -2.6); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0); if (swings < 3) cmd(w, { slash: true }); step(w); // held where they are: the shove of a block would part them
    for (const e of drainEvents(w)) { if (e.type === 'slash') swings++; if (e.type === 'guard') guards++; if (e.type === 'cut') cut = true; } }
  assert.equal(swings, 3); assert.equal(guards, 3); assert.equal(cut, false); assert.equal(b.guard, true); assert.ok(!frozen(b));
}));

test('a guard raised during your own swing goes up when the swing ends, before the wait after it is over', swinging(() => {
  const { w, a } = duel([0, 30, 40]); cmd(w, { slash: true }); step(w); cmd(w, { guard: true }); step(w); assert.ok(a.arc && !a.guard, 'the swing goes on');
  while (a.arc) step(w); step(w); assert.equal(a.guard, true); assert.ok(a.slashCd > 0.2);
}));
