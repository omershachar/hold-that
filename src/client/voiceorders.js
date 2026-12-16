// Voice orders: hold a key, say an order in your own words, let go, and the order is given as if its key had been pressed (main.js calls
// orderFromPlayer with what is heard, the one way an order is given). Recognised here, in the page, by Vosk in a worker; nothing is sent anywhere.
// Off unless turned on in Settings. Turning it on is the only place the browser asks for the microphone, and fetches the model once (voicemodel.js).
// The microphone is open only while the key is held. The words are voicewords.js's: this file holds the audio, the worker and the model.
import { VoskClient } from '@lichess-org/vosk-browser';
import workerUrl from './voiceworker.js?worker&url';
import wasmUrl from '@lichess-org/vosk-browser/dist/vosk.wasm?url';
import { VOICE_CACHE, VOICE_MODEL_SHA256, modelHref } from './voicemodel.js';
import { grammar, matchPhrase } from './voicewords.js';
import { askToHear, hearing } from './voice.js';

// after the key is let go the microphone stays open this long, for the last word's tail
const TAIL_MS = 250, FINAL_MS = 2500, CHUNK = 4096;
// state: off, getting (the model, got and total in bytes), starting, ready, nomic, missing (a build with no model), failed. onState(V) is told every change
export const V = { state: 'off', got: 0, total: 0, heard: '', level: 0, onState: () => { } };
let client = null, rec = null, words = null, more = [], sent = 0, answered = 0, texts = [], finish = null, mic = null, run = 0;
const set = (state, o) => { Object.assign(V, { state }, o); V.onState(V); };

// the model's bytes, from the cache, or fetched (with progress) and checked before they are kept
async function model() {
  // the desktop app has the model on its own disk (app://), and Cache Storage takes only http(s): nothing to fetch or keep
  if (!/^https?:$/.test(location.protocol)) return;
  const href = modelHref(location.href), cache = await caches.open(VOICE_CACHE), hit = await cache.match(href);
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
  const r = rec, heard = m => { if (r !== rec) return; answered++; if (m && m.event === 'result' && m.result && m.result.text) texts.push(m.result.text); if (finish && answered >= sent) finish(); };
  rec.on('result', heard); rec.on('partialresult', heard); rec.on('error', heard);
}

// the worker, loaded with the model. Vosk's own createVoskClient waits for ever when the worker fails (it only listens for 'load'): here an error, or a minute, ends it
function start() {
  const c = new VoskClient({ modelUrl: modelHref(location.href), workerUrl, wasmUrl, logLevel: -1 });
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
export function voiceOff() { run++; drop(); if (rec) { try { rec.remove(); } catch { } } rec = null; if (client) { try { client.terminate(); } catch { } } client = null; set('off'); }
// phrases to hear besides the orders' (the watch's, watchvoice.js); the recogniser is made again only when they differ
export function voiceMore(list) { if (list.length === more.length && list.every((p, i) => p === more[i])) return; more = list; if (V.state === 'ready' && !mic) listenFor(); }
// the microphone shut, and what was said forgotten
export function talkDrop() { drop(); }
export function voiceWords(w) { words = w; if (V.state === 'ready') listenFor(); }

// one thing said: begin, then audio, then end() gives back what it was ({ which, kind } or null)
function begin() { texts = []; finish = null; V.heard = V.raw = ''; V.level = 0; }
function feed(samples, rate) { for (let i = 0; i < samples.length; i += CHUNK) { rec.acceptWaveformFloat(samples.slice(i, i + CHUNK), rate); sent++; } }
function end() {
  return new Promise(ok => { const t = setTimeout(() => done(), FINAL_MS), done = () => { clearTimeout(t); finish = null; const all = V.raw = texts.join(' '); V.heard = all.replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim(); ok(matchPhrase(all, words)); };
    sent++; finish = done; rec.retrieveFinalResult(); });
}

// the key held: the microphone opens (never the browser's question here: only one already answered yes). False when it cannot listen
export async function holdToTalk() {
  if (V.state !== 'ready' || mic) return false;
  // taken before the first await, so a key let go during it (letGo) finds it and ends it; after each await it is asked again
  const m = mic = { live: true }; begin();
  if ((await hearing()) !== 'granted' || !m.live) { if (mic === m) drop(); return false; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    if (!m.live) { stream.getTracks().forEach(t => t.stop()); return false; }
    // 16 kHz is what the model hears; a browser that cannot take the microphone at that rate (Firefox) gets its own, and the worker follows it
    let ctx = new AudioContext({ sampleRate: 16000 }), src; try { src = ctx.createMediaStreamSource(stream); } catch { ctx.close().catch(() => { }); ctx = new AudioContext(); src = ctx.createMediaStreamSource(stream); }
    const node = ctx.createScriptProcessor(CHUNK, 1, 1);
    node.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0); if (m.live) { let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i]; V.level = Math.sqrt(q / d.length); } if (m.live || m.tail) feed(d, ctx.sampleRate); };
    src.connect(node); node.connect(ctx.destination); Object.assign(m, { stream, ctx });
    return true;
  } catch { m.live = false; drop(); return false; }
}
// the key let go: what was said, a moment later. Null: nothing that is an order (or nothing was listening)
export async function letGo() {
  const m = mic; if (!m) return null; m.live = false;
  if (!m.ctx) { drop(); return null; }
  m.tail = true; await new Promise(r => setTimeout(r, TAIL_MS)); m.tail = false; drop();
  return end();
}
function drop() { const m = mic; mic = null; if (!m) return; m.live = m.tail = false; if (m.stream) m.stream.getTracks().forEach(t => t.stop()); if (m.ctx) m.ctx.close().catch(() => { }); }

// a recording instead of the microphone (the browser checks, and a person trying it with a file): the same path from the samples on
export async function hearSamples(samples, rate) { if (V.state !== 'ready' || mic) return null; begin(); feed(samples, rate); return end(); }
