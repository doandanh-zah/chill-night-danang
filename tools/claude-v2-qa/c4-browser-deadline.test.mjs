// Evidence level: CPU module. Runs the real bounded browser-pass code against an
// in-process stand-in for Playwright and Vite, and real spawned Node processes as the
// "browser" process tree. No browser, GPU or server is started. Not browser evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { C4_BROWSER_PLAN } from './c4-browser-policy.mjs';
import { runBrowserPass, installReconnectTracker } from './c4-browser-pass.mjs';
import { createBudget, createOwnedProcesses, isDeadline, readProcessTable } from './lib/c4-deadline.mjs';
import { LEDGER, passingTrace, presentedEvents } from './lib/c4-trace-fixture.mjs';

const never = () => new Promise(() => {});
const FAST = Object.freeze({ scenarioMs: 700, cleanupMs: 1800, evaluateMs: 400, screenshotMs: 150, contextCloseMs: 150, videoSaveMs: 150, browserCloseMs: 120, serverCloseMs: 120, viteCloseMs: 120, fallbackReserveMs: 1000, fallbackTermMs: 300, fallbackKillMs: 300, reportMs: 400 });
const SLACK_MS = 1200;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function until(check, ms, label) {
  const stop = Date.now() + ms;
  while (Date.now() < stop) { if (await check()) return; await pause(10); }
  throw Error(`timed out: ${label}`);
}
const scratch = () => mkdtempSync(join(process.env.C4_TMP || tmpdir(), 'c4-deadline-'));

// Real process with a real child, standing in for the Chromium process tree.
async function spawnTree(t, { ignoreTerm = false } = {}) {
  const inner = "setInterval(()=>{},1000)";
  const code = `${ignoreTerm ? "process.on('SIGTERM',()=>{});" : ''}const c=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(inner)}],{stdio:'ignore'});console.log(c.pid);setInterval(()=>{},1000);`;
  const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'ignore'] });
  const grandchild = await new Promise((done, fail) => { child.stdout.once('data', (d) => done(Number(String(d).trim()))); child.once('error', fail); });
  t.after(() => { for (const pid of [child.pid, grandchild]) { try { process.kill(pid, 'SIGKILL'); } catch {} } });
  await until(() => readProcessTable().some((r) => r.pid === grandchild), 3000, 'grandchild visible');
  return { child, grandchild };
}
function spawnDecoy(t) {
  const decoy = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
  t.after(() => { try { decoy.kill('SIGKILL'); } catch {} });
  return decoy;
}

