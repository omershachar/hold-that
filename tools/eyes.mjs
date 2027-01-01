#!/usr/bin/env node
// What `mise run eyes` prints: the whole program on one screen. This checkout (version, protocol, commit, tag), the live
// game (what mise run status reads, and whether it is behind this checkout), GitHub (pull requests, workflow runs, the
// latest release, issues) and sizes. --json prints one object for a script or an agent.
// It only reads: it starts, stops and changes nothing. A value it cannot read is null, printed as "not known"; a part of
// GitHub that does not answer in 20 seconds is null, printed as "not reachable". No token is in what it prints.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { released } from './released.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISSUES_SHOWN = 40, GH_MS = 20_000;

// one command, its output or null: never a throw, and never longer than its deadline
const run = (cmd, args, ms = 5000) => new Promise(done => {
  try { execFile(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: ms, maxBuffer: 8 << 20 }, (err, out, errOut) => done(err ? { out: null, err: String(errOut || err.message) } : { out, err: '' })); }
  catch (e) { done({ out: null, err: String(e.message) }); }
});
const text = async (cmd, args, ms) => { const r = await run(cmd, args, ms); return r.out == null ? null : r.out.trim(); };
const parse = s => { try { return s == null ? null : JSON.parse(s); } catch { return null; } };
const read = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return null; } };
const names = dir => { try { return fs.readdirSync(path.join(ROOT, dir)); } catch { return null; } };
const num = v => String(v).split('.').map(Number), cmp = (a, b) => { const x = num(a), y = num(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

// a pull request's checks as one word, from GitHub's list of them
export function checksState(rollup) {
  if (!Array.isArray(rollup)) return null;
  if (!rollup.length) return 'none';
  const of = c => String(c.conclusion || c.state || c.status || '').toUpperCase();
  if (rollup.some(c => ['FAILURE', 'ERROR', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(of(c)))) return 'failing';
  if (rollup.some(c => ['PENDING', 'QUEUED', 'IN_PROGRESS', 'EXPECTED', 'WAITING', 'REQUESTED'].includes(of(c)))) return 'running';
  if (rollup.some(c => of(c) === 'CANCELLED')) return 'cancelled'; // (nothing failed, one was stopped: a job since removed, or a newer push)
  return 'passing';
}

async function build() {
  const pkg = parse(read('package.json')), proto = /export const PROTOCOL = (\d+)/.exec(read('src/net/protocol.js') || '');
  const [commit, branch, dirty, lastTag] = await Promise.all([text('git', ['rev-parse', '--short', 'HEAD']), text('git', ['branch', '--show-current']), text('git', ['status', '--porcelain']), text('git', ['for-each-ref', '--sort=-v:refname', '--count=1', '--format=%(refname:short)', 'refs/tags/v*'])]);
  const ahead = lastTag ? await text('git', ['rev-list', '--count', `${released(ROOT)}..main`]) : null;
  return { version: pkg ? pkg.version : null, protocol: proto ? +proto[1] : null, commit: commit || null, branch: branch == null ? null : branch || '(no branch)', clean: dirty == null ? null : dirty === '',
    lastTag: lastTag || null, mainAhead: ahead == null || ahead === '' ? null : +ahead };
}

// the live game, as mise run status --json reads it (tools/host.mjs asks the server and Docker; it changes neither)
async function live(version) {
  const s = parse(await text(process.execPath, ['tools/host.mjs', '--json'], 30_000));
  if (!s) return null;
  return { running: s.running, port: s.port, version: s.version, health: s.container ? s.container.health || s.container.state : null, since: s.container ? s.container.since : null,
    rooms: s.running ? s.rooms : null, clients: s.running ? s.clients : null, share: s.share ? s.share.on : null,
    behind: s.running && s.version && version ? cmp(s.version, version) < 0 : null, statusPage: s.running ? !!s.statusPage : null };
}

async function github() {
  const gh = async args => { const r = await run('gh', args, GH_MS); return { data: parse(r.out), err: r.err }; };
  const [pulls, runs, release, issues] = await Promise.all([
    gh(['pr', 'list', '--state', 'open', '--limit', '30', '--json', 'number,title,statusCheckRollup']),
    gh(['run', 'list', '--limit', '5', '--json', 'workflowName,headBranch,status,conclusion']),
    gh(['release', 'view', '--json', 'tagName,publishedAt,assets']),
    gh(['issue', 'list', '--state', 'open', '--limit', '1000', '--json', 'number,title,createdAt'])]);
  return {
    pulls: pulls.data && pulls.data.map(p => ({ number: p.number, title: p.title, checks: checksState(p.statusCheckRollup) })),
    runs: runs.data && runs.data.map(r => ({ name: r.workflowName, branch: r.headBranch, result: r.status === 'completed' ? r.conclusion || null : r.status || null })),
    release: release.data ? { tag: release.data.tagName, date: String(release.data.publishedAt || '').slice(0, 10) || null, assets: Array.isArray(release.data.assets) ? release.data.assets.length : null }
      : /release not found/i.test(release.err) ? { tag: null, date: null, assets: null } : null,
    issues: issues.data && issues.data.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).map(i => ({ number: i.number, title: i.title })),
  };
}

function sizes() {
  const assets = names('dist/assets'), tests = names('test'), tools = names('tools');
  let bytes = null; try { if (assets) bytes = assets.reduce((n, f) => n + fs.statSync(path.join(ROOT, 'dist/assets', f)).size, 0); } catch { bytes = null; }
  return { built: fs.existsSync(path.join(ROOT, 'dist')), pageBytes: bytes, unitTestFiles: tests && tests.filter(f => f.endsWith('.test.mjs')).length,
    browserSuites: tools && tools.filter(f => /^e2e-.+\.cjs$/.test(f) && f !== 'e2e-lib.cjs').length };
}

export async function collect() {
  const b = await build(), [l, g] = await Promise.all([live(b.version), github()]);
  return { build: b, live: l, github: g, sizes: sizes() };
}

// The pure part: what was collected, as the lines a terminal shows. `width` cuts a long title, so a row stays a row.
export function eyesLines(o, width = 100) {
  const nk = v => v == null || v === '' ? 'not known' : String(v), n = (c, word) => c == null ? `${word}s not known` : `${c} ${word}${c === 1 ? '' : 's'}`;
  const cut = (s, w) => { s = String(s).replace(/\s+/g, ' '); return s.length > w ? s.slice(0, Math.max(1, w - 1)) + '…' : s; };
  const out = [], row = (k, v) => out.push(`  ${k.padEnd(12)}${v}`);
  // a table: every column as wide as its widest cell, the title cut so the last column still fits
  const table = (rows, titleCol) => { if (!rows.length) return;
    const w = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length))); w[titleCol] = Math.min(w[titleCol], Math.max(8, width - 4 - w.reduce((a, x, i) => a + (i === titleCol ? 0 : x + 2), 0)));
    for (const r of rows) out.push('    ' + r.map((c, i) => (i === titleCol ? cut(c, w[i]) : c).padEnd(w[i])).join('  ').trimEnd()); };

  const b = o.build || {};
  out.push('Build (this checkout)');
  row('version', nk(b.version)); row('protocol', nk(b.protocol));
  row('commit', `${nk(b.commit)} on ${nk(b.branch)}, the tree is ${b.clean == null ? 'not known' : b.clean ? 'clean' : 'not clean'}`);
  row('last tag', b.lastTag ? `${b.lastTag}, main is ${b.mainAhead == null ? 'not known how far' : n(b.mainAhead, 'commit')} ahead of it` : 'not known');

  const l = o.live;
  out.push('', `Live game${l && l.port ? ` (port ${l.port})` : ''}`);
  if (!l) row('state', 'not known');
  else if (!l.running) row('state', `not running${l.health ? ` (its container is ${l.health})` : ''}`);
  else {
    row('state', `running v${nk(l.version)}${l.health ? `, ${l.health}` : ', health not known'}${l.since ? `, ${l.since.toLowerCase()}` : ''}`);
    row('on it', `${n(l.clients, 'client')}, ${n(l.rooms, 'room')}`);
    row('share', l.share == null ? 'not known' : l.share ? 'ON: a public link is open' : 'off');
    row('status page', l.statusPage == null ? 'not known' : l.statusPage ? 'on' : 'off, or its key is not in this shell');
    row('checkout', l.behind == null ? 'not known' : l.behind ? `BEHIND: it runs v${l.version}, this checkout is v${b.version}` : l.version === b.version ? 'the same version as this checkout' : `ahead: it runs v${l.version}, this checkout is v${b.version}`);
  }

  const g = o.github || {}, gone = '  not reachable';
  out.push('', `GitHub: open pull requests${g.pulls ? ` (${g.pulls.length})` : ''}`);
  if (!g.pulls) out.push(gone); else if (!g.pulls.length) out.push('  none');
  else table(g.pulls.map(p => [`#${p.number}`, nk(p.title), `checks ${p.checks == null ? 'not known' : p.checks}`]), 1);
  out.push('', 'GitHub: the last workflow runs');
  if (!g.runs) out.push(gone); else if (!g.runs.length) out.push('  none');
  else table(g.runs.map(r => [nk(r.name), nk(r.branch), nk(r.result)]), 1);
  out.push('', 'GitHub: the latest release');
  if (!g.release) out.push(gone); else if (!g.release.tag) out.push('  none');
  else out.push(`    ${g.release.tag}  ${nk(g.release.date)}  ${n(g.release.assets, 'asset')}`);
  out.push('', `GitHub: open issues${g.issues ? ` (${g.issues.length}), oldest first` : ''}`);
  if (!g.issues) out.push(gone); else if (!g.issues.length) out.push('  none');
  else { table(g.issues.slice(0, ISSUES_SHOWN).map(i => [`#${i.number}`, nk(i.title)]), 1); if (g.issues.length > ISSUES_SHOWN) out.push(`    and ${g.issues.length - ISSUES_SHOWN} more`); }

  const s = o.sizes || {};
  out.push('', 'Sizes');
  row('built page', s.pageBytes != null ? `${(s.pageBytes / 1e6).toFixed(2)} MB in dist/assets` : s.built === false ? 'not built here (npm run build)' : 'not known');
  row('tests', `${n(s.unitTestFiles, 'unit test file')}, ${n(s.browserSuites, 'browser suite')}`);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = await collect();
  console.log(process.argv.includes('--json') ? JSON.stringify(o, null, 2) : eyesLines(o, process.stdout.columns || 100).join('\n'));
}
