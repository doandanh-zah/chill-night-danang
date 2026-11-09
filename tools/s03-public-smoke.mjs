// Public-host-only acceptance. Never substitutes a local Node server or loads
// the game/GPU benchmark. Provider credentials and SDP remain in browser memory.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer as createVite } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const target = new URL(process.env.S03_SERVICE_URL || 'https://missing.invalid');
if (target.protocol !== 'https:' || !/^chillnight-network-test(?:-[a-z0-9-]+)?\.onrender\.com$/.test(target.hostname) || target.username || target.password || target.search || target.pathname !== '/') throw new Error('Set the authorized chillnight-network-test*.onrender.com TEST origin');
const count = Number(process.env.S03_PLAYERS || 2);
if (![2, 8].includes(count)) throw new Error('S03_PLAYERS must be 2 or 8');
const report = { date: new Date().toISOString(), target: target.origin, players: count,
  scope: 'Public HTTPS/WSS admission + existing managed TURN; one machine, fake microphones, no gameplay/physical-Wi-Fi claim',
  relayOnly: true, maxDurationSeconds: 165, maxSampledTransportBytes: 32 * 1024 * 1024,
  idleStateBeforeTest: 'unknown; no health request is sent before the host browser readiness probe', checks: {}, errors: [] };
let browser, vite, deadline, meter, measuring = false;
const pages = [];
async function accounting() {
  const totals = await Promise.all(pages.map((p) => p.evaluate(async () => {
    let bytes = 0;
    for (const entry of window.__s03Pcs || []) {
      try {
        const stats = await entry.pc.getStats();
        for (const s of stats.values()) if (s.type === 'candidate-pair') {
          const old = entry.pairs.get(s.id) || { sent: 0, received: 0 };
          entry.pairs.set(s.id, { sent: Math.max(old.sent, s.bytesSent || 0), received: Math.max(old.received, s.bytesReceived || 0) });
        }
      } catch {} // Closed PCs keep their last observed counters, not zero.
      for (const s of entry.pairs.values()) bytes += s.sent + s.received;
    }
    return bytes;
  }).catch(() => 0)));
  report.sampledTransportBytes = Math.max(report.sampledTransportBytes || 0, totals.reduce((a, b) => a + b, 0));
  if (report.sampledTransportBytes >= report.maxSampledTransportBytes) { report.volumeLimitReached = true; await browser.close(); throw new Error('Public smoke volume limit reached'); }
}
try {
  vite = await createVite({ configFile: false, root: process.cwd(), cacheDir: `raw/verification/s03-public-cache-${process.pid}`,
    server: { host: '127.0.0.1', port: 5193, strictPort: true, hmr: false }, optimizeDeps: { include: ['peerjs'] }, logLevel: 'error' }); await vite.listen();
  browser = await chromium.launch({ headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  deadline = setTimeout(() => { report.deadlineReached = true; browser.close(); }, report.maxDurationSeconds * 1000);
  meter = setInterval(async () => {
    if (measuring) return; measuring = true;
    try { await accounting(); } catch { report.volumeLimitReached = true; } finally { measuring = false; }
  }, 1000);
  async function tab() {
    const context = await browser.newContext({ permissions: ['microphone'] });
    await context.addInitScript(() => {
      const Original = window.RTCPeerConnection; window.__s03Pcs = [];
      window.RTCPeerConnection = class extends Original { constructor(...args) { super(...args); window.__s03Pcs.push({ pc: this, pairs: new Map() }); } };
    });
    const page = await context.newPage(); pages.push(page);
    page.on('pageerror', (e) => report.errors.push(e.message));
    await page.goto(`http://127.0.0.1:5193/tools/s03-network.html?service=${encodeURIComponent(target.origin)}&relay=true`);
    await page.waitForFunction(() => !!window.s03); return page;
  }
  const host = await tab();
  const started = Date.now(); const code = await host.evaluate(() => s03.open());
  report.hostReadyAndAdmissionMs = Date.now() - started;
  report.warmup = await host.evaluate(() => s03.statuses.filter((s) => ['warming-service', 'service-ready'].includes(s.phase)));
  console.log('Public host admitted after ms:', report.hostReadyAndAdmissionMs);
  const guests = await Promise.all(Array.from({ length: count - 1 }, tab));
  await Promise.all(guests.map((p) => p.evaluate((c) => s03.open(c), code)));
  await Promise.all(pages.map((p) => p.waitForFunction((n) => s03.roster.length === n && s03.voice.remotes.size === n - 1 &&
    [...s03.voice.remotes.values()].every((r) => r.el && r.call.peerConnection?.connectionState === 'connected'), count, { timeout: 45000 })));
  report.checks.publicAdmissionAndWss = true;
  await Promise.all(guests.map((p, i) => p.evaluate((n) => s03.net.send({ t: 'fixture', n }), i)));
  await Promise.all(guests.map((p) => p.waitForFunction((n) => s03.messages.filter((m) => m.msg.t === 'echo').length === n, count - 1)));
  report.checks.starRoundTrip = true;
  for (const page of pages) await page.getByRole('button', { name: 'Bật / thử lại mic', exact: true }).click();
  await Promise.all(pages.map((p) => p.waitForFunction(async (n) => {
    const rows = await s03.voice.diagnostics(); return rows.length === n - 1 && rows.every((r) => r.received > 0 && r.sent > 0);
  }, count, { polling: 1000, timeout: 20000 })));
  const before = await Promise.all(pages.map((p) => p.evaluate(() => s03.voice.diagnostics())));
  await new Promise((r) => setTimeout(r, 5000));
  const after = await Promise.all(pages.map((p) => p.evaluate(() => s03.voice.diagnostics())));
  report.voice = after.map((rows, i) => ({ connected: rows.length, paths: rows.map(({ localType, remoteType, relayProtocol }) => ({ localType, remoteType, relayProtocol })),
    sentDelta: rows.reduce((s, r) => s + r.sent - before[i].find((b) => b.id === r.id).sent, 0),
    receivedDelta: rows.reduce((s, r) => s + r.received - before[i].find((b) => b.id === r.id).received, 0) }));
  assert(report.voice.every((p) => p.connected === count - 1 && p.sentDelta > 0 && p.receivedDelta > 0 && p.paths.every((r) => r.localType === 'relay' && r.remoteType === 'relay')));
  report.voicePairs = count * (count - 1) / 2; report.checks.forcedRelayVoice = true;
  const net = await host.evaluate(() => s03.net.diagnostics());
  report.dataPaths = net.links.map(({ localType, remoteType, relayProtocol }) => ({ localType, remoteType, relayProtocol }));
  assert.equal(report.dataPaths.length, count - 1); assert(report.dataPaths.every((r) => r.localType === 'relay' && r.remoteType === 'relay')); report.checks.forcedRelayData = true;
  for (const [path, key] of [['/healthz', 'health'], ['/readyz', 'readiness']]) {
    const res = await fetch(target.origin + path, { headers: { Origin: 'http://127.0.0.1:5193' }, signal: AbortSignal.timeout(10000) });
    assert(res.ok); report[key] = await res.json();
  }
  await accounting(); assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) { report.failure = error.stack; process.exitCode = 1; }
finally {
  clearTimeout(deadline); clearInterval(meter);
  await Promise.all(pages.map((p) => p.evaluate(() => s03.close()).catch(() => {})));
  await new Promise((r) => setTimeout(r, 700));
  await browser?.close(); await vite?.close();
  await mkdir('raw/verification', { recursive: true });
  await writeFile(`raw/verification/s03-public-${count}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
