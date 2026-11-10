// One bounded actual-Game attempt. Takes every browser, server and source dependency
// as an argument and imports none, so loading this file cannot launch anything.
// c4-browser-reconnect.mjs is the only caller that supplies the real ones, after the
// exact-SHA grant. Every external await goes through a budget.
import { mkdir, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { assessBrowserTrace } from './c4-browser-policy.mjs';
import { createBudget, createOwnedProcesses, isDeadline } from './lib/c4-deadline.mjs';

// Page functions below are serialized by Playwright and must stay self-contained.
export function installReconnectTracker() {
  const g = window.__cnd.game, net = g.net;
  const data = { gameInstanceStable: true, leftRound: false, captureCueCount: 0, transport: [], lastStatus: null, presentationGaps: [] };
  let dataGap = null, backgroundGap = null;
  const open = (kind, silentEvidence) => {
    const gap = { kind, fromMs: Date.now(), toMs: null, silentEvidence };
    if (data.presentationGaps.length < 64) data.presentationGaps.push(gap);
    return gap;
  };
  const sampleDataGap = () => { if (dataGap && g.lifePresentationNeedsPrime === true) dataGap.silentEvidence = 'needs-prime-observed'; };
  // Same rule Main applies: a real gap has a closed current link. A make-before-break
  // rotation keeps delivering live snapshots and is deliberately not recorded here.
  const markDataGap = () => { if (!dataGap) dataGap = open('data-gap', null); sampleDataGap(); };
  net.on('transport', (event) => {
    if (data.transport.length < 256) data.transport.push(event);
    if (!net.isHost && event.reason === 'data-channel-closed' && net.hostConn?.open === false) markDataGap();
  });
  net.on('status', (state) => {
    data.lastStatus = state.phase;
    if (net.isHost) return;
    if (state.phase === 'reconnecting-data' && net.hostConn?.open === false) markDataGap();
    if (state.phase === 'joined' && state.resumed === true && dataGap) { sampleDataGap(); dataGap.toMs = Date.now(); dataGap = null; }
  });
  const onVisibility = () => {
    if (document.hidden) { if (!backgroundGap) backgroundGap = open('background', 'document-hidden'); }
    else if (backgroundGap) { backgroundGap.toMs = Date.now(); backgroundGap = null; }
  };
  document.addEventListener('visibilitychange', onVisibility);
  onVisibility();
  const tick = () => {
    if (window.__cnd.game !== g) data.gameInstanceStable = false;
    if (document.querySelector('#title.show, #lobby.show')) data.leftRound = true;
    data.captureCueCount = Math.max(data.captureCueCount, g.audio.atmosphere.diagnostics().captureCount);
    sampleDataGap();
  };
  setInterval(tick, 100);
  tick();
  window.__c4 = data;
}
export function readPassStatus() { return window.__s04CaptureGame.status(); }
// status() keeps only the last 16 events, which would drop early captures' faces.
export function readPassTrace() {
  const data = window.__s04CaptureGame.export();
  return { ...window.__c4, id: data.id, role: data.role, roundId: data.roundId, latest: data.latest, events: data.events, stopReason: data.stopReason };
}

const ROLES = ['host', 'guest'];

export async function runBrowserPass({ plan, sourceRef, sourceRoot, out, network, fixtureSha256, assertFrozen, loadVite, loadPlaywright, loadObserver, limits: overrides = {}, createOwned = createOwnedProcesses }) {
  const limits = { scenarioMs: plan.scenarioMs, cleanupMs: plan.cleanupMs, ...plan.stepLimits, ...overrides };
  const report = { plan: { ...plan, sourceRef }, sourceRef, fixtureSha256, startedAt: new Date().toISOString(), gpuLaunched: false, phase: 'init', outcome: 'running', errors: [], cleanup: {}, timing: { scenarioBudgetMs: limits.scenarioMs, cleanupBudgetMs: limits.cleanupMs } };
  await mkdir(out, { recursive: true });
  await writeFile(resolve(out, 'ATTEMPT-STARTED'), 'One granted attempt; preserve all artifacts.\n', { flag: 'wx' });

  let saves = Promise.resolve(), saveIndex = 0;
  // Atomic, so a kill during a write can never leave a truncated report.json.
  const save = () => {
    saves = saves.catch(() => {}).then(async () => {
      const temporary = resolve(out, `report.json.tmp-${saveIndex++}`);
      await writeFile(temporary, `${JSON.stringify(report, null, 2)}\n`);
      await rename(temporary, resolve(out, 'report.json'));
    });
    return saves;
  };

  const owned = createOwned();
  const contexts = [], pages = [], videos = [];
  let vite, server, browser;
  const startedMs = Date.now();
  const scenario = createBudget('scenario', limits.scenarioMs);
  const step = (label, fn, maxMs) => scenario.guard(label, fn, maxMs);
  const persist = () => scenario.guard('persist', save, limits.reportMs).catch((error) => { report.cleanup.persist = error.message; });
  const phase = async (name) => { report.phase = name; await persist(); };
  const each = (label, fn, maxMs) => Promise.all(pages.map((page, i) => step(`${label}:${ROLES[i]}`, () => fn(page, i), maxMs)));

  async function runScenario() {
    await phase('vite');
    const { createServer } = await step('import-vite', loadVite);
    vite = await step('vite-create', () => createServer({ root: sourceRoot, configFile: false, envFile: false, logLevel: 'error', cacheDir: resolve(out, 'vite-cache'),
      define: { 'import.meta.env.VITE_NETWORK_URL': JSON.stringify(network.serviceUrl) }, server: { host: '127.0.0.1', port: network.port, strictPort: true, hmr: false } }));
    await step('vite-listen', () => vite.listen());
    const { chromium } = await step('import-playwright', loadPlaywright);
    const { installCaptureGameObserver } = await step('import-observer', loadObserver);
    await phase('launch');
    server = await step('browser-launch', () => chromium.launchServer({ headless: true, timeout: Math.min(15000, scenario.remaining()), args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }), 15000);
    report.gpuLaunched = true;
    owned.adopt(server.process(), 'browser-server');
    report.cleanup.ownedRefused = owned.refused();
    browser = await step('browser-connect', () => chromium.connect(server.wsEndpoint(), { timeout: Math.min(10000, scenario.remaining()) }), 10000);
    const ms = (max) => Math.min(max, scenario.remaining());
    for (let i = 0; i < plan.contexts; i++) {
      const context = await step('new-context', () => browser.newContext({ viewport: plan.viewport, deviceScaleFactor: 1, serviceWorkers: 'block', recordVideo: { dir: resolve(out, 'recording-temporary'), size: plan.viewport } }), 15000);
      contexts.push(context);
      const page = await step('new-page', () => context.newPage(), 15000);
      pages.push(page); videos.push(page.video());
      page.on('pageerror', (error) => report.errors.push({ actor: i, kind: 'pageerror', message: error.message.slice(0, 500) }));
      page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ actor: i, kind: 'console', message: m.text().slice(0, 500) }); });
      await step('init-script', () => page.addInitScript(({ quality, fps }) => localStorage.setItem('cnd.settings', JSON.stringify({ quality, fps, analog: 'light', vol: 0.5, ambVol: 0.6 })), plan), 5000);
    }
    owned.observe();
    await phase('lobby');
    await each('goto', async (page) => { await page.goto(network.origin, { timeout: ms(30000) }); await page.locator('#title.show').waitFor({ timeout: ms(30000) }); }, 60000);
    await step('host-fill', () => pages[0].locator('#name').fill('C4 Host'), 5000);
    await step('host-click', () => pages[0].locator('#btn-host').click(), 5000);
    await step('host-lobby', () => pages[0].locator('#lobby.show').waitFor({ timeout: ms(15000) }), 15000);
    const code = (await step('lobby-code', () => pages[0].locator('#lobby-code').textContent(), 5000)).trim();
    await step('guest-fill', () => pages[1].locator('#name').fill('C4 Guest'), 5000);
    await step('guest-code', () => pages[1].locator('#code').fill(code), 5000);
    await step('guest-join', () => pages[1].locator('#btn-join').click(), 5000);
    await step('lobby-full', () => pages[0].waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: ms(15000) }), 15000);
    report.startedAtMs = Date.now();
    await step('start', () => pages[0].locator('#btn-start').click(), 5000);
    await each('game-started', (page) => page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: ms(35000) }), 35000);
    await each('install-observer', (page, i) => page.evaluate(installCaptureGameObserver, { role: ROLES[i] }), limits.evaluateMs);
    await each('install-tracker', (page) => page.evaluate(installReconnectTracker), limits.evaluateMs);
    await phase('round');
    owned.observe();
    for (let tick = 0; !scenario.expired(); tick++) {
      const rows = await each('status', (page) => page.evaluate(readPassStatus), limits.evaluateMs);
      report.latest = rows;
      if (report.errors.length || rows.every((row) => row.stopReason)) break;
      if (tick % 10 === 9) { owned.observe(); await persist(); }
      await scenario.sleep(500);
    }
    if (scenario.expired()) throw Object.assign(new Error('scenario budget ended before both observers stopped'), { code: 'C4_DEADLINE', label: 'round', budget: 'scenario' });
    await phase('assess');
    await step('assert-frozen', async () => assertFrozen());
    const [host, guest] = await each('trace', (page) => page.evaluate(readPassTrace), limits.evaluateMs);
    report.traces = { host, guest };
    report.assessment = assessBrowserTrace({ host: { ...host, errors: report.errors.filter((e) => e.actor === 0) }, guest: { ...guest, errors: report.errors.filter((e) => e.actor === 1) }, startedAtMs: report.startedAtMs });
  }

  try {
    await scenario.guard('scenario', runScenario);
    report.outcome = 'completed';
  } catch (error) {
    report.outcome = isDeadline(error) ? 'scenario-deadline' : 'runner-error';
    report.errors.push({ kind: 'runner', budget: error.budget ?? null, label: error.label ?? null, inFlight: scenario.inFlight(), message: String(error.message).slice(0, 500) });
  }
  report.timing.scenarioElapsedMs = Date.now() - startedMs;

  const cleanupStartedMs = Date.now();
  const graceful = createBudget('cleanup', Math.max(0, limits.cleanupMs - limits.fallbackReserveMs));
  let clean = true;
  // Second half of every cleanup step's contract: never throw, always record.
  const attempt = async (key, fn, maxMs, { taints = true } = {}) => {
    try { await graceful.guard(key, fn, maxMs); report.cleanup[key] = 'ok'; return true; }
    catch (error) {
      report.cleanup[key] = isDeadline(error) ? 'deadline' : `error: ${String(error.message).slice(0, 200)}`;
      if (taints) clean = false;
      return false;
    }
  };
  const saveProgress = () => attempt('save-progress', save, limits.reportMs, { taints: false });
  await saveProgress();

  if (!report.traces && pages.length) {
    const partial = {};
    await Promise.all(pages.map((page, i) => attempt(`partial-trace-${ROLES[i]}`, async () => { partial[ROLES[i]] = await page.evaluate(readPassTrace); }, limits.evaluateMs, { taints: false })));
    report.partialTraces = partial;
    if (partial.host && partial.guest) {
      try { report.partialAssessment = assessBrowserTrace({ host: { ...partial.host, errors: report.errors.filter((e) => e.actor === 0) }, guest: { ...partial.guest, errors: report.errors.filter((e) => e.actor === 1) }, startedAtMs: report.startedAtMs }); }
      catch (error) { report.partialAssessment = { verdict: 'unassessable', error: String(error.message).slice(0, 200) }; }
    }
    await saveProgress();
  }
  await Promise.all(pages.map((page, i) => attempt(`screenshot-${ROLES[i]}`, () => page.screenshot({ path: resolve(out, `${ROLES[i]}-final.png`), timeout: Math.min(limits.screenshotMs, graceful.remaining()) }), limits.screenshotMs, { taints: false })));
  await saveProgress();

  // Same ordering PR50 established: close contexts, save while the server lives, then stop it.
  const closed = [];
  for (const [i, context] of contexts.entries()) closed[i] = await attempt(`context-close-${ROLES[i]}`, () => context.close(), limits.contextCloseMs);
  for (const [i, video] of videos.entries()) {
    if (closed[i]) await attempt(`video-save-${ROLES[i]}`, () => video.saveAs(resolve(out, `${ROLES[i]}-continuous.webm`)), limits.videoSaveMs);
    else report.cleanup[`video-save-${ROLES[i]}`] = 'skipped: context did not close; partial recording stays in recording-temporary';
  }
  await saveProgress();
  if (browser) await attempt('browser-close', () => browser.close(), limits.browserCloseMs);
  if (server && !(await attempt('server-close', () => server.close(), limits.serverCloseMs))) await attempt('server-kill', () => server.kill(), limits.serverCloseMs);
  if (vite) await attempt('vite-close', () => vite.close(), limits.viteCloseMs);

  // Runs even after a clean close, so an orphaned renderer is found. Outside the graceful
  // budget: fallbackReserveMs is held back for this and the final save.
  const fallback = await owned.terminate({ termMs: limits.fallbackTermMs, killMs: limits.fallbackKillMs });
  report.cleanup.ownedFallback = fallback;
  if (fallback.term.length || fallback.kill.length || fallback.tableError) clean = false;
  if (fallback.survivors.length) report.errors.push({ kind: 'cleanup', message: `owned processes survived SIGKILL: ${fallback.survivors.join(',')}` });
  report.cleanup.clean = clean && !fallback.survivors.length;

  try { report.artifacts = await listArtifacts(out); } catch (error) { report.artifacts = { error: String(error.message).slice(0, 200) }; }
  report.timing.cleanupElapsedMs = Date.now() - cleanupStartedMs;
  const exitCode = report.outcome === 'completed' && report.cleanup.clean && report.assessment?.verdict === 'passed' ? 0
    : report.outcome === 'completed' && report.cleanup.clean && report.assessment?.verdict === 'inconclusive-silent-history' ? 3 : 1;
  report.exitCode = exitCode;
  try { await createBudget('report', limits.reportMs).guard('final-report', save); }
  catch (error) { console.error(`report.json not finalized: ${error.message}`); return { report, exitCode: 1 }; }
  return { report, exitCode };
}

async function listArtifacts(root) {
  const found = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) { if (entry.name !== 'vite-cache') await walk(path); }
      else if (!entry.name.startsWith('report.json.tmp')) found.push({ path: relative(root, path), bytes: (await stat(path)).size });
    }
  }
  await walk(root);
  return found;
}
