#!/usr/bin/env node
// Writes src/client/everyone.js from a live game's default (/api/setup), so the copies with no server start with it too. Before a release: node tools/everyone.mjs http://localhost:8790
import { writeFileSync, readFileSync } from 'node:fs';
import { cleanShare } from '../src/net/share.js';
const url = process.argv[2]; if (!url) { console.error('usage: node tools/everyone.mjs <url of a live game>'); process.exit(2); }
const r = await fetch(new URL('/api/setup', url)); if (!r.ok) { console.error(`${url} keeps no default (${r.status})`); process.exit(1); }
const got = (await r.json()).setup, setup = got && cleanShare(got), f = new URL('../src/client/everyone.js', import.meta.url), t = readFileSync(f, 'utf8');
writeFileSync(f, t.replace(/export const EVERYONE = .*;/, () => `export const EVERYONE = ${JSON.stringify(setup)};`)); console.log(setup ? `everyone's default: ${Object.keys(setup.settings).length} settings, ${Object.keys(setup.keys || {}).length} keys` : 'the game\'s own');
