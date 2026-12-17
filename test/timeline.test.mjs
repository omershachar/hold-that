// Jump in: a player put into any soldier of a battle of bots, and the timeline that makes (src/lab/timeline.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { newLine, branch, touch, handsAt, keepLine, playLine, shorten, spans } from '../src/lab/timeline.js';
import { newRecording, recordBattle, I } from '../src/lab/record.js';
import { shortOf } from '../src/lab/reasons.js';
const { createWorld, step, stateHash, jumpIn, jumpOut, GHOST, emptyCommand, setCommand, isActive } = sim;
const L = { level: 1, preset: 'gate', doctrine: 'line' }, cfg = { battle: 0, pilots: 0, seed: 514, minds: [{ ...L, mind: 'new' }, { ...L, mind: 'old' }] };
// somebody plays a line on from its last act for some seconds, as the page does: it builds the battle up to there, gives commands, and leaves
const play = (line, secs, give = () => { }) => {
  const w = createWorld({ ...line.cfg, own: true }), past = { ...line, acts: line.acts.slice(0, -1) }, [tick, id] = line.acts.at(-1), feed = playLine(sim, past); while (w.tick < tick) { feed(w); step(w); } for (const [t, ops] of past.ops) if (t === tick) sim.applyOps(w, ops);
  const p = jumpIn(w, id), K = keepLine(sim, line); for (let i = 0; i < secs * 60; i++) { const c = emptyCommand(); if (give(c, i, w, p) !== false) setCommand(w, 0, shorten(c)); K.keep(w); step(w); } K.leave(w); jumpOut(w); return w;
};
const busy = (c, i) => { c.aim = [Math.sin(i / 50), 0.1, -Math.cos(i / 50)]; c.fire = i % 40 === 0; c.move = [0, i % 90 < 45 ? 1 : 0]; c.grab = i > 100; if (i === 30) c.push = { dir: [0, 0.6, 0.8], power: 0.9 }; if (i > 200 && i < 220) return false; };

