// The unit tests a change needs: every test but the slow ones, and of those the ones for the part it touches. `npm test` is all of them: once a night on GitHub, and before a release.
//   node tools/fast-tests.mjs [--base <commit>] [--none]      --none: no slow test, whatever was touched
//   node tools/fast-tests.mjs --learn <the output of npm test>      writes the list again, test/slow.json: every test that took a second or more. Do it from a run on a quiet machine
// A test that is new or was given another name is not on the list, so it runs: the list can only be too short, never hide a test nobody measured
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { released } from './released.mjs';
const ROOT = path.join(import.meta.dirname, '..'), LIST = path.join(ROOT, 'test/slow.json'), SLOW = 1000, argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
// [what a changed file matches, the test files whose slow tests it wants]
export const AREAS = [
  [/^src\/sim\/(ai\.js|mind\/(?!cop|runner|wheel))/, /(mind|botlab|sim|games)\.test/],
  [/^src\/sim\/(chase|ways|police|mind\/cop)/, /(chase|police|cop|ways|arrest|cell)[\w-]*\.test/],
  [/^src\/sim\/penthouse/, /penthouse|seat|keep/],
  [/^src\/sim\/(opencity|halls|river|people|far|car|tow|rooftops|games|mind\/(runner|wheel))/, /(city|halls|people|games|car|river|tow|roof|far)[\w-]*\.test/],
  [/^src\/sim\/(world|physics|contact|gravity|line|ctx|constants|combat|blade|weapons|dmath)\.js/, /(sim|contact|sphere|determinism|gravity|line|blade|sword)[\w-]*\.test/],
  [/^src\/sim\/(keep|tables|copy|moves|battles)\.js/, /(keep|ahead)[\w-]*\.test/],
  [/^src\/client\/reel/, /showreel\.test/], [/^(src\/client\/(pair|lockstep)|server\/pair)/, /pair[\w-]*\.test/],
];
export const wanted = (changed, slow) => slow.filter(t => AREAS.some(([c, f]) => f.test(t.file) && changed.some(p => c.test(p)))).map(t => t.name);
const esc = s => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const files = () => fs.globSync(['test/*.test.mjs', 'beside/**/*.test.mjs'], { cwd: ROOT });
if (process.argv[1] === import.meta.filename) {
  if (opt('--learn')) {
    const text = files().map(f => [f.replaceAll('\\', '/'), fs.readFileSync(path.join(ROOT, f), 'utf8')]), out = [];
    for (const [, name, ms] of fs.readFileSync(opt('--learn'), 'utf8').matchAll(/^ok \d+ - (.+)\n {2}---\n {2}duration_ms: ([\d.]+)/gm)) { if (+ms < SLOW) continue; const n = name.replace(/\\([#\\])/g, '$1'); out.push({ name: n, file: text.find(([, t]) => t.includes(n) || t.includes(n.replaceAll("'", "\\'")))?.[0] || '' }); }
    fs.writeFileSync(LIST, JSON.stringify(out.sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name)), null, 1) + '\n'); console.log(`${out.length} slow tests in test/slow.json`);
  } else {
    const slow = JSON.parse(fs.readFileSync(LIST, 'utf8')), git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); } catch { return []; } };
    const changed = argv.includes('--none') ? [] : [...git('diff', '--name-only', `${opt('--base') || released(ROOT)}...HEAD`), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')];
    const keep = new Set(wanted(changed, slow)), skip = slow.filter(t => !keep.has(t.name));
    console.log(`${skip.length} slow tests left for the night and the release, ${keep.size} run for what was touched`);
    spawn(process.execPath, ['--test', ...skip.map(t => `--test-skip-pattern=/^${esc(t.name)}$/`), ...files()], { cwd: ROOT, stdio: 'inherit' }).on('exit', c => { process.exitCode = c ?? 1; });
  }
}
