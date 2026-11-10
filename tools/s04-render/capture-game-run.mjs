// Default/--prepare performs no HTTP, server creation, browser import or GPU work.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAPTURE_GAME_PLAN as plan, requireCaptureGameGrant, validateFixturePlan, bounded, sha256,
  finalizeCaptureVideos, assessCaptureTrace } from './capture-game-policy.mjs';
import { installCaptureGameObserver } from './capture-game-observer.mjs';
import { PROFILE, startCaptureProfile } from './capture-game-profile.mjs';

const ownRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (!process.argv.includes('--run')) {
  console.log(JSON.stringify({ prepared: true, gpuLaunched: false, httpSent: false, serversStarted: false, plan,
    diagnostic: { enabledByDefault: false, durationMs: PROFILE.durationMs, maxBytes: PROFILE.maxBytes, fpsAcceptance: false },
    pending: ['root frozen source + new exact-SHA grant', 'S03 reviewed fixture JSON/SHA256, optional owned ICE adapter', 'real browser execution and manual video/face review'] }, null, 2));
  process.exit(0);
}
// Hard gate precedes Vite/Playwright imports, servers, output attempt allocation.
const sourceRef = requireCaptureGameGrant(process.env), sourceRoot = resolve(process.env.S04_CAPTURE_SOURCE_ROOT);
const profiling = process.env.S04_CAPTURE_PROFILE === '1';
if (process.env.S04_CAPTURE_PROFILE && !profiling) throw Error('S04_CAPTURE_PROFILE must be 1 or unset');
if (profiling && process.env.S04_CAPTURE_PROFILE_GRANT !== sourceRef) throw Error('Separate exact-source profile grant required');
const harnessNames = ['capture-game-run.mjs', 'capture-game-observer.mjs', 'capture-game-policy.mjs', 'capture-game-profile.mjs'];
const harnessGit = (...args) => execFileSync('git', args, { cwd: ownRoot, encoding: 'utf8', timeout: 1000 });
const harnessRef = harnessGit('rev-parse', 'HEAD').trim();
const harnessPaths = harnessNames.map(name => `tools/s04-render/${name}`);
function assertHarnessFrozen() {
  if (harnessGit('rev-parse', 'HEAD').trim() !== harnessRef) throw Error('Harness HEAD changed');
  harnessGit('ls-files', '--error-unmatch', '--', ...harnessPaths);
  harnessGit('diff', '--exit-code', 'HEAD', '--', ...harnessPaths);
}
assertHarnessFrozen();
const git = (...args) => execFileSync('git', args, { cwd: sourceRoot, encoding: 'utf8', timeout: 1000 });
function assertFrozen() {
  if (git('rev-parse', 'HEAD').trim() !== sourceRef) throw Error('Frozen source HEAD changed');
  git('diff', '--exit-code', 'HEAD', '--');
  if (git('ls-files', '--others', '--exclude-standard', '--', 'src', 'public', 'index.html', 'tools').trim()) throw Error('Untracked served source');
}
assertFrozen();
const fixtureBytes = await readFile(process.env.S04_CAPTURE_FIXTURE_PLAN);
if (sha256(fixtureBytes) !== process.env.S04_CAPTURE_FIXTURE_SHA256) throw Error('S03 fixture plan hash mismatch');
const fixture = JSON.parse(fixtureBytes), network = validateFixturePlan(fixture);
if (fixture.rotationResume) {
  const bytes = await readFile(resolve(sourceRoot, fixture.rotationResume.path));
  if (sha256(bytes) !== fixture.rotationResume.sha256) throw Error('S03 ICE adapter hash mismatch');
}
const out = resolve(process.env.S04_CAPTURE_OUT ?? `${ownRoot}/raw/verification/s04-capture-game-${sourceRef.slice(0, 8)}`);
for (const directory of ['src', 'public', 'tools']) if (out === resolve(sourceRoot, directory) || out.startsWith(resolve(sourceRoot, directory) + '/')) throw Error('Evidence must not write into served source');
await mkdir(out, { recursive: true });
await writeFile(resolve(out, 'ATTEMPT-STARTED'), 'One root-granted attempt; preserve failure artifacts.\n', { flag: 'wx' });
const files = git('ls-files', '-z', 'src', 'public', 'index.html', 'package.json', 'package-lock.json', 'tools/s02-coop-v2', ...(fixture.rotationResume ? [fixture.rotationResume.path] : [])).split('\0').filter(Boolean);
const hashes = {};
for (const name of files) {
  const hash = createHash('sha256'); for await (const chunk of createReadStream(resolve(sourceRoot, name))) hash.update(chunk);
  hashes[name] = hash.digest('hex');
}
const report = { plan: { ...plan, sourceRef, launchAuthorized: true }, sourceRef, sourceHashes: hashes, fixturePlanSha256: sha256(fixtureBytes),
  harnessCommit: harnessRef, harnessHashes: {}, startedAt: new Date().toISOString(), gpuLaunched: false, structuralPassed: false,
  visualReviewRequired: true, audioRecorded: false, trustedPublicPointerLockAcceptance: false,
  errors: [], screenshots: [], ice: { requested: !!fixture.rotationResume, status: 'not-run' }, cleanup: {} };
