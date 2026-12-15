// Voice orders, the words only: what a player says for each order, the phrases the recogniser may hear, and a heard phrase turned into the order a key
// would give ({ which, kind }). No DOM, no audio, no recogniser in here (voiceorders.js has those), so node --test runs it.
export const ORDER_KINDS = ['follow', 'hold', 'gate', 'spread', 'lock'];
// a squad named before the order ("two hold that star"): its index as the command carries it, or 'all'. "squad" in front of the number may be said or not
export const SQUAD_WORDS = { one: 0, two: 1, three: 2, four: 3, five: 4, all: 'all' };
// the longest a player's words for one order may be, in letters
export const MAX_LEN = 40;

// lower case, letters, apostrophes and single spaces: what a recogniser writes and what a player types, made comparable
export const plain = t => String(t ?? '').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN).trim();

// each order's words: what was saved where it is usable, the order's name (names: kind -> 'Follow me') where nothing usable was saved
export function settleWords(saved, names) {
  const out = {}; for (const k of ORDER_KINDS) { const w = plain(saved && saved[k]); out[k] = w || plain(names[k]); } return out;
}

// what the recogniser is allowed to hear: every order's words, alone and after a squad ("two ...", "squad two ..."), and "[unk]" for anything else,
// so a phrase that is none of these comes back as unknown instead of the nearest order
export function grammar(words) {
  const said = [...new Set(ORDER_KINDS.map(k => words[k]).filter(Boolean))], out = [...said];
  for (const sq of Object.keys(SQUAD_WORDS)) for (const w of said) out.push(`${sq} ${w}`, `squad ${sq} ${w}`);
  return [...new Set(out), '[unk]'];
}

// a heard phrase -> { which, kind }: which is a squad's index, 'all', or null for the squad the orders go to now. Null when it is not an order:
// an unknown word in it, nothing heard, or words that are no order's. Two orders given the same words: the first in ORDER_KINDS has them
export function matchPhrase(text, words) {
  const raw = String(text ?? ''), t = plain(raw); if (!t || raw.includes('[unk]')) return null;
  const kindOf = p => ORDER_KINDS.find(k => words[k] && words[k] === p) || null;
  // the whole phrase first, so an order whose own words begin with a number ("one step") is never read as a squad
  const whole = kindOf(t); if (whole) return { which: null, kind: whole };
  const m = /^(?:squad )?(\w+) (.+)$/.exec(t); if (!m || !Object.hasOwn(SQUAD_WORDS, m[1])) return null;
  const kind = kindOf(m[2]); return kind ? { which: SQUAD_WORDS[m[1]], kind } : null;
}

// Typed by the player's own dictation (Windows voice typing, macOS Dictation, a phone keyboard's microphone) instead of heard by the built-in
// recogniser: it writes numbers as digits, capitals and full stops, and a number said first as the word it sounds like ("to hold that star")
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five'], SOUNDS = { to: 'two', too: 'two', for: 'four', fore: 'four', won: 'one', tree: 'three' };
export function matchTyped(text, words) {
  // a number that is no squad's (6, 12) makes it no order, rather than being dropped and leaving one
  const n = String(text ?? '').replace(/\b([1-5])\b/g, (_, d) => ` ${DIGITS[d]} `); if (/\d/.test(n)) return null;
  const t = plain(n), m = matchPhrase(t, words); if (m) return m;
  const w = t.split(' '), i = w[0] === 'squad' ? 1 : 0; if (!Object.hasOwn(SOUNDS, w[i] || '')) return null;
  w[i] = SOUNDS[w[i]]; return matchPhrase(w.join(' '), words);
}
