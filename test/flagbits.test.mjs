// A soldier's flags in a snapshot are one number built with JavaScript's 32-bit `<<` and `|`: bit 31 turns the number negative and `1 << 32` wraps onto bit 0, so a new flag
// past bit 30 would silently read as another. This reads flagsOf in src/net/protocol.js and checks every flag sits in bits 0 to 30, each in bits of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/net/protocol.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('function flagsOf(s) {'), src.indexOf('\n}\n', src.indexOf('function flagsOf(s) {'))).replace(/\/\*[\s\S]*?\*\//g, '');
const parts = JSON.parse(src.match(/const PARTS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
// the fields wider than a bit, and how many bits their largest value takes: the legs' coil (Math.ceil(charge * 3), at most 3) and the style (its place in STYLE_WIRE, at most 2)
const WIDE = { 'Math.ceil(s.charge * 3)': 2, 'styleBits(s.style)': 2 };

// each flag as [what it is, the bits it may set]
function flags() {
  const out = [];
  for (const [, e] of body.matchAll(/f \|= ([^;]+);/g)) {
    const t = e.trim(); let m;
    if (/^\d+$/.test(t)) out.push([t, Number(t)]);
    else if ((m = t.match(/^1 << (\d+)$/))) out.push([t, 2 ** Number(m[1])]);
    else if (t === '1 << i') parts.forEach((k, i) => out.push([`part ${k}`, 2 ** i]));
    else if ((m = t.match(/^(.+) << (\d+)$/)) && WIDE[m[1]]) out.push([t, (2 ** WIDE[m[1]] - 1) * 2 ** Number(m[2])]);
    else assert.fail(`a flag this test cannot read: "${t}" (a field wider than a bit goes in WIDE with its width)`);
  }
  return out;
}

test('every soldier flag in a snapshot sits in bits 0 to 30, so none wraps or turns the number negative', () => {
  const f = flags(); assert.ok(f.length >= 29, `only ${f.length} flags read: the parse has lost some`);
  for (const [name, mask] of f) assert.ok(Number.isInteger(mask) && mask > 0 && mask < 2 ** 31, `${name} reaches bit 31 or past it`);
});

test('no two soldier flags in a snapshot share a bit', () => {
  let seen = 0; const who = {};
  for (const [name, mask] of flags()) {
    for (let b = 0; b < 31; b++) if (mask & (2 ** b)) { assert.ok(!(seen & (2 ** b)), `${name} shares bit ${b} with ${who[b]}`); who[b] = name; }
    seen |= mask;
  }
});
