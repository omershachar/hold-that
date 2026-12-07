import test from 'node:test';
import assert from 'node:assert/strict';
import { carrySaves, PREFIX, OLD_PREFIX } from '../src/client/saves.js';

// a browser's storage, as far as the game uses it
function storage(init = {}) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, all: () => Object.fromEntries(m) };
}

test('saves kept under the old name are copied to the new one once, and the old keys stay', () => {
  const s = storage({ [OLD_PREFIX + 'settings']: '{"fov":95}', [OLD_PREFIX + 'flown']: '1', 'someone.else': 'x' });
  assert.equal(carrySaves(s), 2);
  const all = s.all();
  assert.equal(all[PREFIX + 'settings'], '{"fov":95}'); assert.equal(all[PREFIX + 'flown'], '1');
  assert.equal(all[OLD_PREFIX + 'settings'], '{"fov":95}'); assert.equal(all[OLD_PREFIX + 'flown'], '1');
  assert.equal(all['someone.else'], 'x'); assert.equal(Object.keys(all).some(k => k.endsWith('someone.else') && k !== 'someone.else'), false);
});

test('a save already under the new name is not overwritten by the old one', () => {
  const s = storage({ [OLD_PREFIX + 'settings']: '{"fov":95}', [PREFIX + 'settings']: '{"fov":70}', [OLD_PREFIX + 'name']: '"Ada"' });
  assert.equal(carrySaves(s), 1);
  assert.equal(s.getItem(PREFIX + 'settings'), '{"fov":70}'); assert.equal(s.getItem(PREFIX + 'name'), '"Ada"');
});

test('the copy is made once: a later visit does not bring back what the old keys held', () => {
  const s = storage({ [OLD_PREFIX + 'settings']: '{"fov":95}' });
  carrySaves(s); s.setItem(PREFIX + 'settings', '{"fov":60}'); s.setItem(OLD_PREFIX + 'late', '1');
  assert.equal(carrySaves(s), 0);
  assert.equal(s.getItem(PREFIX + 'settings'), '{"fov":60}'); assert.equal(s.getItem(PREFIX + 'late'), null);
});

test('a new player has nothing to carry, and a storage that refuses is no error', () => {
  assert.equal(carrySaves(storage()), 0);
  assert.equal(carrySaves({ get length() { throw new Error('refused'); }, getItem() { throw new Error('refused'); } }), 0);
  assert.equal(carrySaves(undefined), 0);
});
