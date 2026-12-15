// The recogniser's worker: Vosk's own (WebAssembly), with one change made from outside it. Vosk fetches its model by itself; here that fetch is answered
// from Cache Storage, where the page put the model when Voice orders was turned on (voiceorders.js), so the model crosses the network once, with its
// progress shown, and never again. Vosk then keeps the unpacked model in IndexedDB and reads it from there.
import { VOICE_CACHE } from './voicemodel.js';
import '@lichess-org/vosk-browser/dist/vosk.worker.js';

const net = self.fetch.bind(self);
self.fetch = async (req, opts) => {
  try { if (typeof caches !== 'undefined') { const hit = await (await caches.open(VOICE_CACHE)).match(req); if (hit) return hit; } } catch { }
  return net(req, opts);
};
