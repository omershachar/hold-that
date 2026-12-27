#!/usr/bin/env node
// The built page as Cloudflare serves it under omershachar.com/hold-that: `node tools/web-pack.mjs <dist> <out>` (mise run web). The files go under hold-that/, with _headers beside that folder.
// A file over Cloudflare's 25 MiB is left out and named: today that is the speech model, so Voice orders cannot be turned on there.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const MOST = 25 * 1024 * 1024, UNDER = 'hold-that';
// the headers server/app.mjs sends, read from it, so the two are never apart
export function headersOf(app) { const s = app.match(/const SECURITY = \{([\s\S]*?)\n\};/)[1], h = [...s.matchAll(/'([a-z-]+)': (?:'([^'\n]*)'|"([^"\n]*)")/g)].map(m => [m[1], m[2] ?? m[3]]);
  if (!h.some(([k]) => k === 'content-security-policy')) throw new Error('no content-security-policy found in server/app.mjs');
  return `/${UNDER}/*\n${h.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n/${UNDER}/assets/*\n  cache-control: public, max-age=31536000, immutable\n`; }
export function pack(dist, out, app) {
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error(`${dist} holds no built page`); const left = [];
  fs.rmSync(out, { recursive: true, force: true });
  for (const e of fs.readdirSync(dist, { recursive: true, withFileTypes: true })) { if (!e.isFile()) continue; const from = path.join(e.parentPath, e.name), rel = path.relative(dist, from); if (fs.statSync(from).size > MOST) { left.push(rel); continue; } const to = path.join(out, UNDER, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); }
  fs.writeFileSync(path.join(out, '_headers'), headersOf(app)); return left;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dist, out] = process.argv.slice(2); if (!dist || !out || path.basename(path.resolve(out)) !== 'dist-web') { console.error('usage: node tools/web-pack.mjs <dist> <.../dist-web>'); process.exit(2); }
  const left = pack(dist, out, fs.readFileSync(new URL('../server/app.mjs', import.meta.url), 'utf8')); console.log(`laid out in ${out}${left.length ? `, without ${left.join(', ')} (over 25 MiB)` : ''}`);
}