// Page functions execute for real in a per-page VM, serialized as Playwright would.
function fakePage(role, trace, hang, log, gap) {
  let clock = null;
  const at = (ms, fn) => { clock = ms; fn(); clock = null; };
  const game = { started: true, audio: { atmosphere: { diagnostics: () => ({ captureCount: trace.captureCueCount }) } } };
  const net = game.net = { isHost: role === 'host', hostConn: { open: true }, on(type, fn) {
    if (type === 'transport' && role === 'host') fn({ reason: 'data-admitted', resumed: true, at: Date.now() + 60000 });
    if (type === 'status' && gap && role === 'guest') {
      net.hostConn.open = false; game.lifePresentationNeedsPrime = true;
      at(gap.fromMs, () => fn({ phase: 'reconnecting-data' }));
      at(gap.toMs, () => fn({ phase: 'joined', resumed: true }));
      net.hostConn.open = true; game.lifePresentationNeedsPrime = false;
    }
  } };
  const unref = (fn, ms) => { const timer = setInterval(fn, ms); timer.unref(); return timer; };
  const window = { __cnd: { game } };
  const context = vm.createContext({ window, document: { hidden: false, querySelector: () => null, addEventListener() {} }, setInterval: unref, Date: { now: () => clock ?? Date.now() }, JSON });
  const locator = () => ({ waitFor: async () => {}, fill: async () => {}, click: async () => {}, textContent: async () => ' ABCDE ' });
  let video = null;
  return {
    role, window, net, on() {}, locator, video: () => video, setVideo(v) { video = v; },
    addInitScript: async () => {}, goto: async () => {}, waitForFunction: async () => {},
    evaluate(fn, arg) {
      log.evaluate.push({ name: fn.name, at: Date.now() });
      if (hang.evaluate?.(fn)) return never();
      return vm.runInContext(`(${fn.toString()})(${JSON.stringify(arg ?? null)})`, context);
    },
    screenshot: async ({ path }) => { log.screenshots.push(role); if (hang.screenshot) return never(); writeFileSync(path, 'png'); },
  };
}
function fakeDeps({ traces, hang = {}, processes, out, gap }) {
  const log = { evaluate: [], screenshots: [], contextClose: [], videoSave: [], order: [] };
  let index = 0;
  const server = { process: () => processes?.child ?? { pid: undefined }, wsEndpoint: () => 'ws://fixture', close: () => { log.order.push('server-close'); return hang.serverClose ? never() : Promise.resolve(); }, kill: () => { log.order.push('server-kill'); return hang.serverClose ? never() : Promise.resolve(); } };
  const browser = {
    newContext: async ({ recordVideo }) => {
      const i = index++, role = i === 0 ? 'host' : 'guest', page = fakePage(role, traces[role], hang, log, gap);
      page.setVideo({ saveAs: (path) => { log.videoSave.push(role); log.order.push(`video-${role}`); if (hang.videoSave) return never(); writeFileSync(path, 'webm'); return Promise.resolve(); } });
      mkdirSync(recordVideo.dir, { recursive: true });
      writeFileSync(join(recordVideo.dir, `${role}-partial.webm`), 'partial');
      return { newPage: async () => page, close: () => { log.contextClose.push(role); log.order.push(`context-${role}`); return hang.contextClose ? never() : Promise.resolve(); } };
    },
    close: () => { log.order.push('browser-close'); return hang.browserClose ? never() : Promise.resolve(); },
  };
  const chromium = { launchServer: () => (hang.launch ? never() : Promise.resolve(server)), connect: async () => browser };
  // A real serializable page function; the trace is the page-side fixture.
  const observer = new Function('{ role }', `const t = ${JSON.stringify(traces)}[role];
    const data = { id: t.id, role, roundId: 'round', latest: t.latest, events: t.events, stopReason: 'terminal' };
    window.__s04CaptureGame = { status: () => ({ id: data.id, role, latest: data.latest, events: data.events.slice(-16), stopReason: data.stopReason }), export: () => data, stop() {} };`);
  Object.defineProperty(observer, 'name', { value: 'installCaptureGameObserver' });
  return {
    log,
    deps: {
      plan: C4_BROWSER_PLAN, sourceRef: 'a'.repeat(40), sourceRoot: '/fixture', out, network: { serviceUrl: 'http://127.0.0.1:1', origin: 'http://127.0.0.1:2', port: 2 }, fixtureSha256: 'b'.repeat(64), assertFrozen() {},
      loadVite: async () => ({ createServer: async () => ({ listen: async () => {}, close: () => { log.order.push('vite-close'); return hang.viteClose ? never() : Promise.resolve(); } }) }),
      loadPlaywright: async () => ({ chromium }), loadObserver: async () => ({ installCaptureGameObserver: observer }),
    },
  };
}
const readReport = (out) => JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
function coherentTraces() {
  const { host, guest } = passingTrace();
  return { host, guest };
}

test('[CPU module] a coherent run exits 0, closes in order and reads every event rather than the last 16', async (t) => {
  const out = scratch(), traces = coherentTraces();
  const filler = Array.from({ length: 40 }, (_, i) => ({ kind: 'gait-sample', epochMs: 2000 + i }));
  traces.guest.events.push(...filler);
  const { deps, log } = fakeDeps({ traces, out });
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: FAST });
  assert.deepEqual(report.assessment.failures, []);
  assert.equal(report.assessment.verdict, 'passed'); assert.equal(exitCode, 0);
  assert.equal(report.outcome, 'completed'); assert.equal(report.cleanup.clean, true);
  assert.equal(report.traces.guest.events.length, 44, 'early faces are not cut off by the status() cap');
  assert.ok(log.order.indexOf('context-guest') < log.order.indexOf('video-host'), 'contexts close before video save');
  assert.ok(log.order.indexOf('video-guest') < log.order.indexOf('server-close'), 'video saved while the server lives');
  assert.deepEqual(readReport(out).exitCode, 0);
  assert.ok(existsSync(join(out, 'ATTEMPT-STARTED')));
  assert.ok(existsSync(join(out, 'host-continuous.webm')));
  assert.ok(existsSync(join(out, 'guest-final.png')));
});

