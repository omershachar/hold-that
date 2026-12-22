// The lag relay (tools/lag-relay.mjs) stands in for a bad network: late, never out of order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRelay } from '../tools/lag-relay.mjs';

test('the lag relay hands every byte on in the order it was sent, however the delays fall', async () => {
  const echo = net.createServer(s => s.pipe(s)); await new Promise(ok => echo.listen(0, '127.0.0.1', ok));
  const relay = createRelay({ to: 'http://127.0.0.1:' + echo.address().port, ms: 2, jitter: 6 }), at = await relay.listen(), c = net.connect(at.port, '127.0.0.1'); c.setNoDelay(true);
  const N = 400; let got = ''; const want = Array.from({ length: N }, (_, i) => String(i).padStart(4, '0')).join('');
  const all = new Promise(ok => c.on('data', b => { got += b; if (got.length >= want.length) ok(); }));
  for (let i = 0; i < N; i++) { c.write(String(i).padStart(4, '0')); await new Promise(ok => setTimeout(ok, i % 3 ? 0 : 1)); }
  await all; c.destroy(); await relay.close(); await new Promise(ok => echo.close(ok)); assert.equal(got, want);
});
