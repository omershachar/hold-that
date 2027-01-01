import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playScene, createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, writeWorld, readWorld, vinesOf, vineNear, vineHangs, pickAnchor, bind, applyOps, GREAT, VINE, R } from '../src/sim/index.js';
import { brinkStep } from '../src/sim/brink.js';

const city = () => { const w = playScene('sharedcity'); for (let i = 0; i < 70; i++) step(w); drainEvents(w); return w; };
const go = (w, cmd, ticks, each) => { for (let i = 0; i < ticks; i++) { for (const k of [0, 1, 2]) setCommand(w, k, k ? emptyCommand() : { ...emptyCommand(), ...cmd }); step(w); drainEvents(w); if (each) each(w.pilots[0].soldier); } return w.pilots[0].soldier; };
const put = (w, x, y, z, vel = [0, 0, 0]) => { const s = w.pilots[0].soldier; s.pos.set(x, y, z); s.vel.set(...vel); return s; };

test('vines hang all over the Great Tree, free of every box, and a row of them can be swung along from the ground to the top', () => {
  const w = city(), L = vinesOf(w); assert.ok(L.length > 60, `${L.length} vines`); assert.equal(vinesOf(createWorld({ battle: 'duel', map: 'opencity', brink: true, seed: 11 })).length, 0);
  for (const v of L) assert.ok(!w.stars.some(b => b.min.x < v.x + 0.3 && b.max.x > v.x - 0.3 && b.min.z < v.z + 0.3 && b.max.z > v.z - 0.3 && b.min.y < v.y - 0.1 && b.max.y > v.end), JSON.stringify(v));
  const low = L.filter(v => v.end < GREAT.floor + 3); assert.ok(low.length >= 3, `${low.length} reach down to one who stands on the ground`);
  for (let h = GREAT.floor + 30; h < GREAT.floor + 330; h += 40) assert.ok(L.filter(v => v.y > h && v.y < h + 40).length >= 3, `vines at ${h}`);
});

test('a rope key with a vine in reach takes it wherever he looks; he swings on it, and letting the key go lets him fly', () => {
  const w = city(), L = vinesOf(w), i = L.findIndex(v => v.end > GREAT.floor + 60 && v.y - v.end > 30), v = L[i]; let s = put(w, v.x + 1, v.end + 6, v.z, [0, 0, 0]); assert.equal(vineNear(w, s), i);
  s = go(w, { line: 1, aim: [0, -1, 0] }, 3); assert.ok(s.line, 'a rope'); assert.equal(s.line.vine, i); assert.deepEqual(s.line.at.toArray(), [v.x, v.y, v.z]); s.vel.set(0, 0, 12);
  let far = 0, low = Infinity; s = go(w, { line: 1, aim: [0, 0, 1] }, 240, s => { far = Math.max(far, Math.hypot(s.pos.x - v.x, s.pos.z - v.z)); low = Math.min(low, s.pos.y); assert.ok(s.line, 'he holds it'); }); assert.ok(far > 6, `he swung ${far} m out`); assert.ok(low > v.end - 3, 'and did not slide off its end');
  s = go(w, { line: 0 }, 2); assert.equal(s.line, null);
});

test('he stands under a low vine, takes it and climbs it with W', () => {
  const w = city(), v = vinesOf(w).find(v => v.end < GREAT.floor + 3), s = put(w, v.x + 0.8, GREAT.floor + R + 0.05, v.z); go(w, {}, 20); assert.ok(vineNear(w, s) >= 0); const y = s.pos.y; go(w, { line: 1, move: [0, 1], aim: [0, 0.6, 0.8] }, 120); assert.ok(s.line && s.pos.y > y + 8, `up ${s.pos.y - y} m`);
});

test('with no vine in reach a rope goes where he looks, as ever', () => {
  const w = city(), s = put(w, GREAT.tree.at[0] + 60, GREAT.floor + R + 0.05, GREAT.tree.at[1] + 90); go(w, {}, 10); if (vineNear(w, s) >= 0) s.pos.x += 6; go(w, { line: 1, aim: [-0.55, 0.3, -0.78] }, 2); assert.ok(!s.line || s.line.vine === undefined);
});

test('who swings on a vine is the same in a world written down and read', () => {
  const a = city(), v = vinesOf(a).find(v => v.end > GREAT.floor + 60); put(a, v.x + 1, v.end + 5, v.z, [3, 0, 6]); go(a, { line: 1 }, 30); assert.ok(a.pilots[0].soldier.line); delete a.ways; const b = playScene('sharedcity'); readWorld(b, writeWorld(a)); assert.equal(b.pilots[0].soldier.line.vine, a.pilots[0].soldier.line.vine); for (const w of [a, b]) go(w, { line: 1, move: [0, 1] }, 200); assert.equal(stateHash(a), stateHash(b));
});

