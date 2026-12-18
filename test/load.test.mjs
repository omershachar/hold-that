// The load tool (tools/load.mjs): its smallest scenario, 3 seconds, against a server of its own that it starts and stops,
// and the shape of the report. Numbers are only asked to exist and be positive: a slow runner changes what they are, not whether.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { skipReason } from '../tools/load.mjs';

const TOOL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'load.mjs');
const run = args => new Promise(res => execFile(process.execPath, [TOOL, ...args], { timeout: 150_000 }, (error, stdout, stderr) => res({ error, stdout, stderr })));

test('which scenarios the rules of a battle allow', () => {
  assert.equal(skipReason(2, 8, 1), null); assert.equal(skipReason(16, 40, 8), null); assert.equal(skipReason(16, 80, 1), null);
  assert.match(skipReason(16, 8, 1), /more people than soldiers/); assert.match(skipReason(2, 7, 1), /even/); assert.match(skipReason(2, 90, 1), /even/);
});

test('the quick matrix\'s smallest scenario runs on a server of its own and the report has its shape', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-loadtest-')), file = path.join(dir, 'run.json');
  try {
    const { error, stdout, stderr } = await run(['--quick', '--humans', '2', '--soldiers', '8', '--rooms', '1', '--seconds', '3', '--warm', '1', '--json', file]);
    assert.ifError(error); assert.ok(!/FAILED/.test(stderr), stderr);
    const r = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const k of ['cpu', 'cores', 'ramMb', 'node', 'os', 'game']) assert.ok(r.machine[k], 'machine.' + k);
    assert.ok(r.machine.game.version && r.machine.game.protocol, 'the game\'s version and protocol');
    assert.equal(r.scenarios.length, 1); const s = r.scenarios[0];
    assert.deepEqual([s.humans, s.soldiers, s.rooms], [2, 8, 1]); assert.equal(s.soldiersSeen, 8); assert.equal(s.battlesLive, 1);
    for (const k of ['cpuPercent', 'rssPeakMb', 'rssEndMb', 'toClientBytesPerSec', 'fromClientBytesPerSec', 'msgsInPerSec', 'msgsOutPerSec', 'snapshotsPerSec', 'serverBytesOutPerClientPerSec']) assert.ok(s[k] > 0, `${k} is positive: ${s[k]}`);
    assert.ok(s.step.samples > 0 && s.step.meanMs >= 0 && s.step.worstMs >= s.step.meanMs, 'step time from the status page');
    assert.ok(s.lateVisits.of > 0 && s.lateVisits.late >= 0);
    assert.match(stdout, /\| 2 \| 8 \| 1 \|/); assert.match(r.markdown, /CPU, % of a core/);
    const cmp = await run(['--compare', file, file]); assert.ifError(cmp.error); assert.match(cmp.stdout, /2\/8\/1/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the live game\'s port is refused, by the server child itself', async () => {
  const r = await new Promise(res => execFile(process.execPath, [TOOL, '--child'], { env: { ...process.env, PORT: '8790' }, timeout: 20_000 }, (error, stdout, stderr) => res({ error, stderr })));
  assert.ok(r.error && r.error.code === 2, 'exit 2'); assert.match(r.stderr, /refusing port 8790/);
});
