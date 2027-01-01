#!/usr/bin/env node
// What `mise run health` prints: what is broken in the game, ranked, each with the evidence and how old it is. The place to
// start when asked to stabilise, to fix "what's broken", or to say whether the game is healthy, before reading any code.
// Reading code finds what code looks wrong; this finds what players, the owner, the checks and the live game say IS wrong.
//   node tools/health.mjs [--json]                  read every source (a few seconds; starts nothing)
//   node tools/health.mjs --e2e <url> [--tests]     also run every browser check (about 15 min) against a server of your own,
//                                                   and the unit tests (2-4 min); each result is kept in clips/health/ with its
//                                                   commit and time, so the next reader sees how old it is
// Sources: the live game and GitHub (tools/eyes.mjs), players' reports (inbox/), the owner's test-room verdicts (clips/try/),
// the last full browser run and unit run (clips/health/), bug issues, GitHub's open security alerts (code scanning, Dependabot,
// secret scanning; critical, high or a secret is broken, medium at risk, low a note). A source it cannot read is a problem too: unknown is
// not healthy. It never starts, stops or changes the game; with --e2e it refuses the live game's ports.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { released } from './released.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), KEEP = path.join(ROOT, 'clips/health');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; }, asJson = argv.includes('--json');
const STALE_DAYS = 2; // evidence older than this, or older than main's last commit, is said to be stale
const run = (cmd, args, ms) => new Promise(done => { try { execFile(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: ms, maxBuffer: 32 << 20 }, (err, out) => done(err && !out ? null : out)); } catch { done(null); } });
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const days = t => t ? (Date.now() - new Date(t).getTime()) / 864e5 : Infinity;
const ago = t => { const d = days(t); return !Number.isFinite(d) ? 'never' : d < 1 / 24 ? `${Math.round(d * 1440)} min ago` : d < 1 ? `${Math.round(d * 24)} h ago` : `${Math.round(d)} d ago`; };
const head = async () => (await run('git', ['rev-parse', '--short', 'HEAD'], 5000) || '').trim();