test('[CPU module] a coherent run with no faces or cues exits non-zero through the real pass', async () => {
  const out = scratch(), traces = coherentTraces();
  for (const trace of Object.values(traces)) { trace.events = []; trace.captureCueCount = 0; }
  const { deps } = fakeDeps({ traces, out });
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: FAST });
  assert.equal(report.outcome, 'completed');
  assert.equal(report.assessment.verdict, 'failed');
  assert.notEqual(exitCode, 0);
  assert.equal(exitCode, 1);
});

test('[CPU module] silent history is reported as inconclusive with its own exit code', async () => {
  const out = scratch(), traces = coherentTraces();
  traces.guest.events = [...presentedEvents(['e2']), { kind: 'ledger', epochMs: 5000, lifeEvents: LEDGER }];
  traces.guest.captureCueCount = 1;
  const { deps } = fakeDeps({ traces, out, gap: { fromMs: 4500, toMs: 5100 } });
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: FAST });
  assert.deepEqual(report.assessment.failures, []);
  assert.equal(report.assessment.verdict, 'inconclusive-silent-history');
  assert.deepEqual(report.assessment.silentHistory.map((e) => e.eventId), ['e3']);
  assert.equal(exitCode, 3);
});

test('[CPU module] a page.evaluate that never returns is stopped by the scenario budget, and owned processes are reaped', async (t) => {
  const out = scratch(), traces = coherentTraces();
  const processes = await spawnTree(t), decoy = spawnDecoy(t);
  const { deps, log } = fakeDeps({ traces, out, processes, hang: { evaluate: (fn) => fn.name === 'readPassStatus' || fn.name === 'readPassTrace' } });
  const started = Date.now();
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: FAST });
  const elapsed = Date.now() - started;
  assert.ok(elapsed >= FAST.evaluateMs && elapsed <= FAST.scenarioMs + FAST.cleanupMs + SLACK_MS, `bounded, took ${elapsed} ms`);
  assert.equal(report.outcome, 'scenario-deadline');
  assert.equal(exitCode, 1);
  assert.equal(report.assessment, undefined, 'a timed-out run has no assessment');
  const error = report.errors.find((e) => e.kind === 'runner');
  assert.match(error.message, /scenario deadline/);
  assert.ok(error.inFlight.some((label) => label.startsWith('status:')) || /status:/.test(error.message), JSON.stringify(error));
  assert.equal(report.cleanup['context-close-host'], 'ok', 'cleanup still ran');
  assert.deepEqual(report.cleanup.ownedFallback.term.includes(processes.child.pid), true);
  await until(() => !alive(processes.child.pid) && !alive(processes.grandchild), 2000, 'owned tree gone');
  assert.equal(alive(decoy.pid), true, 'a process this runner did not spawn is untouched');
  const onDisk = readReport(out);
  assert.equal(onDisk.outcome, 'scenario-deadline');
  assert.ok(onDisk.artifacts.some((a) => a.path === 'recording-temporary/host-partial.webm'), 'partial recording retained and listed');
  const calls = log.evaluate.length;
  await pause(150);
  assert.equal(log.evaluate.length, calls, 'nothing new starts after the deadline');
});

test('[CPU module] a browser launch that never returns is stopped by the scenario budget', async () => {
  const out = scratch();
  const { deps } = fakeDeps({ traces: coherentTraces(), out, hang: { launch: true } });
  const started = Date.now();
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: { ...FAST, scenarioMs: 250 } });
  assert.ok(Date.now() - started <= 250 + FAST.cleanupMs + SLACK_MS);
  assert.equal(report.outcome, 'scenario-deadline'); assert.equal(report.gpuLaunched, false); assert.equal(exitCode, 1);
  assert.equal(readReport(out).phase, 'launch');
});

