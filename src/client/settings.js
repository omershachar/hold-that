// Per-viewer settings and standings, kept in this browser only.
import { PREFIX, carrySaves } from './saves.js';
import { expMigrate, expOn, expSet } from './experiments.js';
import { coloursOnly } from './wardrobe.js';
import { EVERYONE } from './everyone.js'; import { SHARED, cleanShare, same } from '../net/share.js';
// before the first read: what a player saved under the game's old name is copied to the new keys, once (saves.js)
try { carrySaves(localStorage); } catch (e) { }
export const store = {
  get(k, d) { try { const v = localStorage.getItem(PREFIX + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch (e) { } },
};

// exp: the experiments that are on, { id: true } (experiments.js, the watch's Experiments app); every one is off until turned on
// callouts: the big words for a great moment (GIANT DOWN, AIR KILL), on unless turned off. gore: blood and torn bodies when a giant eats (on unless turned off; off draws dust and keeps every body whole). quality -1 = auto. voice: Voice orders (voiceorders.js), off unless turned on; voiceBy: who hears it, 'vosk' (built in) or 'own' (the player's own dictation). voiceFree: the watch answers to its name with no button held, off unless turned on. swing: the real swing, an experiment, off unless asked for. No map here: with none chosen the room is DEFAULT_MAP
export const DEFAULTS = Object.freeze({ nades: false, mines: false, mags: 3, fireRate: 1, lines: 'endless', sens: 1, padLook: 1, fov: 80, invert: 0, diff: 1, quality: -1, motion: 1, gore: 1, music: 70, musicOn: 1, sfx: 80, preview: 0, autoCatch: 1, lefty: 0, mouseLeft: 0, trim: 1, hints: 1, callouts: 1, voice: 0, voiceBy: 'vosk', voiceFree: 0, swing: 0, arms: 'standard', myArms: 'standard', bodies: null, teams: Object.freeze([null, null]),
  // the battle screen: the map turns with you (or is fixed, the far gate up), how far it reaches (tacmap.js RANGES), the orders panel kept open, and where the panels stand (hudlayout.js)
  mapTurn: 1, mapRange: 'mid', ordersOpen: 1, hud: null,
  // watchOn: the watch, on the wrist in a battle and over the menus, off unless asked for (the owner, 2026-12-18); watch, watchUsed: how its pictures lie and how often it was used
  // the suit soldiers wear in the weightless rooms: a ready one of bodies.js, or 'kit' (the camouflaged operators)
  watchOn: 0, exp: Object.freeze({}), signs: 0, shotLines: 0, third: 0, surface: 0, journey: 1, watch: null, watchUsed: 0, comic: 1, suit: 'base', wardrobe: null,
  // signs: a sign's light (a line to the enemy pointed at, a ring round the star, ribbons, pulses) is drawn; off (the default) none of it is, only the arm shows the sign
  // shotLines: a shot draws its line of light from gun to target; off (the default) only its flash and where it lands show
  // third: the view stands behind your shoulder (main.js TP); off (the default) you look through your own eyes
  // surface: your up is the surface you are on (surfaceview.js). Off (the default) in every room, the City too since 2026-12-25; a stored null is off
  // touchLook: the phone's battle screen (touchlook.js): 'classic' every button, 'a' Two thumbs, 'b' Gestures. Classic unless chosen
  // touchSens: how fast a thumb turns the view in Two thumbs and Gestures (classic keeps Aim)
  touchLook: 'classic', touchSens: 1,
  // touchKeys: where the player put Classic's buttons and how large (touchkeys.js); null, as they are made
  touchKeys: null,
  // touchMine: the player's own layouts, kept while another is on
  touchMine: [],
  // teaser: the hat on the title (teaser.js), shown until its film has been watched once; the switch in Settings shows it again
  teaser: 1,
  // lefty: gun and sword in the left hand. mouseLeft: and the mouse too, so the keys lie under the right one (keys.js LEFT_MOUSE); means nothing while lefty is off, and is remembered
  // noMouse: playing with the keyboard alone, the name of a ready keyboard (keys.js KEYBOARDS), or null, with a mouse. turnSpeed: how fast a held look key turns you, degrees a second (60 to 300). keyAim: the aim help for the look keys (nomouse.js HELP)
  noMouse: null, turnSpeed: 140, keyAim: 1 });
// Everyone's default (src/net/share.js): what the host of this server set, as it was last heard (/api/setup), or the release's own (everyone.js). BASE is the game's defaults with it on: what every setting is until the player changes it.
// Only what the player changed is stored, so a new default reaches whoever left that setting alone (it was the whole object until 2026-12-27, and no default ever reached anybody who had played)
const heard = () => { const h = store.get('everyone', undefined); return h === undefined ? EVERYONE : h && cleanShare(h); };
const baseOf = e => ({ ...DEFAULTS, ...(e ? e.settings : {}) });
let ALL = heard(), BASE = baseOf(ALL);
export const everyone = () => ALL, baseSettings = () => BASE;
const copy = v => v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v, fresh = () => Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, copy(v)]));
const had = store.get('settings', null), whole = !!had && store.get('settingsV', 1) < 2; // (one from before: every setting, or a page seeded by a tool)
export const SET = Object.assign(whole ? { ...DEFAULTS, teams: [...DEFAULTS.teams] } : fresh(), had || {});
delete SET.bloom; delete SET.rollKeys; // (settings that are gone)
// Rings were two settings, preview (where you land) and lineHint (where a rope catches), always turned together until 2026-12-21: one now, preview. Moved in once (either on is on), and
// the hologram (holo) is gone with its switch
if (Object.hasOwn(SET, 'lineHint') || Object.hasOwn(SET, 'holo')) { if (SET.lineHint) SET.preview = 1; delete SET.lineHint; delete SET.holo; saveSettings(); }
// Brace and First minute were switches of their own in Settings until 2026-12-21; they are experiments now (experiments.js), moved in once
if (Object.hasOwn(SET, 'brace') || Object.hasOwn(SET, 'firstMinute')) { expMigrate(SET); saveSettings(); } else expMigrate(SET);
// ropes that never run out are the default from 2026-12-13, the same way: once over a stored On, and a choice made after sticks. Off stays off
if (!store.get('endlessOn', false)) { if (had && SET.lines === 'on') SET.lines = 'endless'; store.set('endlessOn', true); saveSettings(); }
// the rings that show where a rope catches and you land are off from 2026-12-16 (the owner: "It looks bad"), the same way: once over a stored On
if (!store.get('ringsOff', false)) { if (had) SET.preview = 0; store.set('ringsOff', true); saveSettings(); }
// Comic is the look from 2026-12-16 (the owner: "very pretty"), the same way: once over a stored off, and a choice made after sticks
if (!store.get('comicOn', false)) { if (had) SET.comic = 1; store.set('comicOn', true); saveSettings(); }
// a surface you reach holds you by itself again from 2026-12-25 (the owner; for a day, 2026-12-24, it did only while Grab was held), the same way: once over a stored Off, and a choice made after sticks
if (!store.get('autoGrabOn', false)) { if (had) SET.autoCatch = 1; store.set('autoGrabOn', true); saveSettings(); }
// the orders panel is open from 2026-12-21 (the owner: "i want the commands to always be shown", a switch kept), the same way: once over a stored off, and a choice made after sticks
if (!store.get('ordersOn', false)) { if (had) SET.ordersOpen = 1; store.set('ordersOn', true); saveSettings(); }
// the new suit is everyone's from 2026-12-23 (the owner), the same way: once over a stored suit and over the pieces of the old ones, colours kept. What was worn before stays under wardrobeOld, and an outfit picked after sticks
if (!store.get('suitOn', false)) { SET.suit = 'base'; const made = store.get('wardrobeMade', null); if (SET.wardrobe || made) store.set('wardrobeOld', { worn: SET.wardrobe, made });
  SET.wardrobe = coloursOnly(SET.wardrobe); if (made) store.set('wardrobeMade', coloursOnly(made)); store.set('suitOn', true); saveSettings(); }
