// What could be cleaned up: exports nobody uses, code written twice, branches and worktrees whose work is already in main.
// It only lists. Whether a thing goes is a person's decision: "used by tests only" may be a rule worth keeping, and a word used only through a
// string (window.__holdthat, a data file) can look unused here. An export looked at and kept says so in a comment of its file,
// "(tidy: keep NAME: why)", and is not listed again. mise run tidy
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';

const DIRS = ['src', 'server', 'beside', 'tools', 'test', 'desktop', 'mise-tasks'], SKIP = new Set(['node_modules', 'app', 'dist', 'art']);
// what is looked at for a name or a file nobody uses: the game, what stands beside it and the workshop's modules
const GAME = /^(src|server|beside\/(lab|testroom|agents|services))\//;
const walk = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap(e => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
export function readCode(root) {
  const code = f => /\.(m?js|cjs|html)$/.test(f) || f.includes('mise-tasks' + path.sep);
  return Object.fromEntries([...DIRS.flatMap(d => walk(path.join(root, d))), ...fs.readdirSync(root).filter(f => /\.(m?js|html)$/.test(f)).map(f => path.join(root, f))]
    .filter(code).map(f => [path.relative(root, f).split(path.sep).join('/'), fs.readFileSync(f, 'utf8')]));
}

const isTest = f => f.startsWith('test/') || f.endsWith('.test.mjs');
// a name in a comment is no use of it: whole-line comments and the tail after "; //" or " // " go before counting
const bare = s => s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/([;{}),]\s*)\/\/ .*$/gm, '$1');
// taking a list of files -> text. "nowhere": the export is its only mention. "tests": only test files (and the sim's own list of exports) name it
export function unusedExports(files) {
  const words = Object.fromEntries(Object.entries(files).map(([f, s]) => { const m = new Map(); for (const w of bare(s).matchAll(/[\w$]+/g)) m.set(w[0], (m.get(w[0]) || 0) + 1); return [f, m]; }));
  const list = 'src/sim/index.js', nowhere = [], tests = [];
  for (const f of Object.keys(files)) {
    if (!GAME.test(f) || isTest(f)) continue;
    const text = bare(files[f]), names = new Set([...text.matchAll(/export (?:async )?(?:function\*?|class) ([\w$]+)/g)].map(m => m[1]));
    for (const m of text.matchAll(/export (?:const|let) ([^\n]*)/g)) for (const n of declared(m[1])) names.add(n);
    for (const n of names) {
      if (words[f].get(n) > 1 || files[f].includes('tidy: keep ' + n + ':')) continue;
      const by = Object.keys(files).filter(g => g !== f && g !== list && words[g].has(n));
      if (!by.length) nowhere.push(f + ': ' + n); else if (by.every(isTest)) tests.push(f + ': ' + n);
    }
  }
  return { nowhere, tests };
}
// a module no other file names, by its file name without the ending: nothing can import it
export const unusedFiles = files => Object.keys(files).filter(f => GAME.test(f) && !isTest(f) && /\.m?js$/.test(f) && !Object.entries(files).some(([g, s]) => g !== f && !isTest(g) && bare(s).includes(f.split('/').pop())));

// the names of "A = 1, B = [2, 3], C = f(a, b)": commas inside brackets and strings belong to the value
function declared(s) {
  const out = []; let deep = 0, q = '', from = 0; const take = to => { const m = /^\s*([\w$]+)\s*(=|$)/.exec(s.slice(from, to)); if (m) out.push(m[1]); };
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'" || c === '\x60') q = c; else if ('([{'.includes(c)) deep++; else if (')]}'.includes(c)) deep--;
    else if (!deep && c === ';') { take(i); return out; } else if (!deep && c === ',') { take(i); from = i + 1; } }
  take(s.length); return out;
}

// the same run of lines in two places: LINES in a row and at least CHARS long, so a pair of closing braces is not a find
const LINES = 4, CHARS = 240;
export function copies(files, dirs = /^(src|server|beside|tools)\//) {
  const at = new Map(), rows = {};
  for (const [f, s] of Object.entries(files)) { if (!dirs.test(f)) continue;
    rows[f] = s.split('\n').map((t, i) => ({ t: t.trim(), n: i + 1 })).filter(r => r.t && !/^(\/\/|import )/.test(r.t));
    for (let i = 0; i + LINES <= rows[f].length; i++) { const k = rows[f].slice(i, i + LINES).map(r => r.t).join('\n'); if (k.length >= CHARS) { if (!at.has(k)) at.set(k, []); at.get(k).push([f, i]); } } }
  const out = [], seen = new Set();
  for (const places of at.values()) for (let a = 0; a < places.length; a++) for (let b = a + 1; b < places.length; b++) {
    const [f, i] = places[a], [g, j] = places[b]; if (seen.has(f + i + '|' + g + j) || (f === g && j < i + LINES)) continue;
    let n = 0; while (rows[f][i + n] && rows[g][j + n] && rows[f][i + n].t === rows[g][j + n].t) { seen.add(f + (i + n) + '|' + g + (j + n)); n++; }
    out.push({ lines: n, a: f + ':' + rows[f][i].n, b: g + ':' + rows[g][j].n });
  }
  return out.sort((x, y) => y.lines - x.lines);
}

const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
// a squash merge leaves no trace in the history, so the question is asked of the files: would merging it into main change anything?
const here = () => git('rev-parse', '--abbrev-ref', 'HEAD');
const inMain = (ref, main) => git('merge-tree', '--write-tree', main, ref) === git('rev-parse', main + '^{tree}');
export function leftovers(main = 'origin/main') {
  const trees = (git('worktree', 'list', '--porcelain') || '').split('\n\n').filter(Boolean).map(b => ({ dir: /^worktree (.*)$/m.exec(b)?.[1], ref: /^branch refs\/heads\/(.*)$/m.exec(b)?.[1], head: /^HEAD (.*)$/m.exec(b)?.[1], gone: /^prunable/m.test(b) }));
  const refs = p => (git('for-each-ref', '--format=%(refname:short)', p) || '').split('\n').filter(Boolean);
  return {
    branches: [...refs('refs/heads').filter(b => b !== 'main' && b !== 'release' && b !== here()), ...refs('refs/remotes/origin').filter(b => b !== main && b !== 'origin' && b !== 'origin/HEAD' && b !== 'origin/release')].filter(b => inMain(b, main)),
    worktrees: trees.slice(1).filter(t => !t.gone && t.ref !== here() && t.ref !== 'release' && inMain(t.head, main)).map(t => t.dir + (git('-C', t.dir, 'status', '--porcelain') ? '  (has changes not committed: keep it)' : '')),
    moved: trees.filter(t => t.gone).map(t => t.dir),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const files = readCode(process.cwd()), dead = unusedExports(files), alone = unusedFiles(files), twice = copies(files), left = leftovers();
  if (process.argv.includes('--json')) console.log(JSON.stringify({ files: alone, ...dead, copies: twice, ...left }, null, 1));
  else {
    const say = (title, rows) => console.log('\n' + title + ': ' + (rows.length || 'none') + rows.map(r => '\n  ' + r).join(''));
    say('Files nothing uses', alone); say('Exports used nowhere', dead.nowhere); say('Exports only tests use', dead.tests);
    say('Code written twice', twice.map(c => c.lines + ' lines  ' + c.a + '  ' + c.b));
    say('Branches already in main', left.branches); say('Worktrees already in main', left.worktrees);
    say('Worktrees git cannot find (moved, maybe in use: ask before pruning)', left.moved);
    console.log('\nNothing was changed.');
  }
}