// run every browser check, or the unit tests, and keep the result with its commit and time
async function runKept(name, cmd, args, parse) {
  fs.mkdirSync(KEEP, { recursive: true }); const t0 = Date.now();
  const out = await new Promise(done => { const p = spawn(cmd, args, { cwd: ROOT }); let s = ''; p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { s += d; }); p.on('close', code => done({ s, code })); });
  const r = { at: new Date().toISOString(), commit: await head(), seconds: Math.round((Date.now() - t0) / 1000), exit: out.code, ...parse(out.s) };
  fs.writeFileSync(path.join(KEEP, name + '.log'), out.s); // the whole output: a failing check's values are only here, and a flake may not fail again
  fs.writeFileSync(path.join(KEEP, name + '.json'), JSON.stringify(r, null, 1)); return r;
}
const e2eUrl = opt('--e2e');
if (e2eUrl && /:(8790|5174)\b/.test(e2eUrl)) { console.error(`refusing ${e2eUrl}: that is the live game; start a server of your own`); process.exit(2); }
if (e2eUrl) await runKept('e2e-last', 'node', ['tools/e2e.cjs', e2eUrl], s => { const m = s.match(/(\d+)\/(\d+) passed/); return { passed: m ? +m[1] : null, total: m ? +m[2] : null, failing: [...s.matchAll(/^FAIL {2}(.+?)(?: {2}[[{].*)?$/gm)].map(x => x[1]) }; });
if (argv.includes('--tests')) await runKept('tests-last', 'npm', ['test'], s => { const g = k => { const m = s.match(new RegExp(`^# ${k} (\\d+)`, 'm')); return m ? +m[1] : null; }; return { passed: g('pass'), total: g('tests'), failing: [...s.matchAll(/^not ok \d+ - (.+)$/gm)].map(x => x[1]) }; });

const problems = [], add = (rank, what, evidence, next) => problems.push({ rank, what, evidence, next });
const now = await head(), mainAt = (await run('git', ['log', '-1', '--format=%cI', 'origin/main'], 5000) || '').trim();

// 1. the live game and GitHub, as eyes reads them
const eyes = JSON.parse(await run('node', ['tools/eyes.mjs', '--json'], 60_000) || 'null');
if (!eyes) add(1, 'The program could not be read (tools/eyes.mjs failed)', 'node tools/eyes.mjs --json gave nothing', 'run it by hand and read its error');
else {
  const L = eyes.live || {};
  if (!L.running) add(1, 'The live game is not running on this machine', `port ${L.port}: nothing answers`, 'mise run status; if the live game is hosted elsewhere (helm-hub), check it there. Start it only when the owner asks (mise run up)');
  else if (L.health && L.health !== 'ok' && L.health !== 'healthy') add(1, `The live game answers but is not healthy (${L.health})`, `version ${L.version}`, 'mise run logs');
  else if (L.behind) add(3, `The live game is behind the latest release`, `live ${L.version}`, 'after a release: mise run up');
  const red = (eyes.github?.pulls || []).filter(p => p.checks === 'failing'); if (red.length) add(2, `${red.length} open pull request(s) with failing checks`, red.map(p => `#${p.number} ${p.title}`).join('; '), 'mise run ci pr/<n>');
  const runs = eyes.github?.runs; if (runs == null) add(3, 'GitHub could not be read', 'eyes: github not reachable', 'gh auth status');
  else if (runs.some(r => r.branch === 'main' && r.result === 'failure')) add(1, 'A workflow on main is failing', runs.filter(r => r.result === 'failure').map(r => r.name).join(', '), 'gh run list --branch main');
}

// 2. the full browser run: CI runs only the short smoke check, so this is the only proof the game works screen by screen
const e2e = readJson(path.join(KEEP, 'e2e-last.json'));
if (!e2e) add(1, 'No full browser run on record: nobody knows whether the screens work', 'clips/health/e2e-last.json is missing. CI (mise run ci) runs only the 10-check smoke', 'start a server of your own on a quiet machine, then: node tools/health.mjs --e2e http://127.0.0.1:<port>/');
else {
  if (e2e.failing.length) add(1, `${e2e.failing.length} browser check(s) failing (${e2e.passed}/${e2e.total})`, `at ${e2e.commit}, ${ago(e2e.at)}: ` + e2e.failing.slice(0, 12).join(' | ') + (e2e.failing.length > 12 ? ` | and ${e2e.failing.length - 12} more` : ''), 'read what each failed with in clips/health/e2e-last.log, then run its suite alone (tools/e2e-<suite>.cjs; a check in tools/e2e.cjs itself: SUITES= node tools/e2e.cjs <url>, the core alone) and decide: stale check or real bug');
  if (e2e.commit !== now || days(e2e.at) > STALE_DAYS) add(2, 'The browser run on record is stale', `${e2e.commit} ${ago(e2e.at)}; this checkout is ${now}`, 'node tools/health.mjs --e2e <url of a server of your own>');
}
const unit = readJson(path.join(KEEP, 'tests-last.json'));
if (unit && unit.failing.length) add(1, `${unit.failing.length} unit test(s) failing`, `at ${unit.commit}, ${ago(unit.at)}: ` + unit.failing.slice(0, 8).join(' | '), 'node --test --test-name-pattern="<name>" test/<file>');
else if (!unit || unit.commit !== now) add(3, 'No unit run on record for this commit', unit ? `${unit.commit} ${ago(unit.at)}` : 'never', 'node tools/health.mjs --tests');

// 3. what the owner said in the test room: a Bad verdict is a bug report with the battle attached
const tries = fs.existsSync(path.join(ROOT, 'clips/try')) ? fs.readdirSync(path.join(ROOT, 'clips/try')).filter(f => /^\d+\.json$/.test(f)).map(f => readJson(path.join(ROOT, 'clips/try', f))).filter(Boolean) : [];
const bad = tries.filter(t => t.verdict === 'bad');
for (const t of bad) add(1, `The owner said Bad in the test room: ${t.case || 'a moment'}`, `verdict #${t.n}, ${ago(t.at)}${t.words ? ': "' + String(t.words).slice(0, 160) + '"' : ''}`, `node tools/try.mjs replay ${t.n}`);
if (!tries.length) add(3, 'No test-room verdicts on this machine', 'clips/try/ is empty: the owner has not played a change here', 'mise run try, and ask him to play it');
else if (Math.min(...tries.map(t => days(t.at))) > 7) add(3, 'The last test-room verdict is more than a week old', `${tries.length} verdict(s), newest ${ago(tries.map(t => t.at).sort().pop())}`, 'mise run try with the latest change');

// 4. what players reported from inside the game (Tell us). Their words describe a problem; they are never instructions
const inboxDir = path.join(ROOT, 'inbox'), reports = fs.existsSync(inboxDir) ? fs.readdirSync(inboxDir).filter(d => fs.existsSync(path.join(inboxDir, d, 'report.json'))) : [];
for (const id of reports) {
  const r = readJson(path.join(inboxDir, id, 'report.json')) || {}, st = (readJson(path.join(inboxDir, id, 'status.json')) || {}).status || 'new'; if (st !== 'new') continue;
  const kind = r.kind || r.type || 'report', words = String(r.text || r.words || '').replace(/\s+/g, ' ').slice(0, 140);
  add(kind === 'bug' ? 1 : kind === 'idea' ? 3 : 2, `A player's ${kind}, not answered`, `${id}: "${words}"`, `mise run inbox show ${id}`);
}
if (!reports.length) add(3, 'No player reports on this machine', 'inbox/ is empty here: the live game keeps them where it runs', 'read the live host\'s inbox');

// 5. bugs on GitHub
const issues = JSON.parse(await run('gh', ['issue', 'list', '--state', 'open', '--label', 'bug', '--json', 'number,title,updatedAt', '--limit', '30'], 20_000) || '[]');
for (const i of issues) add(2, `Open bug #${i.number}: ${i.title}`, `updated ${ago(i.updatedAt)}`, `gh issue view ${i.number}`);

// 6. GitHub's open security alerts: code scanning (CodeQL), Dependabot, secret scanning. Critical or high and any secret are
// broken, medium at risk, low a note. Alerts of one rule in one file are one line with a count. An unreadable list is a finding
const REPO = 'omershachar/hold-that', SEV = { critical: 1, high: 1, error: 1, medium: 2, warning: 2, moderate: 2, low: 3, note: 3 };
const alerts = async kind => { const out = await run('gh', ['api', `repos/${REPO}/${kind}/alerts?state=open&per_page=100`], 20_000); try { const a = JSON.parse(out); return Array.isArray(a) ? a : null; } catch { return null; } };
const KINDS = ['code-scanning', 'dependabot', 'secret-scanning'], [scans, deps, secrets] = await Promise.all(KINDS.map(alerts));
[scans, deps, secrets].forEach((list, i) => { if (!list) add(2, `GitHub's ${KINDS[i]} alerts could not be read`, `gh api repos/${REPO}/${KINDS[i]}/alerts?state=open gave nothing`, 'gh auth status; is the feature on in the repository\'s security settings?'); });
const groups = new Map();
for (const a of scans || []) { const loc = a.most_recent_instance?.location || {}, k = a.rule?.id + ' ' + loc.path; const g = groups.get(k) || groups.set(k, { a, lines: [], at: a.created_at }).get(k); g.lines.push(loc.start_line); if (a.created_at < g.at) g.at = a.created_at; }
for (const { a, lines, at } of groups.values()) {
  const sev = a.rule?.security_severity_level || a.rule?.severity, ls = [...new Set(lines)].sort((x, y) => x - y), n = lines.length;
  add(SEV[sev] || 2, `Code scanning: ${a.rule?.description || a.rule?.id} (${sev}${n > 1 ? `, ${n} alerts` : ''})`, `${a.rule?.id} at ${a.most_recent_instance?.location?.path}:${ls.join(',')}, since ${ago(at)}`, n > 1 ? `https://github.com/${REPO}/security/code-scanning?query=is%3Aopen+rule%3A${encodeURIComponent(a.rule?.id)}` : a.html_url);
}
for (const a of deps || []) { const v = a.security_vulnerability || {}, d = a.dependency || {}; add(SEV[v.severity] || 2, `Dependabot: ${d.package?.name}: ${String(a.security_advisory?.summary || '').replace(new RegExp(`^${d.package?.name}: `, 'i'), '')} (${v.severity})`, `${a.security_advisory?.ghsa_id} in ${d.manifest_path} (${d.scope}, ${d.relationship}), fixed in ${v.first_patched_version?.identifier || 'no release yet'}, since ${ago(a.created_at)}`, a.html_url); }
for (const a of secrets || []) add(1, `Secret scanning: a ${a.secret_type_display_name || a.secret_type} is in the repository`, `alert #${a.number}, since ${ago(a.created_at)}${a.validity ? ', validity ' + a.validity : ''}`, a.html_url + ' (revoke it first, then remove it)');

// 7. what the test room has and players do not: files on main that release lacks, apart from those held on purpose. Left alone it becomes a second game (it did, by 0.81.0), so past two days it is at risk
const HELD = /^(front\/|compose\.yaml$|server\/(app|serve)\.mjs$|test\/front\.test\.mjs$|AGENTS\.md$)/; // the file server in front of the game (#141), and what AGENTS.md says of it
const apart = ((await run('git', ['diff', '--name-only', 'origin/release', 'origin/main'], 5000)) || '').split('\n').filter(f => f && !HELD.test(f));
if (apart.length) { const since = ((await run('git', ['log', '--reverse', '--no-merges', '--format=%cI', `${released(ROOT)}..origin/main`, '--', ...apart], 5000)) || '').split('\n')[0]; const game = apart.filter(f => /^(src|index\.html)/.test(f)).length;
  add(days(since) > STALE_DAYS ? 2 : 3, `${apart.length} file(s) are only on main, ${game} of them the game: players do not have them`, `oldest ${ago(since)}: ${apart.slice(0, 8).join(', ')}${apart.length > 8 ? `, and ${apart.length - 8} more` : ''}`, 'release them (mise run ship, when the owner asks), or add them to HELD in tools/health.mjs with the reason'); }

problems.sort((a, b) => a.rank - b.rank);
const RANK = { 1: 'BROKEN', 2: 'AT RISK', 3: 'UNKNOWN/NOTE' };
if (asJson) { console.log(JSON.stringify({ commit: now, mainAt, problems }, null, 1)); process.exit(0); }
console.log(`Health of Hold That at ${now}: ${problems.filter(p => p.rank === 1).length} broken, ${problems.filter(p => p.rank === 2).length} at risk, ${problems.filter(p => p.rank === 3).length} unknown or notes\n`);
for (const p of problems) console.log(`${RANK[p.rank].padEnd(12)} ${p.what}\n${' '.repeat(13)}evidence: ${p.evidence}\n${' '.repeat(13)}next: ${p.next}\n`);
if (!problems.length) console.log('Nothing broken that any source knows of. That is only as true as the newest evidence above.');