// what was never changed is everyone's from here on
if (whole) for (const k in BASE) if (same(SET[k], DEFAULTS[k])) SET[k] = copy(BASE[k]);
if (whole || !had) { store.set('settingsV', 2); if (whole) saveSettings(); }
export function saveSettings() { store.set('settings', Object.fromEntries(Object.entries(SET).filter(([k, v]) => !(k in BASE) || !same(v, BASE[k])))); }
// everyone's default as the server has it now (null: the game's own). What the player changed stays; the rest follows. Whether anything did
export function takeEveryone(e) {
  const next = e ? cleanShare(e) : null; store.set('everyone', next); if (same(next, ALL)) return false; const nb = baseOf(next);
  for (const k in SHARED) if (k in BASE && same(SET[k], BASE[k])) SET[k] = copy(nb[k]); ALL = next; BASE = nb; saveSettings(); return true;
}
// an experiment, on or off (experiments.js): the one place each is read and turned
export const on = id => expOn(SET, id);
export function setExp(id, v) { if (expSet(SET, id, v)) saveSettings(); }
// the settings only: standings, unlocked drills, the name and the server address are kept under their own keys
// Reset on one tab of Settings: only the settings it shows go back to what they were (journey: as a first visit picks it, off for a browser that asks not to be tracked)
export function resetSome(keys) { const f = fresh(); for (const k of keys) SET[k] = Array.isArray(f[k]) ? [...f[k]] : f[k]; if (keys.includes('journey')) { store.set('journeyChosen', false); try { if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) SET.journey = 0; } catch (e) { } } saveSettings(); }
export function resetSettings() { for (const k in SET) delete SET[k]; Object.assign(SET, fresh()); store.set('journeyChosen', false); try { if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) SET.journey = 0; } catch (e) { } saveSettings(); } // (play moments start off for a browser that asks not to be tracked, until the player picks)
