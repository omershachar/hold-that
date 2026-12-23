#!/usr/bin/env node
// Writes src/client/installers.js, the list behind the Download buttons of What's new, from this project's releases on GitHub. The page itself never asks GitHub.
//   node tools/installers-list.mjs 0.76.0         before that release: the list as GitHub has it, and a row for 0.76.0, whose Windows file goes up after its commit is tagged
//   node tools/installers-list.mjs                the list as GitHub has it now (after a release: its row gets its size)
//   node tools/installers-list.mjs --none 0.76.0  that version gets no installer
// Needs gh and the version tags (git fetch --tags): a version's network protocol is read at its tag. test/getgame.test.mjs fails when a version in What's new was forgotten.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FILES, fileOf, byVersion } from '../src/client/getgame.js';
import { INSTALLERS, NO_INSTALLER, SINCE } from '../src/client/installers.js';
import { NEWS } from '../src/client/news.js';

// the new list, out of what GitHub has ([{ v, files: { name: bytes } }]), the list as it is, and what was asked. protocolOf(v) is that version's
export function listOf({ released, rows, none, news, next = null, not = null, protocolOf }) {
  const out = []; for (const { v, files } of released) { const row = { v, p: protocolOf(v) }; for (const k in FILES) if (files[fileOf(v, k)]) row[k] = files[fileOf(v, k)]; if (Object.keys(row).length > 2) out.push(row); }
  const has = v => out.some(r => r.v === v), top = out.map(r => r.v).sort(byVersion).at(-1);
  // a row still waiting for its release stays, unless a later version is out already: then it never came
  for (const v of [next, ...rows.filter(r => !r.win && !r.p).map(r => r.v)]) if (v && v !== not && !has(v) && (v === next || !top || byVersion(v, top) > 0)) out.push({ v, win: 0 });
  // what the owner said has none, and every version passed over by a later release
  const no = [...new Set([...none, not, ...news.filter(v => top && byVersion(v, SINCE) >= 0 && byVersion(v, top) < 0)])].filter(v => v && !has(v));
  return { rows: out.sort((a, b) => byVersion(b.v, a.v)), none: no.sort((a, b) => byVersion(b, a)) };
}
export const textOf = ({ rows, none }) => `// Every version with an installer on GitHub's releases, newest first: p is the network protocol it speaks, then each file's size in bytes (getgame.js FILES).
// win: 0 is a release on its way: its file goes up after its commit is tagged. Written by tools/installers-list.mjs, never by hand.
export const SINCE = '${SINCE}'; // from this version on, every one in What's new is in one of the two lists
export const NO_INSTALLER = [${none.map(v => `'${v}'`).join(', ')}];
export const INSTALLERS = [
${rows.map(r => `  { ${Object.entries(r).map(([k, x]) => `${k}: ${k === 'v' ? `'${x}'` : x}`).join(', ')} },`).join('\n')}
];
`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), off = args[0] === '--none', v = (args[off ? 1 : 0] || '').replace(/^v/, '');
  if ((v || off) && !/^\d+\.\d+\.\d+$/.test(v)) { console.error('usage: node tools/installers-list.mjs [[--none] <version>]'); process.exit(1); }
  const run = (cmd, a) => execFileSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 26 });
  const released = run('gh', ['api', 'repos/omershachar/hold-that/releases?per_page=100', '--paginate', '--jq', '.[] | select(.draft or .prerelease | not) | { v: (.tag_name | ltrimstr("v")), files: ([.assets[] | { key: .name, value: .size }] | from_entries) }']).trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
  if (!released.length) { console.error('GitHub gave no releases: nothing was changed.'); process.exit(1); }
  const protocolOf = t => { const m = /export const PROTOCOL = (\d+)/.exec(run('git', ['show', `v${t}:src/net/protocol.js`])); if (!m) throw new Error(`v${t} names no PROTOCOL`); return +m[1]; };
  const list = listOf({ released, rows: INSTALLERS, none: NO_INSTALLER, news: NEWS.map(n => n.v), next: off ? null : v || null, not: off ? v : null, protocolOf });
  writeFileSync(new URL('../src/client/installers.js', import.meta.url), textOf(list));
  console.log(`${list.rows.length} versions with an installer, the newest ${list.rows[0].v}${list.none.length ? `; none for ${list.none.join(', ')}` : ''}`);
}