test('[CPU module] hung screenshot, video finalization, context, browser, server and Vite close are all bounded by the cleanup budget', async (t) => {
  const out = scratch(), traces = coherentTraces();
  const processes = await spawnTree(t, { ignoreTerm: true }), decoy = spawnDecoy(t);
  const { deps, log } = fakeDeps({ traces, out, processes, hang: { screenshot: true, contextClose: true, videoSave: true, browserClose: true, serverClose: true, viteClose: true } });
  const started = Date.now();
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: FAST });
  const elapsed = Date.now() - started;
  assert.ok(elapsed <= FAST.scenarioMs + FAST.cleanupMs + SLACK_MS, `bounded, took ${elapsed} ms`);
  assert.ok(report.timing.cleanupElapsedMs <= FAST.cleanupMs + SLACK_MS, `cleanup took ${report.timing.cleanupElapsedMs} ms`);
  assert.equal(report.outcome, 'completed');
  assert.equal(report.assessment.verdict, 'passed', 'evidence gathered before the hang is retained');
  assert.equal(report.cleanup.clean, false);
  assert.equal(exitCode, 1, 'a run that needed the fallback is not reported as clean');
  for (const key of ['screenshot-host', 'context-close-host', 'context-close-guest', 'browser-close', 'server-close', 'vite-close']) assert.equal(report.cleanup[key], 'deadline', key);
  assert.match(report.cleanup['video-save-host'], /skipped/);
  assert.deepEqual(log.videoSave, [], 'no save is attempted on a context that never closed');
  assert.ok(report.cleanup.ownedFallback.term.includes(processes.child.pid));
  assert.ok(report.cleanup.ownedFallback.kill.includes(processes.child.pid), 'SIGTERM-immune process escalates to SIGKILL');
  assert.deepEqual(report.cleanup.ownedFallback.survivors, []);
  await until(() => !alive(processes.child.pid) && !alive(processes.grandchild), 2000, 'owned tree gone');
  assert.equal(alive(decoy.pid), true);
  const onDisk = readReport(out);
  assert.equal(onDisk.cleanup.clean, false);
  assert.equal(onDisk.assessment.verdict, 'passed');
  assert.ok(onDisk.artifacts.some((a) => a.path === 'recording-temporary/guest-partial.webm'));
});

test('[CPU module] video finalization that hangs after a clean close is bounded on its own', async (t) => {
  const out = scratch();
  const { deps } = fakeDeps({ traces: coherentTraces(), out, hang: { videoSave: true } });
  // Isolate the 150ms video-step timeout from slow CI filesystem/report writes.
  // Whole-cleanup exhaustion is exercised separately with the unchanged FAST cap.
  const { report, exitCode } = await runBrowserPass({ ...deps, limits: { ...FAST, cleanupMs: 5000 } });
  assert.equal(report.cleanup['context-close-host'], 'ok');
  assert.equal(report.cleanup['video-save-host'], 'deadline');
  assert.equal(report.cleanup['browser-close'], 'ok', 'later steps still run');
  assert.equal(exitCode, 1);
});

test('[CPU module] the budget refuses new work once spent and rejects a call that never settles', async () => {
  const budget = createBudget('fixture', 60);
  let calls = 0;
  await assert.rejects(budget.guard('hung', never), (e) => isDeadline(e) && e.label === 'hung' && e.budget === 'fixture');
  await assert.rejects(budget.guard('late', () => { calls++; }), isDeadline);
  assert.equal(calls, 0);
  const step = createBudget('fixture', 5000);
  await assert.rejects(step.guard('capped', never, 30), (e) => isDeadline(e) && e.exhausted === false);
  assert.equal(await step.guard('ok', async () => 7, 30), 7);
  await assert.rejects(step.guard('thrown', async () => { throw new TypeError('x'); }, 30), TypeError);
});

