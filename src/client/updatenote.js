// The desktop app's update note on the title, as a pure function: what the app says about a newer version in, what the title shows out.
// No DOM here, so a test can run it. The app's object is { version, state, percent } (desktop/preload.cjs); an older app sends
// { version, ready } with no state, and that still reads: ready is 'ready', not ready is a version this app cannot fetch itself.
import { WORDS, say } from './words.js';

const NONE = { hidden: true, text: '', button: null, busy: false };
export const updateState = u => !u || !u.version ? null : typeof u.state === 'string' ? u.state : u.ready ? 'ready' : 'manual';

// { hidden, text, button, busy }: button is the word on the Update button, or null for no button; busy is true while a fetch runs
export function updateNote(u) {
  const state = updateState(u), W = WORDS.update; if (!state) return NONE;
  const a = { version: u.version, percent: Number.isFinite(u.percent) ? Math.round(Math.min(100, Math.max(0, u.percent))) : null };
  if (state === 'out') return { hidden: false, text: say(W.out, a), button: W.button, busy: false };
  if (state === 'fetching') return { hidden: false, text: say(W.fetching, a), button: null, busy: true };
  if (state === 'ready') return { hidden: false, text: say(W.ready, a), button: null, busy: false };
  if (state === 'failed') return { hidden: false, text: say(W.failed, a), button: W.again, busy: false };
  // 'manual', and a state this page does not know: the version is out, and there is nothing here to press
  return { hidden: false, text: say(W.out, a), button: null, busy: false };
}
