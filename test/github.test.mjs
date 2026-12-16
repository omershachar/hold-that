// Tell us on GitHub (desktop/github.cjs) against a fake GitHub on this machine, over real sockets: the device flow, the token kept away from
// the page, who counts as a contributor, and where each kind of report lands. Nothing here talks to the real GitHub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
const { makeGitHub, CLIENT_ID, SCOPE } = createRequire(import.meta.url)('../desktop/github.cjs');

const TOKEN = 'gho_secret_token_123';
// a GitHub of our own: polls answers the token endpoint's replies in turn; everything asked is in seen
async function fakeGitHub({ uri = null, polls = [{ access_token: TOKEN }], login = 'friend', push = false, contributors = [], labels = ['bug'], categories = ['General', 'Ideas', 'Balance & tactics'], deny401 = false } = {}) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const url = new URL(req.url, 'http://x'), body = req.headers['content-type'] === 'application/json' ? JSON.parse(raw || '{}') : Object.fromEntries(new URLSearchParams(raw));
    seen.push({ method: req.method, path: url.pathname, query: url.search, auth: req.headers.authorization || '', body });
    const send = (code, j) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (url.pathname === '/login/device/code') return send(200, { device_code: 'dev123', user_code: 'ABCD-1234', verification_uri: uri || `http://127.0.0.1:${server.address().port}/login/device`, expires_in: 900, interval: 5 });
    if (url.pathname === '/login/oauth/access_token') return send(200, polls.length > 1 ? polls.shift() : polls[0]);
    if (req.headers.authorization !== `Bearer ${TOKEN}` || deny401) return send(401, { message: 'Bad credentials' });
    if (url.pathname === '/user') return send(200, { login });
    if (url.pathname === '/repos/omershachar/hold-that') return send(200, { full_name: 'omershachar/hold-that', permissions: { push, pull: true } });
    if (url.pathname === '/repos/omershachar/hold-that/contributors') return send(200, contributors.map(l => ({ login: l })));
    if (url.pathname.startsWith('/repos/omershachar/hold-that/labels/')) return labels.includes(decodeURIComponent(url.pathname.split('/').pop())) ? send(200, { name: 'bug' }) : send(404, { message: 'Not Found' });
    if (url.pathname === '/repos/omershachar/hold-that/issues' && req.method === 'POST') return send(201, { html_url: 'https://github.com/omershachar/hold-that/issues/7' });
    if (url.pathname === '/graphql') {
      if (/createDiscussion/.test(body.query)) return send(200, { data: { createDiscussion: { discussion: { url: 'https://github.com/omershachar/hold-that/discussions/9' } } } });
      return send(200, { data: { repository: { id: 'R_1', discussionCategories: { nodes: categories.map((n, i) => ({ id: 'C_' + i, name: n })) } } } });
    }
    send(404, { message: 'Not Found' });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { seen, base, close: () => new Promise(r => server.close(r)) };
}
// the module as main.cjs makes it, against the fake: a store in memory, the browser and the clipboard written down, no real waiting
function client(f, extra = {}) {
  const kept = { token: null }, opened = [], copied = [], told = [], waits = [];
  const store = { read: () => kept.token, write: t => { kept.token = t; return true; }, clear: () => { kept.token = null; } };
  const gh = makeGitHub({ clientId: 'Iv1.test', web: f.base, api: f.base, store, open: u => opened.push(u), copy: t => copied.push(t), changed: s => told.push(s), sleep: async ms => { waits.push(ms); }, ...extra });
  return { gh, kept, opened, copied, told, waits };
}
const signedIn = async f => { const c = client(f); await c.gh.signIn(); await c.gh.wait(); return c; };
const report = { kind: 'idea', text: 'Ropes that pull you in\nmore words', version: '0.30.0', where: 'duel on forest' };

test('the client id is empty in the source, and with no client id the whole feature is off: no sign-in, no post, no page opened', async () => {
  assert.equal(CLIENT_ID, '');
  const f = await fakeGitHub(); try {
    const { gh, opened } = client(f, { clientId: '' });
    assert.equal(gh.on, false); assert.equal(gh.state().on, false);
    assert.equal(await gh.signIn(), null); assert.equal(gh.openNew(report), false); assert.deepEqual(await gh.post(report), { ok: false, why: 'notContributor' });
    assert.equal(opened.length, 0); assert.equal(f.seen.length, 0);
  } finally { await f.close(); }
});

test('the token never reaches the page: nothing the module hands out or tells carries it, and signing out deletes it', async () => {
  const f = await fakeGitHub({ push: true }); try {
    const c = await signedIn(f);
    const out = [c.gh.state(), ...c.told, await c.gh.post(report), await c.gh.post({ ...report, kind: 'bug' }), await c.gh.load()];
    for (const o of out) assert.ok(!JSON.stringify(o).includes(TOKEN), JSON.stringify(o));
    assert.ok(!Object.values(c.gh).some(v => v === TOKEN));
    assert.ok(f.seen.filter(s => s.path === '/graphql' || s.path.endsWith('/issues')).every(s => !JSON.stringify(s.body).includes(TOKEN)));
    const off = c.gh.signOut();
    assert.equal(c.kept.token, null); assert.equal(off.signedIn, false); assert.equal(off.login, '');
  } finally { await f.close(); }
});

test('a verification address that is not GitHub\'s own is never opened: GitHub\'s device page is, instead', async () => {
  const f = await fakeGitHub({ uri: 'https://evil.example/login/device' }); try {
    const c = client(f); await c.gh.signIn(); await c.gh.wait();
    assert.deepEqual(c.opened, [`${f.base}/login/device`]);
  } finally { await f.close(); }
});
