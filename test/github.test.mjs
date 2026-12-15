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

test('the device flow asks for public_repo, opens GitHub\'s page, copies the code, waits for the yes and keeps the token', async () => {
  assert.equal(SCOPE, 'public_repo');
  const f = await fakeGitHub({ polls: [{ error: 'authorization_pending' }, { access_token: TOKEN }], login: 'friend', contributors: ['friend'] }); try {
    const c = client(f);
    assert.deepEqual(await c.gh.signIn(), { code: 'ABCD-1234' });
    assert.equal(c.gh.state().code, 'ABCD-1234');
    assert.deepEqual(await c.gh.wait(), { ok: true });
    assert.deepEqual(f.seen[0].body, { client_id: 'Iv1.test', scope: 'public_repo' });
    assert.equal(f.seen.filter(s => s.path === '/login/oauth/access_token').length, 2);
    assert.deepEqual(c.opened, [`${f.base}/login/device`]); assert.deepEqual(c.copied, ['ABCD-1234']);
    assert.deepEqual(c.waits, [5000, 5000]);
    assert.equal(c.kept.token, TOKEN);
    assert.deepEqual(c.gh.state(), { on: true, signedIn: true, login: 'friend', contributor: true, code: '' });
  } finally { await f.close(); }
});

test('slow_down from GitHub makes the polls further apart, and the sign-in still ends signed in', async () => {
  const f = await fakeGitHub({ polls: [{ error: 'slow_down', interval: 10 }, { error: 'authorization_pending' }, { access_token: TOKEN }] }); try {
    const c = client(f); await c.gh.signIn();
    assert.deepEqual(await c.gh.wait(), { ok: true });
    assert.deepEqual(c.waits, [5000, 10000, 10000]);
  } finally { await f.close(); }
});

