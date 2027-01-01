// May one of Dependabot's pull requests be merged with nobody looking? The owner's rules (2026-12-30): into main only; small updates only (minor and patch); every check green; every version
// out for 7 days or more; three and playwright never. This only decides, with a token that reads: .github/workflows/dependabot-merge.yml merges in a job of its own, which runs none of our code.
// Anything it does not know is a no, and a no is not a failure: the pull request stays open for a person. Actions and Docker images are always left (their age cannot be looked up here, and Actions' token may not change a workflow).
//   GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo node tools/dependabot-gate.mjs [--pr <n>] [--wait <minutes>]     (no --pr: every open one, the first that may go in)
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BOT = 'dependabot[bot]', INTO = 'main', DAYS = 7, NEVER = ['three', 'playwright', 'playwright-core'];
export const FILES = ['package.json', 'package-lock.json', 'desktop/package.json', 'desktop/package-lock.json'];
// the checks that must be there and green: the jobs of ci.yml and GitHub's code scanning (test/dependabot-gate.test.mjs holds them against ci.yml). One missing is one not passed
export const CHECKS = ['Security', 'Tests and the short browser check', 'Tests on windows-2025', 'Docker image builds (runs the tests inside)', 'Desktop app launches', 'CodeQL'];
export const OWN = ['Dependabot: may it go in', 'Dependabot: merge'], MAY_SKIP = ['A release comes from main'];
const REGISTRY = 'https://registry.npmjs.org/', KINDS = ['dependencies', 'devDependencies', 'optionalDependencies'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), keys = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])];

// 'small', or why not. Below 1.0.0 a minor may break everything, so for a package we ask for ourselves only a patch is small there; one that another package brought (`brought`) was chosen by that package
export function step(from, to, brought = false) {
  const read = v => /^[~^]?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? '')), a = read(from), b = read(to); if (!a || !b) return 'not two plain versions';
  const [x, y] = [a, b].map(m => m.slice(1).map(Number)); if (x[0] !== y[0]) return 'a major update'; if (!brought && x[0] === 0 && x[1] !== y[1]) return 'a minor update below 1.0.0';
  return y[1] > x[1] || y[1] === x[1] && y[2] >= x[2] ? 'small' : 'an older version than before';
}
// package.json before and after: only versions of packages it already had, each a small step
export function manifestSays(was, now) {
  const no = []; for (const k of keys(was, now)) if (!KINDS.includes(k) && !same(was[k], now[k])) no.push(`package.json changes ${k}`);
  for (const kind of KINDS) for (const n of keys(was[kind], now[kind])) { const a = was[kind]?.[n], b = now[kind]?.[n]; if (a === b) continue;
    if (NEVER.includes(n)) no.push(`${n} is never merged by itself`); else if (a == null || b == null) no.push(`${n} is added or taken out`); else { const s = step(a, b); if (s !== 'small') no.push(`${n} ${a} -> ${b}: ${s}`); } }
  return no;
}
// the lock file before and after -> what is wrong with it, and every version it brings in, whose age is still to be looked up
export function lockSays(was, now) {
  const no = [], fresh = new Map(); for (const k of keys(was, now)) if (k !== 'packages' && !same(was[k], now[k])) no.push(`the lock file changes ${k}`);
  for (const at of keys(was.packages, now.packages)) { const a = was.packages[at], b = now.packages[at]; if (at === '' || !b || same(a, b)) continue;
    const name = at.slice(at.lastIndexOf('node_modules/') + 13), id = `${name}@${b.version}`;
    if (NEVER.includes(name)) { no.push(`${name} is never merged by itself`); continue; }
    if (!at.includes('node_modules/') || b.name || b.link || b.resolved !== `${REGISTRY}${name}/-/${name.split('/').pop()}-${b.version}.tgz` || !/^sha512-/.test(b.integrity || '')) { no.push(`${id} does not come from npm under its own name`); continue; }
    if (b.hasInstallScript && !a?.hasInstallScript) no.push(`${id} now runs a script when it is installed`);
    if (a) { const s = step(a.version, b.version, true); if (s !== 'small') no.push(`${name} ${a.version} -> ${b.version}: ${s}`); }
    else { const had = Object.entries(was.packages).filter(([k]) => k.endsWith(`node_modules/${name}`)).map(([, v]) => String(v.version).split('.')[0]); if (had.length && !had.includes(b.version.split('.')[0])) no.push(`${id} is a major update further down`); }
    fresh.set(id, { name, version: b.version }); }
  return { no, fresh: [...fresh.values()] };
}
export const oldEnough = (published, now = Date.now()) => now - Date.parse(published) >= DAYS * 864e5; // (no date: NaN, a no)
// check runs of the commit -> 'green', 'wait', or why not. They belong to the commit and not to the pull request: a stranger who opens another one with the very same commit adds checks of their own to it, green
// where ours are red. So one that did not pass is a no whoever's it is, and only those of our own run of ci.yml for this pull request (`suites`), and GitHub's own CodeQL, can make it green
export function checksSay(runs, suites, now = Date.now()) {
  const all = runs.filter(r => !OWN.includes(r.name)), bad = all.filter(r => r.status === 'completed' && r.conclusion !== 'success' && !(r.conclusion === 'skipped' && MAY_SKIP.includes(r.name))).map(r => r.name);
  if (bad.length) return [`not passed: ${[...new Set(bad)].join(', ')}`]; const ours = all.filter(r => r.name === 'CodeQL' ? r.app?.slug === 'github-advanced-security' : r.app?.slug === 'github-actions' && suites.includes(r.check_suite?.id));
  if (!all.every(r => r.status === 'completed') || !CHECKS.every(n => ours.some(r => r.name === n))) return 'wait';
  return ours.every(r => now - Date.parse(r.completed_at) < DAYS * 864e5) ? 'green' : [`its checks ran more than ${DAYS} days ago, on a ${INTO} that has moved on`];
}
// which runs of a workflow are ours: ci.yml, for a pull request from this repository's own branch, into main and nowhere else
export const oursOf = (runs, repo, branch) => runs.filter(r => r.path === '.github/workflows/ci.yml' && r.event === 'pull_request' && r.head_repository?.full_name === repo && r.head_branch === branch && r.pull_requests?.length && r.pull_requests.every(p => p.base.ref === INTO)).map(r => r.check_suite_id);

