#!/usr/bin/env node
// The notes of a GitHub release, from the list the game shows: one version's entry of src/client/news.js as markdown.
//   node tools/release-notes.mjs 0.14.0
// Exit 1 with a sentence when the version has no entry; the release workflow then publishes GitHub's generated notes alone.
import { NEWS } from '../src/client/news.js';
const v = (process.argv[2] || '').replace(/^v/, ''), n = NEWS.find(e => e.v === v);
if (!n) { console.error(v ? `src/client/news.js has no entry for version ${v}.` : 'usage: node tools/release-notes.mjs <version>'); process.exit(1); }
console.log(`## What's new\n\n${n.items.map(t => `- ${t}`).join('\n')}`);
