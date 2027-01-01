import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { copyOf, released } from '../tools/released.mjs';

const noGit = (() => { try { execFileSync('git', ['--version']); return false; } catch { return 'no git here (the Docker image)'; } })();
test('a release is an exact copy of one commit of main, the next never conflicts, and what came since is counted from that commit', { skip: noGit }, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'released-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (branch, text) => { git('checkout', '-q', branch); fs.writeFileSync(path.join(dir, 'game.txt'), text); git('add', '.'); git('commit', '-q', '-m', text); git('update-ref', `refs/remotes/origin/${branch}`, 'HEAD'); return git('rev-parse', 'HEAD'); };
  // as mise run ship and GitHub's squash do it
  const ship = from => { const one = git('commit-tree', `${from}^{tree}`, '-p', 'origin/release', '-m', 'v'); git('checkout', '-q', 'release'); git('merge', '-q', '--squash', one); git('commit', '-q', '-m', 'v'); git('update-ref', 'refs/remotes/origin/release', 'HEAD'); };
  git('init', '-q', '-b', 'main'); git('commit', '-q', '--allow-empty', '-m', 'begun'); commit('main', 'one'); git('branch', 'release'); git('update-ref', 'refs/remotes/origin/release', 'HEAD');
  const two = commit('main', 'two'); commit('main', 'three'); ship(two); assert.equal(released(dir), two);
  const four = commit('main', 'four'); commit('main', 'five'); ship(four); assert.equal(released(dir), four); // (the same line changed on both sides of the first release: a plain squash of main conflicts here)
  assert.equal(git('rev-list', '--count', 'release'), '4'); assert.equal(git('rev-list', '--count', `${released(dir)}..main`), '1');
  commit('release', 'changed on release by hand'); assert.equal(copyOf('origin/release', dir), '');
});
