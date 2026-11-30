// The real swing, an experiment behind TUNE.swing: a cut is a blade that sweeps an arc over time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, bladePose, TUNE, ARC, BLADE, GUARD } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const face = { aim: [0, 0, -1], q: [0, 1, 0, 0] };
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, face, extra); setCommand(w, 0, c); };
const frozen = s => Object.values(s.fr).some(Boolean);
// two suits with blades out in the middle of the cube, facing each other: `a` is the seat, looking down -z at `b`
function duel(at = [0, 30, -2.6]) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0] }); bind(w);
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, 30, 0); b.pos.set(...at); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; }
  b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; return { w, a, b };
}
// with the swing on, step until `type` happens (or `ticks` pass): the event and the tick it came on
function until(w, type, ticks = 40) { for (let i = 0; i < ticks; i++) { step(w); const e = drainEvents(w).find(x => x.type === type); if (e) return { e, tick: w.tick }; } return { e: null, tick: w.tick }; }
const swinging = fn => () => { const was = TUNE.swing; TUNE.swing = 1; try { fn(); } finally { TUNE.swing = was; } };

test('with the swing off, a cut still lands on the tick it is asked for', () => {
  assert.equal(TUNE.swing, 0, 'off by default'); const { w, a, b } = duel();
  cmd(w, { slash: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'cut' && e.id === b.id)); assert.ok(frozen(b)); assert.equal(a.arc, null);
});

test('with the swing on, a cut lands some ticks after the press and not on the press', swinging(() => {
  const { w, a, b } = duel(); cmd(w, { slash: true }); step(w); const press = w.tick, ev = drainEvents(w);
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
    const { w, a } = duel([0, 30, 40]); cmd(w, { slash: true, move }); step(w); const p = bladePose(a), x0 = p.tip.x;
    assert.ok(Math.abs(p.grip.distanceTo(p.tip) - BLADE.reach) < 1e-9); assert.ok(x0 * from > 1, `starts at x ${x0}`);
    assert.ok(bladePose(a, w.tick).tip.distanceTo(p.tip) < 1e-9, 'the pose at a tick is the pose the rules had'); assert.ok(bladePose(a, w.tick + 0.5).tip.distanceTo(p.tip) > 0.1, 'and half a tick on it has moved');
    for (let i = 0; i < ARC.ticks - 1; i++) step(w); assert.ok(bladePose(a).tip.x * from < -1, 'and ends on the other side'); step(w); assert.equal(bladePose(a), null);
  }
}));

test('a fast pass reaches the strong band where a standing cut does not', swinging(() => {
  const standing = duel(); cmd(standing.w, { slash: true }); const s = until(standing.w, 'cut').e;
  assert.ok(s && !s.whip && s.speed >= ARC.weak && s.speed < ARC.strong, `standing: ${s && s.speed}`);
  const pass = duel([0, 30, -6]); pass.b.armor = 1; pass.a.vel.set(0, 0, -16); cmd(pass.w, { slash: true }); const p = until(pass.w, 'cut').e;
  assert.ok(p && p.whip && p.speed >= ARC.strong, `passing: ${p && p.speed}`); assert.equal(p.part, 'torso'); assert.ok(pass.b.full, 'no plate stops it');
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
  const { w, a, b } = duel(); b.ai.cmd.slash = true; cmd(w, { slash: true }); let cuts = []; // mirrored swings: each blade comes round its own side
  for (let i = 0; i < ARC.ticks && !cuts.length; i++) { step(w); cuts = drainEvents(w).filter(e => e.type === 'cut'); }
  assert.equal(cuts.length, 2); assert.ok(Math.abs(cuts[0].speed - cuts[1].speed) < 1e-9, `${cuts[0].speed} and ${cuts[1].speed}`); assert.equal(cuts[0].part, cuts[1].part); assert.equal(cuts[0].froze, cuts[1].froze);
  assert.ok(Math.abs(a.vel.x + b.vel.x) < 1e-9 && Math.abs(a.vel.z + b.vel.z) < 1e-9, 'and shoved alike');
}));

test('a raised guard stops a swing: nobody freezes and the guard is knocked down', swinging(() => {
  const { w, a, b } = duel(); b.ai.cmd.guard = true; run(w, 0.5); cmd(w, { slash: true }); const { e } = until(w, 'guard');
  assert.ok(e && e.kind === 'cut' && !e.keen); assert.ok(!frozen(b)); assert.equal(b.guard, false); assert.equal(a.arc, null); assert.ok(a.vel.z > 1 && b.vel.z < -1, 'both shoved apart');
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
  const { w, b } = duel([0, 30, -1.1]); cmd(w, { slash: true }); const { e } = until(w, 'cut');
  assert.ok(e && e.id === b.id && e.speed >= ARC.weak, `speed: ${e && e.speed}`); assert.ok(frozen(b));
}));

test('a swing ends when the blade leaves the hand', swinging(() => {
  const { w, a, b } = duel(); cmd(w, { slash: true }); step(w); assert.ok(a.arc); cmd(w, { stow: true }); step(w); assert.equal(a.stowed, true); assert.equal(a.arc, null);
  run(w, 0.5); assert.ok(!frozen(b), 'and it cuts nothing after');
}));

test('a world with the swing on replays to the same state from the same seed and commands', swinging(() => {
  const once = () => { const w = createWorld({ map: 'steel', battle: 'duel', pilots: 0, seed: 1 }); let arcs = 0, hits = 0;
    run(w, 45, w => { for (const e of drainEvents(w)) { if (e.type === 'slash' && e.arc) arcs++; if (e.type === 'cut' || e.type === 'glance') hits++; } }); return [stateHash(w), arcs, hits]; };
  const [h1, n1, k1] = once(), [h2, n2, k2] = once(); assert.ok(n1 > 5, `${n1} swings`); assert.ok(k1 > 0, 'at least one blade landed'); assert.equal(h1, h2); assert.equal(n1, n2); assert.equal(k1, k2);
}));
