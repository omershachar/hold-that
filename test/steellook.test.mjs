import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeValues, poolAt, lampOf, POOLS, STENCILS, wallAxes, GRADE_KEYS } from '../src/client/steellook.js';

test('a room with no grade is passed through untouched, whatever numbers it carried', () => {
  const v = gradeValues(undefined); assert.equal(v.on, 0); for (const k of GRADE_KEYS) assert.equal(v[k], 0);
  assert.deepEqual(gradeValues({ sharpen: 0.6, sat: 0.88 }), { on: 1, sharpen: 0.6, sat: 0.88, con: 0, teal: 0, warm: 0, vig: 0, grain: 0 });
});

test('a work light pool lights only its own wall, brightest near its lamp, and nothing at a gate', () => {
  const h = 60, P = POOLS[0], [u, v] = wallAxes(P.wall), a = 'xyz'.indexOf(P.wall[1]);
  const at = (du, dv) => { const p = [0, 0, 0]; p[a] = (P.wall[0] === '+' ? 1 : -1) * h; p[u] = P.at[0] + du; p[v] = P.at[1] + dv; return p; };
  assert.ok(poolAt(at(0, 0), h) > 0.8);
  assert.ok(poolAt(at(0, P.r[1] * 0.4), h) > poolAt(at(0, -P.r[1] * 0.4), h), 'the top of the pool, under the lamp, is the bright side');
  assert.equal(poolAt(at(P.r[0] * 1.2, 0), h), 0);
  const off = at(0, 0); off[a] *= -1; assert.equal(poolAt(off, h), 0, 'the facing wall is not lit by it');
  for (const z of [-h, h]) assert.equal(poolAt([0, 0, z], h), 0, 'the gates stay clear of the pools');
  for (const Q of POOLS) assert.equal(Math.abs(lampOf(Q, h)['xyz'.indexOf(Q.wall[1])]), h);
});

test('the stencils stay on the walls, clear of the gates and the edges', () => {
  for (const S of STENCILS) { assert.notEqual(S.wall[1], 'z'); for (const c of S.at) assert.ok(Math.abs(c) + S.size / 2 < 58); }
});