test('a battle of your own can be joined in any body of either side, and its commanders stay', () => {
  for (const id of [12, 60]) { const w = createWorld({ ...cfg, own: true }); for (let i = 0; i < 300; i++) step(w); const p = jumpIn(w, id); assert.equal(p.soldier, w.soldiers[id]); assert.equal(p.side, w.soldiers[id].army.side); assert.deepEqual(w.armies.map(a => a.commander), ['ai', 'ai']); assert.ok(p.army.orders);
    jumpOut(w); assert.equal(w.soldiers[id].pilot, null); for (let i = 0; i < 120; i++) step(w); }
  const w = createWorld(cfg); assert.equal(jumpIn(w, 12), null, 'not in a room that is not your own'); assert.equal(jumpIn(createWorld({ ...cfg, own: true }), 999), null);
});
test('what somebody played comes back the same in the lab, to the hash, and the bots fight on after him', () => {
  for (const [c, id] of [[cfg, 12], [cfg, 55], [{ battle: 'tdm', pilots: 0, seed: 9, minds: cfg.minds }, 2]]) {
    const line = branch(newLine(c), 480, id); play(line, 8, busy); const r = recordBattle(sim, c, { most: 25, line }); assert.equal(r.same, true); assert.ok(r.time > 20);
    assert.equal(r.you[79], -1); assert.equal(r.you[90], id); assert.equal(shortOf(r.i[90][id * I + 2]), 'You'); assert.equal(r.you.at(-1), -1);
    const alone = recordBattle(sim, c, { most: 25 }); assert.deepEqual([...r.f[80]], [...alone.f[80]], 'one battle up to there'); assert.notEqual(stateHash(r.w), stateHash(alone.w), 'and another from there on'); }
});
test('a timeline can be left for another one, in another body, and both stay', () => {
  const a = branch(newLine(cfg), 480, 12); play(a, 6, busy); const kept = JSON.stringify(a), b = branch(a, 660, 70); play(b, 4, busy); assert.equal(JSON.stringify(a), kept);
  const r = recordBattle(sim, cfg, { most: 20, line: b }); assert.equal(r.same, true); assert.equal(r.you[100], 12); assert.equal(r.you[115], 70); assert.deepEqual(spans(b), [{ from: 480, id: 12, to: 660 }, { from: 660, id: 70, to: 900 }]);
  assert.equal(recordBattle(sim, cfg, { most: 16, line: a }).same, true);
});
test('a ghost\'s doings, and a battle he left standing still, are in the timeline too', () => {
  const line = branch(newLine(cfg), 480, 12); play(line, 6, (c, i) => { if (i === 10) c.sbx = [{ op: 'set', id: 12, ice: 'torso' }]; if (i === 60) c.sbx = [{ op: 'ghost', into: null }]; if (i > 80 && i < 160) c.sbx = [{ op: 'hand', id: 50, to: [0, 5, 0] }]; if (i === 200) c.sbx = [{ op: 'ghost', into: 51 }]; if (i === 300) c.sbx = [{ op: 'still', on: true }]; });
  const r = newRecording(sim, cfg, { most: 20, line }); r.run(); assert.equal(r.same, true); assert.equal(r.you[110], -1); assert.equal(r.you[120], 51); assert.ok(!r.w.still); assert.ok(r.w.soldiers.some((s, i) => Math.abs(r.f.at(-1)[i * 6] - r.f.at(-20)[i * 6]) > 1), 'they move again');
});
test('a hand from outside moves, throws and freezes somebody at a second, and everything before it stays as it was', () => {
  const at = 480, a = touch(newLine(cfg), at, [{ op: 'set', id: 12, at: [0, 4, 0], vel: [0, 9, 0] }]); assert.deepEqual(a.acts, []); assert.ok(handsAt(a, at)); assert.ok(!handsAt(a, at + 6)); assert.ok(!handsAt(null, at));
  const b = touch(a, at, [{ op: 'set', id: 50, ice: 'torso' }]), alone = recordBattle(sim, cfg, { most: 12 }), r = recordBattle(sim, cfg, { most: 12, line: b }); assert.equal(b.ops.length, 2);
  assert.deepEqual([...r.f[79]], [...alone.f[79]]); assert.equal(r.f[80][12 * 6 + 1], 4, 'there in the picture of that second'); const y = r.f[81][12 * 6 + 1]; assert.ok(y > 4.5 && y < 8, String(y)); /* (he may kick off a star on the way) */ assert.ok(r.i[80][50 * I] & 2, 'frozen');
  const played = branch(b, at, 30); play(played, 3, busy); const p = recordBattle(sim, cfg, { most: 14, line: played }); assert.equal(p.same, true, 'somebody who jumps in on that very tick finds it done'); assert.ok(p.i[81][50 * I] & 2);
  const cut = touch(played, 540, [{ op: 'set', id: 3, ice: 'legs' }]); assert.deepEqual(cut.acts, [[480, 30], [540, null]]); assert.equal(recordBattle(sim, cfg, { most: 12, line: cut }).you[100], -1);
});
test('a ghost with no body of his own comes in, moves somebody, enters a body, and it all replays', () => {
  const line = branch(newLine(cfg), 480, GHOST), w = play(line, 4, (c, i) => { if (i > 10 && i < 60) c.sbx = [{ op: 'hand', id: 50, to: [0, 5, 0] }]; if (i === 120) c.sbx = [{ op: 'ghost', into: 51 }]; }); assert.equal(w.soldiers[0].ai.why !== undefined, true);
  const r = recordBattle(sim, cfg, { most: 14, line }); assert.equal(r.same, true); assert.equal(r.you[90], -1); assert.equal(r.you[110], 51);
});
test('a minute of play is small', () => { const line = branch(newLine(cfg), 60, 12); play(line, 20, busy); assert.ok(JSON.stringify(line).length < 250e3, String(JSON.stringify(line).length)); });
