// Where Voice orders' speech model is and how it is checked. Read by the page (voiceorders.js), the recogniser's worker (voiceworker.js) and
// tools/voice-model.mjs, which puts it in public/voice/ for the build, so no DOM here.
// The model: Vosk's small English one (vosk-model-small-en-us-0.15, Apache-2.0), Alpha Cephei's own zip, about 41 MB. It ships with the game
// and is served from the game's own address: the page never asks anyone else. It is fetched from there once, when a player turns Voice orders
// on, kept in Cache Storage under VOICE_CACHE, and read from there ever after. (Vosk's unpacker reads a zip as well as a .tar.gz)
export const VOICE_MODEL_URL = 'voice/vosk-model-small-en-us-0.15.zip';
// what the file's bytes must hash to (SHA-256): the tool will not ship, and the page will not keep, a model that differs
export const VOICE_MODEL_SHA256 = '30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498';
// outside the service worker's own prefix (hold-that-<build>), whose old caches it drops at every release: the model is kept across them
export const VOICE_CACHE = 'holdthat-voice';
// the address as the cache keeps it: relative to the page, so the worker (in assets/) asks for the same one
export const modelHref = base => new URL(VOICE_MODEL_URL, base).href;
