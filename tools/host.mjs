#!/usr/bin/env node
// What `mise run status` prints: is the game up, which version, who is on it, and the addresses to give people.
// It asks the server itself (GET /api/info), so it is true however the server was started. --json prints one
// object for a script or an agent, with running: true or false. --require makes a down game exit code 1, for a script's `if`.
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const json = process.argv.includes('--json'), port = +(process.env.PORT || 8790);
const run = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 5000 }); } catch { return ''; } };

let info = null;
try { const r = await fetch(`http://127.0.0.1:${port}/api/info`, { signal: AbortSignal.timeout(2000) }); if (r.ok) { const j = await r.json(); if (j && j.name === 'hold-that') info = j; } } catch { }

// the container, when Docker runs it: `mise run up` does. Absent when the server was started by hand
let container = null;
try { const row = JSON.parse(run('docker', ['compose', 'ps', '--all', '--format', 'json', 'hold-that']).trim().split('\n')[0] || 'null'); if (row) container = { state: row.State, health: row.Health || null, since: String(row.Status || '').replace(/\s*\(.*\)$/, '') }; } catch { }

// addresses, nearest first. The tailnet's comes from Tailscale when it is running here; the rest are this machine's own
const addresses = [{ who: 'this machine', url: `http://localhost:${port}/` }];
try { const t = JSON.parse(run('tailscale', ['status', '--json']) || 'null'); if (t && t.BackendState === 'Running' && t.Self && t.Self.DNSName) addresses.push({ who: 'anyone on your tailnet', url: `http://${t.Self.DNSName.replace(/\.$/, '')}:${port}/` }); } catch { }
for (const [name, list] of Object.entries(os.networkInterfaces())) {
  if (/^(lo|docker|br-|veth|tailscale|tun|utun)/.test(name)) continue;
  for (const a of list || []) if (a.family === 'IPv4' && !a.internal) addresses.push({ who: 'the same network, if the firewall allows it', url: `http://${a.address}:${port}/` });
}

// the public address, while mise run share on has its tunnel up: the last one the tunnel printed. dead: Cloudflare has dropped it (the tunnel's last word is
// "Tunnel not found", mise-tasks/share), so nobody can open it though the tunnel still runs
let share = { on: false, url: null };
try { const row = JSON.parse(run('docker', ['compose', '--profile', 'share', 'ps', '--format', 'json', 'tunnel']).trim().split('\n')[0] || 'null');
  if (row && row.State === 'running') { const said = run('docker', ['compose', '--profile', 'share', 'logs', '--no-log-prefix', 'tunnel']), m = said.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g); const dead = (said.match(/Registered tunnel connection|Tunnel not found/g) || []).pop() === 'Tunnel not found';
    share = dead ? { on: false, url: null, dead: true } : { on: true, url: m ? m[m.length - 1] + '/' : null }; if (share.url) addresses.push({ who: 'ANYONE who has this link', url: share.url }); } } catch { }

// the host's status page, when the server was started with the STATUS_TOKEN this shell has too (mise reads .env for both). The token
// is a key: it is printed for a person at a terminal, and never into --json or a pipe, where an agent's transcript would keep it. --no-key keeps it out
// at a terminal too: mise run up passes it, so an update's output can be pasted anywhere
let statusPage = null;
const token = process.env.STATUS_TOKEN || '';
if (info && token) try { const r = await fetch(`http://127.0.0.1:${port}/api/status`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(2000) }); if (r.ok) statusPage = (addresses.find(a => a.who === 'anyone on your tailnet') || addresses[0]).url + 'status'; } catch { }

const out = { running: !!info, version: info ? info.version : null, protocol: info ? info.protocol : null, multiplayer: info ? info.multiplayer : null,
  rooms: info ? info.rooms ?? 0 : 0, clients: info ? info.clients ?? 0 : 0, port, container, share, statusPage, addresses: info ? addresses : [] };

if (json) console.log(JSON.stringify(out, null, 2));
else if (!info) {
  console.log(`Hold That is not running on port ${port}.`);
  if (container) console.log(`  its container is ${container.state}${container.health ? ` (${container.health})` : ''}: mise run logs shows why`);
  console.log('  start it:  mise run up');
} else {
  console.log(`Hold That v${out.version} is running${container ? ` (${container.since.toLowerCase()}${container.health && container.health !== 'healthy' ? `, health check: ${container.health}` : ''})` : ''}`);
  console.log(`  ${out.clients} connected, ${out.rooms} room${out.rooms === 1 ? '' : 's'}${out.multiplayer ? '' : ' · multiplayer is off'}`);
  console.log('\n  Give people one of these:');
  const w = Math.max(...addresses.map(a => a.url.length));
  for (const a of addresses) console.log(`    ${a.url.padEnd(w)}   ${a.who}`);
  if (statusPage) console.log(`\n  Your status page (yours only: the link is the key):\n    ${statusPage}${process.stdout.isTTY && !process.argv.includes('--no-key') ? `?token=${token}` : '?token=<STATUS_TOKEN from .env>   (mise run status in a terminal prints it whole)'}`);
  console.log(share.on ? '\n  The public link is open: mise run share off closes it' : share.dead ? '\n  The public link is dead (Cloudflare dropped it): mise run share on makes a new one' : '\n  Someone outside your network: mise run share on');
  console.log('  stop it: mise run down · what it says: mise run logs · update it: git pull && mise run up');
}
process.exit(info || !process.argv.includes('--require') ? 0 : 1);
