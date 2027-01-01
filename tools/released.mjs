#!/usr/bin/env node
// The commit of main that players have. Each release is one commit on `release` whose files are exactly those of one commit of `main` (mise run ship makes it), so the two
// branches share no history after v0.87.1: `git describe`, `git merge-base` and `origin/release..origin/main` say nothing true about what came since a release. Ask here instead.
//   node tools/released.mjs                  prints that commit: git log $(node tools/released.mjs)..origin/main is what players do not have yet
//   node tools/released.mjs --check <ref>    fails unless the files of <ref> are exactly those of a commit of main
import { execFileSync } from 'node:child_process';

const git = (cwd, ...a) => { try { return execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
/** The commit of origin/main with exactly the files of `ref`, or ''. The oldest, when a change was taken back and there are two: what came since is then too much, never too little. */
export function copyOf(ref, cwd = process.cwd()) {
  const tree = git(cwd, 'rev-parse', '--verify', `${ref}^{tree}`);
  return tree && git(cwd, 'log', '--format=%T %H', 'origin/main').split('\n').findLast(l => l.startsWith(tree))?.split(' ')[1] || '';
}
/** The commit of main that the last release is a copy of; where the branches are not here, the last one they share, or the first of all. */
export const released = (cwd = process.cwd()) => copyOf('origin/release', cwd) || git(cwd, 'merge-base', 'origin/release', 'origin/main') || git(cwd, 'rev-list', '--max-parents=0', 'HEAD').split('\n').at(-1);

if (process.argv[1] === import.meta.filename) {
  const i = process.argv.indexOf('--check');
  if (i < 0) console.log(released());
  else { const ref = process.argv[i + 1] || 'HEAD', from = copyOf(ref); if (from) console.log(`${ref} is an exact copy of main at ${from}`); else { console.error(`${ref} is not an exact copy of any commit of main: mise run ship makes a release`); process.exitCode = 1; } }
}
