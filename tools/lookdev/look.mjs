// The agent's end of the look-dev sandbox: read and change the setup the owner is flying through, see where he is, and take a photo of his screen.
//   node tools/lookdev/look.mjs where                       where he is, what he looks at, what is in his crosshair
//   node tools/lookdev/look.mjs get [picture.exposure]      the setup, or one part of it
//   node tools/lookdev/look.mjs set light.key=900 room.wall='"#5a6062"'   values are JSON; several at once; the page changes at once
//   node tools/lookdev/look.mjs preset Match                put a preset's look on (the layout stays)
//   node tools/lookdev/look.mjs save-preset Name            keep the current look as a preset in tools/lookdev/presets.json
//   node tools/lookdev/look.mjs shot                        a photo of what his page shows, saved beside the setup; prints its path
// --url http://host:5176 when it is not on this machine's tailnet address (LOOKDEV_URL works too)
import { execFileSync } from 'node:child_process';
const argv = process.argv.slice(2), ui = argv.indexOf('--url'); let url = ui >= 0 ? argv.splice(ui, 2)[1] : process.env.LOOKDEV_URL;
if (!url) { let host = '127.0.0.1'; try { const t = JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); if (t.BackendState === 'Running') host = t.TailscaleIPs[0]; } catch { /* no tailnet: this machine */ } url = `http://${host}:5176`; }
const [cmd = 'where', ...rest] = argv;
const get = async p => { const r = await fetch(url + p); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; };
const dig = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
try {
  if (cmd === 'where') console.log(JSON.stringify(await get('/api/state'), null, 1));
  else if (cmd === 'get') { const s = await get('/api/setup'); console.log(JSON.stringify(rest[0] ? dig(s, rest[0]) : s, null, 2)); }
  else if (cmd === 'set') { const s = await get('/api/setup');
    for (const kv of rest) { const i = kv.indexOf('='), p = kv.slice(0, i).split('.'), raw = kv.slice(i + 1); let v; try { v = JSON.parse(raw); } catch { v = raw; }
      const last = p.pop(), o = p.reduce((a, k) => a[k], s); if (o == null || !(last in o)) throw new Error(`no such setting: ${kv.slice(0, i)}`); o[last] = v; }
    const r = await fetch(url + '/api/setup', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-page': 'agent' }, body: JSON.stringify(s) }); console.log(r.ok ? 'set' : 'failed: ' + r.status); }
  else if (cmd === 'preset' || cmd === 'save-preset') { const LOOK = ['picture', 'light', 'room', 'teams', 'player'], s = await get('/api/setup'), name = rest[0]; if (!name) throw new Error('which preset?');
    if (cmd === 'preset') { const P = (await get('/api/presets'))[name]; if (!P) throw new Error(`no preset ${name}`); for (const k of LOOK) if (P[k]) s[k] = Array.isArray(P[k]) ? P[k] : { ...s[k], ...P[k] }; s.preset = name;
      await fetch(url + '/api/setup', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-page': 'agent' }, body: JSON.stringify(s) }); console.log('preset', name); }
    else { const P = { note: rest.slice(1).join(' ') || 'saved by look.mjs' }; for (const k of LOOK) P[k] = s[k]; await fetch(url + '/api/presets/' + encodeURIComponent(name), { method: 'POST', body: JSON.stringify(P) }); console.log('saved', name); } }
  else if (cmd === 'shot') console.log((await get('/api/shot')).file);
  else { console.error('look.mjs: where | get [path] | set path=json ... | preset name | save-preset name [note] | shot'); process.exit(2); }
} catch (e) { console.error(`look.mjs: ${e.message} (is mise run lookdev running at ${url}?)`); process.exit(1); }