test('[CPU module] a whole-budget timer stays spent even before the Date clock advances', async () => {
  const originalNow = Date.now, fixed = originalNow();
  let calls = 0;
  try {
    Date.now = () => fixed;
    const budget = createBudget('early-timer', 5);
    await assert.rejects(budget.guard('hung', never), (e) => isDeadline(e) && e.exhausted);
    await assert.rejects(budget.guard('late', () => { calls++; }), isDeadline);
    assert.equal(calls, 0);
    assert.equal(budget.expired(), true);
  } finally { Date.now = originalNow; }
});

test('[CPU module] the fallback refuses anything that is not a direct child and never signals a reused PID', async (t) => {
  // Recording signal: even if this guard regressed, no real process could be touched.
  const recorded = [];
  const owned = createOwnedProcesses({ signal: (pid, name) => recorded.push([pid, name]) });
  for (const pid of [process.pid, process.ppid, 1]) assert.equal(owned.adopt(pid), false, `pid ${pid}`);
  assert.equal(owned.refused().length, 3);
  assert.deepEqual((await owned.terminate()).term, [], 'nothing adopted, nothing signalled');
  assert.deepEqual(recorded, []);

  const signals = [];
  let row = { pid: 4242, ppid: 7, stat: 'S', started: 'first', command: 'x' };
  const fake = createOwnedProcesses({ selfPid: 7, readTable: () => [row], signal: (pid, name) => signals.push([pid, name]) });
  assert.equal(fake.adopt(4242), true);
  row = { ...row, started: 'second' };
  assert.deepEqual(fake.observe(), [], 'same PID, different start time is a different process');
  assert.deepEqual((await fake.terminate({ termMs: 1, killMs: 1 })).term, []);
  assert.deepEqual(signals, []);
});

test('[CPU module] if the process table cannot be read, the fallback uses only its own child handle', async (t) => {
  const { child, grandchild } = await spawnTree(t);
  const owned = createOwnedProcesses({ readTable: (() => { let first = true; return () => { if (first) { first = false; return readProcessTable(); } throw new Error('ps failed'); }; })() });
  assert.equal(owned.adopt(child), true);
  const result = await owned.terminate({ termMs: 10, killMs: 10 });
  assert.match(result.tableError, /ps failed/);
  assert.deepEqual(result.kill, [child.pid]);
  await until(() => !alive(child.pid), 2000, 'child gone');
  try { process.kill(grandchild, 'SIGKILL'); } catch {}
});

test('[CPU module] the page tracker records a real gap and ignores a healthy rotation', () => {
  const listeners = {}, doc = { hidden: false, querySelector: () => null, addEventListener: (type, fn) => { doc[type] = fn; } };
  const net = { isHost: false, hostConn: { open: true }, on: (type, fn) => { listeners[type] = fn; } };
  const game = { net, lifePresentationNeedsPrime: false, audio: { atmosphere: { diagnostics: () => ({ captureCount: 2 }) } } };
  const window = { __cnd: { game } };
  let now = 1000;
  const context = vm.createContext({ window, document: doc, setInterval: () => 0, Date: { now: () => now } });
  vm.runInContext(`(${installReconnectTracker.toString()})()`, context);
  const data = window.__c4;
  assert.equal(data.captureCueCount, 2);

  // Make-before-break: the current link stays open throughout.
  listeners.transport({ reason: 'data-channel-closed' });
  listeners.status({ phase: 'reconnecting-data' });
  listeners.status({ phase: 'joined', resumed: true });
  const gaps = () => JSON.parse(JSON.stringify(data.presentationGaps));
  assert.deepEqual(gaps(), [], 'healthy rotation is not a gap');

  net.hostConn.open = false; game.lifePresentationNeedsPrime = true; now = 2000;
  listeners.status({ phase: 'reconnecting-data' });
  now = 3000; listeners.status({ phase: 'joined', resumed: true });
  assert.deepEqual(gaps(), [{ kind: 'data-gap', fromMs: 2000, toMs: 3000, silentEvidence: 'needs-prime-observed' }]);

  doc.hidden = true; now = 4000; doc.visibilitychange();
  doc.hidden = false; now = 5000; doc.visibilitychange();
  assert.deepEqual(gaps()[1], { kind: 'background', fromMs: 4000, toMs: 5000, silentEvidence: 'document-hidden' });
});
