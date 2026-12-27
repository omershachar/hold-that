// What a settings object (src/net/share.js) says in the page's own words: a line for each thing in it, and the text of its card on the Board. No DOM
import { keyLabel } from './words.js'; import { keyName } from './keys.js'; import { LOADOUTS } from '../sim/index.js'; import { SHARED } from '../net/share.js';
const num = v => String(Math.round(v * 100) / 100);
export function shareSays(share, WORDS) {
  const S = WORDS.set, H = S.share, label = { sens: S.mouse, padLook: S.stick, touchSens: S.thumb, turnSpeed: S.noMouse.turn, fov: S.fov, music: S.music, sfx: S.effects, invert: S.invert, keyAim: S.noMouse.help, autoCatch: S.autoGrab, lefty: S.lefty, mouseLeft: S.mouseIn, motion: S.motion, musicOn: S.music, preview: S.rings, hints: S.hints, mapTurn: S.map, ordersOpen: S.ordersOpen, watchOn: S.watch, signs: S.signs, shotLines: S.shotLines, third: S.third, surface: S.surface, comic: S.comic, nades: H.nades, mines: H.mines, mapRange: S.mapReach, touchLook: WORDS.touchLook.label, noMouse: S.noMouse.label, lines: S.ropes, diff: S.bots, mags: H.mags, fireRate: H.fireRate, arms: S.arms, hud: S.hud.label, exp: H.exp };
  const value = { mouseLeft: v => v ? S.mouseLeft : S.mouseRight, mapTurn: v => v ? S.mapTurns : S.mapFixed, mapRange: v => ({ near: S.mapNear, mid: S.mapMid, room: S.mapRoom })[v], touchLook: v => WORDS.touchLook.names[v], noMouse: v => v ? H.on : H.off, lines: v => S.ropesOpts[v], diff: v => S.levels[v], mags: v => v ? String(v) : S.ropesOpts.endless, arms: v => Object.hasOwn(LOADOUTS, v) ? LOADOUTS[v].name : v, hud: v => v && !v.own && S.hud.presets[v.preset] || S.hud.own, exp: v => Object.keys(v || {}).map(id => WORDS.exp.names[id]).filter(Boolean).join(', ') || H.off };
  const measured = ['sens', 'padLook', 'touchSens', 'turnSpeed', 'fov', 'music', 'sfx', 'fireRate'], out = [];
  for (const k in SHARED) if (Object.hasOwn(share.settings, k)) { const v = share.settings[k]; out.push(`${label[k] || k} ${measured.includes(k) ? num(v) : value[k] ? value[k](v) : v ? H.on : H.off}`); }
  for (const id in share.keys || {}) out.push(`${keyLabel(id) || id}: ${share.keys[id] ? keyName(share.keys[id]) : '-'}`);
  return out;
}
export function cardText(says, max = 160) { let n = says.length, t = says.join(' · '); while (t.length > max && n > 1) { n--; t = `${says.slice(0, n).join(' · ')} +${says.length - n}`; } return t.slice(0, max); }
