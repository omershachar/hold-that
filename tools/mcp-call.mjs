#!/usr/bin/env node
// Call one tool on a running Hold That MCP server over Streamable HTTP, keeping the MCP session between
// calls, so a person (or an agent with only a shell) can play turn by turn:
//   node beside/agents/server.mjs --http 8791 &
//   node tools/mcp-call.mjs battle_start '{"battle":"training"}'
//   node tools/mcp-call.mjs push '{"power":1}'
//   node tools/mcp-call.mjs --list
// MCP_URL (default http://127.0.0.1:8791/mcp) and MCP_SESSION_FILE (default in the OS temp dir) override.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const URL_ = process.env.MCP_URL || 'http://127.0.0.1:8791/mcp';
const FILE = process.env.MCP_SESSION_FILE || path.join(os.tmpdir(), 'hold-that-mcp-session');
const HEAD = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
let id = 1;

async function rpc(method, params, sid, notify = false) {
  const body = { jsonrpc: '2.0', method, params, ...(notify ? {} : { id: id++ }) };
  const res = await fetch(URL_, { method: 'POST', headers: { ...HEAD, ...(sid ? { 'mcp-session-id': sid } : {}) }, body: JSON.stringify(body) });
  if (res.status === 404 && sid) return { stale: true };
  const text = await res.text();
  const msg = text.startsWith('event:') || text.startsWith('data:') ? JSON.parse(text.split('\n').find(l => l.startsWith('data:')).slice(5)) : text ? JSON.parse(text) : null;
  return { sid: res.headers.get('mcp-session-id') || sid, msg };
}
async function session(fresh) {
  let old = null; try { old = fs.readFileSync(FILE, 'utf8').trim(); } catch { }
  if (!fresh && old) return old;
  // a fresh session ends the old one, so its seat does not wait out the server's idle time
  if (old) await fetch(URL_, { method: 'DELETE', headers: { ...HEAD, 'mcp-session-id': old } }).catch(() => { });
  const r = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'hold-that-mcp-call', version: '1' } });
  await rpc('notifications/initialized', {}, r.sid, true);
  fs.writeFileSync(FILE, r.sid); return r.sid;
}

const [cmd, arg = '{}'] = process.argv.slice(2);
if (!cmd || cmd === '--help') { console.error('usage: mcp-call.mjs <tool> [json-args] | --list | --new, such as: mcp-call.mjs battle_start \'{"battle":"duel"}\''); process.exit(2); }
let args; if (cmd !== '--list' && cmd !== '--new') try { args = JSON.parse(arg); } catch (e) { console.error(`bad JSON argument (${e.message.replace(/\s+/g, ' ')}); pass a JSON object, such as: mcp-call.mjs battle_start '{"battle":"duel"}'`); process.exit(2); }
let sid = await session(cmd === '--new');
if (cmd === '--new') { console.log(`new session ${sid}`); process.exit(0); }
const call = s => cmd === '--list' ? rpc('tools/list', {}, s) : rpc('tools/call', { name: cmd, arguments: args }, s);
let r = await call(sid);
if (r.stale) { sid = await session(true); r = await call(sid); }
if (r.msg.error) { console.error(JSON.stringify(r.msg.error)); process.exit(1); }
if (cmd === '--list') for (const t of r.msg.result.tools) {
  const props = Object.entries(t.inputSchema?.properties || {}).map(([k, v]) => `${k}${v.enum ? '=' + v.enum.join('|') : v.type ? ':' + v.type : ''}${v.default !== undefined ? ' (' + JSON.stringify(v.default) + ')' : ''}`);
  console.log(`${t.name}(${props.join(', ')}): ${t.description}`);
}
else { for (const c of r.msg.result.content) console.log(c.text); if (r.msg.result.isError) process.exit(1); }
