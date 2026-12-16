// The desktop app's update note on the title: one state, one line, and the Update button only where a press does something.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateNote, reloadOk } from '../src/client/updatenote.js';

// The web game's reload onto a new build: only where it loses nothing
const calm = { mode: 'title', attract: true, online: false, watching: false, inRoom: false, recording: false };
test('the title and the menus in front of the title battle reload onto a new build', () => {
  for (const mode of ['title', 'attract', 'help', 'news', 'settings', 'modes', 'mp']) assert.equal(reloadOk({ ...calm, mode }), true, mode);
  assert.equal(reloadOk({ ...calm, attract: false }), true, 'the title before its battle has started');
});
test('a battle of the player\'s never reloads, even paused or under its settings and help', () => {
  for (const mode of ['intro', 'play', 'pause', 'outro', 'end', 'replay', 'giants']) assert.equal(reloadOk({ ...calm, mode, attract: false }), false, mode);
  for (const mode of ['settings', 'help']) assert.equal(reloadOk({ ...calm, mode, attract: false }), false, mode + ' over a battle');
});
test('a room, watching, online play and a clip being saved wait for the reload', () => {
  for (const k of ['online', 'watching', 'inRoom', 'recording']) assert.equal(reloadOk({ ...calm, mode: 'mp', [k]: true }), false, k);
  assert.equal(reloadOk(null), false);
});
