// Preparation/imports are CPU-only. --run requires a fresh exact-source grant.
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bounded, validateFixturePlan } from './s04-render/capture-game-policy.mjs';

export const PLAN = Object.freeze({ kind: 'induced data-link resume', contexts: 2, attempts: 1,
  scenarioMs: 120000, cleanupMs: 30000, quality: 'low', fps: 30, sampleMs: 100,
  fault: 'Guest actual admitted hostConn.close() exactly once; automatic Net/Main recovery',
  boundary: 'Local DEV actual Game with real broker fixture. No natural ICE-rotation, WAN, eight-player or human-audio claim.' });
const sha = value => createHash('sha256').update(value).digest('hex');
export function requireGrant(env) {
  if(env.S03_RESUME_SCOPE!==undefined&&!['resume','resume-history'].includes(env.S03_RESUME_SCOPE))throw Error('Unknown two-context resume scope');
  const ref = env.S03_RESUME_SOURCE_REF;
  if (!/^[a-f0-9]{40}$/.test(ref ?? '') || env.S03_RESUME_GPU_GRANT !== ref)
    throw Error('Fresh S03_RESUME_GPU_GRANT equal to exact S03_RESUME_SOURCE_REF required');
  if (!env.S03_RESUME_SOURCE_ROOT || !env.S03_RESUME_FIXTURE_PLAN ||
      !/^[a-f0-9]{64}$/.test(env.S03_RESUME_FIXTURE_SHA256 ?? '') || !env.S03_RESUME_OUT)
    throw Error('Frozen source root, reviewed fixture/hash and unique output directory required');
  return ref;
}

export function assessResume({ before, after, continued, faultCount }) {
  const checks = {}, check = (key, value) => { checks[key] = !!value; };
  check('twoGames', before?.length === 2 && after?.length === 2 && continued?.length === 2);
  if (!checks.twoGames) return { passed: false, checks, oldCaptureHistory: 'not-exercised' };
  check('oneGuestFault', faultCount === 1 && after[0].faultCount === 0 && after[1].faultCount === 1);
  check('sameRoundAndRoster', new Set([...before, ...after].map(r => r.round)).size === 1 &&
    before[0].roster.join() === before[1].roster.join() && before.every((b, i) => b.roster.join() === after[i].roster.join()));
  check('sameLiveGamesAndIdentities', [...before, ...after, ...continued].every(r =>
    r.sameGame && r.sameIdentity && r.sameRound && !r.destroyed && !r.closed && r.started && !r.finished));
  check('newGuestAdmittedLink', after[1].newLink && after[1].open && after[1].admitted &&
    after[1].trace.some(t => t.reason === 'data-recovery-started') &&
    after[1].trace.some(t => t.reason === 'data-admitted' && t.resumed && t.link > before[1].link));
  check('newHostAdmission', after[0].reconnected === 1 && after[0].trace.some(t =>
    t.reason === 'data-admitted' && t.resumed && t.link > before[0].link));
  check('directedStartAndReady', after[1].starts === 1 && after[1].validStarts === 1 && after[0].ready >= 1);
  check('noRejectOrBye', [...after, ...continued].every(r => r.rejects === 0 && r.hostLost === 0 &&
    !r.applicationReject && !r.trace.some(t => t.reason === 'remote-bye' || t.code === 'version-mismatch')));
  check('snapshotsAndClocksContinue', before.every((b, i) => after[i].revision > b.revision &&
    after[i].seconds > b.seconds && continued[i].revision > after[i].revision && continued[i].seconds > after[i].seconds + 3));
  check('matchingLifeLedgers', JSON.stringify(continued[0].ledger) === JSON.stringify(continued[1].ledger) &&
    continued[0].lives === continued[1].lives);
  check('lifeHistoryPreserved', before.every((b, i) => b.ledger.every((e, j) =>
    JSON.stringify(e) === JSON.stringify(continued[i].ledger[j]))));
  check('noCaptureReplay', before.every((b, i) => {
    const last = continued[i], fresh = last.ledger.slice(b.ledger.length)
      .filter(e => e.actor === last.role && e.reason === 'ghost_capture').length;
    // Counts cannot attribute simultaneous old/new cues. With old local history,
    // require a quiet capture window rather than claiming per-event proof.
    const oldLocalCapture = b.ledger.some(e => e.actor === b.role && e.reason === 'ghost_capture');
    return last.captureCount >= b.captureCount && last.captureCount - b.captureCount <= fresh &&
      last.faceStarts - b.faceStarts <= fresh && last.audioReady && last.visible && !b.faceActive &&
      (!oldLocalCapture || fresh === 0);
  }));
  const history = before.some(b => b.ledger.some(e => e.actor === b.role && e.reason === 'ghost_capture'));
  return { passed: Object.values(checks).every(Boolean), checks,
    oldCaptureHistory: history ? (checks.noCaptureReplay ? 'observed-no-replay' : 'inconclusive-or-replay') : 'not-exercised' };
}

