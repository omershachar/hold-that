// A player's settings as one small JSON object: what he sends to a friend, what a card on the Board carries, and what the host makes everyone's default. Only what differs from the game's own defaults is in it.
//   { holdThat: 'settings', name, game, settings: { fov: 95 }, keys: { grab: 'KeyC' } }
// It may come from a stranger, so SHARED names everything that may be in it and what each value must be; the rest is dropped. No DOM and no files: the server and the page both run it.
export const SHARE = { mark: 'settings', name: 20, chars: 3000 };
const between = (lo, hi) => v => Number.isFinite(v) && v >= lo && v <= hi, one = (...l) => v => l.includes(v), flag = v => v === 0 || v === 1 || v === true || v === false;
const plain = (v, depth = 4) => v === null || typeof v === 'boolean' || Number.isFinite(v) || typeof v === 'string' && v.length <= 40 || depth > 0 && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 40 && Object.entries(v).every(([k, x]) => /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(k) && !(k in {}) && plain(x, depth - 1));
const object = v => v === null || typeof v === 'object' && plain(v);
export const SHARED = {
  sens: between(0.3, 2.5), padLook: between(0.3, 2.5), touchSens: between(0.3, 2.5), turnSpeed: between(60, 300), aimReach: between(0, 9), aimHold: between(0, 100), fov: between(60, 110), music: between(0, 100), sfx: between(0, 100), police: between(0, 100),
  ...Object.fromEntries(['invert', 'keyAim', 'autoCatch', 'lefty', 'stickSwap', 'mouseLeft', 'musicOn', 'preview', 'hints', 'mapTurn', 'ordersOpen', 'watchOn', 'signs', 'shotLines', 'third', 'surface', 'comic', 'robot', 'nades', 'mines'].map(k => [k, flag])),
  mapRange: one('near', 'mid', 'room'), touchLook: one('classic', 'a', 'b'), noMouse: one(null, 'arrows'), lines: one('off', 'on', 'endless'), diff: one(0, 1, 2), mags: one(0, 2, 3, 4), fireRate: between(0.25, 4), arms: v => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9]{0,19}$/.test(v),
  hud: object, exp: v => object(v) && v !== null && Object.values(v).every(x => x === true || x === false),
};
export const same = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const line = (s, n) => typeof s === 'string' ? s.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';

// what was sent, as a settings object with nothing else in it, or null when it is none
export function cleanShare(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.holdThat !== SHARE.mark || !o.settings || typeof o.settings !== 'object') return null;
  const settings = {}, keys = {}; for (const k in SHARED) if (Object.hasOwn(o.settings, k) && SHARED[k](o.settings[k])) settings[k] = o.settings[k];
  if (o.keys && typeof o.keys === 'object') for (const [id, c] of Object.entries(o.keys).slice(0, 120)) if (/^[A-Za-z][A-Za-z0-9]{0,15}$/.test(id) && !(id in {}) && (c === null || typeof c === 'string' && c !== 'Escape' && /^[A-Z][A-Za-z0-9]{0,19}$/.test(c))) keys[id] = c;
  const out = { holdThat: SHARE.mark, name: line(o.name, SHARE.name), game: line(o.game, 16), settings, ...(Object.keys(keys).length ? { keys } : {}) };
  return JSON.stringify(out).length <= SHARE.chars ? out : null;
}
// the text somebody pasted: the object, or null
export function readShare(text) { if (typeof text !== 'string' || text.length > 20000) return null; try { return cleanShare(JSON.parse(text)); } catch { return null; } }
// a player's settings and keys, as what differs from what they are measured against
export function shareOf({ name = '', game = '', set, defaults, keys = {}, keyDefaults = {} }) {
  const settings = {}, k2 = {}; for (const k in SHARED) if (k in set && !same(set[k], defaults[k])) settings[k] = set[k]; for (const id in keyDefaults) if (!same(keys[id], keyDefaults[id])) k2[id] = keys[id] ?? null;
  return cleanShare({ holdThat: SHARE.mark, name, game, settings, keys: k2 });
}
// as everyone's default: which hand, and playing without a mouse, are one person's and never everybody's
export function forEveryone(share) { const { lefty, mouseLeft, noMouse, ...settings } = share.settings, { keys, ...rest } = share; return { ...rest, settings, ...(keys && !noMouse && !(lefty && mouseLeft) ? { keys } : {}) }; }
export const countOf = share => Object.keys(share.settings).length + Object.keys(share.keys || {}).length;
