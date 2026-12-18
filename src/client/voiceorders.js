// Voice orders: hold a key, say an order in your own words, let go, and the order is given as if its key had been pressed (main.js calls
// orderFromPlayer with what is heard, the one way an order is given). Recognised here, in the page, by Vosk in a worker; nothing is sent anywhere.
// Off unless turned on in Settings. Turning it on is the only place the browser asks for the microphone, and fetches the model once (voicemodel.js).
// While it is on and the game is in front, the microphone stays open (earsOpen), because one that opens at the press misses the first word: the last half second is kept in this page and
// thrown away, and nothing is listened to until the key or the wheel is held. The words are voicewords.js's: this file holds the audio, the worker and the model.
import { VoskClient } from '@lichess-org/vosk-browser';
import workerUrl from './voiceworker.js?worker&url';
import earsUrl from './ears.worklet.js?url&no-inline';
import wasmUrl from '@lichess-org/vosk-browser/dist/vosk.wasm?url';
import { VOICE_CACHE, VOICE_MODEL_SHA256, modelHref } from './voicemodel.js';
import { grammar, matchPhrase } from './voicewords.js';
import { askToHear, hearing } from './voice.js';

// after the key is let go the microphone stays open this long, for the last word's tail
const TAIL_MS = 200, BEFORE = 5, FINAL_MS = 2500, CHUNK = 4096;
// state: off, getting (the model, got and total in bytes), starting, ready, nomic, missing (a build with no model), failed. onState(V) is told every change
export const V = { state: 'off', got: 0, total: 0, heard: '', raw: '', live: '', level: 0, auto: false, onState: () => { } };
let client = null, rec = null, words = null, more = [], sent = 0, answered = 0, texts = [], finish = null, mic = null, run = 0;
const set = (state, o) => { Object.assign(V, { state }, o); V.onState(V); };

// the model's bytes, from the cache, or fetched (with progress) and checked before they are kept
async function model() {
  // the desktop app has the model on its own disk (app://), and Cache Storage takes only http(s): nothing to fetch or keep
  if (!/^https?:$/.test(location.protocol)) return;
  const href = modelHref(document.baseURI), cache = await caches.open(VOICE_CACHE), hit = await cache.match(href);
  if (hit) return;
  // a build made with no model (tools/voice-model.mjs could not get it) answers 404: said in Settings as such, not as a failure to try again
  const res = await fetch(href); if (res.status === 404) throw Object.assign(new Error('model: not in this build'), { missing: true }); if (!res.ok || !res.body) throw new Error(`model: ${res.status}`);
  const total = +res.headers.get('content-length') || 0, parts = [], reader = res.body.getReader(); let got = 0, shown = 0;
  set('getting', { got, total });
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (got - shown > 512 * 1024) { shown = got; set('getting', { got, total }); } }
  const blob = new Blob(parts, { type: 'application/gzip' }), hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hash !== VOICE_MODEL_SHA256) throw new Error('model: not the expected file');
  await cache.put(href, new Response(blob, { headers: { 'content-type': 'application/gzip', 'content-length': String(blob.size) } }));
}

// the recogniser, made again whenever the words change: it may hear those phrases and nothing else
function listenFor() {
  if (!client) return; if (rec) { try { rec.remove(); } catch { } }
  rec = new client.KaldiRecognizer(16000, JSON.stringify([...new Set([...grammar(words), ...more])])); sent = answered = 0;
  const r = rec, heard = m => { if (r !== rec) return; answered++; const t = m && m.result; if (t && t.text) texts.push(t.text); if (mic || finish) V.live = [...texts, (t && t.partial) || ''].join(' ').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim(); if (finish && answered >= sent) finish(); };
  rec.on('result', heard); rec.on('partialresult', heard); rec.on('error', heard);
}

