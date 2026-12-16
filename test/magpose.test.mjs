// How long each thing in a change of magazine can be seen (magpose.js), with the rules' own stages (constants.AMMO): none of them a blink at 60 frames a second, and the magazine still out and in when the rules say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO } from '../src/sim/constants.js';
import { changePose, newPose } from '../src/client/magpose.js';

const DT = 1 / 240;
// seconds each beat is on show: the old one sliding out, the hand carrying a new one up, the new one going home
function beats(kind, drop) {
  const C = AMMO[kind][drop ? 'drop' : 'keep'], P = newPose(), b = { pull: 0, fetch: 0, push: 0, out: null, home: null };
  for (let at = 0; at <= C.t; at += DT) {
    changePose(at, C, drop, 0, P);
    if (P.held === 'old' && P.slide > 0 && P.slide < 1) b.pull += DT;
    if (P.held === 'new' && P.belt > 0 && P.belt < 1) b.fetch += DT;
    if (P.held === 'new' && P.slide > 0 && P.slide < 1) b.push += DT;
    if (b.out == null && !P.seated) b.out = at; if (b.out != null && b.home == null && P.seated) b.home = at;
  }
  return { ...b, C };
}

test('The ordinary change of a magazine shows the old one sliding out, the new one coming up and going home each for long enough to see', () => {
  for (const kind of ['gun', 'm24']) {
    const b = beats(kind, false);
    assert.ok(b.pull >= 0.25, `${kind}: the old magazine slides out in ${b.pull.toFixed(2)} s`);
    assert.ok(b.fetch >= 0.45, `${kind}: the new one comes up in ${b.fetch.toFixed(2)} s`);
    assert.ok(b.push >= 0.19, `${kind}: it goes home in ${b.push.toFixed(2)} s`);
    assert.ok(Math.abs(b.out - b.C.out) < 0.01 && Math.abs(b.home - b.C.in) < 0.01, `${kind}: out and home are still the rules' moments`);
  }
});

test('The change that drops the old magazine is the quicker one, yet its new magazine still takes half a second to come up', () => {
  for (const kind of ['gun', 'm24']) {
    const d = beats(kind, true), k = beats(kind, false);
    assert.ok(d.fetch >= 0.5, `${kind}: the new one comes up in ${d.fetch.toFixed(2)} s`);
    assert.ok(d.push >= 0.19, `${kind}: it goes home in ${d.push.toFixed(2)} s`);
    assert.ok(d.C.t < k.C.t, `${kind}: still quicker than the ordinary change`);
  }
});
