// The page's end of the workbench's relay (tools/bench-relay.mjs, inside the dev server `mise run sandbox` starts).
// It asks first whether a relay is there at all: a sandbox served some other way has none, and then the page works as
// it always did; the built page does not ask. Orders come down one stream; what the page shows goes up five times a second.
//   info(): what `bench status` lists; tele(): what `bench watch` prints; order(m): an order to carry out;
//   state(up, why): the relay came or went.
export function connectBench({ info, tele, order, state, every = 200 }) {
  const st = { id: null, up: false,
    async post(what, body) { const r = await fetch('/bench/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: st.id, ...body }) }); return r.json(); } };
  // the built page (the game's Sandbox, on a server or in the desktop app) never has a relay: it does not ask
  if (import.meta.env && import.meta.env.PROD) { setTimeout(() => state(false, 'none'), 0); return st; }
  fetch('/bench/status').then(r => r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null).then(s => {
    if (!s || !Array.isArray(s.pages)) return state(false, 'none');
    const es = new EventSource('/bench/events?id=page');
    es.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'hello') { st.id = m.id; st.up = true; state(true); } else { try { order(m); } catch (err) { console.error(err); } } };
    es.onerror = () => { if (st.up) { st.up = false; state(false, 'lost'); } }; // the browser tries again by itself, and a new hello follows
    setInterval(() => { if (st.up) st.post('tele', { info: info(), tele: tele() }).catch(() => { }); }, every);
  }).catch(() => state(false, 'none'));
  return st;
}
