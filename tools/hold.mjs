#!/usr/bin/env node
// hold: changes a running city from the command line, by its one door, with no reload and no change of code.
//   hold item propose <file.json> [--dry-run]     a sword as data (src/sim/items.js says its fields) into the city, under its name and version. --dry-run: would it come in, or which field is wrong
//   hold item list                                 what is there, and who has which
//   hold item take <name[@version]> | --none       that one in your own hand (the newest when no version is said); --none: the usual sword again
// --json: the answer as the server gave it. --key <word>: the change's own key; the same key again does nothing twice (without it, each run is a change of its own)
// HOLD_URL: the server's address, such as http://127.0.0.1:8790. HOLD_KEY_FILE: the file with its key. Ends with 0: done, or it would be; 1: refused, the change is wrong; 2: not asked (the command, the settings or the line is)
import fs from 'node:fs'; import crypto from 'node:crypto'; import { parseArgs } from 'node:util';
const USE = 'hold item propose <file.json> [--dry-run] | hold item list | hold item take <name[@version]> | hold item take --none   (--json, --key <word>)';
let json = process.argv.includes('--json'); const end = (code, body, text) => { if (json) console.log(JSON.stringify(body)); else (code ? console.error : console.log)(text); process.exit(code); }, stop = (code, error, more = {}) => end(code, { ok: false, error, ...more }, 'hold: ' + error);
let o, a; try { const p = parseArgs({ allowPositionals: true, options: { 'dry-run': { type: 'boolean' }, json: { type: 'boolean' }, none: { type: 'boolean' }, key: { type: 'string' }, help: { type: 'boolean', short: 'h' } } }); o = p.values; a = p.positionals; } catch (e) { stop(2, `${e.message}\n${USE}`); }
if (o.help) { console.log(USE); process.exit(0); }
const [thing, verb, what] = a, most = verb === 'list' || o.none ? 2 : 3; if (thing !== 'item' || !['propose', 'list', 'take'].includes(verb) || a.length !== most || o.none && verb !== 'take') stop(2, 'not a command. ' + USE);
const args = {}; if (verb === 'take') args.item = o.none ? null : what;
if (verb === 'propose') { let t; try { t = fs.readFileSync(what, 'utf8'); } catch (e) { stop(2, `${what} can not be read (${e.code}): say where the file is`); } try { args.item = JSON.parse(t); } catch (e) { stop(1, `${what} is not JSON: ${e.message}`); } }
const url = process.env.HOLD_URL, keyFile = process.env.HOLD_KEY_FILE; if (!url || !keyFile) stop(2, `${url ? 'HOLD_KEY_FILE' : 'HOLD_URL'} is not set: ${url ? 'the file with the server\'s key' : 'the server\'s address, such as http://127.0.0.1:8790'}`);
let door, secret; try { door = new URL('/s/door', url); } catch { stop(2, `HOLD_URL is not an address: ${url}`); } try { secret = fs.readFileSync(keyFile, 'utf8').trim(); } catch (e) { stop(2, `the key in HOLD_KEY_FILE can not be read (${e.code}): ${keyFile}`); }
const body = JSON.stringify({ verb: 'item.' + verb, key: o.key || crypto.randomUUID(), dry: !!o['dry-run'], args });
let r, t; for (let i = 0; ; i++) try { r = await fetch(door, { method: 'POST', headers: { 'content-type': 'application/json', 'x-key': secret }, body, signal: AbortSignal.timeout(10e3) }); t = await r.text(); break; } catch (e) { if (i) stop(2, `no answer from ${door.origin} (${(e.cause && e.cause.code) || e.name}): is it running, and is HOLD_URL right?`); } // (asked twice, with the same key: it is done once)
let j; try { j = JSON.parse(t); } catch { stop(2, `${door.origin} has no door for this key (${r.status}): look at HOLD_URL and HOLD_KEY_FILE`); }
if (!j || !j.ok) { const F = (j && j.faults) || []; end(r.status >= 500 || r.status === 429 ? 2 : 1, j, [`hold: ${(j && j.error) || r.status}`, ...F.map(f => `  ${f.field || 'the file'}: ${f.why}`)].join('\n')); }
if (verb === 'list') end(0, j, [...j.items.map(i => `${i.key}  ${i.length} m  ${i.weight} kg  ${i.does.join(', ')}${j.in.filter(h => h.key === i.key).map(h => '  (' + h.who + ' has it)').join('')}`), ...(j.items.length ? [] : ['no items yet'])].join('\n'));
end(0, j, j.said + (j.again ? ' (done before: the same key)' : ''));
