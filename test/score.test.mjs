// The band's written material: the score itself only runs in a browser (see tools/e2e.cjs), its harmony can be checked here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORM, HEAD, chordAt, walkBar } from '../src/client/score.js';
import { mulberry } from '../src/sim/constants.js';

const pc = m => ((m % 12) + 12) % 12, tones = c => [...c.q, ...c.tens].map(iv => pc(c.r + iv));

test('the form is 32 bars and the head has a bar for each', () => { assert.equal(FORM.length, 32); assert.equal(HEAD.length, 32); });

test('on the beat, every note of the head belongs to the chord under it', () => {
  HEAD.forEach((bar, i) => { for (const [b, m] of bar) if (b % 1 === 0) { const c = chordAt(i, b); assert.ok(tones(c).includes(pc(m)), `bar ${i + 1} beat ${b + 1}: note ${m} over root ${c.r}`); } });
});

test('the walking bass lands on the root on the one, stays on the instrument, and steps into the next chord', () => {
  const rng = mulberry(3); let from = 43;
  for (let bar = 0; bar < 320; bar++) {
    const line = walkBar(bar, from, rng); assert.equal(line.length, 4);
    assert.equal(pc(line[0][1]), chordAt(bar, 0).r, `bar ${bar}`);
    for (const [, m] of line) assert.ok(m >= 36 && m <= 53, `bar ${bar}: ${m} is off the neck`);
    const to = pc(line[3][1] - chordAt(bar + 1, 0).r); assert.ok(to === 1 || to === 11, `bar ${bar} leads a half step into the next root`);
    from = line[3][1];
  }
});
