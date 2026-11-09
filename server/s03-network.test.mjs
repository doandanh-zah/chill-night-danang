import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { WebSocket } from 'ws';
import { createNetworkService } from './network.mjs';
import { readConfig, iceConfig } from './network-config.mjs';
import { NETWORK_VERSION, validMessage, messageBudget } from '../src/web-demo/network/protocol.js';
import { PoseTrack } from '../src/interp.js';

const versions = { network: NETWORK_VERSION, gameplay: 'test-gameplay', mapVersion: 'test-map' };
async function fixture(config = {}, clock) {
  const service = createNetworkService({ ...readConfig({ NETWORK_ALLOW_DIRECT: 'true' }), ...config }, clock);
  await new Promise((r) => service.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${service.server.address().port}`;
  const request = async (path, token, body, method = body ? 'POST' : 'GET') => {
    const res = await fetch(base + path, { method, headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: res.status === 204 ? {} : await res.json() };
  };
  return { service, base, request };
}

test('atomic eight-seat admission, versions, host locks, release, room cleanup', async () => {
  const { service, request } = await fixture();
  try {
    const host = (await request('/api/rooms', null, versions)).body;
    assert(host.code.match(/^[A-HJ-NP-Z2-9]{5}$/));
    assert.equal((await request(`/api/rooms/${host.code}/join`, null, { ...versions, network: 'old' })).status, 409);
    assert.equal((await request(`/api/rooms/${host.code}/join`, null, { ...versions, gameplay: 'old' })).status, 409);
    assert.equal((await request(`/api/rooms/${host.code}/join`, null, { ...versions, mapVersion: 'old' })).status, 409);
    const results = await Promise.all(Array.from({ length: 10 }, () => request(`/api/rooms/${host.code}/join`, null, versions)));
    assert.equal(results.filter((r) => r.status === 201).length, 7);
    assert.equal(results.filter((r) => r.status === 409 && r.body.error === 'room-full').length, 3);
    const member = results.find((r) => r.status === 201).body;
    assert.equal((await request('/api/session/room', member.token, { locked: true }, 'PATCH')).status, 403);
    assert.equal((await request('/api/session/room', host.token, { locked: true }, 'PATCH')).status, 200);
    assert.equal((await request(`/api/rooms/${host.code}/join`, null, versions)).body.error, 'room-started');
    await request('/api/session', member.token, null, 'DELETE');
    await request('/api/session/room', host.token, { locked: false }, 'PATCH');
    assert.equal((await request(`/api/rooms/${host.code}/join`, null, versions)).status, 201);
    assert.equal((await request('/api/session/member-check', host.token, { peerId: 'stranger' })).body.allowed, false);
    assert.equal((await request('/api/ice')).status, 401);
    await request('/api/session', host.token, null, 'DELETE');
    assert.deepEqual(service.counts(), { rooms: 0, members: 0 });
    assert.equal((await request('/api/ice', member.token)).status, 401);
  } finally { await service.close(); }
});

test('lease expiry reclaims pending joins and removes dead hosts without data mutation', async () => {
  let time = Date.now();
  const { service, request } = await fixture({}, { now: () => time });
  try {
    const host = (await request('/api/rooms', null, versions)).body;
    const join = (await request(`/api/rooms/${host.code}/join`, null, versions)).body;
    time += 60000; await request('/api/session/heartbeat', host.token, null, 'POST');
    time += 31000; service.sweep();
    assert.deepEqual(service.counts(), { rooms: 1, members: 1 });
    assert.equal((await request('/api/ice', join.token)).status, 401);
    time += 90001; service.sweep(); assert.deepEqual(service.counts(), { rooms: 0, members: 0 });
  } finally { await service.close(); }
});

test('production readiness fails closed and REST credentials expire with no master secret disclosure', async () => {
  assert.throws(() => readConfig({ NODE_ENV: 'production', NETWORK_ALLOW_DIRECT: 'true' }));
  const { service, request } = await fixture({ direct: false });
  try {
    assert.equal((await request('/readyz')).status, 503);
    assert.equal((await request('/api/rooms', null, versions)).body.error, 'relay-not-configured');
  } finally { await service.close(); }
  const secret = 's03-test-secret-not-a-production-value';
  const config = readConfig({ TURN_HOST: 'turn.test.example', TURN_SHARED_SECRET: secret });
  const ice = iceConfig(config, 'test-peer', 1700000000000);
  const turn = ice.iceServers.find((s) => s.username);
  assert.equal(turn.credential, createHmac('sha1', secret).update(turn.username).digest('base64'));
  assert.equal(ice.expiresAt, 1700000600000);
  assert(turn.urls.some((s) => s.startsWith('turns:')));
  assert(turn.urls.some((s) => s.endsWith('transport=udp')));
  assert(!JSON.stringify(ice).includes(secret));
});

test('signaling rejects unleased identities, denied origins and large requests', async () => {
  const { service, base, request } = await fixture();
  try {
    const host = (await request('/api/rooms', null, versions)).body;
    const url = base.replace('http:', 'ws:') + `/peerjs/peerjs?key=cnd&id=${host.peerId}&token=wrong`;
    const rejected = await new Promise((resolve) => {
      const ws = new WebSocket(url); ws.on('unexpected-response', (req, res) => { res.resume(); ws.terminate(); resolve(res.statusCode); }); ws.on('error', () => {});
    });
    assert.equal(rejected, 403);
    const res = await fetch(base + '/api/rooms', { method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: JSON.stringify(versions) });
    assert.equal(res.status, 403);
    const large = await request('/api/rooms', null, { ...versions, extra: 'x'.repeat(5000) }); assert.equal(large.status, 413);
  } finally { await service.close(); }
});

test('bounded packets and interpolation resist malformed/nonfinite input', () => {
  assert(validMessage({ t: 'snap', p: Array.from({ length: 8 }, (_, i) => [`p${i}`, 1, 2, 3, 4, 0]) }));
  for (const msg of [null, [], { t: 'x', n: NaN }, { t: 'x', n: Infinity }, { t: 'x', blob: 'x'.repeat(9000) },
    JSON.parse('{"t":"st","__proto__":{"polluted":true}}')]) assert.equal(validMessage(msg), false);
  let deep = { t: 'x' }; for (let i = 0; i < 20; i++) deep = { t: 'x', nested: deep }; assert.equal(validMessage(deep), false);
  let time = 0; const budget = messageBudget(() => time); for (let i = 0; i < 240; i++) assert(budget()); assert.equal(budget(), false); time += 1000; assert(budget());
  const pose = new PoseTrack(); pose.push(1, NaN, 0, 0); assert.equal(pose.ready, false);
  pose.push(1, 1, 2, 0, undefined, 100); pose.push(1, 9, 9, 0); assert.equal(pose.buf.length, 1);
});

test('invalid numeric limits and non-origin allowlist entries fail startup', () => {
  for (const env of [{ NETWORK_MAX_ROOMS: 'NaN' }, { NETWORK_MAX_ROOMS: '0' }, { NETWORK_LEASE_MS: 'Infinity' },
    { NETWORK_LEASE_MS: '-1' }, { TURN_TTL_SECONDS: '0' }, { TURN_TLS_PORT: '65536' },
    { NETWORK_ORIGINS: 'https://game.example/path' }, { NETWORK_ORIGINS: 'null' }, { NETWORK_ORIGINS: '*' }]) assert.throws(() => readConfig(env));
});

test('managed credential failure releases reservations and does not disclose upstream errors', async () => {
  const { makeIceProvider, validateIssuedIce } = await import('./turn-provider.mjs');
  const config = readConfig({ TURN_PROVIDER: 'cloudflare', TURN_KEY_ID: 'test-key', TURN_KEY_API_TOKEN: 'test-server-only-token' });
  let requested;
  const provider = makeIceProvider(config, { now: () => 1700000000000, fetchImpl: async (url, options) => {
    requested = { url, options }; return { ok: true, json: async () => ({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'short-user', credential: 'short-credential' }] }) };
  } });
  const ice = await provider('peer'); assert(ice.relayReady); assert.equal(ice.expiresAt, 1700000600000);
  assert(requested.url.includes('/test-key/credentials/generate-ice-servers'));
  assert.equal(JSON.parse(requested.options.body).ttl, 600);
  assert(!JSON.stringify(ice).includes(config.turnApiToken));
  assert.throws(() => validateIssuedIce({ ...ice, expiresAt: 0 }));
  assert.throws(() => validateIssuedIce({ ...ice, iceServers: [{ urls: ['https://unexpected.example'], username: 'x', credential: 'y' }] }, 1700000000000));
  const service = createNetworkService(config, { iceProvider: async () => { throw new Error('sensitive upstream response'); } });
  await new Promise((r) => service.server.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${service.server.address().port}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(versions) });
    assert.equal(res.status, 503); assert.deepEqual(await res.json(), { error: 'relay-provider-unavailable' });
    assert.deepEqual(service.counts(), { rooms: 0, members: 0 });
  } finally { await service.close(); }
});

test('one signaling socket per leased ID; cross-room signaling is not forwarded', { timeout: 5000 }, async () => {
  const { service, base, request } = await fixture(); const opened = [];
  async function socket(member) {
    const ws = new WebSocket(`${base.replace('http:', 'ws:')}/peerjs/peerjs?key=cnd&id=${member.peerId}&token=${member.signalToken}`);
    opened.push(ws);
    await new Promise((resolve, reject) => { ws.once('message', () => resolve()); ws.once('error', () => reject(new Error('fixture websocket failure'))); }); return ws;
  }
  try {
    const host = (await request('/api/rooms', null, versions)).body;
    const guest = (await request(`/api/rooms/${host.code}/join`, null, versions)).body;
    const outsider = (await request('/api/rooms', null, versions)).body;
    const old = await socket(host); const closed = new Promise((r) => old.once('close', r));
    const current = await socket(host); await closed; assert.equal(old.readyState, WebSocket.CLOSED);
    const guestWs = await socket(guest), otherWs = await socket(outsider);
    const received = []; current.on('message', (m) => received.push(JSON.parse(m.toString())));
    guestWs.send(JSON.stringify({ type: 'OFFER', dst: host.peerId, payload: { marker: 'own-room' } }));
    await new Promise((r) => setTimeout(r, 30)); assert(received.some((m) => m.payload?.marker === 'own-room'));
    otherWs.send(JSON.stringify({ type: 'OFFER', dst: host.peerId, payload: { marker: 'different-room' } }));
    await new Promise((r) => setTimeout(r, 30)); assert(!received.some((m) => m.payload?.marker === 'different-room'));
  } finally { for (const ws of opened) ws.terminate(); await service.close(); }
});

test('unauthenticated API requests are also rate limited', async () => {
  const { service, request } = await fixture();
  try {
    const replies = await Promise.all(Array.from({ length: 241 }, () => request('/api/ice')));
    assert.equal(replies.filter((r) => r.status === 401).length, 240);
    assert.equal(replies.filter((r) => r.status === 429 && r.body.error === 'rate-limit').length, 1);
  } finally { await service.close(); }
});

test('existing HTTPS broker reuses issued credentials without a provider master key', async () => {
  const { makeIceProvider } = await import('./turn-provider.mjs'); const time = 1700000000000;
  const config = readConfig({ TURN_PROVIDER: 'broker', TURN_CREDENTIAL_ENDPOINT: 'https://game.test.example/api/ice' });
  assert(config.turnReady); assert.equal(config.turnApiToken, '');
  let request;
  const provider = makeIceProvider(config, { now: () => time, fetchImpl: async (url, options) => {
    request = { url, options }; return { ok: true, json: async () => ({ iceServers: [{ urls: ['turns:turn.cloudflare.com:443?transport=tcp'], username: 'temporary-user', credential: 'temporary-pass' }], expiresAt: time + 7200000 }) };
  } });
  const result = await provider(); assert.equal(result.expiresAt, time + 7200000); assert(result.relayReady);
  assert.equal(request.options.headers, undefined); assert.equal(request.options.redirect, 'error');
  assert.equal(request.url, config.turnCredentialEndpoint);
  for (const endpoint of ['http://game.example/api/ice', 'https://user:secret@game.example/api/ice', 'https://game.example/api/ice?token=secret']) assert.throws(() => readConfig({ TURN_CREDENTIAL_ENDPOINT: endpoint }));
});

test('broker coalesces simultaneous room bursts and refreshes after 30 seconds', async () => {
  const { makeIceProvider } = await import('./turn-provider.mjs'); let time = 1700000000000, requests = 0;
  const config = readConfig({ TURN_PROVIDER: 'broker', TURN_CREDENTIAL_ENDPOINT: 'https://game.test.example/api/ice' });
  const provider = makeIceProvider(config, { now: () => time, fetchImpl: async () => {
    requests++; await new Promise((r) => setTimeout(r, 2));
    return { ok: true, json: async () => ({ iceServers: [{ urls: ['turns:turn.cloudflare.com:443?transport=tcp'], username: 'temporary-user', credential: 'temporary-pass' }], expiresAt: time + 7200000 }) };
  } });
  const burst = await Promise.all(Array.from({ length: 80 }, () => provider()));
  assert.equal(requests, 1); assert(burst.every((x) => x.expiresAt === time + 7200000));
  time += 29999; await provider(); assert.equal(requests, 1);
  time += 2; await Promise.all([provider(), provider()]); assert.equal(requests, 2);
});
