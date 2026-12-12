// The host's status page: who may read it, the page itself, and which commit this server was built from.
// Read-only. server/app.mjs serves it on /status and /api/status, and only when STATUS_TOKEN is set.
//
// `mise run share` puts this server on a public address through a tunnel whose requests arrive from loopback, so
// where a request comes from proves nothing. The token is the only key: without it both routes answer as any
// unknown path does.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COOKIE = 'br_status';
// a token shorter than this can be guessed by trying, and the server may sit behind a public tunnel: with one the page stays off
export const MIN_TOKEN = 16;
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
// both sides are hashed first, so the comparison takes the same time whatever was sent, its length included
export const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

// the page is one file with its style and script inline. Its policy names those two by their hashes, so nothing
// else runs and nothing is fetched from anywhere but this server: stricter than the game's, which is left alone
const PAGE = fs.readFileSync(path.join(HERE, 'status.html'), 'utf8');
const hashOf = tag => `'sha256-${crypto.createHash('sha256').update(PAGE.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))[1]).digest('base64')}'`;
const PAGE_HEADERS = {
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex',
  'content-security-policy': `default-src 'none'; script-src ${hashOf('script')}; style-src ${hashOf('style')}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
};
const JSON_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };

// the commit, read once when the server starts and never by running git: GIT_COMMIT if the build set it (the Docker
// image has no .git), else the checkout's HEAD. null when neither says
function readCommit(root) {
  const named = (process.env.GIT_COMMIT || '').trim(); if (/^[0-9a-f]{7,40}$/i.test(named)) return named.slice(0, 12).toLowerCase();
  try {
    let dir = path.join(root, '.git');
    if (fs.statSync(dir).isFile()) dir = path.resolve(root, fs.readFileSync(dir, 'utf8').replace(/^gitdir:\s*/, '').trim()); // a worktree: .git is a pointer
    let common = dir; try { common = path.resolve(dir, fs.readFileSync(path.join(dir, 'commondir'), 'utf8').trim()); } catch { }
    const head = fs.readFileSync(path.join(dir, 'HEAD'), 'utf8').trim(), ref = head.startsWith('ref: ') ? head.slice(5) : null;
    let hash = ref ? null : head;
    if (ref) for (const d of [dir, common]) { try { hash = fs.readFileSync(path.join(d, ref), 'utf8').trim(); break; } catch { } }
    if (ref && !hash) { const m = fs.readFileSync(path.join(common, 'packed-refs'), 'utf8').match(new RegExp(`^([0-9a-f]{40}) ${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm')); hash = m && m[1]; }
    return /^[0-9a-f]{40}$/.test(hash || '') ? hash.slice(0, 12) : null;
  } catch { return null; }
}

export function createStatus({ token, root }) {
  // the cookie is not the token: reading one does not give the other. The random part is made once here, so a copied cookie
  // stops working when the server restarts, and the page is opened again with the token link
  const cookieValue = sha('hold-that status cookie ' + crypto.randomBytes(32).toString('hex') + token).toString('hex');
  const commit = readCommit(root);
  return {
    commit,
    // how this request proved itself: 'bearer', 'cookie', 'query', or '' when it did not
    allowed(req, url) {
      const auth = req.headers.authorization; if (typeof auth === 'string' && auth.startsWith('Bearer ') && same(auth.slice(7), token)) return 'bearer';
      const c = /(?:^|;\s*)br_status=([^;]*)/.exec(req.headers.cookie || ''); if (c && same(c[1], cookieValue)) return 'cookie';
      const q = url.searchParams.get('token'); if (q && same(q, token)) return 'query';
      return '';
    },
    // HttpOnly: the page's script cannot read it. SameSite=Strict: no other site's page can make the browser send it
    cookie: req => `${COOKIE}=${cookieValue}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`,
    page: PAGE, pageHeaders: PAGE_HEADERS, jsonHeaders: JSON_HEADERS,
  };
}
