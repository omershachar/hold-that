// Who wears what (src/client/wardrobe.js): the one body every soldier has now, and the outfits of pieces a player may pick over it
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanWardrobe, coloursOnly, suitFor, resetAt } from '../src/client/wardrobe.js';

test('everyone wears the new suit, a colour dyes it, a piece picked in the dressing room is worn in its place, and Reset gives it back', () => {
  const W = cleanWardrobe(null), fig = (t, i) => suitFor(W, 'base', 'ours', t, i).fig; assert.equal(fig(0, 0), 'suit');
  W.ours.all.accent = 0xff0000; assert.equal(fig(0, 0), 'suit'); assert.equal(suitFor(W, 'base', 'ours', 0, 0).accent, 0xff0000);
  W.ours.men['0-3'] = { head: 1 }; assert.equal(fig(0, 3), undefined); assert.equal(fig(0, 4), 'suit'); W.ours.all.torso = 0; assert.equal(fig(0, 4), undefined);
  resetAt(W, 'ours', 'army', 0, 0); assert.equal(fig(0, 3), 'suit');
});
test('a wardrobe saved before the new suit keeps its colours and loses its pieces, and nothing saved stays nothing', () => {
  assert.equal(coloursOnly(null), null); const w = coloursOnly({ ours: { color: 0x112233, all: { head: 2, second: 5 }, squads: { 1: { limbs: 1, accent: 7 } }, men: { '0-3': { bulk: 1.2 } } }, me: { pack: 1, accent: 9 } });
  assert.equal(w.ours.color, 0x112233); assert.deepEqual(w.ours.all, { second: 5 }); assert.deepEqual(w.ours.squads[1], { accent: 7 }); assert.deepEqual(w.ours.men['0-3'], {}); assert.deepEqual(w.me, { accent: 9 });
});
