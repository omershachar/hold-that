// hold, the command: what it asks a city's door, and how it ends for whoever wrote the line (tools/hold.mjs)
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process';

test('hold asks the door with its key, says which field is wrong, and ends with 0, 1 or 2', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hold-')), f = n => path.join(dir, n), asked = []; let answer = [200, { ok: true, said: 'in' }];
  const S = http.createServer(async (q, r) => { let b = ''; for await (const d of q) b += d; asked.push({ url: q.url, secret: q.headers['x-key'], ...JSON.parse(b) }); r.writeHead(answer[0]); r.end(typeof answer[1] === 'string' ? answer[1] : JSON.stringify(answer[1])); });
  await new Promise(r => S.listen(0, '127.0.0.1', r)); t.after(() => { S.close(); fs.rmSync(dir, { recursive: true }); }); fs.writeFileSync(f('key'), 'secret\n'); fs.writeFileSync(f('s.json'), '{"name":"a:sword"}'); fs.writeFileSync(f('broken.json'), '{');
  const env = { ...process.env, HOLD_URL: `http://127.0.0.1:${S.address().port}`, HOLD_KEY_FILE: f('key') }, hold = (a, e = env) => new Promise(r => execFile(process.execPath, [path.resolve(import.meta.dirname, '../tools/hold.mjs'), ...a], { env: e }, (x, out, err) => r({ code: x ? x.code : 0, out, err })));
  let r = await hold(['item', 'propose', f('s.json'), '--dry-run', '--key', 'mine-0001']); assert.equal(r.code, 0); assert.deepEqual(asked[0], { url: '/s/door', secret: 'secret', verb: 'item.propose', dry: true, args: { item: { name: 'a:sword' } }, key: 'mine-0001' });
  await hold(['item', 'take', '--none']); assert.equal(asked[1].args.item, null); assert.match(asked[1].key, /^[\w-]{8,80}$/);
  answer = [400, { ok: false, error: '1 thing is wrong', faults: [{ field: 'length', why: 'is 9' }] }]; r = await hold(['item', 'propose', f('s.json')]); assert.equal(r.code, 1); assert.match(r.err, /length: is 9/); r = await hold(['item', 'propose', f('s.json'), '--json']); assert.equal(r.code, 1); assert.equal(JSON.parse(r.out).faults[0].field, 'length');
  answer = [404, 'not found']; r = await hold(['item', 'list']); assert.equal(r.code, 2); assert.match(r.err, /HOLD_KEY_FILE/); const n = asked.length;
  assert.equal((await hold(['item', 'propose', f('broken.json')])).code, 1); for (const [a, e] of [[['item', 'propose', f('none.json')]], [['item', 'frob']], [['item', 'list', '--frob']], [['item', 'list'], { ...env, HOLD_URL: '' }], [['item', 'list'], { ...env, HOLD_URL: 'http://127.0.0.1:1' }]]) { r = await hold(a, e); assert.equal(r.code, 2, a.join(' ')); assert.ok(r.err.length > 20); } assert.equal(asked.length, n);
});
