import assert from 'node:assert/strict';
import ice from '../api/ice.js';
import { rtcConfig } from '../src/rtc-config.js';
const originalFetch = globalThis.fetch;
const request = (headers = {}, method = 'GET') => ({ method, headers: { host: 'game.test', ...headers }, socket: { remoteAddress: 'test' } });
async function run(req = request()) {
  const res = { headers: {}, code: 200, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await ice(req, res); return res;
}
try {
  delete process.env.TURN_KEY_ID; delete process.env.TURN_KEY_API_TOKEN;
  assert.equal((await run()).code, 503);
  assert.equal((await run(request({}, 'POST'))).code, 405);
  assert.equal((await run(request({ origin: 'https://evil.test' }))).code, 403);
  assert.equal((await run(request({ 'sec-fetch-site': 'cross-site' }))).code, 403);
  process.env.TURN_KEY_ID = 'test-key'; process.env.TURN_KEY_API_TOKEN = 'server-secret-sentinel';
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert(url.startsWith('https://rtc.live.cloudflare.com/v1/turn/keys/test-key/'));
    assert.equal(options.headers.Authorization, 'Bearer server-secret-sentinel');
    assert.equal(JSON.parse(options.body).ttl, 7200);
    return { ok: true, json: async () => ({ iceServers: [
      { urls: ['stun:stun.cloudflare.com:3478'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp', 'turn:turn.cloudflare.com:53?transport=udp'], username: 'temporary-user', credential: 'temporary-password' },
    ] }) };
  };
  const response = await run();
  assert.equal(response.code, 200);
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.equal(response.body.iceServers.length, 1);
  assert.equal(response.body.iceServers[0].urls.length, 2);
  assert(!JSON.stringify(response.body).includes('server-secret-sentinel'));
  globalThis.fetch = async () => ({ ok: false, text: async () => 'server-secret-sentinel' });
  const failed = await run(); assert.equal(failed.code, 502); assert(!JSON.stringify(failed.body).includes('server-secret-sentinel'));
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ iceServers: [] }) });
  assert.equal((await run()).code, 502);
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: 'relay-not-configured' }) });
  const controller = new AbortController();
  const missing = await rtcConfig(controller.signal);
  assert.equal(missing.relay, false); assert.equal(missing.issue, 'unconfigured');
  assert(missing.config.iceServers.every(s => s.urls.every(url => url.startsWith('stun:'))));
  globalThis.fetch = async () => ({ ok: true, json: async () => response.body });
  const configured = await rtcConfig(controller.signal); assert.equal(configured.relay, true);
  controller.abort(); await assert.rejects(rtcConfig(controller.signal), error => error.type === 'cancelled');
  globalThis.fetch = async () => { calls++; return { ok: true, json: async () => response.body }; };
  for (let i = 0; i < 40; i++) await run();
  const before = calls;
  assert.equal((await run()).code, 429);
  assert.equal(calls, before, 'Burst guard must not call provider after rate limit');
  console.log('PASS TURN endpoint: server-only token, short-lived credentials, safe failures, origin/method/rate guards, client fallback/cancel.');
} finally { globalThis.fetch = originalFetch; delete process.env.TURN_KEY_ID; delete process.env.TURN_KEY_API_TOKEN; }
