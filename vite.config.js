import { defineConfig, searchForWorkspaceRoot } from 'vite';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRelay } from './tools/bench-relay.mjs';
import { SCENES } from './src/sim/scenes.js';

// The client is a plain static bundle; server/serve.mjs serves dist/ in production.
// In dev, the server's API, multiplayer socket and diagnostics are proxied to a running game server
// (API_TARGET, default http://localhost:8790), so the page behaves as it does when that server hosts it.
const target = process.env.API_TARGET || 'http://localhost:8790';

// Emit the service worker with this build's complete file list baked in, so offline play works from the
// first visit (see src/client/sw.js)
function serviceWorker() {
  return {
    name: 'battleroom-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const icons = fs.readdirSync(new URL('./public/icons', import.meta.url)).filter(f => /\.(svg|png)$/.test(f)).map(f => `icons/${f}`);
      // (the page is written after this hook: it is './', below in sw.js)
      const files = [...Object.keys(bundle).filter(f => !f.endsWith('.html')), ...icons, 'manifest.webmanifest'].sort();
      const version = crypto.createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      const src = fs.readFileSync(new URL('./src/client/sw.js', import.meta.url), 'utf8').replace("'__VERSION__'", JSON.stringify(version)).replace('__PRECACHE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

// The workbench's relay (tools/bench-relay.mjs), inside the dev server and only when `mise run sandbox` asks for it
// (BENCH=1): an agent's commands reach the game through it (src/client/benchlink.js, dev only). Never in a build, and never on the live game's port.
function bench() {
  return {
    name: 'battleroom-bench',
    apply: 'serve',
    configureServer(server) {
      if (process.env.BENCH !== '1') return;
      const dir = fileURLToPath(new URL('./clips/bench', import.meta.url)), note = dir + '/relay.json';
      const relay = createRelay({ items: { scenes: ['range', ...SCENES.map(s => s.id)] }, dir, log: m => console.log('  bench: ' + m) });
      server.middlewares.use((req, res, next) => { relay.handle(req, res).then(done => { if (!done) next(); }, next); });
      server.httpServer.once('listening', () => {
        const a = server.httpServer.address(); if (a.port === 8790) { console.error('The workbench never runs on port 8790, the live game. Stopping.'); process.exit(2); }
        const host = ['::', '0.0.0.0'].includes(a.address) ? '127.0.0.1' : a.family === 'IPv6' ? `[${a.address}]` : a.address;
        fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(note, JSON.stringify({ url: `http://${host}:${a.port}`, pid: process.pid, since: new Date().toISOString() }));
      });
      server.httpServer.once('close', () => { relay.close(); try { fs.unlinkSync(note); } catch { } });
    },
  };
}

const { version } = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [serviceWorker(), bench()],
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
  // allowedHosts: the dev server answers by this machine's tailnet name too, not only by address
  // fs.allow: a worktree (the preview, an agent's) links node_modules to the main checkout's; serve from where it really is, or the fonts are refused
  server: { port: 5173, allowedHosts: ['.ts.net'], fs: { allow: [searchForWorkspaceRoot(process.cwd()), fs.realpathSync('node_modules')] }, proxy: { '/api': target, '/log': target, '/logs': target, '/ws': { target, ws: true } } },
});
