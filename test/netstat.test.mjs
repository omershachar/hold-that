// The network readout's numbers (src/client/netstat.js), from made-up arrivals: no socket, no page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeNetStat, noteRtt, noteSnap, noteJump, noteFrame, noteCmd, jitter, due, readStat, drawnBefore, jumpsAfter, NETSTAT_EVERY, TELEPORT } from '../src/client/netstat.js';

const v = (x, y, z) => ({ x, y, z });

test('a window reads as the fixed netstat message, every field a number', () => {
  const st = makeNetStat(0); noteRtt(st, 80); noteRtt(st, 100); noteRtt(st, 90);
  for (let t = 0; t <= 2000; t += 50) noteSnap(st, t); noteSnap(st, 2100 - 1); // the last one late
  for (let i = 0; i < 120; i++) noteFrame(st); for (let i = 0; i < 60; i++) noteCmd(st);
  noteJump(st, 0.2); noteJump(st, 0.6);
  const m = readStat(st, 2000);
  assert.deepEqual(Object.keys(m), ['t', 'rtt', 'jit', 'gap', 'gapMax', 'corr', 'corrMax', 'fps', 'hz']);
  assert.equal(m.t, 'netstat'); for (const k of Object.keys(m).slice(1)) assert.equal(typeof m[k], 'number', k);
  assert.equal(m.rtt, 90); assert.equal(m.jit, 15); assert.equal(m.gapMax, 99); assert.equal(m.corr, 0.4); assert.equal(m.corrMax, 0.6); assert.equal(m.fps, 60); assert.equal(m.hz, 30);
});
test('the jitter is the mean absolute change between round trips, zero with fewer than two', () => {
  assert.equal(jitter([]), 0); assert.equal(jitter([50]), 0); assert.equal(jitter([50, 70, 40]), 25);
});
test('reading starts a new window: counts clear, the last snapshot and the round trips stay', () => {
  const st = makeNetStat(0); noteRtt(st, 40); noteSnap(st, 1000); noteSnap(st, 1050); noteFrame(st); noteJump(st, 1);
  assert.equal(due(st, NETSTAT_EVERY - 1), false); assert.equal(due(st, NETSTAT_EVERY), true);
  readStat(st, 2000); assert.equal(due(st, 2000), false);
  noteSnap(st, 2100); const m = readStat(st, 4000);
  assert.equal(m.gap, 1050, 'the gap spans the windows'); assert.equal(m.corr, 0); assert.equal(m.fps, 0); assert.equal(m.rtt, 40);
});
test('a window with no snapshot shows the stall as its gap', () => {
  const st = makeNetStat(0); noteSnap(st, 500); readStat(st, 2000);
  const m = readStat(st, 4000); assert.equal(m.gap, 3500); assert.equal(m.gapMax, 3500);
});
test('the picture jump is how far a snapshot moves where another soldier is drawn; your own and teleports do not count', () => {
  const me = { pos: v(0, 0, 0), netPos: v(0, 0, 0), netVel: v(0, 0, 0), advT: 1 };
  const him = { pos: v(10, 0, 0), netPos: v(10, 0, 0), netVel: v(2, 0, 0), advT: 1 }; // drawn at 10, moving 2 m/s, last drawn 50 ms ago
  const gone = { pos: v(0, 5, 0), netPos: v(0, 5, 0), netVel: v(0, 0, 0), advT: 1 };
  const st = makeNetStat(0), soldiers = [me, him, gone], before = drawnBefore(soldiers, me, 1.05);
  assert.equal(before[0], null); assert.deepEqual(before[1], [10.1, 0, 0]);
  me.netPos = v(5, 0, 0); him.netPos = v(10.4, 0, 0); gone.netPos = v(0, 5 + TELEPORT + 1, 0);
  jumpsAfter(st, soldiers, before); const m = readStat(st, 2000);
  assert.ok(Math.abs(m.corr - 0.3) < 1e-9 && Math.abs(m.corrMax - 0.3) < 1e-9, `${m.corr} ${m.corrMax}`);
});
test('a soldier the mirror has not placed yet is left out', () => {
  const st = makeNetStat(0), s = [{ pos: v(0, 0, 0) }], b = drawnBefore(s, null, 1); assert.equal(b[0], null); jumpsAfter(st, s, b); assert.equal(readStat(st, 2000).corr, 0);
});
