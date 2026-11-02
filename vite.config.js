import { defineConfig } from 'vite';

// The client is a plain static bundle; server/serve.mjs serves dist/ in production.
// In dev (docker compose --profile dev), /log is proxied to the server so diagnostics still land.
export default defineConfig({
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
  server: { port: 5173, proxy: { '/log': 'http://server:8790', '/logs': 'http://server:8790' } },
});