// Read-only subscriptions and samples. Original objects/identities stay in this
// closure; output contains fingerprints and role aliases, never peer IDs/tokens.
export async function installObserver(role) {
  const g = window.__cnd?.game, n = g?.net;
  if (!g?.started || !n?.session?.ice?.relayReady || n.solo || n.closed || g.roster.length !== 2)
    throw Error('Two-player actual managed relay-ready Game required');
  if (window.__s03InducedResume) throw Error('Observer already installed');
  const { NETWORK_VERSION } = await import('/src/web-demo/network/protocol.js');
  const round = g.run.roundId, actor = g.myId, peer = n.id, original = n.isHost ? n.conns.values().next().value : n.hostConn;
  const originalSerial = n.links.get(original)?.serial, hashes = new Map();
  const fingerprint = async text => {
    if (!hashes.has(text)) hashes.set(text, crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
      .then(b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('')));
    return hashes.get(text);
  };
  const hostId = n.isHost ? n.id : original.peer;
  const data = { starts: 0, validStarts: 0, ready: 0, rejects: 0, hostLost: 0, reconnected: 0,
    faultCount: 0, faceStarts: 0, trace: [], messages: [] };
  const stamp = () => ({ at: Date.now(), seconds: g.elapsed });
  const off = [n.on('transport', t => { if (data.trace.length < 100) data.trace.push(t); }),
    n.on('hostlost', () => data.hostLost++), n.on('reconnected', () => data.reconnected++),
    n.on('message', (m, from) => {
      if (m.t === 'start') { data.starts++; if (from === hostId && m.network === NETWORK_VERSION &&
        m.gameplay === n.gameplayVersion && m.mapVersion === n.mapVersion && m.roundId === round && m.seed === g.seed) data.validStarts++; }
      if (m.t === 'ready' && from === original.peer && m.roundId === round && m.seed === g.seed) data.ready++;
      if (m.t === 'reject') data.rejects++;
      if (['start', 'ready', 'go', 'reject'].includes(m.t) && data.messages.length < 30)
        data.messages.push({ ...stamp(), type: m.t, sameRound: m.roundId === round, versionReject: m.reason === 'version-mismatch' });
    })];
  let previousFace = g.capture.active;
  // Never steps Game, changes inputs or calls presentation methods.
  const sampleFace = () => { const active = g.capture.active; if (active && !previousFace) data.faceStarts++; previousFace = active; };
  const timer = setInterval(sampleFace, 50);
  window.__s03InducedResume = {
    async read() {
      sampleFace();
      const conn = n.isHost ? n.conns.values().next().value : n.hostConn, link = n.links.get(conn);
      const audio = g.audio.atmosphere?.diagnostics();
      return { role, ...stamp(), round: await fingerprint(round), roster: (await Promise.all(g.roster.map(p => fingerprint(p.id)))).sort(),
        sameGame: window.__cnd.game === g, sameIdentity: g.net === n && g.myId === actor && n.id === peer && n.session?.member.peerId === peer,
        sameRound: g.run.roundId === round, destroyed: g.destroyed, closed: n.closed, started: g.started, finished: g.finished,
        revision: g.run.revision, lives: g.run.teamLives, link: link?.serial ?? originalSerial,
        admitted: link?.admitted === true, open: conn?.open === true, newLink: conn !== original,
        ledger: await Promise.all(g.run.lifeEvents.map(async e => ({ event: await fingerprint(e.eventId),
          actor: e.actorId === hostId ? 'host' : 'guest', reason: e.reason, remaining: e.remaining, at: e.at }))),
        captureCount: audio?.captureCount, faceActive: g.capture.active, visible: !document.hidden && g.presentationInForeground !== false,
        audioReady: audio?.prepared && audio?.horrorReady && g.audio.ctx.state === 'running',
        applicationReject: window.__cnd.transportFailure?.applicationReject ?? null, ...data };
    },
    closeGuestLink() {
      if (n.isHost || data.faultCount !== 0 || !original?.open || !n.links.get(original)?.admitted || n.hostConn !== original)
        throw Error('Exactly one actual admitted guest-link fault required');
      data.faultCount++; data.faultAt = Date.now(); original.close();
      return { faultCount: data.faultCount, faultAt: data.faultAt, originalLink: originalSerial };
    },
    stop() { clearInterval(timer); off.forEach(remove => remove()); },
  };
}

