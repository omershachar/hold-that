#!/usr/bin/env node
// What `mise run status` prints: is the game up, which version, who is on it, and the addresses to give people.
// It asks the server itself (GET /api/info), so it is true however the server was started. --json prints one
// object for a script or an agent, with running: true or false. --require makes a down game exit code 1, for a script's `if`.
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const json = process.argv.includes('--json'), port = +(process.env.PORT || 8790);
const run = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }); } catch { return ''; } };

let info = null;
try { const r = await fetch(`http://127.0.0.1:${port}/api/info`, { signal: AbortSignal.timeout(2000) }); if (r.ok) { const j = await r.json(); if (j && j.name === 'battleroom') info = j; } } catch { }

// the container, when Docker runs it: `mise run up` does. Absent when the server was started by hand
let container = null;
try { const row = JSON.parse(run('docker', ['compose', 'ps', '--all', '--format', 'json', 'battleroom']).trim().split('\n')[0] || 'null'); if (row) container = { state: row.State, health: row.Health || null, since: String(row.Status || '').replace(/\s*\(.*\)$/, '') }; } catch { }

// addresses, nearest first. The tailnet's comes from Tailscale when it is running here; the rest are this machine's own
const addresses = [{ who: 'this machine', url: `http://localhost:${port}/` }];
try { const t = JSON.parse(run('tailscale', ['status', '--json']) || 'null'); if (t && t.BackendState === 'Running' && t.Self && t.Self.DNSName) addresses.push({ who: 'anyone on your tailnet', url: `http://${t.Self.DNSName.replace(/\.$/, '')}:${port}/` }); } catch { }
for (const [name, list] of Object.entries(os.networkInterfaces())) {
  if (/^(lo|docker|br-|veth|tailscale|tun|utun)/.test(name)) continue;
  for (const a of list || []) if (a.family === 'IPv4' && !a.internal) addresses.push({ who: 'the same network, if this machine\'s firewall lets the port in', url: `http://${a.address}:${port}/` });
}

const out = { running: !!info, version: info ? info.version : null, protocol: info ? info.protocol : null, multiplayer: info ? info.multiplayer : null,
  rooms: info ? info.rooms ?? 0 : 0, clients: info ? info.clients ?? 0 : 0, port, container, addresses: info ? addresses : [] };

if (json) console.log(JSON.stringify(out, null, 2));
else if (!info) {
  console.log(`Battle Room is not running on port ${port}.`);
  if (container) console.log(`  its container is ${container.state}${container.health ? ` (${container.health})` : ''}: mise run logs shows why`);
  console.log('  start it:  mise run up');
} else {
  console.log(`Battle Room v${out.version} is running${container ? ` (${container.since.toLowerCase()}${container.health && container.health !== 'healthy' ? `, health check: ${container.health}` : ''})` : ''}`);
  console.log(`  ${out.clients} connected, ${out.rooms} room${out.rooms === 1 ? '' : 's'}${out.multiplayer ? '' : ' · multiplayer is off'}`);
  console.log('\n  Give people one of these:');
  const w = Math.max(...addresses.map(a => a.url.length));
  for (const a of addresses) console.log(`    ${a.url.padEnd(w)}   ${a.who}`);
  console.log('\n  stop it: mise run down · what it says: mise run logs · update it: git pull && mise run up');
}
process.exit(info || !process.argv.includes('--require') ? 0 : 1);
