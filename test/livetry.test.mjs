// Settings, Keys: the drawn keyboard and controller (src/client/keydraw.js) and the player who tries them (src/client/livetry.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { ACTIONS, KEYBOARDS, PAD_ACTS } from '../src/client/keys.js';
import { DRAWN, FIXED_KEYS, PAD_AT, MAIN, keyboardHtml, padHtml, icon } from '../src/client/keydraw.js';
import { pickModel, copyBattle, standIn, standOut, tend, TEND } from '../src/client/livetry.js';
import { createWorld, step, stateHash, setCommand, emptyCommand } from '../src/sim/index.js';
import { worldOptions, worldConfig } from '../src/net/config.js';

const own = (o = {}) => createWorld({ own: true, crouch: true, battle: 0, seed: 7, pilots: 1, ...o }), steps = (w, n) => { for (let i = 0; i < n; i++) step(w); };
const S = { keyName: c => c, padName: i => 'P' + i, sel: 'KeyR', mouse: [{ icon: 'tFire' }, { icon: 'wheel' }, { icon: 'tBlade' }], about: c => c === 'KeyR' ? { icon: 'reload', name: 'Reload <b>', group: 1 } : null };

test('every action has a symbol, and its first key, where it has one, is on the drawn keyboard', () => {
  for (const [, list] of ACTIONS) for (const [id, , code] of list) { assert.ok(icon(id), id); assert.ok(code === null || DRAWN.has(code) && !FIXED_KEYS.includes(code), code); }
  for (const r of MAIN.slice(1)) assert.equal(r.reduce((a, k) => a + (Array.isArray(k) ? k[1] : 1), 0), 15, 'the rows of the main block are as long as each other');
});
test('a key the drawing does not have gets a cap of its own while something is on it, and names are escaped', () => {
  const h = keyboardHtml(S, ['KeyR', 'IntlBackslash']); assert.ok(h.includes('data-code="IntlBackslash"')); assert.ok(!keyboardHtml(S, ['KeyR']).includes('IntlBackslash')); assert.ok(h.includes('Reload &lt;b&gt;') && !h.includes('Reload <b>'));
  assert.match(h, /class="cap g1 sel" data-code="KeyR"/); assert.match(h, /class="cap none dead" data-code="Escape"/);
});
test('played without a mouse the drawing has none of its buttons, and every key he plays on is on it once', () => {
  const draw = n => { const b = [...new Set(Object.values(KEYBOARDS[n]).filter(Boolean))]; return [keyboardHtml({ ...S, mouse: null }, b), b]; };
  for (const n in KEYBOARDS) { const [h, b] = draw(n); assert.ok(h.includes('class="ms off"') && !h.includes('data-mouse'), n); for (const c of b) assert.equal(h.split(`data-code="${c}"`).length, 2, n + ' ' + c); }
  assert.ok(keyboardHtml(S, ['KeyR', 'Numpad5']).includes('class="kr more"'), 'one numpad key by itself is a cap under the board'); assert.ok(keyboardHtml(S, []).includes('data-mouse="0"'));
});
test('the drawn controller has every button that can be changed', () => { for (const i of PAD_ACTS) assert.ok(PAD_AT[i], i); assert.equal(padHtml(S).match(/data-at=/g).length, Object.keys(PAD_AT).length); });

test('a copy of the battle is played in and the battle itself stays exactly as it was', () => {
  const w = own(); steps(w, 200); const h = stateHash(w), me = w.pilots[0].soldier, c = copyBattle(w, worldOptions(worldConfig(w)));
  assert.ok(c.soldiers.every((s, i) => s.pos.distanceTo(w.soldiers[i].pos) < 1e-9)); const p = standIn(c, me.id, true); assert.equal(p.soldier.id, me.id);
  for (let i = 0; i < 120; i++) { setCommand(c, 0, { ...emptyCommand(), fire: i % 20 === 0, push: i === 30 ? 1 : null, slot: i === 60 ? 2 : 0 }); step(c); }
  assert.equal(stateHash(w), h); assert.equal(p.soldier.hand, 'blade', 'the keys reached him');
  assert.ok(p.soldier.pos.distanceTo(me.pos) < 1e-6, 'and he did not move'); assert.ok(c.soldiers.every((s, i) => s === p.soldier || s.gone || s.pos.distanceTo(w.soldiers[i].pos) < 1e-6), 'nor did anybody else');
});
test('the copy has the battle\'s own rules: its mines, its fire rate, its magazines', () => {
  const w = own({ mines: true, grenades: true, fireRate: 2, ammo: 2 }), c = copyBattle(w, worldOptions(worldConfig(w))); for (const k of ['minesOn', 'grenadesOn', 'fireRate', 'ammo', 'arms', 'map', 'crouch']) assert.deepEqual(c[k], w[k], k); assert.ok(w.minesOn && w.fireRate, 'and they were asked for');
});
test('somebody out of a battle of bots stands still while it goes on round him, and is his bot\'s again after', () => {
  const w = createWorld({ crouch: true, battle: 0, seed: 7, pilots: 0 }); steps(w, 200); const s = pickModel(w, 0.5), arms = s.arms, at = s.pos.clone(); assert.ok(s); standIn(w, s.id); const before = w.soldiers.map(m => m.pos.clone()); steps(w, 90);
  assert.ok(s.pos.distanceTo(at) < 1e-6); assert.ok(w.soldiers.some((m, i) => m !== s && m.pos.distanceTo(before[i]) > 1)); assert.ok(s.blade && s.grenades > 0, 'with every weapon');
  standOut(w, s.id); assert.equal(s.pilot, null); assert.ok(!s.pin); assert.equal(s.arms ?? null, arms ?? null); steps(w, 240); assert.ok(s.full || s.pos.distanceTo(at) > 0.5, 'he fights on');
});
test('frozen he thaws after a moment, and a thrown knife comes back', () => {
  const w = own(), s = w.pilots[0].soldier, T = {}; s.blade = true; s.grenades = 2; assert.deepEqual(tend(w, s, T, 5), []); s.fr.torso = true; s.full = true; assert.deepEqual(tend(w, s, T, 1), []); assert.equal(tend(w, s, T, 1)[0].whole, true);
  s.fr.torso = s.full = false; s.blade = false; assert.deepEqual(tend(w, s, T, 1), []); assert.equal(tend(w, s, T, TEND.bare)[0].own, 'all');
});
test('nobody is taken who is out, not in yet, or on a machine gun', () => { const w = createWorld({ crouch: true, battle: 0, seed: 7, pilots: 0 }); for (const s of w.soldiers) s.full = true; assert.equal(pickModel(w, 0.2), null); w.soldiers[3].full = false; assert.equal(pickModel(w, 0.99), w.soldiers[3]); w.soldiers[3].mount = 0; assert.equal(pickModel(w, 0), null); });
