import test from 'node:test';
import assert from 'node:assert/strict';
import { NetworkSession } from '../src/web-demo/network/session.js';
import { NETWORK_VERSION } from '../src/web-demo/network/protocol.js';
const options = { serviceUrl: 'https://network.test.example', gameplay: 'test', mapVersion: 'test', warmupTimeoutMs: 5000, warmupPollMs: 2 };
const member = () => ({ network: NETWORK_VERSION, peerId: 'test-peer', token: 't'.repeat(43), leaseMs: 90000,
  ice: { relayReady: true, iceServers: [], expiresAt: Date.now() + 600000 } });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('cold-start GET retry reaches readiness before exactly one create POST', async () => {
  const original = globalThis.fetch, calls = []; let probes = 0;
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname; calls.push({ path, method: init.method });
    if (path === '/readyz' && ++probes < 3) return new Response('<html>Loading</html>', { status: 503 });
    if (path === '/readyz') return json({ ready: true, relayReady: true });
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    return json(member(), 201);
  };
  const statuses = [], session = new NetworkSession({ ...options, onStatus: (s) => statuses.push(s.phase) });
  try {
    await session.open(); assert.equal(probes, 3);
    assert.deepEqual(calls.filter((c) => c.method === 'POST'), [{ path: '/api/rooms', method: 'POST' }]);
    assert(statuses.includes('warming-service')); assert(statuses.includes('service-ready'));
  } finally { session.close(); globalThis.fetch = original; }
});

test('cold-start cancellation aborts readiness and never allocates a room', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => { calls.push(init.method); return json({ ready: false }, 503); };
  const session = new NetworkSession(options);
  try {
    const pending = session.open('ABCDE'); setTimeout(() => session.close(), 5);
    await assert.rejects(pending, /closed/); assert(calls.length > 0); assert(!calls.includes('POST'));
  } finally { session.close(); globalThis.fetch = original; }
});

test('cold-start deadline is bounded and does not retry allocating POST', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => { calls.push(init.method); return new Response('Loading', { status: 503 }); };
  const session = new NetworkSession({ ...options, warmupTimeoutMs: 15 });
  try { await assert.rejects(session.open(), /network-service-startup-timeout/); assert(!calls.includes('POST')); }
  finally { session.close(); globalThis.fetch = original; }
});

test('ready service with missing relay fails immediately before admission', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => { calls.push(init.method); return json({ ready: false, error: 'relay-not-configured' }, 503); };
  const session = new NetworkSession(options);
  try { await assert.rejects(session.open(), /relay-not-configured/); assert.deepEqual(calls, ['GET']); }
  finally { session.close(); globalThis.fetch = original; }
});

test('cancel aborts an in-flight readiness request before any admission POST', async () => {
  const original = globalThis.fetch, calls = []; let requestSignal;
  globalThis.fetch = (url, init) => {
    calls.push(init.method); requestSignal = init.signal;
    return new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('fixture aborted', 'AbortError')), { once: true }));
  };
  const session = new NetworkSession(options);
  try {
    const pending = session.open(); session.close();
    await assert.rejects(pending, /closed/); assert(requestSignal.aborted); assert.deepEqual(calls, ['GET']);
  } finally { session.close(); globalThis.fetch = original; }
});

test('failed admission POST is never blindly retried after successful warmup', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(init.method); if (init.method === 'GET') return json({ ready: true, relayReady: true });
    throw new Error('fixture response lost after allocation');
  };
  const session = new NetworkSession(options);
  try { await assert.rejects(session.open(), /network-service-unavailable/); assert.deepEqual(calls, ['GET', 'POST']); }
  finally { session.close(); globalThis.fetch = original; }
});
