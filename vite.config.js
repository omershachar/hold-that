import { defineConfig } from 'vite';

// The client is a plain static bundle; server/serve.mjs serves dist/ in production.
// In dev, the server's API, multiplayer socket and diagnostics are proxied to a running game server
// (API_TARGET, default http://localhost:8790), so the page behaves as it does when that server hosts it.
const target = process.env.API_TARGET || 'http://localhost:8790';
export default defineConfig({
  base: './',
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
  server: { port: 5173, proxy: { '/api': target, '/log': target, '/logs': target, '/ws': { target, ws: true } } },
});
