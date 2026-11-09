// C4 actual-Game browser pass: capture, natural ICE rotation, resume and final life.
// PREPARED ONLY. Never executed by C4, which holds no GPU slot. Default mode opens
// no browser, server or HTTP connection. --run is refused without an exact-SHA grant.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { C4_BROWSER_PLAN as plan, requireBrowserGrant, validateBrowserFixture, assessBrowserTrace } from './c4-browser-policy.mjs';

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
if (!process.argv.includes('--run')) {
  console.log(JSON.stringify({ prepared: true, executed: false, gpuLaunched: false, serversStarted: false, plan,
    pending: ['exact-SHA GPU grant from root', 'S03-owned loopback service with TURN TTL 120 s and reviewed fixture JSON', 'one native two-context attempt', 'human review of continuous video and of audio'] }, null, 2));
  process.exit(0);
}

const sourceRef = requireBrowserGrant(process.env), sourceRoot = resolve(process.env.C4_BROWSER_SOURCE_ROOT), out = resolve(process.env.C4_BROWSER_OUT);
const git = (...args) => execFileSync('git', args, { cwd: sourceRoot, encoding: 'utf8' });
function assertFrozen() {
  if (git('rev-parse', 'HEAD').trim() !== sourceRef) throw Error('Source HEAD changed');
  git('diff', '--exit-code', 'HEAD', '--');
}
assertFrozen();
if (out.startsWith(`${sourceRoot}/`)) throw Error('Evidence must be written outside the served source');
const fixtureBytes = await readFile(process.env.C4_BROWSER_FIXTURE);
if (sha256(fixtureBytes) !== process.env.C4_BROWSER_FIXTURE_SHA256) throw Error('Fixture hash mismatch');
const network = validateBrowserFixture(JSON.parse(fixtureBytes));
await mkdir(out, { recursive: true });
await writeFile(resolve(out, 'ATTEMPT-STARTED'), 'One granted attempt; preserve all artifacts.\n', { flag: 'wx' });

// Runs in the page after the S04 observer is installed. Observation only.
function installReconnectTracker() {
  const g = window.__cnd.game, net = g.net;
  const data = { gameInstanceStable: true, leftRound: false, captureCueCount: 0, transport: [], lastStatus: null };
  net.on('transport', (event) => { if (data.transport.length < 256) data.transport.push(event); });
  net.on('status', (state) => { data.lastStatus = state.phase; });
  setInterval(() => {
    if (window.__cnd.game !== g) data.gameInstanceStable = false;
    if (document.querySelector('#title.show, #lobby.show')) data.leftRound = true;
    data.captureCueCount = Math.max(data.captureCueCount, g.audio.atmosphere.diagnostics().captureCount);
  }, 100);
  window.__c4 = data;
}

const report = { plan: { ...plan, sourceRef }, sourceRef, fixtureSha256: sha256(fixtureBytes), startedAt: new Date().toISOString(), gpuLaunched: false, errors: [], cleanup: {} };
const save = () => writeFile(resolve(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
let vite, server, browser, deadline;
const contexts = [], pages = [], videos = [];
const left = (max = 10000) => { const ms = deadline - Date.now(); if (ms <= 0) throw Error('scenario deadline'); return Math.min(max, ms); };
try {
  const { createServer } = await import('vite');
  vite = await createServer({ root: sourceRoot, configFile: false, envFile: false, logLevel: 'error', cacheDir: resolve(out, 'vite-cache'),
    define: { 'import.meta.env.VITE_NETWORK_URL': JSON.stringify(network.serviceUrl) }, server: { host: '127.0.0.1', port: network.port, strictPort: true, hmr: false } });
  await vite.listen();
  const { chromium } = await import('playwright');
  const { installCaptureGameObserver } = await import(resolve(sourceRoot, 'tools/s04-render/capture-game-observer.mjs'));
  deadline = Date.now() + plan.scenarioMs;
  server = await chromium.launchServer({ headless: true, timeout: left(15000), args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  report.gpuLaunched = true;
  browser = await chromium.connect(server.wsEndpoint(), { timeout: left() });
  for (let i = 0; i < plan.contexts; i++) {
    const context = await browser.newContext({ viewport: plan.viewport, deviceScaleFactor: 1, serviceWorkers: 'block', recordVideo: { dir: resolve(out, 'recording-temporary'), size: plan.viewport } });
    contexts.push(context);
    const page = await context.newPage(); pages.push(page); videos.push(page.video());
    page.on('pageerror', (error) => report.errors.push({ actor: i, kind: 'pageerror', message: error.message.slice(0, 500) }));
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ actor: i, kind: 'console', message: m.text().slice(0, 500) }); });
    await page.addInitScript(({ quality, fps }) => localStorage.setItem('cnd.settings', JSON.stringify({ quality, fps, analog: 'light', vol: 0.5, ambVol: 0.6 })), plan);
  }
  await Promise.all(pages.map(async (page) => { await page.goto(network.origin, { timeout: left(30000) }); await page.locator('#title.show').waitFor({ timeout: left(30000) }); }));
  await pages[0].locator('#name').fill('C4 Host'); await pages[0].locator('#btn-host').click(); await pages[0].locator('#lobby.show').waitFor({ timeout: left(15000) });
  const code = (await pages[0].locator('#lobby-code').textContent()).trim();
  await pages[1].locator('#name').fill('C4 Guest'); await pages[1].locator('#code').fill(code); await pages[1].locator('#btn-join').click();
  await pages[0].waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: left(15000) });
  report.startedAtMs = Date.now();
  await pages[0].locator('#btn-start').click();
  await Promise.all(pages.map((page) => page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: left(35000) })));
  await Promise.all(pages.map((page, i) => page.evaluate(installCaptureGameObserver, { role: i === 0 ? 'host' : 'guest' })));
  await Promise.all(pages.map((page) => page.evaluate(installReconnectTracker)));
  while (Date.now() < deadline) {
    const rows = await Promise.all(pages.map((page) => page.evaluate(() => window.__s04CaptureGame.status())));
    report.latest = rows;
    if (report.errors.length || rows.every((row) => row.stopReason)) break;
    await new Promise((done) => setTimeout(done, 500));
  }
  assertFrozen();
  const read = (page) => page.evaluate(() => ({ ...window.__c4, ...window.__s04CaptureGame.status() }));
  const [host, guest] = await Promise.all(pages.map(read));
  report.traces = { host, guest };
  report.assessment = assessBrowserTrace({ host: { ...host, errors: report.errors.filter((e) => e.actor === 0) }, guest: { ...guest, errors: report.errors.filter((e) => e.actor === 1) }, startedAtMs: report.startedAtMs });
} catch (error) {
  report.errors.push({ kind: 'runner', message: String(error.message).slice(0, 500) });
} finally {
  // Same ordering PR50 established: close contexts, save while the server lives, then stop it.
  for (const context of contexts) await context.close().catch((e) => { report.cleanup.context = e.message; });
  for (const [i, video] of videos.entries()) await video.saveAs(resolve(out, `${i === 0 ? 'host' : 'guest'}-continuous.webm`)).catch((e) => { report.cleanup[`video${i}`] = e.message; });
  await browser?.close().catch(() => {});
  await server?.close().catch(() => {});
  await vite?.close().catch(() => {});
  await save();
}
process.exit(report.assessment?.structuralPassed === true ? 0 : 1);
