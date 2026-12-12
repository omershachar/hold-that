// The desktop app's update note on the title: one state, one line, and the Update button only where a press does something.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateNote, reloadOk } from '../src/client/updatenote.js';

test('with no newer version the note and the button are hidden', () => {
  for (const u of [null, undefined, {}, { state: 'out' }]) assert.deepEqual(updateNote(u), { hidden: true, text: '', button: null, busy: false });
});
test('a version that is out and can be fetched shows the Update button', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'out' }), { hidden: false, text: 'Version 0.23.0 is out.', button: 'Update', busy: false });
});
test('a version this app cannot fetch itself is named with no button', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'manual' }), { hidden: false, text: 'Version 0.23.0 is out.', button: null, busy: false });
});
test('a fetch that is running shows its percent and no button', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'fetching', percent: 40.4 }), { hidden: false, text: 'Fetching version 0.23.0: 40%', button: null, busy: true });
  assert.equal(updateNote({ version: '0.23.0', state: 'fetching', percent: 0 }).text, 'Fetching version 0.23.0: 0%');
});
test('a fetch with no percent yet still says it is fetching', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'fetching' }), { hidden: false, text: 'Fetching version 0.23.0.', button: null, busy: true });
});
test('a fetched version says it installs when the game closes', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'ready', percent: 100 }), { hidden: false, text: 'Version 0.23.0 is ready. It installs when you close the game.', button: null, busy: false });
});
test('a fetch that failed says so and offers the button again', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'failed' }), { hidden: false, text: 'Version 0.23.0 was not fetched.', button: 'Try again', busy: false });
});
test('an older app with no state reads as ready or as out with no button', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', ready: true }), updateNote({ version: '0.23.0', state: 'ready' }));
  assert.deepEqual(updateNote({ version: '0.23.0', ready: false }), updateNote({ version: '0.23.0', state: 'manual' }));
});
test('a state this page does not know names the version and offers nothing to press', () => {
  assert.deepEqual(updateNote({ version: '0.23.0', state: 'later' }), { hidden: false, text: 'Version 0.23.0 is out.', button: null, busy: false });
});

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
