// A world written and read back (src/sim/keep.js) steps on as the one it was written from: what a page that joins late depends on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { playScene, step, setCommand, emptyCommand, drainEvents, stateHash } from '../src/sim/index.js';
import { writeWorld, readWorld } from '../src/sim/keep.js';

const cmd = (i, p) => { const c = emptyCommand(); c.move = [Math.sin(i / 50 + p), 1]; if (i % 97 === p) c.push = 0.5; if (i % 61 === p) c.slash = true; if (i === 300 && !p) c.sbx = [{ op: 'box', add: [-120, -38, -100, 3, 3, 3], part: 'wall' }]; if (i === 700 && !p) c.sbx = [{ op: 'box', add: [-110, -38, -100, 3, 3, 3], part: 'wall' }]; return c; };
const run = (w, a, b) => { for (let i = a; i < b; i++) { for (let p = 0; p < w.pilots.length; p++) setCommand(w, p, cmd(i, p)); step(w); drainEvents(w); } };
test('the city for three, read into a new one ten seconds in, is the same city twenty seconds later', () => {
  const a = playScene('sharedcity'); assert.equal(a.pilots.length, 3); run(a, 0, 600); const b = playScene('sharedcity'); readWorld(b, writeWorld(a)); assert.equal(stateHash(b), stateHash(a)); assert.equal(writeWorld(b), writeWorld(a));
  for (let i = 600; i < 1800; i += 100) { run(a, i, i + 100); run(b, i, i + 100); assert.equal(stateHash(b), stateHash(a), `tick ${i + 100}`); }
});

test('a kept world that names what every object has is refused', () => {
  for (const row of ['[["o",[["__proto__",["u"]]]]]', '[["a",[],[["__proto__",["u"]]]]]', '[["o",[["constructor",1]]]]', '[["o",[["a",["__proto__"]],["a",[1]]]],["o",[["b",1]]]]']) assert.throws(() => readWorld(row[3] === 'a' ? [] : {}, row), /no world has that/);
});
