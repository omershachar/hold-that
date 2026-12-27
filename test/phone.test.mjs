// The phone (src/client/phone.js): what the watch's screen says, as rows and lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faceLines, rowSide } from '../src/client/phone.js';
import { WORDS } from '../src/client/words.js';

const T = WORDS.watch;
test('every face of the watch has words on the phone', () => {
  for (const face of ['open', 'sent', 'going', 'done', 'undone', 'failed', 'again', 'hint', 'none', 'quiet', 'ask', 'deaf']) assert.ok(faceLines({ face }, T)[0], face);
  assert.deepEqual(faceLines({ face: 'listen', seconds: 7.9 }, T), ['0:07', T.listen]); assert.equal(faceLines({ face: 'listen', free: true }, T, true)[1], T.listenTouch);
  assert.deepEqual(faceLines({ face: 'sent', kept: true }, T), T.kept); assert.deepEqual(faceLines({ face: 'word', word: ['Squad 2', 'Hold'] }, T), ['Squad 2', 'Hold']);
  assert.equal(faceLines({ face: 'listen', talk: true }, T)[0], T.talk);
});
test('a row shows a switch, a level with its mark, a mark, or a dot on the one in use', () => {
  const W = T.apps;
  assert.deepEqual(rowSide({ on: false }, W), { kind: 'switch', on: false, text: W.off }); assert.deepEqual(rowSide({ level: 0.7, mark: '70' }, W), { kind: 'level', level: 0.7, text: '70' });
  assert.equal(rowSide({ level: 3, on: true }, W).level, 1); assert.equal(rowSide({ now: true }, W).text, '●'); assert.equal(rowSide({}, W).text, '');
});