// two vines a body can have in reach at once do not hang in every tree, so he is put by the second while he holds the first
test('with a vine in one hand the other takes the next one, and with none in reach it throws a rope', () => {
  const w = city(), L = vinesOf(w), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); let i = -1, j = -1; for (let a = 0; a < L.length; a++) for (let b = 0; b < L.length; b++) if (a !== b && L[a].end > GREAT.floor + 40 && far(L[a], L[b]) < (i < 0 ? 30 : far(L[i], L[j])) && Math.min(L[a].y, L[b].y) - Math.max(L[a].end, L[b].end) > 12) { i = a; j = b; }
  assert.ok(i >= 0); const a = L[i], b = L[j], h = Math.max(a.end, b.end) + 2; put(w, a.x, h, a.z); let s = go(w, { line: 1, aim: [1, 0, 0] }, 2); assert.equal(s.line.vine, i); bind(w);
  assert.notEqual(vineNear(w, s), i, 'the one he has is no longer one to take'); const p = pickAnchor(s, w, 0, -1); assert.ok(!p || p.vine !== i, 'nor what the mark shows');
  put(w, b.x + (a.x - b.x) * 0.1, h, b.z + (a.z - b.z) * 0.1); s.line.r = s.pos.distanceTo(s.line.at); assert.equal(vineNear(w, s), j); const q = pickAnchor(s, w, 0, -1); assert.equal(q.vine, j); assert.ok(q.dist > 5 && q.dist < 60, `its distance: ${q.dist}`);
  s = go(w, { line: 2, aim: [1, 0, 0] }, 2); assert.deepEqual([s.line.vine, s.line2 && s.line2.vine].sort(), [i, j].sort(), 'one in each hand'); s = go(w, { line: -1, aim: [1, 0, 0] }, 2); assert.equal(s.line.vine, j, 'and the first let go');
});

test('S goes down a vine to its end and no farther', () => {
  const w = city(), L = vinesOf(w), i = L.findIndex(v => v.end > GREAT.floor + 60 && v.y - v.end < 30), v = L[i]; put(w, v.x + 0.5, v.y - 9, v.z); let low = Infinity; const s = go(w, { line: 1, move: [0, -1], aim: [0, 0, 1] }, 900, s => { low = Math.min(low, s.pos.y); });
  assert.ok(s.line && s.line.vine === i, 'he still has it'); assert.ok(low < v.end + 3, `down to ${low - v.end} m over its end`); assert.ok(low > v.end - 1, `${v.end - low} m past its end`);
});

test('a bough taken away takes its vines along, and who was on one is in the air', () => {
  const w = city(), L = vinesOf(w), i = L.findIndex(v => v.end > GREAT.floor + 60), v = L[i], b = w.stars[w.greatAt + v.box]; assert.equal(b.part, 'greatbough'); assert.ok(L.every(v => { const b = w.stars[w.greatAt + v.box]; return b.min.y < v.y && b.max.y > v.y && Math.abs(v.x - b.c.x) <= b.h.x + VINE.off + 0.01 && Math.abs(v.z - b.c.z) <= b.h.z + VINE.off + 0.01; }), 'each hangs from its own');
  put(w, v.x, v.end + 6, v.z); let s = go(w, { line: 1, aim: [0, 0, 1] }, 2); assert.equal(s.line.vine, i); bind(w); applyOps(w, [{ op: 'box', at: [v.x, b.c.y, v.z], r: VINE.off + 0.3 }]); assert.equal(s.line, null); assert.equal(vineHangs(w, v), false); assert.notEqual(vineNear(w, s), i);
});

test('a policeman is held back at the edges of the land of the Great Tree, and not where the city joins it', () => {
  const w = city(), s = w.pilots[1].soldier, [x1, zm] = [GREAT.x[1], (GREAT.z[0] + GREAT.z[1]) / 2], y = GREAT.floor + R + 0.05, was = s.pilot, keep = (x, z, vel) => { s.pilot = null; s.pos.set(x, y, z); s.vel.set(...vel); s.contact = null; s.crawl = null; bind(w); brinkStep(); s.pilot = was; return s.vel.toArray(); };
  assert.equal(keep(GREAT.x[0] - 0.5, zm, [5, 0, 0])[0], 5, 'on to it'); assert.equal(keep(x1 - 0.5, zm, [5, 0, 0])[0], 0, 'its east edge'); assert.equal(keep(x1 - 50, GREAT.z[0] + 0.5, [0, 0, -5])[2], 0, 'one side'); assert.equal(keep(x1 - 50, GREAT.z[1] - 0.5, [0, 0, 5])[2], 0, 'the other'); assert.equal(keep(GREAT.x[0] - 0.5, GREAT.z[1] + 20, [5, 0, 0])[0], 0, 'the city has its wall beside it');
});
