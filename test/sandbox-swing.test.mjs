// The sandbox's switch between today's cut and the real swing (an experiment): what each option sets in the game's tuning.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/sim/constants.js';
import { SITUATIONS, VARIANTS } from '../src/sandbox/situations.js';

test('the duel with blades is the first situation, and each option of its switch sets the swing and how easily it bites', () => {
  const was = { swing: C.TUNE.swing, weak: C.ARC.weak }, opt = id => VARIANTS.swing.options.find(o => o.id === id);
  try {
    assert.equal(SITUATIONS[0].id, 'duel-swing'); assert.equal(SITUATIONS[0].variants, 'swing');
    assert.equal(VARIANTS.swing.options[0].id, 'today'); assert.equal(VARIANTS.swing.open, 'swing');
    opt('easy').set(C.TUNE, C); assert.ok(C.TUNE.swing > 0); assert.equal(C.ARC.weak, 5);
    // ARC is one shared object: the other options put back what "easy" lowered
    opt('swing').set(C.TUNE, C); assert.ok(C.TUNE.swing > 0); assert.equal(C.ARC.weak, was.weak);
    opt('easy').set(C.TUNE, C); opt('today').set(C.TUNE, C); assert.equal(C.TUNE.swing, 0); assert.equal(C.ARC.weak, was.weak);
  } finally { C.TUNE.swing = was.swing; C.ARC.weak = was.weak; }
});
