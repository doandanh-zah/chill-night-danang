// Real PeerJS rooms + UI retries. RELAY_ONLY=1 requires a configured, live TURN provider.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.DANANG_URL || 'http://127.0.0.1:5203';
const expectMissingRelay = process.env.EXPECT_RELAY_MISSING === '1';
const relayOnly = process.env.RELAY_ONLY === '1' || expectMissingRelay;
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const report = { url, relayOnly, errors: [], limits: 'Independent Chromium contexts, real signalling/WebRTC; no physical Wi-Fi/cellular device proof.' };
await mkdir('raw/verification', { recursive: true });
async function page(name) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, permissions: ['microphone'] });
  await context.addInitScript(({ relayOnly }) => {
    localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low', vol: 0, ambVol: 0 }));
    window.__pcs = [];
    const Original = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Original {
      constructor(config, ...args) { super(relayOnly ? { ...config, iceTransportPolicy: 'relay' } : config, ...args); window.__pcs.push(this); }
    };
  }, { relayOnly });
  const p = await context.newPage();
  await p.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('  renderer.compile(scene, camera);', '  /* skip shader precompile in transport harness */') + '\nwindow.__room = {get net(){return net},get voice(){return voice},get roster(){return roster},stopBackdrop:stopAttract};\n' });
  });
  p.on('pageerror', e => report.errors.push(`${name}: ${e.message}`));
  await p.goto(url);
  await p.waitForSelector('#title.show', { timeout: 90000 });
  await p.evaluate(() => __room.stopBackdrop());
  await p.fill('#name', name);
  return p;
}
const join = async (p, code) => { await p.fill('#code', code); await p.click('#btn-join'); };
const two = p => p.waitForFunction(() => __room.roster.length === 2 && document.querySelector('#lobby').classList.contains('show'), null, { timeout: 45000 });
try {
  const host = await page('Host'), client = await page('Client');
  await host.click('#btn-host'); await host.waitForSelector('#lobby.show', { timeout: 30000 });
  const code = await host.locator('#lobby-code').innerText();
  if (relayOnly && !expectMissingRelay) assert(await host.evaluate(() => __room.net.relay), 'Configure TURN before claiming relay coverage');
  await join(client, code);
  if (expectMissingRelay) {
    await client.waitForFunction(() => /Cross-network connections are not configured|Máy chủ kết nối giữa các mạng chưa được cấu hình/.test(document.querySelector('#title-msg').textContent), null, { timeout: 45000 });
    assert.equal(await client.locator('#lobby').evaluate(e => e.classList.contains('show')), false);
    assert.equal(await client.locator('#btn-join').isEnabled(), true);
    await client.locator('#title-msg').scrollIntoViewIfNeeded();
    await client.screenshot({ path: 'raw/verification/room-missing-relay.png' });
    report.missingRelayError = await client.locator('#title-msg').innerText();
  } else {
    await Promise.all([two(host), two(client)]);
    report.accepted = true;
    report.pairs = await client.evaluate(async () => {
      const stats = await __room.net.hostConn.peerConnection.getStats();
      return [...stats.values()].filter(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated).map(s => ({
        local: stats.get(s.localCandidateId)?.candidateType, remote: stats.get(s.remoteCandidateId)?.candidateType,
      }));
    });
    assert(report.pairs.length);
    if (relayOnly) assert(report.pairs.every(pair => pair.local === 'relay' && pair.remote === 'relay'));
    await client.click('#btn-leave');
    await host.waitForFunction(() => __room.roster.length === 1);
    // A missing room must have a distinct message, then the same UI must recover.
    await join(client, code === 'ZZZZZ' ? 'YYYYY' : 'ZZZZZ');
    await client.waitForFunction(() => /Không tìm thấy phòng|Room not found/.test(document.querySelector('#title-msg').textContent), null, { timeout: 35000 });
    assert.equal(await client.locator('#btn-join').isEnabled(), true);
    report.missingRoom = await client.locator('#title-msg').innerText();
    await join(client, code); await Promise.all([two(host), two(client)]); report.retryAfterFailure = true;
    await client.click('#btn-leave'); await host.waitForFunction(() => __room.roster.length === 1);
    // Rejects must not flash an accepted lobby or overwrite the reason with a generic error.
    await host.evaluate(() => __room.net.locked = true);
    await join(client, code);
    await client.waitForFunction(() => /Ván đã bắt đầu|round already started/.test(document.querySelector('#title-msg').textContent), null, { timeout: 35000 });
    assert.equal(await client.locator('#lobby').evaluate(e => e.classList.contains('show')), false);
    await host.evaluate(() => __room.net.locked = false); report.startedReject = true;
    // Cancel during credential loading must prevent a late operation opening another room.
    await client.route('**/api/ice', async route => { await new Promise(r => setTimeout(r, 2000)); await route.fulfill({ status: 503, body: '{}' }).catch(() => {}); });
    await join(client, code); await client.click('#btn-cancel-connect');
    await client.waitForFunction(() => !__room.net);
    await client.unroute('**/api/ice');
    assert.equal(await client.locator('#btn-join').isEnabled(), true);
    await join(client, code); await Promise.all([two(host), two(client)]); report.cancelAndRetry = true;
    if (relayOnly) {
      const peers = [host, client];
      for (const p of peers) await p.click('#btn-mic');
      await Promise.all(peers.map(p => p.waitForFunction(() => __room.voice.stream && __room.voice.remotes.size === 1 && [...__room.voice.remotes.values()].every(r => r.src && r.call.peerConnection?.connectionState === 'connected'), null, { timeout: 45000 })));
      const voiceStats = p => p.evaluate(async () => {
        const pc = [...__room.voice.remotes.values()][0].call.peerConnection;
        const stats = await pc.getStats();
        return {
          sent: [...stats.values()].filter(s => s.type === 'outbound-rtp').reduce((n,s) => n + (s.bytesSent || 0), 0),
          received: [...stats.values()].filter(s => s.type === 'inbound-rtp').reduce((n,s) => n + (s.bytesReceived || 0), 0),
          pairs: [...stats.values()].filter(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated).map(s => ({local:stats.get(s.localCandidateId)?.candidateType, remote:stats.get(s.remoteCandidateId)?.candidateType})),
        };
      });
      const before = await Promise.all(peers.map(voiceStats));
      await new Promise(resolve => setTimeout(resolve, 2000));
      const after = await Promise.all(peers.map(voiceStats));
      report.voiceRelay = after.map((s,i) => ({sentBytes:s.sent-before[i].sent, receivedBytes:s.received-before[i].received, pairs:s.pairs}));
      assert(report.voiceRelay.every(s => s.sentBytes > 0 && s.receivedBytes > 0 && s.pairs.length && s.pairs.every(pair => pair.local === 'relay' && pair.remote === 'relay')));
      await host.click('#btn-start');
      await Promise.all(peers.map(p => p.waitForFunction(() => window.__cnd?.game?.started, null, {timeout:120000})));
      const rounds = await Promise.all(peers.map(p => p.evaluate(() => ({players:__cnd.game.players.size, seed:__cnd.game.seed}))));
      assert(rounds.every(r => r.players === 2 && r.seed === rounds[0].seed));
      const mover = await client.evaluate(() => { const g=__cnd.game; g.me.x += 0.5; return {id:g.myId,x:g.me.x,z:g.me.z}; });
      await host.waitForFunction(({id,x,z}) => { const p=__cnd.game.players.get(id); return Math.hypot(p.x-x,p.z-z)<0.2; }, mover, {timeout:30000});
      report.relayRound = {players:2, sameSeed:true, snapshotMovement:true};
    }
    await client.screenshot({ path: 'raw/verification/room-join-client.png' });
    await host.screenshot({ path: 'raw/verification/room-join-host.png' });
  }
  assert.deepEqual(report.errors, []);
  await writeFile(`raw/verification/room-join-${expectMissingRelay ? 'missing-relay' : relayOnly ? 'relay' : 'direct'}.json`, JSON.stringify(report, null, 2));
  console.log('PASS', JSON.stringify(report));
} finally { await browser.close(); }