test('a denied or expired code ends the sign-in signed out, with nothing kept', async () => {
  for (const [error, why] of [['access_denied', 'denied'], ['expired_token', 'expired']]) {
    const f = await fakeGitHub({ polls: [{ error }] }); try {
      const c = client(f); await c.gh.signIn();
      assert.deepEqual(await c.gh.wait(), { ok: false, why });
      assert.equal(c.kept.token, null); assert.equal(c.gh.state().signedIn, false); assert.equal(c.gh.state().code, '');
      assert.equal(c.told.at(-1).signedIn, false);
    } finally { await f.close(); }
  }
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

test('a token GitHub refuses at the next start is forgotten', async () => {
  const f = await fakeGitHub({ deny401: true }); try {
    const c = client(f); c.kept.token = TOKEN;
    const s = await c.gh.load();
    assert.equal(s.signedIn, false); assert.equal(c.kept.token, null);
  } finally { await f.close(); }
});

test('someone signed in who is not a contributor gets no post through the API, only GitHub\'s own page filled in', async () => {
  const f = await fakeGitHub({ login: 'stranger', contributors: ['friend', 'owner'] }); try {
    const c = await signedIn(f);
    assert.equal(c.gh.state().contributor, false);
    const before = f.seen.length;
    assert.deepEqual(await c.gh.post(report), { ok: false, why: 'notContributor' });
    assert.equal(f.seen.length, before);
    assert.equal(c.gh.openNew(report), true);
    const u = new URL(c.opened.at(-1));
    assert.equal(u.pathname, '/omershachar/hold-that/discussions/new');
    assert.equal(u.searchParams.get('category'), 'ideas');
    assert.equal(u.searchParams.get('title'), 'Idea: Ropes that pull you in');
    assert.match(u.searchParams.get('body'), /Ropes that pull you in\nmore words/);
    assert.equal(f.seen.length, before);
  } finally { await f.close(); }
});

test('push access alone makes a contributor, and so does the contributors list in any case of the login', async () => {
  for (const opts of [{ login: 'pusher', push: true }, { login: 'Friend', contributors: ['friend'] }]) {
    const f = await fakeGitHub(opts); try { assert.equal((await signedIn(f)).gh.state().contributor, true); } finally { await f.close(); }
  }
});

test('a contributor\'s Bug becomes an issue labelled bug, with the words, the version and a line for their code', async () => {
  const f = await fakeGitHub({ push: true }); try {
    const c = await signedIn(f);
    assert.deepEqual(await c.gh.post({ ...report, kind: 'bug', text: 'The rope went through the wall' }), { ok: true, url: 'https://github.com/omershachar/hold-that/issues/7' });
    const made = f.seen.find(s => s.method === 'POST' && s.path === '/repos/omershachar/hold-that/issues');
    assert.equal(made.body.title, 'Bug: The rope went through the wall'); assert.deepEqual(made.body.labels, ['bug']);
    assert.match(made.body.body, /The rope went through the wall/); assert.match(made.body.body, /Hold That 0\.30\.0, duel on forest/); assert.match(made.body.body, /My code:/);
    assert.equal(f.seen.filter(s => s.path === '/graphql').length, 0);
  } finally { await f.close(); }
});

test('a Bug on a repository with no bug label is an issue without labels', async () => {
  const f = await fakeGitHub({ push: true, labels: [] }); try {
    const c = await signedIn(f);
    assert.equal((await c.gh.post({ ...report, kind: 'bug' })).ok, true);
    assert.equal(f.seen.find(s => s.path.endsWith('/issues')).body.labels, undefined);
  } finally { await f.close(); }
});

test('a contributor\'s Idea becomes a discussion in the category found by its name', async () => {
  const f = await fakeGitHub({ push: true, categories: ['Announcements', 'General', 'Ideas'] }); try {
    const c = await signedIn(f);
    assert.deepEqual(await c.gh.post(report), { ok: true, url: 'https://github.com/omershachar/hold-that/discussions/9' });
    const m = f.seen.find(s => s.path === '/graphql' && /createDiscussion/.test(s.body.query));
    assert.deepEqual({ repo: m.body.variables.repo, cat: m.body.variables.cat, title: m.body.variables.title }, { repo: 'R_1', cat: 'C_2', title: 'Idea: Ropes that pull you in' });
    assert.match(m.body.variables.body, /My code:/);
    assert.equal(f.seen.filter(s => s.path.endsWith('/issues')).length, 0);
  } finally { await f.close(); }
});

test('a category missing on GitHub posts nothing and says which, so the page saves the file instead', async () => {
  const f = await fakeGitHub({ push: true, categories: ['General'] }); try {
    const c = await signedIn(f);
    assert.deepEqual(await c.gh.post(report), { ok: false, why: 'noCategory', name: 'Ideas' });
    assert.equal(f.seen.filter(s => s.path === '/graphql' && /createDiscussion/.test(s.body.query)).length, 0);
  } finally { await f.close(); }
});

test('a verification address that is not GitHub\'s own is never opened: GitHub\'s device page is, instead', async () => {
  const f = await fakeGitHub({ uri: 'https://evil.example/login/device' }); try {
    const c = client(f); await c.gh.signIn(); await c.gh.wait();
    assert.deepEqual(c.opened, [`${f.base}/login/device`]);
  } finally { await f.close(); }
});

test('Other goes to Balance & tactics: a contributor\'s by its name, anyone else\'s page opens with no category picked', async () => {
  const f = await fakeGitHub({ push: true }); try {
    const c = await signedIn(f);
    assert.equal((await c.gh.post({ ...report, kind: 'other' })).ok, true);
    assert.equal(f.seen.find(s => s.path === '/graphql' && /createDiscussion/.test(s.body.query)).body.variables.cat, 'C_2');
    c.gh.openNew({ ...report, kind: 'other' });
    const u = new URL(c.opened.at(-1));
    assert.equal(u.pathname, '/omershachar/hold-that/discussions/new'); assert.equal(u.searchParams.has('category'), false);
  } finally { await f.close(); }
});

test('a kind named like an inherited property (__proto__, constructor, toString) is Other, and nothing throws', async () => {
  const f = await fakeGitHub({ push: true }); try {
    const c = await signedIn(f);
    for (const kind of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      const before = f.seen.length;
      assert.equal((await c.gh.post({ ...report, kind })).ok, true, kind);
      const m = f.seen.slice(before).find(s => s.path === '/graphql' && /createDiscussion/.test(s.body.query));
      assert.equal(m.body.variables.cat, 'C_2', kind); assert.match(m.body.variables.title, /^Note: /);
      assert.equal(c.gh.openNew({ ...report, kind }), true, kind);
      assert.equal(new URL(c.opened.at(-1)).pathname, '/omershachar/hold-that/discussions/new', kind);
    }
  } finally { await f.close(); }
});
