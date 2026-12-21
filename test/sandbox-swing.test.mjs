// The sandbox's switch between today's cut and the real swing (an experiment): what each sets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/sim/constants.js';
import { SITUATIONS, VARIANTS } from '../src/sandbox/situations.js';

test('the duel with blades has the swing switch, and its switch turns the swing on and off and leaves the bite as the rules have it', () => {
  const was = { swing: C.TUNE.swing, weak: C.ARC.weak }, opt = id => VARIANTS.swing.options.find(o => o.id === id);
  try {
    assert.equal(SITUATIONS.find(s => s.id === 'duel-swing').variants, 'swing');
    assert.deepEqual(VARIANTS.swing.options.map(o => o.id), ['today', 'swing']); assert.equal(VARIANTS.swing.open, 'swing');
    opt('swing').set(C.TUNE, C); assert.ok(C.TUNE.swing > 0); assert.equal(C.ARC.weak, was.weak);
    opt('today').set(C.TUNE, C); assert.equal(C.TUNE.swing, 0); assert.equal(C.ARC.weak, was.weak);
  } finally { C.TUNE.swing = was.swing; C.ARC.weak = was.weak; }
});

