// Tell us on GitHub, in the desktop game only ("Tell us" in the wiki's Developer guide). A player signs in to GitHub from the game with
// GitHub's device flow (no client secret, no server of ours), and the token stays on this machine: main.cjs keeps it encrypted with
// Electron's safeStorage and hands this module a store. The page never sees it: it is told only { on, signedIn, login, contributor }.
// A known contributor's report is posted straight to the repository (a bug as an issue, the rest as a discussion in the category named in
// PLACE); anyone else signed in gets GitHub's own new-discussion page, filled in, in their browser, and posts it there themselves.
// No Electron in here: main.cjs gives it fetch, the store and the browser, and test/github.test.mjs runs it against a fake GitHub.

// The GitHub OAuth App's client id (Settings, Developer settings, OAuth Apps, with "Enable Device Flow" ticked). Empty: the feature is hidden
const CLIENT_ID = '';
const REPO = 'omershachar/hold-that';
// public_repo is the smallest OAuth scope that can open an issue or a discussion on a public repository: with no scope a token only reads.
// It is also every public repository the player has, which is why the token never leaves main.cjs
const SCOPE = 'public_repo';
// where each kind of report goes (TELL.kinds in src/net/report.js). A category is found by its name when posting, so the owner only has to keep the name.
// slug: the category's part of GitHub's new-discussion address, for the page a non-contributor gets. Ideas is a category GitHub makes itself; the slug
// of one made by hand is not known for sure from its name, so that page opens on GitHub's own choice of category instead
const PLACE = { bug: { issue: true, label: 'bug' }, idea: { category: 'Ideas', slug: 'ideas' }, other: { category: 'Balance & tactics' } };
// a kind that is not one of PLACE's own keys (an inherited name like __proto__ included) is 'other'
const kindOf = r => r && typeof r.kind === 'string' && Object.hasOwn(PLACE, r.kind) ? r.kind : 'other';
const MAX_TEXT = 1000;

const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';

// the title and the body of a report as GitHub shows it. r: { kind, text, version, where }
function writeUp(r) {
  const text = clean(r.text, MAX_TEXT), first = text.split('\n')[0].trim(), short = first.length > 72 ? first.slice(0, 71).trimEnd() + '…' : first;
  const lead = r.kind === 'bug' ? 'Bug' : r.kind === 'idea' ? 'Idea' : 'Note';
  const where = clean(r.where, 120), version = clean(r.version, 24);
  return { title: `${lead}: ${short || 'from the game'}`,
    body: `${text}\n\n---\nFrom Tell us in Hold That${version ? ' ' + version : ''}${where ? `, ${where}` : ''}.\n\nMy code: <!-- link a branch, a commit or a pull request here -->\n` };
}