const { GITHUB_REPOSITORY: REPO, GITHUB_TOKEN: TOKEN } = process.env;
async function get(path, raw) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers: { accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(TOKEN && { authorization: `Bearer ${TOKEN}` }) } });
  if (!r.ok) throw new Error(`GitHub answered ${r.status} to ${path}`); return r.json();
}
async function young(list) {
  const out = []; for (const { name, version } of list) { const r = await fetch(REGISTRY + name.replaceAll('/', '%2f')), t = r.ok ? (await r.json()).time?.[version] : null; if (!oldEnough(t)) out.push(`${name}@${version} is ${t ? `out since ${t.slice(0, 10)}, less than ${DAYS} days` : 'not dated by npm'}`); }
  return out;
}
const allRuns = async sha => { const out = []; for (let p = 1; ; p++) { const r = await get(`commits/${sha}/check-runs?per_page=100&page=${p}`); out.push(...r.check_runs); if (!r.check_runs.length || out.length >= r.total_count) return out; } };
// -> { no: [why], sha }
async function judge(n, wait) {
  const pr = await get(`pulls/${n}`), sha = pr.head.sha, no = [];
  if (pr.user.login !== BOT || pr.head.repo?.full_name !== REPO) no.push('it is not Dependabot\'s own'); if (pr.base.ref !== INTO) no.push(`it goes into ${pr.base.ref}, not ${INTO}`); if (pr.state !== 'open' || pr.draft) no.push('it is not open and ready');
  if (no.length) return { no, sha };
  const c = await get(`compare/${pr.base.sha}...${sha}`), files = c.files.map(f => f.filename), odd = files.filter(f => !FILES.includes(f));
  if (!c.commits.length || c.total_commits !== c.commits.length || c.commits.some(k => k.author?.login !== BOT || k.committer?.login !== 'web-flow' || !k.commit.verification?.verified)) no.push('a commit in it is not signed by Dependabot');
  if (odd.length || !files.length) no.push(`it changes ${odd.join(', ') || 'nothing'}`); if (no.length) return { no, sha };
  const fresh = []; for (const f of files) { const [was, now] = await Promise.all([c.merge_base_commit.sha, sha].map(ref => get(`contents/${f}?ref=${ref}`, true))); if (f.endsWith('package.json')) no.push(...manifestSays(was, now)); else { const l = lockSays(was, now); no.push(...l.no); fresh.push(...l.fresh); } }
  if (!fresh.length && !no.length) no.push('no lock file in it brings a version in'); if (!no.length) no.push(...await young(fresh)); if (no.length) return { no, sha };
  for (const end = Date.now() + wait * 6e4; ;) {
    const { workflow_runs: w } = await get(`actions/runs?head_sha=${sha}&per_page=100`), s = checksSay(await allRuns(sha), oursOf(w, REPO, pr.head.ref));
    if (s === 'green') { const p = await get(`pulls/${n}`); if (p.head.sha !== sha || p.base.ref !== INTO) no.push('it changed while it was judged'); else if (p.mergeable === false) no.push('it is in conflict'); if (no.length || p.mergeable) return { no, sha }; } // (null: GitHub is still working it out)
    if (Array.isArray(s)) return { no: s, sha }; if (Date.now() > end) return { no: ['its checks have not all ended'], sha }; await new Promise(f => setTimeout(f, 30000)); }
}
async function main(args) {
  const of = k => { const i = args.indexOf(k); return i < 0 ? 0 : Number(args[i + 1]); }, one = of('--pr'), list = one ? [one] : (await get(`pulls?state=open&base=${INTO}&per_page=100`)).filter(p => p.user.login === BOT).map(p => p.number);
  const say = t => { console.log(t); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${t}\n\n`); };
  if (!list.length) say('No pull request of Dependabot\'s is open.');
  for (const n of list) { const { no, sha } = await judge(n, of('--wait')).catch(e => ({ no: [`it could not be read (${e.message})`] })); say(no.length ? `#${n} is left for a person: ${[...new Set(no)].join('; ')}.` : `#${n} may go in, at ${sha}.`);
    if (!no.length) { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `number=${n}\nsha=${sha}\n`); return; } }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
