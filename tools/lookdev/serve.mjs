// The look-dev sandbox's server: the page, three from node_modules, and the setup the page and an agent share. The owner flies through the scene and
// tweaks it in its panel; every change lands in the setup file, and a change to the file (by an agent, by hand) reaches every open page at once.
// node tools/lookdev/serve.mjs [--port 5176] [--hours 6] [--setup clips/lookdev/setup.json]. tools/lookdev/look.mjs is the agent's end.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const port = +arg('--port', 5176), hours = +arg('--hours', 6), SETUP = path.resolve(arg('--setup', path.join(root, 'clips/lookdev/setup.json'))), SHOTS = path.dirname(SETUP);
if (port === 8790) { console.error('lookdev: 8790 is the live game'); process.exit(2); }
fs.mkdirSync(SHOTS, { recursive: true });
if (!fs.existsSync(SETUP)) fs.copyFileSync(path.join(here, 'setup.json'), SETUP); // the first run starts from the committed setup; after that the owner's tweaks are kept
const tail = (() => { try { return JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; } })();
// the tailnet's address when there is one, so the page is not on any other network; else this machine only
const host = arg('--host', tail && tail.BackendState === 'Running' && tail.TailscaleIPs ? tail.TailscaleIPs[0] : '127.0.0.1');
const name = host !== '127.0.0.1' && tail && tail.Self && tail.Self.DNSName ? tail.Self.DNSName.replace(/\.$/, '') : host;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

let last = fs.readFileSync(SETUP, 'utf8'), state = null; const clients = new Set(), waiting = new Map(); let shotN = 0;
const send = (ev, data, except) => { for (const c of clients) if (c !== except) c.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); };
// the file changed under us (an agent, an editor): every page takes it. A write of our own is skipped by its content
fs.watchFile(SETUP, { interval: 250 }, () => { let t; try { t = fs.readFileSync(SETUP, 'utf8'); JSON.parse(t); } catch { return; } if (t === last) return; last = t; send('setup', JSON.parse(t)); console.log('setup changed on disk: sent to', clients.size, 'page(s)'); });
const body = req => new Promise(ok => { const b = []; req.on('data', d => b.push(d)); req.on('end', () => ok(Buffer.concat(b).toString('utf8'))); });
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };

http.createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  // the page names itself on its event stream (?page=), so a change it sent is not echoed back to it
  if (url === '/events') { res.page = new URL(req.url, 'http://x').searchParams.get('page'); res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); res.write(': hi\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return; }
  if (url === '/api/setup' && req.method === 'GET') return json(res, 200, JSON.parse(last));
  if (url === '/api/setup' && req.method === 'PUT') { const t = await body(req); let o; try { o = JSON.parse(t); } catch { return json(res, 400, { error: 'not JSON' }); }
    last = JSON.stringify(o, null, 2) + '\n'; fs.writeFileSync(SETUP, last); const from = req.headers['x-page']; for (const c of clients) if (c.page !== from) c.write(`event: setup\ndata: ${JSON.stringify(o)}\n\n`); return json(res, 200, { ok: true }); }
  if (url === '/api/state' && req.method === 'POST') { try { state = { ...JSON.parse(await body(req)), at: Date.now() }; } catch { /* a torn post: keep the last */ } return json(res, 200, { ok: true }); }
  if (url === '/api/state') return json(res, 200, state ? { ...state, ageS: +((Date.now() - state.at) / 1000).toFixed(1), pages: clients.size } : { pages: clients.size, note: 'no page has reported yet' });
  // the presets: committed looks, read fresh each time; Save as from the panel (or look.mjs save-preset) writes one in
  const PRESETS = path.join(here, 'presets.json');
  if (url === '/api/presets' && req.method === 'GET') return json(res, 200, JSON.parse(fs.readFileSync(PRESETS, 'utf8')));
  if (url.startsWith('/api/presets/') && req.method === 'POST') { const name = url.slice(13); let P; try { P = JSON.parse(await body(req)); } catch { return json(res, 400, { error: 'not JSON' }); }
    const all = JSON.parse(fs.readFileSync(PRESETS, 'utf8')); all[name] = P; fs.writeFileSync(PRESETS, JSON.stringify(all, null, 2) + '\n'); return json(res, 200, { ok: true }); }
  // a picture of what the owner sees: the page is asked, draws, and posts its canvas back
  if (url === '/api/shot' && req.method === 'GET') { if (!clients.size) return json(res, 409, { error: 'no page is open' }); const id = String(++shotN);
    const t = setTimeout(() => { waiting.delete(id); json(res, 504, { error: 'the page did not answer in 10 s (a hidden tab draws nothing)' }); }, 10e3); waiting.set(id, { res, t }); send('shot', { id }); return; }
  if (url.startsWith('/api/shot/') && req.method === 'POST') { const id = url.slice(10), w = waiting.get(id), b = await body(req); json(res, 200, { ok: true }); if (!w && id !== 'self') return; if (w) { waiting.delete(id); clearTimeout(w.t); }
    const f = path.join(SHOTS, `shot-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`); fs.writeFileSync(f, Buffer.from(b.replace(/^data:image\/\w+;base64,/, ''), 'base64')); console.log(w ? 'photo for the agent:' : 'the owner took a photo:', f); if (w) json(w.res, 200, { file: f }); return; }
  // files: the page from here, three from node_modules
  const f = url.startsWith('/three/') ? path.join(root, 'node_modules/three', url.slice(7)) : path.join(here, url === '/' ? 'index.html' : url);
  if (!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
}).on('connection', s => s.setKeepAlive(true)).listen(port, host, () => { console.log(`http://${name}:${port}/   (for ${hours} h, or until Ctrl-C)`); console.log(`setup: ${SETUP}`); });
setTimeout(() => process.exit(0), hours * 3600e3);
