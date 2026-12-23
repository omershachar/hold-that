// A lag relay: a TCP proxy in front of a game server that holds every byte back for a set delay, each way, so online lag can be played and measured on one machine
// with known numbers. HTTP and the /ws WebSocket both pass, as bytes: the game never knows it is there.
//   node tools/lag-relay.mjs --to http://127.0.0.1:8812 --port 8813 [--ms 80] [--jitter 30] [--stall 0.01] [--stall-ms 250]
// ms: the one-way delay added to every chunk, each way (a round trip gains twice it). jitter: up to this many ms more, at random, for each chunk. stall: the chance a chunk
// is held stall-ms longer, as a lost packet waits for its resend. Order is kept as TCP keeps it: a chunk never leaves before the one ahead of it, so a stall or a long jitter holds
// everything behind it too (head-of-line blocking). The live game's ports (8790, 5174) are refused as the target.
// As a library: createRelay({ to, port, ms, jitter, stall, stallMs }) -> { listen(), set({ ms, jitter, stall, stallMs }), close(), stats }
import net from 'node:net';
import { fileURLToPath } from 'node:url';

export function createRelay({ to, port = 0, host = '127.0.0.1', ms = 0, jitter = 0, stall = 0, stallMs = 250, rand = Math.random } = {}) {
  const target = new URL(to), cfg = { ms, jitter, stall, stallMs }, socks = new Set(), stats = { conns: 0, chunks: 0, bytes: 0, stalls: 0 };
  if (['8790', '5174'].includes(target.port)) throw new Error(`refusing ${to}: ports 8790 and 5174 are the live game`);
  // one direction of one connection: each chunk gets its time to leave, never earlier than the one before it
  const lane = (from, into) => { let last = 0, ended = false; const line = []; // (each timer sends the chunk at the front, whoever's it is: timers round to a millisecond, and two a hair apart may fire the wrong way round)
    from.on('data', buf => { const now = performance.now(); let d = cfg.ms + (cfg.jitter > 0 ? rand() * cfg.jitter : 0); if (cfg.stall > 0 && rand() < cfg.stall) { d += cfg.stallMs; stats.stalls++; }
      const at = Math.max(now + d, last); last = at; line.push(buf); stats.chunks++; stats.bytes += buf.length;
      setTimeout(() => { const b = line.shift(); if (!into.destroyed) into.write(b); if (ended && !line.length) into.end(); }, Math.max(0, at - now)); });
    from.on('end', () => { ended = true; if (!line.length) into.end(); });
  };
  const server = net.createServer(client => {
    stats.conns++; const up = net.connect(+target.port || 80, target.hostname); socks.add(client); socks.add(up);
    client.setNoDelay(true); up.setNoDelay(true); lane(client, up); lane(up, client);
    const done = () => { client.destroy(); up.destroy(); socks.delete(client); socks.delete(up); };
    client.on('error', done); up.on('error', done); client.on('close', done); up.on('close', done);
  });
  return {
    stats, cfg,
    listen: () => new Promise((ok, no) => { server.once('error', no); server.listen(port, host, () => ok(server.address())); }),
    set(o) { for (const k of Object.keys(cfg)) if (o[k] !== undefined) cfg[k] = +o[k]; },
    close: () => new Promise(ok => { for (const s of socks) s.destroy(); server.close(() => ok()); }),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const to = arg('--to'), port = +arg('--port', 0);
  if (!to) { console.error('usage: node tools/lag-relay.mjs --to http://127.0.0.1:<port> --port <port> [--ms 80] [--jitter 30] [--stall 0.01] [--stall-ms 250]'); process.exit(2); }
  if (['8790', '5174'].includes(String(port))) { console.error('refusing to listen on the live game\'s port'); process.exit(2); }
  const r = createRelay({ to, port, ms: +arg('--ms', 0), jitter: +arg('--jitter', 0), stall: +arg('--stall', 0), stallMs: +arg('--stall-ms', 250) });
  const a = await r.listen();
  console.log(`lag relay on http://127.0.0.1:${a.port}/ -> ${to}: ${r.cfg.ms} ms one way, jitter up to ${r.cfg.jitter} ms, stall ${r.cfg.stall} a chunk of ${r.cfg.stallMs} ms`);
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { console.log(JSON.stringify(r.stats)); r.close().then(() => process.exit(0)); });
}
