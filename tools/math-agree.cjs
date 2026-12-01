// Do the browser and Node give the same bits for the Math functions the rules use? A seeded spread of inputs through each, compared bit for bit.
//   node tools/math-agree.cjs
const fns = ['sin', 'cos', 'tan', 'atan2', 'hypot', 'exp', 'log', 'pow', 'sqrt', 'acos', 'asin', 'atan', 'cbrt'];
function run(fns) {
  let t = 12345; const r = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ t >>> 15, 1 | t); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const out = {}, f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
  for (const f of fns) { let h = 0, first = null; for (let i = 0; i < 200000; i++) { const a = (r() - 0.5) * 20, b = (r() - 0.5) * 20; const v = f === 'atan2' || f === 'hypot' || f === 'pow' ? Math[f](f === 'pow' ? Math.abs(a) : a, f === 'pow' ? b / 4 : b) : Math[f](f === 'log' || f === 'sqrt' ? Math.abs(a) : f === 'acos' || f === 'asin' ? a / 10 : a);
    f64[0] = v; h = (Math.imul(h, 31) + u32[0] ^ u32[1]) | 0; if (first === null && i === 7) first = v; } out[f] = h; }
  return out;
}
(async () => {
  const node = run(fns), { chromium } = require('playwright'), { ARGS } = require('./e2e-lib.cjs');
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS }), page = await browser.newPage();
  const web = await page.evaluate(([src, fns]) => (0, eval)('(' + src + ')')(fns), [run.toString(), fns]); await browser.close();
  console.log(`node ${process.versions.v8}, browser ${browser.version()}`);
  for (const f of fns) console.log(`${f.padEnd(6)} ${node[f] === web[f] ? 'same' : 'DIFFERENT'}`);
})().catch(e => { console.error(e); process.exit(1); });
