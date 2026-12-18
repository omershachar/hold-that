// The first seconds in the sandbox, no DOM: at most five "try this" cues, one at a time, each an input to press that pulses on the drawn keys, and what in the room it is for. The key of a cue is the one of the setup in
// force, so a cue follows a setup switch. A cue is done when its input is pressed; the whole is skipped or finished once and then never comes back (the page keeps it), until it is asked for again.
import { NONE } from './keysetups.js';

export const CUES = [
  { id: 'fire', action: 'fire', mouse: 'left', world: 'dummy' },
  { id: 'move', action: 'forward' },
  { id: 'grab', action: 'grab', world: 'hold' },
  { id: 'use', action: 'use', world: 'crate' },
  { id: 'lay', action: 'lay' },
];
// the input a cue wants in these keys: { mouse } or { key }, or null when the setup leaves the action no key
export function inputOf(cue, keys) { if (cue.mouse) return { mouse: cue.mouse, action: cue.action }; const code = keys[cue.action]; return code && code !== NONE ? { key: code, action: cue.action } : null; }

export function makeCues({ store }) {
  let done = new Set(), finished = !!store.get('sbxCues', false);
  const left = keys => CUES.filter(c => !done.has(c.id) && inputOf(c, keys));
  const api = {
    get finished() { return finished; },
    current(keys) { if (finished) return null; const c = left(keys)[0]; return c ? { ...c, input: inputOf(c, keys) } : null; },
    // an input pressed: true when it was the one asked for (and the next cue is the one after it)
    press(ev, keys) { const c = api.current(keys); if (!c) return false; const i = c.input; if (!(i.mouse ? ev.mouse === i.mouse : ev.key === i.key)) return false; done.add(c.id); if (!left(keys).length) api.finish(); return true; },
    finish() { finished = true; store.set('sbxCues', true); },
    skip() { for (const c of CUES) done.add(c.id); api.finish(); },
    restart() { done = new Set(); finished = false; store.set('sbxCues', false); },
    get count() { return done.size; },
  };
  return api;
}