report.profile = { requested: profiling, status: profiling ? 'waiting-for-gait' : 'disabled', fpsAcceptance: false };
report.nodeGuards = [];
for (const name of harnessNames) report.harnessHashes[name] = sha256(await readFile(new URL(name, import.meta.url)));
let vite, server, browser, iceHandle, scenarioStart, deadline, profile;
const contexts = [], pages = [], videos = [], shotKeys = new Set();
const remaining = (max = 10000) => {
  const left = deadline - Date.now(); if (!(left > 0)) throw Error('180-second scenario deadline'); return Math.min(max, left);
};
const evaluate = (page, fn, argument) => bounded(page.evaluate(fn, argument), remaining(), 'browser observation');
const save = () => writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
try {
  const { createServer } = await import('vite');
  vite = await createServer({ root: sourceRoot, configFile: false, envFile: false, logLevel: 'error',
    cacheDir: resolve(out, 'vite-cache'), define: { 'import.meta.env.VITE_NETWORK_URL': JSON.stringify(network.serviceUrl) },
    server: { host: '127.0.0.1', port: network.port, strictPort: true, hmr: false } });
  await vite.listen();
  // Fixture service/process/credentials/rotation belong to S03; no Net monkeypatch.
  const { chromium } = await import('playwright');
  scenarioStart = Date.now(); deadline = scenarioStart + plan.scenarioMs;
  server = await chromium.launchServer({ headless: true, timeout: remaining(15000), args: [
    '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  ] });
  report.gpuLaunched = true;
  browser = await chromium.connect(server.wsEndpoint(), { timeout: remaining(10000) });
  for (let i = 0; i < 2; i++) {
    const context = await browser.newContext({ viewport: plan.viewport, deviceScaleFactor: 1, permissions: [],
      serviceWorkers: 'block', recordVideo: { dir: resolve(out, 'recording-temporary'), size: plan.viewport } });
    contexts.push(context);
    const page = await context.newPage(); pages.push(page); videos.push(page.video());
    page.on('pageerror', error => { if (report.errors.length < 100) report.errors.push({ actor: i, kind: 'pageerror', message: error.message.slice(0, 500) }); });
    page.on('console', message => { if (message.type() === 'error' && report.errors.length < 100) report.errors.push({ actor: i, kind: 'console-error', message: message.text().slice(0, 500) }); });
    await page.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low', fps: 30, analog: 'light', vol: .5, ambVol: .6 })));
  }
  await Promise.all(pages.map(async page => {
    await page.goto(network.origin, { waitUntil: 'domcontentloaded', timeout: remaining(30000) });
    await page.locator('#title.show').waitFor({ timeout: remaining(30000) });
  }));
  report.nativeRenderers = await Promise.all(pages.map(page => evaluate(page, () => {
    const renderer = window.__cnd?.post?.renderer, gl = renderer?.getContext(), debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? { renderer: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      vendor: gl.getParameter(debug ? debug.UNMASKED_VENDOR_WEBGL : gl.VENDOR), version: gl.getParameter(gl.VERSION), lost: gl.isContextLost() } : null;
  })));
  if (report.nativeRenderers.some(g => !g || g.lost || !/Metal/i.test(g.renderer) || /SwiftShader|llvmpipe|software/i.test(g.renderer))) throw Error('Native Metal not confirmed on both existing renderer contexts');
  await pages[0].locator('#name').fill('S04 Host', { timeout: remaining() });
  await pages[0].locator('#btn-host').click({ timeout: remaining() });
  await pages[0].locator('#lobby.show').waitFor({ timeout: remaining(15000) });
  const code = (await pages[0].locator('#lobby-code').textContent({ timeout: remaining() })).trim();
  await pages[1].locator('#name').fill('S04 Guest', { timeout: remaining() });
  await pages[1].locator('#code').fill(code, { timeout: remaining() });
  await pages[1].locator('#btn-join').click({ timeout: remaining() });
  await pages[0].waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: remaining(15000) });
  await pages[0].locator('#btn-start').click({ timeout: remaining() });
  await Promise.all(pages.map(page => page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: remaining(35000) })));
  report.roles = await Promise.all(pages.map((page, i) => evaluate(page, installCaptureGameObserver, { role: i === 0 ? 'host' : 'guest', profile: profiling })));
  if (report.roles[0].roundId !== report.roles[1].roundId) throw Error('Two actual Games have different rounds');
  if (fixture.rotationResume) {
    const adapter = await import(pathToFileURL(resolve(sourceRoot, fixture.rotationResume.path)).href);
    if (typeof adapter.startCaptureCase !== 'function') throw Error('S03 adapter startCaptureCase API missing');
    iceHandle = await bounded(adapter.startCaptureCase({ pages, contexts, deadlineEpochMs: deadline, fixture }), remaining(), 'S03 ICE case start');
    if (typeof iceHandle?.finish !== 'function' || typeof iceHandle?.close !== 'function') throw Error('S03 ICE adapter must supply finish()/close()');
    report.ice.status = 'running-S03-owned-case';
  }
  let frozenCheckAt = 0;
  while (Date.now() < deadline) {
    if (Date.now() - frozenCheckAt > 5000) {
      const epochMs = Date.now(), start = performance.now(); assertFrozen(); assertHarnessFrozen();
      report.nodeGuards.push({ epochMs, durationMs: performance.now() - start }); frozenCheckAt = Date.now();
    }
    const rows = await Promise.all(pages.map(page => evaluate(page, () => window.__s04CaptureGame.status())));
    report.latest = rows;
    if (profiling && !profile && rows[1].latest?.gaitObserving) {
      const session = await bounded(contexts[1].newCDPSession(pages[1]), remaining(1500), 'profile session');
      profile = await startCaptureProfile(session, resolve(out, 'diagnostic-trace.json'));
      report.profile = profile.report;
      report.profile.clock = await evaluate(pages[1], () => {
        const perfMs = performance.now(), mark = `s04-profile-clock:${perfMs.toFixed(3)}`;
        performance.mark(mark); performance.clearMarks(mark);
        return { perfMs, epochMs: Date.now(), mark, actorId: window.__cnd.game.myId };
      });
    }
    if (report.errors.length || rows.some(r => r.stopReason && r.stopReason !== 'terminal')) throw Error('Game/controller/browser failure; preserve attempt');
    await Promise.all(rows.map(async (row, i) => {
      for (const e of row.events.filter(e => e.kind === 'face-start' || e.kind === 'end-panel')) {
        const key = `${i}:${e.kind}:${e.eventId ?? ''}`; if (shotKeys.has(key)) continue;
        // Only call this a face screenshot while the corresponding reveal is active.
        if (e.kind === 'face-start' && !row.latest.faceActive) continue;
        if (e.kind === 'face-start' && [...row.latest.lifeEvents].reverse().find(l => l.actorId === row.id && l.reason === 'ghost_capture')?.eventId !== e.eventId) continue;
        shotKeys.add(key);
        const name = `${i === 0 ? 'host' : 'guest'}-${e.kind}-${shotKeys.size}.png`;
        await pages[i].screenshot({ path: resolve(out, name), timeout: remaining(3000) });
        report.screenshots.push({ name, actorId: row.id, eventId: e.eventId ?? null, kind: e.kind, epochMs: Date.now() });
      }
    }));
    if (rows.every(r => r.latest?.endVisible)) break;
    await new Promise(resolve => setTimeout(resolve, Math.min(80, remaining(80))));
  }
  report.traces = await Promise.all(pages.map(page => evaluate(page, () => window.__s04CaptureGame.export())));
  report.assessment = assessCaptureTrace(report.traces);
  if (iceHandle) { report.ice.result = await bounded(iceHandle.finish(), remaining(), 'S03 ICE results'); report.ice.status = report.ice.result?.passed ? 'passed' : 'failed'; }
  report.structuralPassed = report.assessment.structuralPassed && (!fixture.rotationResume || report.ice.status === 'passed');
  if (!report.structuralPassed) throw Error('Capture structural assertions failed');
} catch (error) {
  report.failure = { message: String(error.message).slice(0, 1500), epochMs: Date.now() }; report.structuralPassed = false;
  // Read-only failure evidence, then stop controllers before independent cleanup.
  report.traces ??= await Promise.all(pages.map(page => bounded(page.evaluate(() => window.__s04CaptureGame?.export() ?? null), 500, 'failure trace').catch(() => null)));
} finally {
  report.scenarioWallMs = scenarioStart ? Date.now() - scenarioStart : 0;
  const cleanupStart = Date.now();
  await Promise.all(pages.map(page => bounded(page.evaluate(() => window.__s04CaptureGame?.stop()), 500, 'controller stop').catch(() => {})));
  // Trace drain overlaps UI quit, finishes before contexts/browser close. It is
  // never downloaded during the sensory window.
  const profileFinished = profile?.finish();
  const uiQuit = await Promise.all(pages.map(page => bounded((async () => {
    try {
      if (await page.locator('#end.show').isVisible()) await page.locator('#btn-end-menu').click({ timeout: 1000 });
      else if (await page.locator('body.ingame').count()) {
        await page.keyboard.press('Escape', { timeout: 500 });
        await page.locator('#pause.show').waitFor({ timeout: 500 });
        await page.locator('#btn-quit').click({ timeout: 500 });
      } else if (await page.locator('#lobby.show').isVisible()) await page.locator('#btn-leave').click({ timeout: 500 });
      return await page.locator('#title.show').isVisible();
    } catch { return false; }
  })(), 3000, 'UI quit').catch(() => false)));
  if (iceHandle?.close) await bounded(Promise.resolve().then(() => iceHandle.close()), 1000, 'S03 ICE case cleanup').catch(error => { report.ice.cleanupError = error.message; });
  if (profileFinished) report.profile = await profileFinished;
  report.cleanup = await finalizeCaptureVideos({ contexts, videos, server, out });
  report.cleanup.uiReturnedToTitle = uiQuit;
  for (const video of report.cleanup.videos) if (video.saved) {
    try {
      const body = await readFile(video.path); video.bytes = body.length; video.sha256 = sha256(body);
      if (!body.length) throw Error('empty finalized video');
    } catch (error) { video.saved = false; video.error = error.message; }
  }
  if (vite) report.cleanup.viteClosed = await bounded(vite.close(), 3000, 'Vite close').then(() => true, () => false);
  try { assertFrozen(); report.sourceStillFrozen = true; } catch { report.sourceStillFrozen = false; }
  try { assertHarnessFrozen(); report.harnessStillFrozen = true; } catch { report.harnessStillFrozen = false; }
  report.cleanup.wallMs = Date.now() - cleanupStart;
  if (report.scenarioWallMs > plan.scenarioMs || report.cleanup.wallMs > plan.cleanupMs || !report.cleanup.serverExited ||
      report.cleanup.contextsClosed.length !== 2 || !report.cleanup.contextsClosed.every(Boolean) || report.cleanup.videos.length !== 2 ||
      !report.cleanup.videos.every(v => v.saved) || !report.cleanup.viteClosed || !report.sourceStillFrozen || !report.harnessStillFrozen) report.structuralPassed = false;
  report.finishedAt = new Date().toISOString();
  await save();
  await writeFile(resolve(out, 'GPU-DONE.json'), JSON.stringify({ status: (!server || report.cleanup.serverExited) && (!vite || report.cleanup.viteClosed) ? 'released' : 'cleanup-required',
    sourceRef, structuralPassed: report.structuralPassed, visualReviewRequired: true, cleanup: report.cleanup }, null, 2) + '\n');
  console.log(JSON.stringify({ out, structuralPassed: report.structuralPassed, failure: report.failure, scenarioWallMs: report.scenarioWallMs,
    cleanup: report.cleanup, visualReviewRequired: true, audioRecorded: false }));
  if (!report.structuralPassed) process.exitCode = 1;
}
