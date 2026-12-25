// The proxies the host trusts (server/app.mjs parseProxies, TRUSTED_PROXIES): the file server in front of the game sits on Docker's network at an address that is not a gateway's
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProxies, trusting } from '../server/app.mjs';

test('TRUSTED_PROXIES: addresses and ranges, nothing else', () => {
  assert.deepEqual(parseProxies(''), []); assert.deepEqual(parseProxies(undefined), []);
  const t = trusting(parseProxies('172.16.0.0/12, 192.0.2.7'));
  for (const a of ['172.16.0.2', '172.29.4.200', '172.31.255.254', '192.0.2.7']) assert.ok(t(a), a);
  for (const a of ['172.15.0.2', '172.32.0.2', '192.0.2.8', '8.8.8.8', '::2', '?', '203.0.113.9']) assert.ok(!t(a), a);
  assert.ok(t('127.0.0.1') && t('::1') && t('172.20.0.1'), 'this machine and a Docker gateway stay trusted');
  assert.ok(!trusting([])('172.20.0.2'), 'with none named, a container on the network is not a proxy');
  assert.ok(trusting(parseProxies('0.0.0.0/0'))('8.8.8.8'), '/0 is everyone: the host\'s own word');
  for (const bad of ['x', '1.2.3', '1.2.3.4/33', '1.2.3.4/-1', '300.1.1.1', '1.2.3.4/a', '::1']) assert.throws(() => parseProxies(bad), /TRUSTED_PROXIES/, bad);
});