// the worker, loaded with the model. Vosk's own createVoskClient waits for ever when the worker fails (it only listens for 'load'): here an error, or a minute, ends it
function start() {
  const c = new VoskClient({ modelUrl: modelHref(document.baseURI), workerUrl, wasmUrl, logLevel: -1 });
  return new Promise((ok, no) => { const t = setTimeout(() => fail('no answer'), 60000), fail = why => { clearTimeout(t); try { c.worker.terminate(); } catch { } no(new Error(`recogniser: ${why}`)); };
    c.on('load', m => { if (m.result) { clearTimeout(t); ok(c); } else fail('not loaded'); }); c.on('error', m => fail(m && m.error)); });
}
// turn on: the microphone's question, the model, the worker. True when ready. ask false (the page opening with it on): no question, only a yes already given
export async function voiceOn(w, { ask = true } = {}) {
  const my = ++run; words = w;
  if (!(ask ? await askToHear() : (await hearing()) === 'granted')) { if (my === run) set('nomic'); return false; }
  if (my !== run) return false;
  try {
    await model(); if (my !== run) return false;
    set('starting');
    // (turned off while it loaded: that worker is let go, not kept running behind an Off)
    if (!client) { const c = await start(); if (my !== run) { try { c.worker.terminate(); } catch { } return false; } client = c; }
    listenFor(); set('ready'); return true;
  } catch (err) { if (my === run) { set(err.missing ? 'missing' : 'failed'); console.warn('voice orders:', err); } return false; }
}
export function voiceOff() { run++; wanted = false; drop(); if (rec) { try { rec.remove(); } catch { } } rec = null; if (client) { try { client.terminate(); } catch { } } client = null; set('off'); }
// phrases to hear besides the orders' (the watch's, watchvoice.js); the recogniser is made again only when they differ
export function voiceMore(list) { if (list.length === more.length && list.every((p, i) => p === more[i])) return; more = list; if (V.state === 'ready' && !mic) listenFor(); }
// the microphone shut, and what was said forgotten
export function talkDrop() { drop(); }
export function voiceWords(w) { words = w; if (V.state === 'ready') listenFor(); }

// one thing said: begin, then audio, then end() gives back what it was ({ which, kind } or null)
function begin() { texts = []; finish = null; V.heard = V.raw = V.live = ''; V.level = 0; }
function feed(samples, rate) { for (let i = 0; i < samples.length; i += CHUNK) { rec.acceptWaveformFloat(samples.slice(i, i + CHUNK), rate); sent++; } }
function end() {
  return new Promise(ok => { const t = setTimeout(() => done(), FINAL_MS), done = () => { clearTimeout(t); finish = null; const all = V.raw = texts.join(' '); V.heard = all.replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim(); ok(matchPhrase(all, words)); };
    sent++; finish = done; rec.retrieveFinalResult(); });
}

// With no button: while FREE.on, a voice louder than the room begins a sentence by itself and a short silence ends it (src/client/ears.worklet.js gives a tenth of a second at a time). It is heard as anything held is, in this page,
// and done(raw) is told; whether it was meant for the watch is for that to say (watchvoice.js woken). start() is asked just before, for the words to listen for. V.auto: such a sentence is being heard now
const QUIET = 7, LONGEST = 70; // tenths of a second
export const FREE = { on: false, floor: 0.004, start: () => { }, done: () => { } };
const loud = d => { let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i]; return Math.sqrt(q / d.length); };
function unasked(e, d) {
  const l = loud(d), over = l > Math.max(0.01, FREE.floor * 3); if (!over) FREE.floor += (l - FREE.floor) * 0.1; else FREE.floor += (l - FREE.floor) * 0.004; // (a room that stays loud becomes the silence it is measured from)
  if (!over) return false; FREE.start(); mic = { live: true, ears: e, auto: true, quiet: 0, n: 0 }; begin(); V.auto = true; for (const p of e.past.splice(0)) feed(p, e.ctx.sampleRate); return true;
}
async function unaskedEnd(m) { m.live = false; m.ending = true; const done = end(); await done; if (mic === m) { mic = null; V.auto = false; if (!wanted) shutEars(); FREE.done(V.raw); } }

