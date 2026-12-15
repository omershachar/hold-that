// Where Voice orders' speech model comes from and where it is kept. Read by the page (voiceorders.js) and by the recogniser's worker (voiceworker.js), so no DOM here.
// The model: Vosk's small English one (vosk-model-small-en-us-0.15, Apache-2.0), its folder as a .tar.gz, about 41 MB. It is fetched once, when a player
// turns Voice orders on, kept in Cache Storage under VOICE_CACHE, and read from there ever after: no network, nothing sent anywhere.
// The address is the one thing to change to host it elsewhere; the host must allow other sites to fetch it (CORS), or be this game's own
export const VOICE_MODEL_URL = 'voice/vosk-model-small-en-us-0.15.tar.gz';
// what the file's bytes must hash to (SHA-256): a model that differs is thrown away, not kept, whoever served it
export const VOICE_MODEL_SHA256 = '90ba40769c706382e5bbf5fd058b694cfbd70c244e8a2ff228199f1ff72a9dc2';
export const VOICE_CACHE = 'hold-that-voice';
// the address as the cache keeps it: relative to the page, so the worker (in assets/) asks for the same one
export const modelHref = base => new URL(VOICE_MODEL_URL, base).href;
