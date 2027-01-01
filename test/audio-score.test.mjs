import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, BAR, BEAT, XFADE, planBar, chordAt, themeFor, createScore, stingPlan, dueBars, distantPlan } from '../src/client/score.js';
import { createWorld } from '../src/sim/index.js';
import { SCENES } from '../src/sim/scenes.js';
import { fakeContext } from './fake-audio.mjs';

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

test('every world the game makes has its own soundtrack: its room, survival, a duel with swords, the city at peace and the chase in it', () => {
  const of = o => themeFor(createWorld({ seats: [0], seed: 3, ...o })), scene = (id, o) => themeFor(createWorld({ ...SCENES.find(s => s.id === id).world, ...o }));
  assert.deepEqual(['sphere', 'steel', 'deep', 'hull'].map(map => of({ battle: 'tdm', map })), ['sphere', 'steel', 'deep', 'hull']);
  assert.equal(of({ battle: 'survival', map: 'steel' }), 'orbit');
  assert.equal(of({ battle: 'duel', map: 'steel', arms: 'blades' }), 'dojo'); assert.equal(of({ battle: 'duel', map: 'steel', arms: 'guns' }), 'steel'); assert.equal(of({ battle: 'tdm', map: 'steel', arms: 'blades' }), 'steel');
  // the city's worlds are duels with swords too, and are the city for all that
  assert.equal(scene('rooftops'), 'city'); assert.equal(scene('chase'), 'chase'); assert.equal(scene('chase', { chase: undefined }), 'city');
  const w = createWorld({ ...SCENES.find(s => s.id === 'chase').world, chase: 'calm' }); assert.equal(themeFor(w), 'city', 'nobody is after him');
  Object.assign(w.chase, { phase: 'run', seen: true }); assert.equal(themeFor(w), 'chase'); w.chase.seen = false; assert.equal(themeFor(w), 'chase', 'out of sight for a moment, and still hunted'); w.chase.phase = 'free'; assert.equal(themeFor(w), 'city');
});

test('another theme takes over within a beat: what was laid ahead for the old one is faded out and stopped, and the pulse keeps its step', () => {
  const ctx = fakeContext(), score = createScore(ctx, ctx.destination); score.setTheme('city'); score.setMode('battle'); score.setTension(1);
  let now = 0; for (; now < 20; now += 0.25) score.update(now);
  const before = ctx.made.filter(n => n.t1 != null), late = Math.max(...before.map(n => n.t1)), beat = score.log[0].at; assert.ok(late > now + 10, 'the old bed was laid far ahead');
  score.setTheme('chase'); score.update(now); const at = score.log.find(n => n.by === now).at, off = (at - beat) / BEAT; assert.ok(at > now && at < now + 1.1, `the new bed enters ${(at - now).toFixed(2)} s later`);
  assert.ok(Math.abs(off - Math.round(off)) < 1e-6, 'on a beat of the old one');
  for (const n of before) if (n.t1 > now) assert.ok(n.t1 <= at + XFADE + 0.1, `a source of the old theme plays on to ${n.t1.toFixed(1)}`);
  const faded = ctx.made.filter(n => n.gain && n.gain.curves.some(c => Math.abs(c.at - at) < 1e-6 && c.curve[0] === 1)); assert.equal(faded.length, 1, 'one gain takes the whole old bed out');
  for (const n of score.log.filter(n => n.at >= at - 1e-6 && n.kind === 'bass')) assert.equal(n.m, chordAt(n.bar, 'chase').bass);
  for (let k = 0; k < 40; k++) score.update(now += 0.25); assert.ok(score.log.every((n, i, l) => !i || n.bar >= l[i - 1].bar || n.kind === 'pulse'), 'the bars only go on');
});

test('stingPlan, dueBars, and distantPlan remain deterministic and valid', () => {
  assert.equal(stingPlan(true).length, 5);
  assert.equal(stingPlan(false).length, 5);
  const d = dueBars(0, 0.5, 2, 4, 0.02);
  assert.equal(d.skipped, 1);
  assert.deepEqual(distantPlan(42, 0), distantPlan(42, 0));
});
