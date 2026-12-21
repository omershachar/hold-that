// The crouch draft's tuck in free flight (sim: s.legsTuck, the sandbox's `ice` switch): the knees are up only while the key is held; legs frozen while tucked stay tucked with no key, for as long as they are
// frozen; legs frozen down stay down and the key does nothing. With the draft off nothing differs. The Ice switch keeps the player's legs frozen where they are (sbxroom.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { step, setCommand, emptyCommand, stateHash, zoneOf, V3 } from '../src/sim/index.js';
import { playScene } from '../src/sim/scenes.js';
import { upkeep, upkeepState } from '../src/client/sbxroom.js';

function room(draft) {
  const w = playScene('sandbox'), s = w.pilots[0].soldier; let held = {};
  const tick = (n, f) => { for (let i = 0; i < n; i++) { setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 0, -1], ...held, ...(f ? f(i) : {}) }); step(w); } };
  tick(1, () => ({ sbx: [{ op: 'set', id: s.id, at: [0, 0, 0], vel: [0, 0, 0] }, ...(draft ? [{ op: 'crouch', on: true }] : [])] }));
  return { w, s, tick, hold: h => { held = h; }, ice: () => tick(1, () => ({ sbx: [{ op: 'set', id: s.id, ice: 'legs' }] })) };
}

test('with the draft on, in free flight the knees are up only while the key is held', () => {
  const { s, tick, hold } = room(true); tick(5); assert.equal(s.tucked, false); hold({ tuck: true }); tick(5); assert.equal(s.tucked, true); assert.equal(s.crouched, false, 'no floor under: the tuck, not the crouch'); hold({}); tick(5); assert.equal(s.tucked, false);
});
test('legs frozen while tucked stay tucked with no key held, for as long as they are frozen, and come down when they thaw', () => {
  const { s, tick, hold, ice } = room(true); hold({ tuck: true }); tick(10); ice(); assert.equal(s.fr.legs, true); hold({}); tick(30);
  assert.equal(s.tucked, true, 'the frozen legs stay up'); tick(300); assert.equal(s.tucked, true, 'as long as they are frozen');
  const l = s.fwd.clone().addScaledVector(s.up, 0.1).normalize(); assert.equal(zoneOf(s, s.pos.clone().addScaledVector(l, 1)), 'legs', 'and the legs in front take the hit');
  tick(1, () => ({ sbx: [{ op: 'set', id: s.id, whole: true }] })); tick(3); assert.equal(s.fr.legs, false); assert.equal(s.tucked, false, 'thawed: down, the key is not held');
});
test('legs frozen down stay down: the key does not tuck them', () => {
  const { s, tick, hold, ice } = room(true); tick(10); ice(); hold({ tuck: true }); tick(30); assert.equal(s.fr.legs, true); assert.equal(s.tucked, false);
  hold({}); tick(1, () => ({ sbx: [{ op: 'set', id: s.id, whole: true }] })); hold({ tuck: true }); tick(5); assert.equal(s.tucked, true, 'thawed: the key tucks again');
});
test('with the draft off nothing differs: frozen legs follow the key, tucked or not', () => {
  const { s, tick, hold, ice } = room(false); hold({ tuck: true }); tick(10); ice(); hold({}); tick(10); assert.equal(s.tucked, false); hold({ tuck: true }); tick(5); assert.equal(s.tucked, true);
});
test('a world with the draft on tells its hash apart only through the draft, and replays', () => {
  const run = () => { const { w, tick, hold, ice } = room(true); hold({ tuck: true }); tick(10); ice(); hold({}); tick(40); return stateHash(w); };
  assert.equal(run(), run());
});
test('the Ice switch: legs frozen again when the rules thaw them, and the thaw of the room does not take them while it is on', () => {
  const { w, s, tick, ice } = room(true); const st = upkeepState(); st.legsHeld = true; ice(); assert.equal(s.fr.legs, true);
  const runUp = n => { for (let i = 0; i < n; i++) { const ops = upkeep(w, st, s); tick(1, () => ops.length ? { sbx: ops } : {}); } };
  runUp(400); assert.equal(s.fr.legs, true, 'still frozen after the room\'s 2.5 s');
  s.fr.legs = false; runUp(2); assert.equal(s.fr.legs, true, 'frozen again at once when they thaw'); st.legsHeld = false; runUp(400); assert.equal(s.fr.legs, false, 'off: thawed as ever');
});
