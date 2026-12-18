// Play moments, shared by the page and the server: the few things a first minute is made of (the page opened, a first input, a first move, a first freeze,
// a match begun and ended...), sent in small batches with nobody's name in them. The page builds the body (src/client/journey.js), the server checks it again
// against this list and keeps one line a moment (server/journey.mjs). Nothing here is free text: every field is a number in a range, a yes or no, or a word from a list.
// No DOM: the server imports it too (the Docker image carries src/net/).

export const JOURNEY = {
  maxBody: 4096,        // bytes of one batch; a real one is a few hundred
  maxBatch: 24,         // moments in one batch
  maxSession: 300,      // moments the page sends in one visit; more is a loop, not a player
  flushMs: 8000,        // the page sends what it has gathered at most this often (and at once when the page is hidden)
  maxMb: 50,            // the folder's cap: the oldest days go first
  hitsMax: 120,         // batches an address may send in ten minutes: a visit sends about five to ten, so this is a classroom of ten behind one address, and a flood fills no more than 120 x 24 short lines
};

const int = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi;
const word = list => v => list.includes(v);
const bool = v => typeof v === 'boolean';
const like = re => v => typeof v === 'string' && re.test(v);
const KIND = like(/^[a-z0-9]{1,12}$/), HUMANS = int(1, 80);

// every moment and the fields it must have, no more and no fewer (besides `n` its name and `t` the seconds since the page opened)
export const MOMENTS = {
  start:    { layout: word(['desk', 'phone']), ver: like(/^[0-9][0-9a-z.-]{0,23}$/), back: bool }, // back: this install was seen on an earlier day
  input:    {},                                                       // the first key, press or touch of the visit
  move:     {},                                                       // the first time the player's body is somewhere else in a match
  freeze:   {},                                                       // the first freeze the player gave to the other side
  frozen:   {},                                                       // the first time the player was frozen
  match:    { kind: KIND, room: bool, humans: HUMANS },              // a match begun: its battle, whether on a server, how many people in it
  end:      { kind: KIND, res: word(['won', 'lost', 'draw', 'left']), secs: int(0, 86400) },
  room:     { humans: HUMANS },                                      // a room joined on a server
  tutstart: {}, tutend: {}, tutskip: {},                              // the tutorial, where the game has one: begun, finished, skipped
  hide:     {},                                                       // the page was hidden or closed
};
export const NAMES = Object.keys(MOMENTS);

const ID = /^[a-z0-9]{12,32}$/;
const only = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

// one moment as the page may send it, or null
export function cleanMoment(m) {
  if (!m || typeof m !== 'object' || typeof m.n !== 'string' || !Object.hasOwn(MOMENTS, m.n)) return null;
  const spec = MOMENTS[m.n], keys = Object.keys(spec);
  if (!only(m, ['n', 't', ...keys]) || !int(0, 604800)(m.t)) return null;
  const out = { n: m.n, t: m.t }; for (const k of keys) { if (!spec[k](m[k])) return null; out[k] = m[k]; }
  return out;
}

// a body as the server keeps it: { inst, sid, ev: [moments] }, or null when anything in it is off the list (a body is kept whole or not at all)
export function cleanJourney(j) {
  if (!only(j, ['v', 'inst', 'sid', 'ev']) || j.v !== 1 || !ID.test(j.inst) || !ID.test(j.sid) || !Array.isArray(j.ev) || !j.ev.length || j.ev.length > JOURNEY.maxBatch) return null;
  const ev = j.ev.map(cleanMoment); if (ev.some(e => !e)) return null;
  return { inst: j.inst, sid: j.sid, ev };
}

// the body the page sends
export const makeBatch = (inst, sid, ev) => ({ v: 1, inst, sid, ev });

// whether the page may send at all: the server keeps a folder, the player has not switched it off, and a browser that sends Do Not Track or Global Privacy Control
// starts with it off (`chosen`: the player has made his own choice in Settings, which then rules)
export function journeyOn({ server, setting, chosen = false, dnt = false, gpc = false }) {
  if (!server) return false;
  if (chosen) return !!setting;
  return dnt || gpc ? false : setting !== 0 && setting !== false;
}
