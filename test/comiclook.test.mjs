// Per-arena comic palettes and colour-grade helpers in steellook.js (no DOM and no WebGL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMIC_PALETTES, comicValues, gradeValues, GRADE_KEYS } from '../src/client/steellook.js';

const ROOMS = ['home', 'sphere', 'steel', 'hull', 'city', 'dojo'];

test('every arena room has a distinct five-band comic palette rising from shadow to highlight', () => {
  const seen = new Set();
  for (const key of ROOMS) {
    const p = comicValues(key);
    assert.equal(p.pal.length, 5, `${key} has five tone bands`);
    let prev = -1;
    for (const band of p.pal) {
      assert.equal(band.length, 3);
      const luma = band[0] * 0.2126 + band[1] * 0.7152 + band[2] * 0.0722;
      assert.ok(luma > prev, `${key} band luma rises (${luma.toFixed(3)} > ${prev.toFixed(3)})`);
      prev = luma;
    }
    assert.equal(p.ink.length, 3);
    assert.equal(p.haze.length, 3);
    assert.ok(p.farFade > 0 && p.farFade <= 1);
    assert.ok(p.fine > 0 && p.fine <= 1);
    seen.add(JSON.stringify(p.pal));
  }
  assert.equal(seen.size, ROOMS.length, 'each room keeps its own comic identity');
  assert.equal(comicValues('unknown'), COMIC_PALETTES.sphere, 'unknown rooms fall back to the sphere palette');
});

test('gradeValues turns a room grade into finite uniforms and passes ungraded rooms through', () => {
  const off = gradeValues(null);
  assert.equal(off.on, 0);
  for (const k of GRADE_KEYS) assert.equal(off[k], 0);
  const g = gradeValues({ sat: 1.08, con: 0.28, teal: 1.15, warm: 0.35, vig: 0.42, grain: 0.012 });
  assert.equal(g.on, 1);
  assert.equal(g.sharpen, 0);
  assert.equal(g.sat, 1.08);
});
