// Eight isolated contexts on one host, local self-hosted signaling, fake mic.
// This is transport/voice evidence, not gameplay, WAN/NAT or human listening.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer as createVite } from 'vite';
import { createNetworkService } from '../server/network.mjs';
import { readConfig } from '../server/network-config.mjs';
import { validateIssuedIce } from '../server/turn-provider.mjs';
import { execFileSync } from 'node:child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const report = { date: new Date().toISOString(), scope: '8 contexts / 1 machine / fake microphone / isolated network fixture', checks: {}, errors: [] };
let vite, service, browser;
let relayDeadline;
const pages = [], contexts = [];
async function waitAll(list, fn, arg, timeout = 60000) { await Promise.all(list.map((p) => p.waitForFunction(fn, arg, { timeout }))); }
async function mesh(list, n) {
  await waitAll(list, (count) => s03.voice?.remotes.size === count && [...s03.voice.remotes.values()].every((r) => r.el && r.call.peerConnection?.connectionState === 'connected'), n - 1);
}
try {
  vite = await createVite({ configFile: false, root: process.cwd(), cacheDir: `raw/verification/s03-vite-${process.pid}`,
    server: { host: '127.0.0.1', port: Number(process.env.S03_TEST_PORT || 0), strictPort: true, hmr: false }, optimizeDeps: { include: ['peerjs'] }, logLevel: 'error' }); await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  console.log('S03 test origin:', origin);
  const relay = process.env.S03_FORCE_RELAY === 'true';
  let fixtureIce;
  if (process.env.S03_ICE_ENDPOINT) {
    if (!relay) throw new Error('S03_ICE_ENDPOINT requires forced relay');
    const endpoint = new URL(process.env.S03_ICE_ENDPOINT);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search) throw new Error('Use an HTTPS credential endpoint without secrets in URL');
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw new Error('Existing ICE endpoint unavailable');
    // Only short-lived browser credentials are held in memory, never saved.
    const issued = await response.json();
    report.providerCredentialTtlSeconds = Math.round((issued.expiresAt - Date.now()) / 1000);
    // Existing production broker issues two-hour credentials. Conservatively
    // shorten our fixture's refresh metadata; do not claim to revoke or change
    // that upstream credential. The new server provider requests 600 s itself.
    fixtureIce = validateIssuedIce({ ...issued, expiresAt: Math.min(issued.expiresAt, Date.now() + 3600000) });
    if (process.env.S03_RELAY_TRANSPORT === 'tls443') {
      fixtureIce.iceServers = fixtureIce.iceServers.map((s) => ({ ...s,
        urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((url) => /^turns:.*:443\?transport=tcp$/.test(url)) })).filter((s) => s.urls.length);
      fixtureIce = validateIssuedIce(fixtureIce);
      report.tls443Only = true;
    } else if (process.env.S03_RELAY_TRANSPORT) throw new Error('Unsupported fixture transport filter');
    report.iceSource = endpoint.origin + endpoint.pathname;
  }
  service = createNetworkService({ ...readConfig({ NETWORK_ALLOW_DIRECT: 'true' }), origins: [origin],
    ...(fixtureIce && { turnReady: true }) }, fixtureIce ? { iceProvider: async () => fixtureIce } : {});
  await new Promise((r) => service.server.listen(0, '127.0.0.1', r));
  const backend = process.env.S03_SERVICE_URL || `http://127.0.0.1:${service.server.address().port}`;
  report.relayOnly = relay;
  browser = await chromium.launch({ headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  if (relay) {
    report.maxDurationSeconds = 120;
    relayDeadline = setTimeout(() => { report.relayDeadlineReached = true; browser.close(); }, 120000);
  }
  async function tab(permissions = ['microphone']) {
    const ctx = await browser.newContext({ permissions }); contexts.push(ctx);
    const page = await ctx.newPage();
    const evaluate = page.evaluate.bind(page);
    page.evaluate = async (...args) => {
      let timer;
      try { return await Promise.race([evaluate(...args), new Promise((_,reject) => { timer=setTimeout(()=>reject(new Error('fixture evaluation timed out')),30000); })]); }
      finally { clearTimeout(timer); }
    };
    page.on('pageerror', (e) => report.errors.push(e.message));
    await page.goto(`${origin}/tools/s03-network.html?service=${encodeURIComponent(backend)}&relay=${relay}`);
    await page.waitForFunction(() => !!window.s03); return page;
  }
  const host = await tab(); pages.push(host);
  const code = await host.evaluate(() => s03.open());
  const clients = await Promise.all(Array.from({ length: 7 }, () => tab())); pages.push(...clients);
  await Promise.all(clients.map((p) => p.evaluate((c) => s03.open(c), code)));
  console.log('Eight clients admitted');
  await waitAll(pages, () => s03.roster.length === 8); console.log('Eight rosters synchronized'); await mesh(pages, 8);
  console.log('28 voice pairs connected');
  report.checks.concurrentEight = true;
  assert.equal(service.counts().members, process.env.S03_SERVICE_URL ? 0 : 8);
  const ninth = await tab();
  const ninthError = await ninth.evaluate(async (c) => { try { await s03.open(c); return ''; } catch (e) { return e.message; } }, code);
  assert.equal(ninthError, 'room-full'); report.checks.ninthRejected = true; await ninth.context().close();
  const mismatch = await tab();
  const versionError = await mismatch.evaluate(async (c) => { try { await s03.open(c, { mapVersion: 'old-map-fixture' }); return ''; } catch (e) { return e.message; } }, code);
  assert.equal(versionError, 'version-mismatch'); report.checks.versionRejected = true; await mismatch.context().close();
  await Promise.all(clients.map((p, i) => p.evaluate((n) => s03.net.send({ t: 'fixture', n }), i)));
  await waitAll(clients, () => s03.messages.filter((m) => m.msg.t === 'echo').length === 7);
  assert.equal(await host.evaluate(() => s03.messages.filter((m) => m.msg.t === 'fixture').length), 7);
  report.checks.dataStar = true;
  for (const p of pages) await p.getByRole('button', { name: 'Bật / thử lại mic', exact: true }).click();
  await waitAll(pages, () => s03.voice.micState === 'enabled');
  console.log('Eight fake microphones enabled');
  await Promise.all(pages.map((p) => p.waitForFunction(async () => {
    const rows = await s03.voice.diagnostics();
    return rows.length === 7 && rows.every((r) => r.sentAt > 0 && r.receivedAt > 0 && r.received > 0);
  }, null, { polling: 1000, timeout: 30000 })));
  const cdp = await browser.newBrowserCDPSession();
  const cpuBefore = (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const before = await Promise.all(pages.map((p) => p.evaluate(() => s03.voice.diagnostics()))), start = Date.now();
  await new Promise((r) => setTimeout(r, 8000));
  const after = await Promise.all(pages.map((p) => p.evaluate(() => s03.voice.diagnostics()))), seconds = (Date.now() - start) / 1000;
  report.samples = { before, after };
  const cpuAfter = (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const browserCpuSeconds = cpuAfter.reduce((sum, p) => sum + Math.max(0, p.cpuTime - (cpuBefore.find((b) => b.id === p.id)?.cpuTime ?? p.cpuTime)), 0);
  let rssMiB;
  try { rssMiB = execFileSync('ps', ['-p', cpuAfter.map((p) => p.id).join(','), '-o', 'rss='], {encoding:'utf8'}).trim().split(/\s+/).reduce((s,v)=>s+Number(v),0)/1024; } catch {}
  report.resources = { browserCpuSeconds, cpuCoresAverage: browserCpuSeconds / seconds, browserRssMiB: rssMiB,
    scope: 'Chromium incl. 8 contexts, audio encoding/decoding, controls, ninth/version-rejection pages already closed; no 3D. Other streams/system load can affect timings.' };
  const bitrate = (row, previous, field, clock) => {
    const ms = row[clock] - previous[clock];
    assert(ms > 1000 && ms < (seconds + 10) * 1000, `Invalid ${clock} measurement interval: ${ms}`);
    return (row[field] - previous[field]) * 8 / ms;
  };
  report.voice = { seconds, pairs: 28, peers: after.map((rows, i) => ({
    connected: rows.length,
    uploadKbps: rows.reduce((s, r) => s + bitrate(r, before[i].find((b) => b.id === r.id), 'sent', 'sampledAt'), 0),
    downloadKbps: rows.reduce((s, r) => s + bitrate(r, before[i].find((b) => b.id === r.id), 'received', 'sampledAt'), 0),
    packetsLostDelta: rows.reduce((s, r) => s + r.packetsLost - before[i].find((b) => b.id === r.id).packetsLost, 0), maxBitrates: rows.map((r) => r.maxBitrates), paths: rows.map((r) => ({ localType: r.localType, remoteType: r.remoteType, protocol: r.protocol, relayProtocol: r.relayProtocol })) })) };
  assert(report.voice.peers.every((p) => p.uploadKbps > 0 && p.downloadKbps > 0));
  assert(report.voice.peers.every((p) => p.maxBitrates.every((b) => b.every((v) => v === 40000))));
  if (relay) assert(report.voice.peers.every((p) => p.paths.every((r) => r.localType === 'relay' && r.remoteType === 'relay')));
  report.checks.fakeMic28Pairs = true;
  console.log('Measured audio bandwidth');
  await host.evaluate(() => { s03.voice.setMuted(true); s03.voice.setDeafened(true); });
  assert(await host.evaluate(() => s03.voice.stream.getAudioTracks().every((t) => !t.enabled) && [...s03.voice.remotes.values()].every((r) => r.el.muted)));
  await host.evaluate(() => { s03.voice.setMuted(false); s03.voice.setDeafened(false); }); report.checks.muteDeafen = true;
  const switched = await host.evaluate(async () => { const ds = await s03.voice.devices(); const input = ds.find((d) => d.kind === 'audioinput'); return !!input && await s03.voice.setInputDevice(input.deviceId); });
  assert(switched); report.checks.inputReplacement = true;
  await host.evaluate(() => s03.voice.retry()); await mesh(pages, 8); report.checks.voiceRetry = true;
  console.log('Mute/device/retry checks passed');
  const hostId = await host.evaluate(() => s03.net.id);
  await host.evaluate(() => s03.net.peer.disconnect());
  await host.waitForFunction(() => !s03.net.peer.disconnected && s03.statuses.some((s) => s.phase === 'reconnecting-signaling'));
  assert.equal(await host.evaluate(() => s03.net.id), hostId); await mesh(pages, 8); report.checks.signalingReconnect = true;
  const leaving = pages.pop(), id = await leaving.evaluate(() => s03.net.id);
  await leaving.evaluate(() => s03.close()); await leaving.context().close();
  await waitAll(pages, (gone) => s03.roster.length === 7 && !s03.voice.ids.has(gone), id); await mesh(pages, 7);
  const replacement = await tab(); await replacement.evaluate((c) => s03.open(c), code); pages.push(replacement);
  await waitAll(pages, () => s03.roster.length === 8); await mesh(pages, 8); report.checks.leaveRejoin = true;
  await host.evaluate(() => { s03.net.locked = true; }); await host.evaluate(() => s03.net.lockWrite);
  const late = await tab(); const locked = await late.evaluate(async (c) => { try { await s03.open(c); } catch (e) { return e.message; } }, code);
  assert.equal(locked, 'room-started'); await late.context().close();
  await host.evaluate(() => { s03.net.locked = false; }); await host.evaluate(() => s03.net.lockWrite); report.checks.lateJoinBlocked = true;
  // Admission is locked, but a previously admitted identity may resume its link.
  await host.evaluate(() => { s03.net.locked = true; }); await host.evaluate(() => s03.net.lockWrite);
  const retainedId = await clients[0].evaluate(() => s03.net.id);
  await clients[0].evaluate(() => s03.net.hostConn.close());
  await clients[0].waitForFunction(() => s03.net.hostConn?.open && s03.statuses.some((s) => s.resumed));
  assert.equal(await clients[0].evaluate(() => s03.net.id), retainedId);
  await waitAll(pages, () => s03.roster.length === 8); report.checks.lockedDataReconnect = true;
  // Accelerate credential refresh, never modify a provider credential or expiry.
  await host.evaluate(() => s03.net.refreshIce(true));
  await waitAll(pages.slice(1), () => s03.net.hostConn?.open && s03.statuses.some((s) => s.resumed));
  await mesh(pages, 8); report.checks.iceRotationWithIdentityPreserved = true;
  const autoplay = await host.evaluate(async () => {
    const r = [...s03.voice.remotes.values()][0], original = r.el.play.bind(r.el);
    r.el.play = () => Promise.reject(new DOMException('fixture block', 'NotAllowedError')); r.blocked = true;
    const blocked = !(await s03.voice.retryPlayback()) && s03.voice.status().playbackBlocked;
    r.el.play = original; return blocked && await s03.voice.retryPlayback();
  });
  assert(autoplay); report.checks.autoplayRecoveryFixture = true;
  report.network = await host.evaluate(() => s03.net.diagnostics());
  if (relay) assert(report.network.links.every((r) => r.localType === 'relay' && r.remoteType === 'relay'));
  await host.screenshot({ path: 'raw/verification/s03-network-controls.png' });
  // Release the pilot's single room before permission fixtures create another.
  // No migration: clients either recover the same host or close after timeout.
  await host.evaluate(() => s03.close());
  await waitAll(pages.slice(1), () => s03.net.closed, null, 30000); report.checks.hostLoss = true;
  await Promise.all(pages.slice(1).map((p) => p.evaluate(() => s03.close())));
  // User-denied permissions: use a new context and an explicit browser denial.
  const denied = await tab([]); await denied.context().grantPermissions([]);
  await denied.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('fixture denial', 'NotAllowedError'); }; });
  const denyCode = await denied.evaluate(() => s03.open());
  await denied.getByRole('button', { name: 'Bật / thử lại mic', exact: true }).click();
  assert.equal(await denied.evaluate(() => s03.voice.status().error), 'permission-denied');
  // Lifecycle race fixture: permission result arrives after leaving.
  const closedDuringPrompt = await denied.evaluate(async () => {
    const realStream = s03.voice.silentStream().clone();
    let release; navigator.mediaDevices.getUserMedia = () => new Promise((r) => { release = r; });
    const pending = s03.voice.enableMic(); s03.voice.close(); release(realStream);
    return !(await pending) && realStream.getTracks().every((t) => t.readyState === 'ended');
  });
  assert(closedDuringPrompt); report.checks.denialAndCloseDuringPromptFixture = true;
  await denied.evaluate(() => s03.close()); await denied.context().close();
  await new Promise((r) => setTimeout(r, 600));
  if (!process.env.S03_SERVICE_URL) assert.deepEqual(service.counts(), { rooms: 0, members: 0 });
  report.checks.teardown = true; assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = error.stack; console.error(error); process.exitCode = 1;
  report.failureStates = await Promise.all(pages.map((p) => p.evaluate(() => ({
    roster: s03.roster.length, statuses: s03.statuses, voice: s03.voice?.status(),
    calls: [...(s03.voice?.remotes || [])].map(([id,r]) => ({ id, state:r.call.peerConnection?.connectionState, ice:r.call.peerConnection?.iceConnectionState, stream:!!r.el })),
  })).catch(() => ({closed:true}))));
}
finally {
  clearTimeout(relayDeadline);
  await mkdir('raw/verification', { recursive: true });
  await writeFile(`raw/verification/s03-browser${report.relayOnly ? '-relay' : ''}${report.tls443Only ? '-tls443' : ''}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser?.close(); await vite?.close(); await service?.close();
  // PeerServer 1.0.2 owns two private timers with no public close API; this
  // standalone runner exits only after all browser/http/socket teardown above.
  process.exit(process.exitCode || 0);
}
