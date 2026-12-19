#!/usr/bin/env node
// Makes the EXTRAS_KEY_HASH for server/extras.mjs from a code read on standard input (never from an argument, so it is in no shell history):
//   printf %s "$CODE" | node tools/extras-hash.mjs     or     node tools/extras-hash.mjs   (then type it, Enter)
// Prints only the hash, which is safe to keep in an environment file.
import { hashCode } from '../server/extras.mjs';
let text = ''; for await (const c of process.stdin) text += c;
const code = text.replace(/\r?\n$/, ''); if (!code) { console.error('no code on standard input'); process.exit(1); }
console.log(await hashCode(code));