// fetch: like the global one. store: { read() -> token or null, write(token) -> kept, clear() }. open(url): the system browser.
// copy(text): the clipboard. changed(state): told whenever the state the page sees changes. sleep(ms): the wait between polls
function makeGitHub({ clientId = CLIENT_ID, repo = REPO, web = 'https://github.com', api = 'https://api.github.com', fetch = globalThis.fetch, store, open = () => { }, copy = () => { }, changed = () => { }, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const on = !!clientId, [owner, name] = repo.split('/');
  let token = null, login = '', contributor = false, flow = null, gen = 0;
  const state = () => ({ on, signedIn: !!token && !!login, login: token ? login : '', contributor: !!token && contributor, code: flow ? flow.code : '' });
  const tellPage = () => changed(state());
  const form = async (url, fields) => {
    const res = await fetch(url, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString(), signal: AbortSignal.timeout(20000) });
    return res.json().catch(() => ({}));
  };
  const call = async (method, path, body) => {
    const res = await fetch(api + path, { method, signal: AbortSignal.timeout(20000), headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'hold-that-desktop', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 401) { forget(); throw new Error('signed out'); }
    return { status: res.status, ok: res.ok, json: await res.json().catch(() => null) };
  };
  const graphql = async (query, variables) => { const r = await call('POST', '/graphql', { query, variables }); if (!r.ok || !r.json || r.json.errors) throw new Error('graphql'); return r.json.data; };
  function forget() { token = null; login = ''; contributor = false; try { store.clear(); } catch { } tellPage(); }

  // Known contributor: they can push to the repository, or GitHub's contributors list for it has their login (a commit on the default branch).
  // Asked once, at sign-in and at each start; a token that cannot see the repository makes nobody a contributor
  async function whoAmI() {
    const me = await call('GET', '/user'); if (!me.ok || !me.json || typeof me.json.login !== 'string') throw new Error('no user');
    login = me.json.login; contributor = false;
    const r = await call('GET', `/repos/${owner}/${name}`);
    if (r.ok && r.json && r.json.permissions && r.json.permissions.push) contributor = true;
    for (let page = 1; !contributor && r.ok && page <= 5; page++) {
      const c = await call('GET', `/repos/${owner}/${name}/contributors?per_page=100&page=${page}`); if (!c.ok || !Array.isArray(c.json)) break;
      if (c.json.some(u => u && typeof u.login === 'string' && u.login.toLowerCase() === login.toLowerCase())) contributor = true;
      if (c.json.length < 100) break;
    }
  }

  // the token this machine kept, if any: still good, and who it is
  async function load() {
    if (!on) return state();
    let t = null; try { t = store.read(); } catch { }
    if (t) { token = t; try { await whoAmI(); } catch { if (token) { token = null; login = ''; } } }
    tellPage(); return state();
  }

  // The device flow: GitHub gives a code for the player to type at its page, which opens in their browser (the code is on the clipboard);
  // this asks GitHub at the interval it said until they have said yes or no, or the code has run out. Answers { code } at once; the end is
  // told by changed(), and is what wait() resolves to: { ok } or { ok: false, why: 'denied' | 'expired' | 'failed' }
  async function signIn() {
    if (!on) return null; if (flow) return { code: flow.code };
    const my = ++gen;
    let d; try { d = await form(`${web}/login/device/code`, { client_id: clientId, scope: SCOPE }); } catch { d = null; }
    if (my !== gen) return null;
    if (!d || typeof d.device_code !== 'string' || typeof d.user_code !== 'string') { lastEnd = Promise.resolve({ ok: false, why: 'failed' }); return null; }
    const uri = typeof d.verification_uri === 'string' && d.verification_uri.startsWith(web + '/') ? d.verification_uri : `${web}/login/device`;
    flow = { code: d.user_code };
    try { copy(d.user_code); } catch { } try { open(uri); } catch { }
    lastEnd = poll(my, d.device_code, Math.max(1, +d.interval || 5), Date.now() + Math.max(60, +d.expires_in || 900) * 1000).then(end => { if (my === gen) { flow = null; tellPage(); } return end; });
    tellPage(); return { code: d.user_code };
  }
  let lastEnd = Promise.resolve(null);
  async function poll(my, deviceCode, interval, until) {
    for (;;) {
      await sleep(interval * 1000); if (my !== gen) return { ok: false, why: 'cancelled' };
      if (Date.now() > until) return { ok: false, why: 'expired' };
      let j; try { j = await form(`${web}/login/oauth/access_token`, { client_id: clientId, device_code: deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }); } catch { continue; }
      if (my !== gen) return { ok: false, why: 'cancelled' };
      if (typeof j.access_token === 'string' && j.access_token) {
        token = j.access_token;
        try { await whoAmI(); } catch { token = null; login = ''; return { ok: false, why: 'failed' }; }
        // kept only where it is encrypted; without a keyring it lasts until the game closes
        try { store.write(token); } catch { }
        return { ok: true };
      }
      if (j.error === 'authorization_pending') continue;
      if (j.error === 'slow_down') { interval = Math.max(interval + 5, +j.interval || 0); continue; }
      if (j.error === 'expired_token') return { ok: false, why: 'expired' };
      if (j.error === 'access_denied') return { ok: false, why: 'denied' };
      return { ok: false, why: 'failed' };
    }
  }
  function signOut() { gen++; flow = null; forget(); return state(); }

  // A known contributor's report, posted as them: { ok, url } or { ok: false, why: 'notContributor' | 'noCategory' (with name) | 'failed' }
  async function post(r) {
    if (!on || !token || !contributor) return { ok: false, why: 'notContributor' };
    const kind = kindOf(r), place = PLACE[kind], { title, body } = writeUp({ ...r, kind });
    if (!clean(r && r.text, MAX_TEXT)) return { ok: false, why: 'failed' };
    try {
      if (place.issue) {
        const label = await call('GET', `/repos/${owner}/${name}/labels/${encodeURIComponent(place.label)}`);
        const made = await call('POST', `/repos/${owner}/${name}/issues`, { title, body, ...(label.ok ? { labels: [place.label] } : {}) });
        return made.ok && made.json && typeof made.json.html_url === 'string' ? { ok: true, url: made.json.html_url } : { ok: false, why: 'failed' };
      }
      const d = await graphql('query($owner:String!,$name:String!){repository(owner:$owner,name:$name){id discussionCategories(first:50){nodes{id name}}}}', { owner, name });
      const repoId = d && d.repository && d.repository.id, cats = (d && d.repository && d.repository.discussionCategories && d.repository.discussionCategories.nodes) || [];
      const cat = cats.find(c => c && typeof c.name === 'string' && c.name.toLowerCase() === place.category.toLowerCase());
      if (!repoId || !cat) return { ok: false, why: 'noCategory', name: place.category };
      const m = await graphql('mutation($repo:ID!,$cat:ID!,$title:String!,$body:String!){createDiscussion(input:{repositoryId:$repo,categoryId:$cat,title:$title,body:$body}){discussion{url}}}', { repo: repoId, cat: cat.id, title, body });
      const url = m && m.createDiscussion && m.createDiscussion.discussion && m.createDiscussion.discussion.url;
      return typeof url === 'string' ? { ok: true, url } : { ok: false, why: 'failed' };
    } catch { return { ok: false, why: 'failed' }; }
  }

  // anyone else: GitHub's own page for a new discussion (an issue, for a bug), filled in, in their browser. Nothing is sent from here
  function openNew(r) {
    if (!on) return false;
    const kind = kindOf(r), place = PLACE[kind], { title, body } = writeUp({ ...r, kind });
    const q = new URLSearchParams(place.issue ? { title, body, labels: place.label } : { ...(place.slug ? { category: place.slug } : {}), title, body });
    try { open(`${web}/${owner}/${name}/${place.issue ? 'issues' : 'discussions'}/new?${q}`); } catch { return false; }
    return true;
  }

  return { on, state, load, signIn, signOut, post, openNew, wait: () => lastEnd };
}

module.exports = { makeGitHub, writeUp, CLIENT_ID, REPO, SCOPE, PLACE };
