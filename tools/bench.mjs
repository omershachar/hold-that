#!/usr/bin/env node
// The workbench from a shell: drive the sandbox page the owner has open, and see what he does there.
//   node tools/bench.mjs status                         the pages connected: what each shows, its size, controls, fps, recording
//   node tools/bench.mjs load <situation> [key=value]   every page loads it now (the link's parameters: variant, style, bot, level, size, view, ...)
//   node tools/bench.mjs set key=value ...              a tuning knob of a room with gravity, on the scenario that is running: g, pull, kick, soft, hurt, hurtLegs, hurtFull, gas and the rest of src/sandbox/knobs.js (a number, or "default"); the drawer's "Copy these numbers" gives a line this takes
//   node tools/bench.mjs say "<text>"                   a note on his screen, until he dismisses it or the next one
//   node tools/bench.mjs view follow [n]|free|play|next|prev    the camera: follow soldier n, fly free, or back to playing
//   node tools/bench.mjs speed 1|0.5|0.25|0             slow motion; 0 pauses
//   node tools/bench.mjs step | restart                 one frame while paused; the scenario again, same seed
//   node tools/bench.mjs record start|stop              start restarts the scenario and records it; stop saves clips/bench/<time>-<situation>.json
//   node tools/bench.mjs shot                           one picture of his real screen, into clips/bench/
//   node tools/bench.mjs watch [--seconds 30]           his telemetry as it comes, five lines a second
// The relay is in the sandbox's own dev server (mise run sandbox), which writes its address to clips/bench/relay.json;
// --url <url> or BENCH_URL names another. Read a recording with: node tools/bench-replay.mjs <file>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const die = (m, code = 2) => { console.error('bench: ' + m); process.exit(code); };
let base = opt('--url') || process.env.BENCH_URL; const seconds = Number(opt('--seconds') || 0);
if (!base) { try { base = JSON.parse(fs.readFileSync(path.join(ROOT, 'clips/bench/relay.json'), 'utf8')).url; } catch { die('no relay known: start the sandbox (mise run sandbox), or name it with --url http://host:port'); } }
let u; try { u = new URL(base); } catch { die(`"${base}" is not an address`); }
if (u.port === '8790') die('port 8790 is the live game: the workbench never talks to it');
const at = p => new URL('/bench/' + p, u).href;
const call = async (p, body) => { let r; try { r = await fetch(at(p), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined); } catch (e) { die(`no relay answers at ${u.origin} (${e.cause ? e.cause.code || e.cause.message : e.message}). Is mise run sandbox running?`, 1); }
  const j = await r.json().catch(() => ({ error: `the server at ${u.origin} answered ${r.status} and it is not the relay (a sandbox started without the workbench?)` })); if (!r.ok || j.error) die(j.error || `the relay answered ${r.status}`, 1); return j; };
const rel = f => path.relative(process.cwd(), f) || f;

const [cmd, ...rest] = argv;
if (cmd === 'status') {
  const s = await call('status'); if (!s.pages.length) { console.log(`No page is connected to ${u.origin}. Open ${u.origin}/sandbox.html in a browser.`); process.exit(0); }
  for (const p of s.pages) console.log([p.id, p.situation ? `${p.kind || 'situation'} ${p.situation}` : 'loading', p.params || '', p.size || '', p.device || '', p.fps != null ? `${p.fps} fps` : '', p.view ? `view ${p.view}` : '', p.paused ? 'paused' : p.speed != null && p.speed !== 1 ? `speed ${p.speed}` : '', p.tuning ? `tuning ${p.tuning}` : '', p.recording ? `RECORDING ${p.recording} ticks` : 'not recording', p.error ? `ERROR ${p.error}` : ''].filter(Boolean).join('  ·  '));
} else if (cmd === 'load') {
  if (!rest[0]) die('load which situation? node tools/bench.mjs load duel-swing style=fast');
  const params = {}; for (const kv of rest.slice(1)) { const i = kv.indexOf('='); if (i < 1) die(`"${kv}" is not key=value`); params[kv.slice(0, i)] = kv.slice(i + 1); }
  const r = await call('cmd', { cmd: 'load', id: rest[0], params }); console.log(`${r.pages} page${r.pages === 1 ? '' : 's'} loading #${r.order.hash}`);
} else if (cmd === 'set') {
  const params = {}; for (const kv of rest) { const i = kv.indexOf('='); if (i < 1) die(`"${kv}" is not key=value`); params[kv.slice(0, i)] = kv.slice(i + 1); }
  const r = await call('cmd', { cmd: 'set', params }); console.log(`${Object.entries(r.order.knobs).map(([k, v]) => `${k} ${v === null ? 'back to the rules\' own' : v}`).join(', ')} on ${r.pages} page${r.pages === 1 ? '' : 's'} (only a situation with knobs takes it: forest, forest-duel, wilds, wilds-battle)`);
} else if (cmd === 'say') { const r = await call('cmd', { cmd: 'say', text: rest.join(' ') }); console.log(`shown on ${r.pages} page${r.pages === 1 ? '' : 's'}`);
} else if (cmd === 'view') { const r = await call('cmd', { cmd: 'view', mode: rest[0], who: rest[1] }); console.log(`view ${r.order.mode}${r.order.who != null ? ' ' + r.order.who : ''} on ${r.pages} page${r.pages === 1 ? '' : 's'}`);
} else if (cmd === 'speed') { const r = await call('cmd', { cmd: 'speed', speed: rest[0] }); console.log(r.order.speed ? `speed ${r.order.speed}` : 'paused');
} else if (cmd === 'step' || cmd === 'restart') { await call('cmd', { cmd }); console.log(cmd === 'step' ? 'one frame on' : 'restarted');
} else if (cmd === 'record') {
  const r = await call('cmd', { cmd: 'record', what: rest[0] });
  if (rest[0] === 'start') console.log('The scenario restarts and is recorded from its first tick. Stop with: node tools/bench.mjs record stop');
  else if (!r.files.length) die('no page sent a recording back (was one recording?)', 1);
  else for (const f of r.files) console.log(`${rel(f)}\n  read it with: node tools/bench-replay.mjs ${rel(f)}`);
} else if (cmd === 'shot') { const r = await call('cmd', { cmd: 'shot' }); if (!r.files.length) die('no page sent a picture back', 1); for (const f of r.files) console.log(rel(f));
} else if (cmd === 'watch') {
  let r; try { r = await fetch(at('watch'), seconds > 0 ? { signal: AbortSignal.timeout(seconds * 1000) } : undefined); } catch (e) { die(`no relay answers at ${u.origin}`, 1); }
  if (!r.ok) die(`the relay answered ${r.status}`, 1);
  const n = v => typeof v === 'number' ? v.toFixed(1) : v; let buf = '';
  try { for await (const chunk of r.body.pipeThrough(new TextDecoderStream())) { buf += chunk; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (!line.startsWith('data: ')) continue; const t = JSON.parse(line.slice(6));
    console.log([`tick ${t.tick ?? '-'}`, t.mode || '', t.pos ? `at ${t.pos.map(n).join(' ')}` : 'no suit', t.speed != null ? `${n(t.speed)} m/s` : '', t.hand ? `holding ${t.hand}` : '', t.state || '', t.view ? `view ${t.view}` : '', t.events && t.events.length ? t.events.join(' ') : ''].filter(Boolean).join('  ·  ')); } } }
  catch (e) { if (e.name !== 'TimeoutError' && e.name !== 'AbortError') die('the relay went away', 1); }
} else die('commands: status, load, set, say, view, speed, step, restart, record start|stop, shot, watch. The top of tools/bench.mjs explains each');