export async function run(env = process.env) {
  const sourceRef = requireGrant(env), sourceRoot = resolve(env.S03_RESUME_SOURCE_ROOT);
  const git = (...args) => execFileSync('git', args, { cwd: sourceRoot, encoding: 'utf8' });
  const assertFrozen = () => {
    if (git('rev-parse', 'HEAD').trim() !== sourceRef) throw Error('Frozen HEAD changed');
    git('diff', '--exit-code', 'HEAD', '--');
    if (git('ls-files', '--others', '--exclude-standard', '--', 'src', 'public', 'index.html', 'tools').trim()) throw Error('Untracked served source');
  };
  assertFrozen();
  // Execute only the harness bytes committed in the approved source tree.
  if (fileURLToPath(import.meta.url) !== resolve(sourceRoot, 'tools/s03-induced-resume.mjs'))
    throw Error('Run harness from the approved frozen source tree');
  const fixtureBytes = await readFile(env.S03_RESUME_FIXTURE_PLAN);
  if (sha(fixtureBytes) !== env.S03_RESUME_FIXTURE_SHA256) throw Error('Fixture SHA256 mismatch');
  const fixture = JSON.parse(fixtureBytes), network = validateFixturePlan(fixture);
  if (fixture.rotationResume) throw Error('No TTL/rotation adapter in this single-fault case');
  if (network.serviceUrl !== 'http://127.0.0.1:60441' || network.origin !== 'http://127.0.0.1:60440')
    throw Error('Reuse only reviewed local real-broker fixture');
  const out = resolve(env.S03_RESUME_OUT);
  if (out === sourceRoot || out.startsWith(sourceRoot + '/')) throw Error('Output must be outside frozen source');
  await mkdir(out, { recursive: false });
  await writeFile(resolve(out, 'ATTEMPT-STARTED'), sourceRef + '\n', { flag: 'wx' });
  const report = { plan: PLAN, sourceRef, fixtureSha256: sha(fixtureBytes), harnessSha256: sha(await readFile(fileURLToPath(import.meta.url))),
    startedAt: new Date().toISOString(), gpuLaunched: false, passed: false, pageErrors: 0, cleanup: {} };
  const ownershipHelper='tools/s01-rotation/owned-processes.mjs';
  const{createOwnedProcesses}=await import(pathToFileURL(resolve(sourceRoot,ownershipHelper)).href);
  report.ownershipHelperSha256=sha(await readFile(resolve(sourceRoot,ownershipHelper)));
  let vite, server, browser, hostToken, tokenRead, owned, ownershipError, pendingLaunch, ended = false, stage = 'initialization';
  const snapshot=()=>{if(!owned)return null;try{return owned.snapshot();}catch{ownershipError='ownership-snapshot-failed';return null;}};
  const killOwned=()=>{try{if(owned)report.cleanup.killedOwned=owned.kill();}catch{ownershipError='owned-kill-failed';}};
  const pages = [], contexts = [], started = Date.now(), deadline = started + PLAN.scenarioMs;
  const remaining = (max = 10000) => {
    if (ended || Date.now() >= deadline) throw Error('120-second scenario stopped');
    return Math.min(max, deadline - Date.now());
  };
  const task = (fn, max, label) => bounded(Promise.resolve().then(() => { remaining(); stage = label; return fn(); }), remaining(max), label);
  const observe = () => {if(owned&&snapshot()===null)throw Error('ownership-unavailable');return Promise.all(pages.map(p => task(() => p.evaluate(() => window.__s03InducedResume.read()), 2000, 'observation')));};
  const pause = () => task(() => new Promise(r => setTimeout(r, PLAN.sampleMs)), 200, 'sample gap');
  try {
    const { createServer } = await task(() => import('vite'), 10000, 'Vite import');
    vite = await task(() => createServer({ root: sourceRoot, configFile: false, envFile: false, logLevel: 'error',
      cacheDir: resolve(out, 'vite-cache'), define: { 'import.meta.env.VITE_NETWORK_URL': JSON.stringify(network.serviceUrl) },
      server: { host: '127.0.0.1', port: network.port, strictPort: true, hmr: false } }), 5000, 'Vite create');
    await task(() => vite.listen(), 5000, 'Vite listen');
    const { chromium } = await task(() => import('playwright'), 10000, 'Playwright import');
    report.gpuLaunchAttempted=true;
    pendingLaunch=chromium.launchServer({ headless: true, timeout: remaining(15000), args: [
      '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ] }).then(s=>{server=s;report.gpuLaunched=true;const ns=s.process().spawnargs.find(a=>a.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
      report.browserNamespace=ns??null;owned=createOwnedProcesses(s.process().pid,ns??'');if(!ns||!snapshot()?.some(r=>r.pid===s.process().pid))ownershipError='launch-ownership-unconfirmed';
      if(ended)killOwned();return s;});
    await task(()=>pendingLaunch,16000,'Chromium launch');if(ownershipError)throw Error(ownershipError);
    report.gpuLaunched = true;
    browser = await task(() => chromium.connect(server.wsEndpoint(), { timeout: remaining() }), 10000, 'browser connect');
    for (let i = 0; i < 2; i++) {
      const context = await task(() => browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1,
        permissions: [], serviceWorkers: 'block' }), 5000, 'context'); contexts.push(context);
      const page = await task(() => context.newPage(), 5000, 'page'); pages.push(page);
      page.on('pageerror', () => report.pageErrors++);
      if (i === 0) page.on('response', response => {
        if (response.url() === network.serviceUrl + '/api/rooms' && response.request().method() === 'POST' && response.ok())
          tokenRead = response.json().then(body => { hostToken = body.token; }).catch(() => {});
      });
      await task(() => page.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low', fps: 30, analog: 'light' }))), 2000, 'settings');
    }
    await Promise.all(pages.map(p => task(async () => {
      await p.goto(network.origin, { waitUntil: 'domcontentloaded', timeout: remaining(30000) });
      await p.locator('#title.show').waitFor({ timeout: remaining(30000) });
    }, 35000, 'title UI')));
    report.nativeRenderers = await Promise.all(pages.map(p => task(() => p.evaluate(() => {
      const gl = window.__cnd?.post?.renderer?.getContext(), ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return gl ? { renderer: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER), lost: gl.isContextLost() } : null;
    }), 2000, 'native renderer')));
    if (report.nativeRenderers.some(r => !r || r.lost || !/Metal/i.test(r.renderer) || /SwiftShader|llvmpipe|software/i.test(r.renderer))) throw Error('Both native Metal renderers required');
    const fill = (i, selector, value) => task(() => pages[i].locator(selector).fill(value, { timeout: remaining() }), 10000, 'UI fill');
    const click = (i, selector) => task(() => pages[i].locator(selector).click({ timeout: remaining() }), 10000, 'UI click');
    await fill(0, '#name', 'S03 Host'); await click(0, '#btn-host');
    await task(() => pages[0].locator('#lobby.show').waitFor({ timeout: remaining(15000) }), 15000, 'host lobby');
    const code = (await task(() => pages[0].locator('#lobby-code').textContent({ timeout: remaining() }), 10000, 'room code')).trim();
    await fill(1, '#name', 'S03 Guest'); await fill(1, '#code', code); await click(1, '#btn-join');
    await task(() => pages[0].waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: remaining(15000) }), 15000, 'two-player lobby');
    await click(0, '#btn-start');
    await Promise.all(pages.map(p => task(() => p.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: remaining(35000) }), 35000, 'actual Game start')));
    await Promise.all(pages.map((p, i) => task(() => p.evaluate(installObserver, i === 0 ? 'host' : 'guest'), 3000, 'observer install')));
    report.scope=env.S03_RESUME_SCOPE??'resume';
    do { report.before = await observe();
      const history=report.scope!=='resume-history'||report.before[1].ledger.some(e=>e.actor==='guest'&&e.reason==='ghost_capture');
      if (history&&report.before.every(r => r.seconds >= 5 && !r.faceActive && r.audioReady && r.visible)) break; await pause();
    } while (remaining());
    assertFrozen();
    report.fault = await task(() => pages[1].evaluate(() => window.__s03InducedResume.closeGuestLink()), 2000, 'single guest conn.close');
    let resumedAt;
    while (remaining()) {
      const rows = await observe();
      if (rows.some(r => !r.sameGame || r.destroyed || r.closed || r.rejects || r.hostLost)) throw Error('Original Game or resume failed');
      if (!resumedAt && rows[1].newLink && rows[1].admitted && rows[1].validStarts === 1 && rows[0].ready >= 1) {
        report.after = rows; resumedAt = Date.now();
      }
      if (resumedAt && Date.now() - resumedAt >= 5000) {
        report.continued = rows;
        report.assessment = assessResume({ ...report, faultCount: report.fault.faultCount });
        if (report.assessment.passed&&(report.scope!=='resume-history'||report.assessment.oldCaptureHistory==='observed-no-replay')) { report.passed = report.pageErrors === 0; break; }
      }
      await pause();
    }
    if (!report.passed) throw Error('Resume acceptance incomplete');
  } catch (error) {
    // No raw browser/provider error strings, URLs, tokens or room IDs in output.
    report.failure = { kind: error.name, stage: error.message.startsWith('120-second') ? 'scenario-deadline' : stage };
  } finally {
    ended = true; report.scenarioWallMs = Date.now() - started;
    const cleanupAt = Date.now();
    const cleanupGuard=setTimeout(()=>{report.cleanup.forcedDeadline=true;killOwned();try{vite?.httpServer?.closeAllConnections();}catch{}},PLAN.cleanupMs-1000);cleanupGuard.unref();
    if(pendingLaunch&&!server)await bounded(pendingLaunch,2000,'launch settlement').catch(()=>{ownershipError='launch-ownership-unconfirmed';});snapshot();
    report.last = await Promise.all(pages.map(p => bounded(p.evaluate(() => window.__s03InducedResume?.read() ?? null), 500, 'final observation').catch(() => null)));
    await Promise.all(pages.map(p => bounded(p.evaluate(() => window.__s03InducedResume?.stop()), 500, 'stop observer').catch(() => {})));
    report.cleanup.uiReturnedToTitle = await Promise.all(pages.map(p => bounded((async () => {
      if (await p.locator('#end.show').isVisible()) await p.locator('#btn-end-menu').click({ timeout: 500 });
      else if (await p.locator('body.ingame').count()) {
        await p.keyboard.press('Escape', { timeout: 500 }); await p.locator('#btn-quit').click({ timeout: 1000 });
      } else if (await p.locator('#lobby.show').isVisible()) await p.locator('#btn-leave').click({ timeout: 500 });
      return p.locator('#title.show').isVisible();
    })(), 3000, 'UI quit').catch(() => false)));
    if (tokenRead) await bounded(tokenRead, 500, 'host token read').catch(() => {});
    if (hostToken) report.cleanup.ownLeaseRevoked = await fetch(network.serviceUrl + '/api/session', {
      method: 'DELETE', headers: { Authorization: `Bearer ${hostToken}` }, signal: AbortSignal.timeout(3000),
    }).then(r => [204, 401].includes(r.status), () => false);
    hostToken = undefined;
    report.cleanup.contextsClosed = await Promise.all(contexts.map(c => bounded(c.close(), 5000, 'context close').then(() => true, () => false)));
    if (server) {
      await bounded(server.close(), 3000, 'server close').catch(()=>killOwned());
      const proc = server.process(); report.cleanup.browserExited = !!proc && (proc.exitCode !== null || proc.signalCode !== null);
    }
    if (vite) report.cleanup.viteClosed = await bounded(vite.close(), 3000, 'Vite close').then(() => true, () => false);
    if(snapshot()?.length)killOwned();await new Promise(r=>setTimeout(r,250));
    report.cleanup.ownedSurvivors=snapshot();report.cleanup.ownedHistory=owned?.history()??[];report.cleanup.ownershipError=ownershipError??null;
    report.cleanup.gpuReleased=!ownershipError&&(!report.gpuLaunchAttempted||!!owned&&Array.isArray(report.cleanup.ownedSurvivors)&&report.cleanup.ownedSurvivors.length===0)&&(!vite||report.cleanup.viteClosed===true);
    try { assertFrozen(); report.sourceStillFrozen = true; } catch { report.sourceStillFrozen = false; }
    report.cleanup.wallMs = Date.now() - cleanupAt;
    clearTimeout(cleanupGuard);
    report.passed &&= report.scenarioWallMs <= PLAN.scenarioMs && report.cleanup.wallMs <= PLAN.cleanupMs &&
      contexts.length === 2 && report.cleanup.contextsClosed.every(Boolean) && report.cleanup.gpuReleased && !report.cleanup.forcedDeadline &&
      report.cleanup.viteClosed && report.cleanup.ownLeaseRevoked === true && report.sourceStillFrozen;
    await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    await writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:report.cleanup.gpuReleased?'released':'cleanup-required',sourceRef,...report.cleanup},null,2)+'\n');
    console.log(JSON.stringify({ passed: report.passed, gpuLaunched: report.gpuLaunched, gpuReleased:report.cleanup.gpuReleased, report: resolve(out, 'report.json') }));
  }
  return report.passed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--run')) console.log(JSON.stringify({ prepared: true, gpuLaunched: false, httpSent: false, serversStarted: false, plan: PLAN }, null, 2));
  else run().then(pass => { process.exitCode = pass ? 0 : 1; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
