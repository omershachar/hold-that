#!/usr/bin/env node
// The speech model Voice orders ships with (src/client/voicemodel.js): Vosk's small English model, Apache-2.0, about 41 MB. Never in git.
// Downloaded once from Alpha Cephei by this tool (here, not by the page: the page only ever asks the game's own address), checked against the
// pinned SHA-256, kept in ~/.cache/hold-that/ (HOLDTHAT_CACHE to move it), and copied to public/voice/, which Vite copies into dist/ and the
// desktop app copies from there. `npm run build` runs it first. With no network and no cache the build goes on without the model, and
// Voice orders says so in Settings; --strict makes that an error instead (the Docker image).
//   node tools/voice-model.mjs [--strict] [--offline]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { VOICE_MODEL_URL, VOICE_MODEL_SHA256 } from '../src/client/voicemodel.js';

const SOURCE = 'https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip';
const args = process.argv.slice(2), strict = args.includes('--strict'), offline = args.includes('--offline');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), name = path.basename(VOICE_MODEL_URL);
const out = path.join(root, 'public', VOICE_MODEL_URL), cacheDir = process.env.HOLDTHAT_CACHE || path.join(os.homedir(), '.cache', 'hold-that'), cached = path.join(cacheDir, name);
const sha = f => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return null; } };
const done = (msg, code = 0) => { console.log(`voice model: ${msg}`); process.exit(code); };
// no good model to ship: a file left in public/voice/ by an older or broken copy goes too, so the build never ships the wrong one
const none = msg => { if (fs.existsSync(out) && sha(out) !== VOICE_MODEL_SHA256) fs.rmSync(out); done(`${msg}: the build has no model, Voice orders will say so`, strict ? 1 : 0); };

if (sha(out) === VOICE_MODEL_SHA256) done(`in place (${path.relative(root, out)})`);
if (sha(cached) !== VOICE_MODEL_SHA256) {
  if (offline) none('not cached and --offline');
  try {
    console.log(`voice model: fetching ${SOURCE} once, about 41 MB`);
    // ten minutes for 41 MB, then it gives up rather than hold the build
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(600000) }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer()), got = crypto.createHash('sha256').update(bytes).digest('hex');
    if (got !== VOICE_MODEL_SHA256) throw new Error(`the file's SHA-256 is ${got}, not the pinned one: not kept`);
    fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(cached + '.part', bytes); fs.renameSync(cached + '.part', cached);
  } catch (err) { none(`could not get it (${err.message})`); }
}
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(cached, out);
done(`copied from ${cached} to ${path.relative(root, out)}`);
