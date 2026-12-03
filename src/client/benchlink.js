// The game's end of the workbench's relay (tools/bench-relay.mjs, inside the dev server `mise run sandbox` starts): an agent on this machine
// drives the game the owner has open (node tools/bench.mjs) through the debug hook (b = window.__battleroom, its `sandbox` above all).
// Development only: main.js imports this file behind import.meta.env.DEV, so no build holds it. It asks first whether a relay is there at all;
// a dev server without one (npm run dev) answers no, and nothing more happens. Orders come down one stream; what the game shows goes up five times a second.
// say(text) puts a note on the screen (the game's own log line).
export function connectBench(b, { say, every = 200 }) {
  const st = { id: null, up: false,
    async post(what, body) { const r = await fetch('/bench/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: st.id, ...body }) }); return r.json(); } };
  const recent = []; let lastTick = -1; // the last events, for the telemetry: read off the world between two posts (the game drains them each tick, so the tap reads them as they happen)
  const sb = b.sandbox, T = b.tune; let held = false;
  const info = () => ({ situation: sb.scene || b.state.mode, kind: sb.on ? 'scene' : 'screen', size: `${innerWidth}x${innerHeight}`, device: document.body.classList.contains('touch') ? 'touch' : b.input.pad ? 'pad' : 'keyboard',
    fps: b.fps ? Math.round(b.fps) : null, view: b.state.watching ? (b.watch.free ? 'free' : `follow ${b.watch.following}`) : 'play', speed: held ? 0 : T.open ? T.rate : 1, paused: held || b.state.paused,
    recording: sb.recording, tuning: Object.entries(T.vals || {}).map(([k, v]) => `${k} ${v}`).join(' · '), ready: !!b.world, error: null });
  const tele = () => { const w = b.world; if (!w) return { mode: b.state.mode };
    const s = (b.state.watching && !b.watch.free ? w.soldiers[b.watch.following] : null) || b.player, r3 = v => v.toArray().map(x => +x.toFixed(2));
    return { tick: w.tick, mode: b.state.mode, pos: s ? r3(s.pos) : null, speed: s ? +s.vel.length().toFixed(2) : null, hand: s ? s.hand || 'nothing' : null,
      state: s ? (s.full ? 'frozen whole' : Object.keys(s.fr).filter(k => s.fr[k]).map(k => k + ' frozen').join(', ')) : '', view: b.state.watching ? (b.watch.free ? 'free' : 'follow ' + b.watch.following) : null, events: recent.splice(0) }; };
  const listen = () => b.tap((w, phase) => { if (!phase || w.tick === lastTick) return; lastTick = w.tick; for (const e of w.events) if (e.type !== 'log') recent.push(e.type + (e.id != null ? ':' + e.id : '') + (e.by != null && e.by >= 0 ? '<' + e.by : '')); if (recent.length > 24) recent.splice(0, recent.length - 24); });
  // one picture of the game's canvas at most 960 wide, asked for in the next animation frame, which runs after the game's and so reads the picture just drawn
  const shot = () => new Promise((ok, no) => { const c = document.getElementById('c'); requestAnimationFrame(() => { try { const k = Math.min(1, 960 / c.width), o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); ok(o.toDataURL('image/jpeg', 0.82)); } catch (e) { no(e); } }); });
  function order(m) {
    if (m.t === 'load') { if (b.state.mode === 'pause') b.togglePause(false); sb.load(m.id); }
    else if (m.t === 'say') say(m.text);
    else if (m.t === 'set') { const v = { ...T.vals }; for (const [k, x] of Object.entries(m.knobs || {})) { if (x === null) delete v[k]; else v[k] = x; } T.set(v); }
    else if (m.t === 'view') { if (m.mode === 'play') { if (b.state.watching) b.spectate(false); return; } if (!b.state.watching) b.spectate(true);
      if (m.mode === 'next' || m.mode === 'prev') b.cycleFollow(m.mode === 'next' ? 1 : -1); else if ((m.mode === 'free') !== b.watch.free) b.toggleFree(); if (m.mode === 'follow' && m.who != null) b.follow(m.who); }
    // the clock: 0 holds it (the hook's manual clock); a slow speed is the Sandbox panel's own, which counts only while the panel is open, so it is opened
    else if (m.t === 'speed') { held = m.speed === 0; b.setManual(held); T.held = false; T.rate = held ? 1 : m.speed; if (!held && m.speed !== 1 && !T.open) b.toggleTune(); }
    else if (m.t === 'step') { held = true; b.setManual(true); b.step(2); }
    else if (m.t === 'restart') sb.restart();
    else if (m.t === 'record') { if (m.what === 'start') sb.record('start'); else { const r = sb.record('stop'); if (r) st.post('recording', { rec: r.rec, same: r.same }).catch(e => console.error(e)); } }
    else if (m.t === 'shot') shot().then(jpeg => st.post('shot', { jpeg, situation: sb.scene || b.state.mode })).catch(e => console.error(e));
  }
  fetch('/bench/status').then(r => r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null).then(s => {
    if (!s || !Array.isArray(s.pages)) return; listen();
    const es = new EventSource('/bench/events?id=game');
    es.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'hello') { st.id = m.id; st.up = true; } else { try { order(m); } catch (err) { console.error(err); } } };
    es.onerror = () => { st.up = false; }; // the browser tries again by itself, and a new hello follows
    setInterval(() => { if (st.up) st.post('tele', { info: info(), tele: tele() }).catch(() => { }); }, every);
  }).catch(() => { });
  return st;
}
