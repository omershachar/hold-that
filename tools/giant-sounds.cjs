// The giants' sounds (src/client/giantsound.js), recorded to WAV files to listen to, and a 60 s hunt that counts the audio nodes they made and let go, on a dev server you name:
//   node tools/giant-sounds.cjs <dev server url> [--out clips/sounds] [--hunt 60] [--no-wav]
// Each sound is rendered in the page with an OfflineAudioContext through the chain the game uses (the effects' bus, the steel room's reverb, the compressor), so the file is what a player hears at full volume.
// Then the real game: a hunt in the forest stepped for --hunt seconds of game time beside the giants, the live AudioContext running, and the node count read after the last sound has ended. Refuses the live game's port (8790)
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const argv = process.argv.slice(2), url = argv.find(a => /^https?:/.test(a)), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (!url) { console.error('usage: node tools/giant-sounds.cjs <dev server url> [--out dir] [--hunt 60] [--no-wav]'); process.exit(2); }
if (/:8790(\/|$)/.test(url)) { console.error('refused: 8790 is the live game'); process.exit(2); }
const OUT = path.resolve(arg('--out', 'clips/sounds')), HUNT = +arg('--hunt', 60);
// what to record: [file, sound, size, options, seconds]
const TAKES = [['step-small', 'step', 0, {}, 2.5], ['step-big', 'step', 2, {}, 3.5], ['stomp-small', 'stomp', 0, {}, 3.5], ['stomp-big', 'stomp', 2, {}, 5], ['breath', 'breath', 2, { gore: true }, 6], ['breath-gore-off', 'breath', 2, { gore: false }, 6],
  ['scream', 'scream', 1, {}, 4.5], ['scream-big', 'scream', 2, {}, 5.5], ['sting', 'sting', 1, {}, 4], ['eat', 'eat', 1, { gore: true }, 2.5], ['eat-gore-off', 'eat', 1, { gore: false }, 1.5],
  ['tree-fall', 'treeFall', 1, { T: 2.2 }, 3], ['tree-land', 'treeLand', 2, {}, 3.5], ['sniff', 'sniff', 1, {}, 2], ['snort', 'snort', 1, {}, 1.8], ['laugh', 'laugh', 1, {}, 2.5]];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(300000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url.replace(/\/?$/, '/')); await page.waitForFunction(() => window.__battleroom && window.__battleroom.startBattle);
  const summary = { takes: {}, hunt: null };
  if (!argv.includes('--no-wav')) for (const [file, name, size, o, secs] of TAKES) {
    const r = await page.evaluate(async ([name, size, o, secs]) => {
      const { giantVoice } = await import('/src/client/giantsound.js'), rate = 44100, ctx = new OfflineAudioContext(2, Math.round(secs * rate), rate);
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
      const master = ctx.createGain(); master.gain.value = 0.8; master.connect(comp); const bus = ctx.createGain(); bus.gain.value = 0.8; bus.connect(master);
      const noise = ctx.createBuffer(1, rate * 2, rate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = ctx.createBuffer(2, rate * 2.6, rate); for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) { const t = i / rate; b[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * (t < 0.01 ? t * 100 : 1) * (1 + 0.3 * Math.sin(i * 0.002 + ch)); } }
      const verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.28; verb.connect(vg); vg.connect(bus);
      const v = giantVoice(ctx, { bus, verb, noise }); v.play(name, 1, 0, size, o, 0.05);
      const buf = await ctx.startRendering(); await new Promise(ok => setTimeout(ok, 100)); // (the ended events come after the render)
      const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, pcm = new DataView(new ArrayBuffer(44 + n * 4)); let peak = 0, sum = 0;
      const w = (o, s) => { for (let i = 0; i < s.length; i++) pcm.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); pcm.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); pcm.setUint32(16, 16, true); pcm.setUint16(20, 1, true); pcm.setUint16(22, 2, true); pcm.setUint32(24, rate, true); pcm.setUint32(28, rate * 4, true); pcm.setUint16(32, 4, true); pcm.setUint16(34, 16, true); w(36, 'data'); pcm.setUint32(40, n * 4, true);
      for (let i = 0; i < n; i++) { for (const [k, c] of [[0, L], [1, R]]) { const x = Math.max(-1, Math.min(1, c[i])); pcm.setInt16(44 + i * 4 + k * 2, x * 32767, true); } peak = Math.max(peak, Math.abs(L[i])); sum += L[i] * L[i]; }
      let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return { wav: btoa(bin), peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(4), made: v.stats.made, freed: v.stats.freed };
    }, [name, size, o, secs]);
    const f = path.join(OUT, file + '.wav'); fs.writeFileSync(f, Buffer.from(r.wav, 'base64')); delete r.wav; summary.takes[file] = r; console.log(f, JSON.stringify(r));
  }
  if (HUNT > 0) { // the real game: a hunt, the player beside the giants, every event's sound through the live context
    summary.hunt = await page.evaluate(async secs => {
      const b = window.__battleroom; b.Audio.init(); b.startBattle('hunt', { map: 'forest' }); b.skipIntro(); b.setManual(true); await new Promise(ok => setTimeout(ok, 500));
      const w = b.world, seen = {}, chunks = Math.round(secs * 4);
      for (let i = 0; i < chunks; i++) { const g = w.giants.filter(x => !x.dead && !x.down)[0], p = b.player; if (g && !p.inHand && (p.full || g.pos.distanceTo(p.pos) > 40)) { p.pos.set(g.pos.x + 14, g.pos.y + 2, g.pos.z + 14); p.vel.set(0, 0, 0); }
        b.step(15); for (const e of w.events || []) seen[e.type] = (seen[e.type] || 0) + 1; await new Promise(ok => setTimeout(ok, 250)); }
      const during = b.Audio.giantNodes(); b.Audio.toggleMute(); await new Promise(ok => setTimeout(ok, 8000)); b.Audio.toggleMute(); // muted, nothing new starts (the breath goes on while one is near); every tail has ended by then (the longest, a big scream, is under 6 s)
      return { gameSeconds: +w.time.toFixed(1), state: b.Audio.state, during, after: b.Audio.giantNodes() };
    }, HUNT);
    console.log('hunt', JSON.stringify(summary.hunt));
  }
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));
  console.log(errors.length ? 'PAGE ERRORS ' + errors.slice(0, 5).join(' | ') : 'no page errors');
  await browser.close();
})();
