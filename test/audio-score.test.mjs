import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, BAR, planBar, themeFor, stingPlan, dueBars, distantPlan } from '../src/client/score.js';

const MODAL_KEY = new Set([1, 2, 4, 6, 7, 9, 11]);

test('every map soundtrack theme stays inside the modal key and under 6 notes per second', () => {
  for (const name of Object.keys(THEMES)) {
    for (const motion of [0, 0.35, 1]) {
      let totalNotes = 0;
      const bars = 16;
      for (let b = 0; b < bars; b++) {
        const notes = planBar(b, { motion, enter: b === 0, theme: name });
        totalNotes += notes.length;
        for (const n of notes) {
          assert.ok(MODAL_KEY.has(n.m % 12), `theme ${name} bar ${b} emitted out-of-key MIDI ${n.m}`);
        }
      }
      const perSec = totalNotes / (bars * BAR);
      assert.ok(perSec < 6, `theme ${name} at motion ${motion} exceeded 6 notes/s (${perSec.toFixed(2)})`);
    }
  }
});

test('themeFor selects distinct soundtracks for each map, mode, and police chase', () => {
  assert.equal(themeFor({ map: 'sphere' }), 'sphere');
  assert.equal(themeFor({ map: 'steel' }), 'steel');
  assert.equal(themeFor({ map: 'deep' }), 'deep');
  assert.equal(themeFor({ map: 'hull' }), 'hull');
  assert.equal(themeFor({ map: 'dojo' }), 'dojo');
  assert.equal(themeFor({ map: 'sphere', mode: 'duel', arms: 'sword' }), 'dojo');
  assert.equal(themeFor({ map: 'steel', mode: 'survival' }), 'orbit');
  assert.equal(themeFor({ map: 'opencity' }), 'city');
  assert.equal(themeFor({ map: 'rooftops' }), 'city');
  assert.equal(themeFor({ map: 'opencity', chase: { active: true } }), 'chase');
});

test('stingPlan, dueBars, and distantPlan remain deterministic and valid', () => {
  assert.equal(stingPlan(true).length, 5);
  assert.equal(stingPlan(false).length, 5);
  const d = dueBars(0, 0.5, 2, 4, 0.02);
  assert.equal(d.skipped, 1);
  assert.deepEqual(distantPlan(42, 0), distantPlan(42, 0));
});
