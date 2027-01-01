// The shell helper for the MCP server (tools/mcp-call.mjs): bad JSON arguments fail cleanly before connecting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOL = fileURLToPath(new URL('../tools/mcp-call.mjs', import.meta.url));

test('a broken JSON argument prints one line on stderr and exits with code 2 before connecting', () => {
  const r = spawnSync(process.execPath, [TOOL, 'battle_start', '{bad'], { encoding: 'utf8' });
  const trimmed = r.stderr.replace(/\r?\n$/, '');
  const lines = trimmed ? trimmed.split(/\r?\n/) : [];
  assert.equal(lines.length, 1, r.stderr);
  assert.equal(r.status, 2, r.stderr);
});
