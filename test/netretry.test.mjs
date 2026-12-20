// The browser's room client while it tries a dropped connection again (src/client/net.js), on a stand-in socket:
// what happens when the player leaves, or the client is thrown away, before the new socket says welcome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROTOCOL } from '../src/net/protocol.js';

class FakeSocket {
  static made = [];
  constructor(url) { this.url = url; this.readyState = 1; this.sent = []; this.closed = false; FakeSocket.made.push(this); }
  send(s) { this.sent.push(JSON.parse(s)); }
  close() { this.closed = true; this.readyState = 3; }
}
globalThis.WebSocket = FakeSocket;
const { NetClient } = await import('../src/client/net.js');

// a client in a room whose socket has just dropped: it is now trying again, on the socket last made
function retrying(handlers = {}) {
  FakeSocket.made = [];
  const net = new NetClient(handlers); net.address = '127.0.0.1:1'; net.name = 'Tester'; net.want = { t: 'join', code: 'ABCD' }; net.room = { code: 'ABCD' };
  net.dropped();
  const ws = FakeSocket.made.at(-1); return { net, ws, welcome: () => ws.onmessage({ data: JSON.stringify({ t: 'welcome', id: 'x', token: 't', v: PROTOCOL }) }) };
}

test('A welcome after the player pressed Leave mid-retry ends the retry and delivers the leave instead of throwing', () => {
  let backs = 0; const { net, ws, welcome } = retrying({ back: () => backs++, lost() {} });
  assert.equal(net.retrying, true);
  net.send({ t: 'leave' });
  assert.doesNotThrow(welcome);
  assert.equal(net.retrying, false); assert.equal(backs, 1);
  assert.deepEqual(ws.sent.map(m => m.t), ['hello', 'leave']);
  net.close();
});

test('A welcome mid-retry with the room still wanted asks for the room again', () => {
  const { net, ws, welcome } = retrying({ lost() {} });
  welcome();
  assert.deepEqual(ws.sent.map(m => m.t), ['hello', 'join']); assert.equal(ws.sent[1].code, 'ABCD');
  net.close();
});

test('Closing the client mid-retry closes the try in flight, and its late welcome is ignored', () => {
  let welcomed = 0; const { net, ws, welcome } = retrying({ lost() {} }); net.welcomed = () => welcomed++;
  net.close();
  assert.equal(ws.closed, true);
  assert.doesNotThrow(welcome); assert.equal(welcomed, 0); assert.equal(net.ws, null);
});

test('Giving up mid-retry closes the try in flight', () => {
  const { net, ws } = retrying({ lost() {}, closed() {} });
  net.giveUp();
  assert.equal(ws.closed, true); assert.equal(net.retrying, false);
});