// the open microphone: { stream, ctx, past: the last tenths of a second } or null. One opening at a time
let ears = null, opening = null, wanted = false;
async function openEars() {
  if (ears) return ears; if (opening) return opening;
  opening = (async () => {
    if ((await hearing()) !== 'granted') return null; let stream = null, ctx = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      // 16 kHz is what the model hears; a browser that cannot take the microphone at that rate (Firefox) gets its own, and the worker follows it
      let src; ctx = new AudioContext({ sampleRate: 16000 }); try { src = ctx.createMediaStreamSource(stream); } catch { ctx.close().catch(() => { }); ctx = new AudioContext(); src = ctx.createMediaStreamSource(stream); }
      await ctx.audioWorklet.addModule(earsUrl); const node = new AudioWorkletNode(ctx, 'ears', { numberOfOutputs: 0 }), e = { stream, ctx, past: [] };
      node.port.onmessage = ({ data }) => { const m = mic; if (!m && FREE.on && rec && unasked(e, data)) { feed(data, ctx.sampleRate); return; } if (!m || !(m.live || m.tail)) { e.past.push(data); if (e.past.length > BEFORE) e.past.shift(); return; }
        if (m.live) { let q = 0; for (let i = 0; i < data.length; i++) q += data[i] * data[i]; V.level = Math.sqrt(q / data.length); } feed(data, ctx.sampleRate); if (m.auto) { m.quiet = V.level > Math.max(0.008, FREE.floor * 2) ? 0 : m.quiet + 1; if (m.quiet >= QUIET || ++m.n >= LONGEST) unaskedEnd(m); } };
      src.connect(node); stream.getTracks()[0].onended = () => { if (ears === e) shutEars(); }; return ears = e;
    } catch { if (stream) stream.getTracks().forEach(t => t.stop()); if (ctx) ctx.close().catch(() => { }); return null; }
  })(); const e = await opening; opening = null; if (e && !wanted && !mic) shutEars(); return e;
}
function shutEars() { const e = ears; ears = null; if (!e) return; e.stream.getTracks().forEach(t => t.stop()); e.ctx.close().catch(() => { }); }
// on: kept open from now (asks nothing: only a microphone already allowed). off: shut
export function earsOpen(on) { on = on && V.state === 'ready'; if (on === wanted) return; wanted = on; if (on) openEars(); else if (!mic) shutEars(); }

// the key held: what was said from half a second before it. False when it cannot listen
export async function holdToTalk() {
  if (V.state !== 'ready') return false; for (let i = 0; mic && mic.ending && i < 40; i++) await new Promise(r => setTimeout(r, 50));
  if (mic && mic.auto) { mic.auto = V.auto = false; return true; } if (mic) return false; // (already being heard: the press only says it is meant)
  // taken before the first await, so a key let go during it (letGo) finds it and ends it; after the await it is asked again
  const m = mic = { live: false }; begin(); const e = await openEars(); if (mic !== m) return false; if (!e) { drop(); return false; }
  if (e.ctx.state !== 'running') e.ctx.resume().catch(() => { }); for (const d of e.past.splice(0)) feed(d, e.ctx.sampleRate); m.live = true; m.ears = e; return true;
}
// the key let go: what was said, a moment later. Null: nothing that is an order (or nothing was listening)
export async function letGo() {
  const m = mic; if (!m) return null; if (!m.ears) { drop(); return null; }
  m.live = false; m.tail = true; await new Promise(r => setTimeout(r, TAIL_MS)); m.tail = false; if (mic !== m) return null; const done = end(); drop(); return done;
}
function drop() { const m = mic; mic = null; V.auto = false; if (m) m.live = m.tail = false; if (!wanted) shutEars(); }

// a recording instead of the microphone (the browser checks, and a person trying it with a file): the same path from the samples on
export async function hearSamples(samples, rate) { if (V.state !== 'ready' || mic) return null; begin(); feed(samples, rate); return end(); }
