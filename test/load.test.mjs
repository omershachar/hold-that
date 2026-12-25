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
import { parseNoise } from '../tools/load-noise.mjs';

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
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});

test('what --noise accepts', () => {
  assert.equal(parseNoise('off').rates, null); assert.equal(parseNoise(undefined).name, 'off');
  assert.ok(parseNoise('light').rates.boardPages > 0 && parseNoise('heavy').rates.journey > parseNoise('light').rates.journey);
  const c = parseNoise('board=3,voice=0.5'); assert.equal(c.name, 'custom'); assert.equal(c.rates.boardPages, 3); assert.equal(c.rates.voice, 0.5); assert.equal(c.rates.tell, 0);
  assert.throws(() => parseNoise('loud')); assert.throws(() => parseNoise('board=x')); assert.throws(() => parseNoise('board=-1'));
});

test('a noisy scenario: the same scenario quiet and with the Board, Tell us, moments and status page in use, side by side', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-loadtest-')), file = path.join(dir, 'run.json');
  try {
    const { error, stdout, stderr } = await run(['--quick', '--humans', '2', '--soldiers', '8', '--rooms', '1', '--seconds', '3', '--warm', '1', '--noise', 'board=3,add=2,voice=1,tell=1,journey=3,status=2,page=1', '--json', file]);
    assert.ifError(error); assert.ok(!/FAILED/.test(stderr), stderr);
    const r = JSON.parse(fs.readFileSync(file, 'utf8')); assert.equal(r.scenarios.length, 2);
    const [q, n] = r.scenarios; assert.equal(q.noiseLevel, 'off'); assert.equal(q.noise, null); assert.equal(n.noiseLevel, 'custom');
    for (const s of [q, n]) { assert.ok(s.cpuPercent > 0 && s.snapshotsPerSec > 0 && s.step.samples > 0, 'the game was measured'); assert.ok(s.eventLoop && s.eventLoop.maxMs >= 0 && s.eventLoop.p99Ms >= 0, 'the loop stall'); }
    const z = n.noise; for (const k of ['requests', 'requestsPerSec', 'bytesUp', 'bytesDown', 'bytesPerSec', 'slowestMs']) assert.ok(z[k] > 0, `noise.${k} is positive: ${z[k]}`);
    assert.ok(z.refused >= 0 && z.errors >= 0 && typeof z.staticSkipped === 'boolean'); assert.ok(z.byEndpoint['board read'].requests > 0 && z.byEndpoint['status page'].requests > 0);
    assert.match(stdout, /\| custom \|/); assert.match(r.markdown, /Noise req\/s/);
    const cmp = await run(['--compare', file]); assert.ifError(cmp.error); assert.match(cmp.stdout, /2\/8\/1 \| custom \|/); assert.match(cmp.stdout, /CPU % quiet/);
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});

test('the live game\'s port is refused, by the server child itself', async () => {
  const r = await new Promise(res => execFile(process.execPath, [TOOL, '--child'], { env: { ...process.env, PORT: '8790' }, timeout: 20_000 }, (error, stdout, stderr) => res({ error, stderr })));
  assert.ok(r.error && r.error.code === 2, 'exit 2'); assert.match(r.stderr, /refusing port 8790/);
});
