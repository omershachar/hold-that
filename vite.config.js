import { defineConfig } from 'vite';
import fs from 'node:fs';
import crypto from 'node:crypto';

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
      const files = [...Object.keys(bundle).filter(f => f !== 'index.html'), ...icons, 'manifest.webmanifest'].sort();
      const version = crypto.createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      const src = fs.readFileSync(new URL('./src/client/sw.js', import.meta.url), 'utf8').replace("'__VERSION__'", JSON.stringify(version)).replace('__PRECACHE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

const { version } = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [serviceWorker()],
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
  // allowedHosts: the dev server answers by this machine's tailnet name too, not only by address
  server: { port: 5173, allowedHosts: ['.ts.net'], proxy: { '/api': target, '/log': target, '/logs': target, '/ws': { target, ws: true } } },
});
