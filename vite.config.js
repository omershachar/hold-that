import { defineConfig, searchForWorkspaceRoot } from 'vite';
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
    name: 'hold-that-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const icons = fs.readdirSync(new URL('./public/icons', import.meta.url)).filter(f => /\.(svg|png)$/.test(f)).map(f => `icons/${f}`);
      // (the page is cached as './', below in sw.js, not by its name)
      // Voice orders' recogniser (its worker and its WebAssembly, about 3 MB) is not installed for every player: it comes the first time voice is turned on
      const voice = f => /(^|\/)voiceworker-[\w-]+\.js$|\.wasm$/.test(f);
      // Nor is what a first visit rarely needs, about 1.3 MB: the fonts' .woff copies (a browser that has the .woff2 never asks for them), the scripts the game is not read in (Cyrillic, Latin
      // Extended, Vietnamese), and the gun models with their textures (the title asks for those itself once it is lit). All of it is still fetched when the page asks, and the worker keeps what it fetched
      const late = f => /\.woff$/.test(f) || /-(cyrillic-ext|cyrillic|latin-ext|vietnamese|greek-ext|greek)-\d+-normal-/.test(f) || /(^|\/)(rifle|sniper|grenade|mine)-[\w-]+\.glb$|(^|\/)guns\d-[\w-]+\.webp$/.test(f);
      const files = [...Object.keys(bundle).filter(f => !f.endsWith('.html') && !voice(f) && !late(f)), ...icons, 'manifest.webmanifest'].sort();
      // the version is every byte of the build, not only its file names: the page and public/ keep their names when they change, and a worker with
      // the same version keeps the same cache and tells no open tab that the game changed. (enforce 'post': the page is in the bundle by now)
      const template = fs.readFileSync(new URL('./src/client/sw.js', import.meta.url), 'utf8'), hash = crypto.createHash('sha256').update(files.join('\n')).update(template);
      for (const f of Object.keys(bundle).sort()) { const b = bundle[f]; hash.update(f).update(b.type === 'chunk' ? b.code : b.source); }
      for (const f of [...icons, 'manifest.webmanifest']) hash.update(f).update(fs.readFileSync(new URL(`./public/${f}`, import.meta.url)));
      const version = hash.digest('hex').slice(0, 12);
      const src = template.replace("'__VERSION__'", JSON.stringify(version)).replace('__PRECACHE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

const { version } = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [serviceWorker()],
  // (two pages: the game, and the Bot Lab, which watches bots fight and says why: src/lab/)
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900, rollupOptions: { input: { main: 'index.html', lab: 'lab.html' } } },
  // allowedHosts: the dev server answers by this machine's tailnet name too, not only by address
  // fs.allow: a worktree (the preview, an agent's) links node_modules to the main checkout's; serve from where it really is, or the fonts are refused
  server: { port: 5173, allowedHosts: ['.ts.net'], fs: { allow: [searchForWorkspaceRoot(process.cwd()), fs.realpathSync('node_modules')] }, proxy: { '/api': target, '/log': target, '/logs': target, '/ws': { target, ws: true } } },
});
