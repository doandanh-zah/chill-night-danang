import { createHash } from 'node:crypto';

export const CAPTURE_GAME_PLAN = Object.freeze({
  version: 's04-capture-game-2-timecode', contexts: 2, attempts: 1,
  scenarioMs: 180000, cleanupMs: 45000, sampleMs: 100, controlMs: 100,
  viewport: { width: 1000, height: 700 }, quality: 'low', fps: 30,
  expectedVictims: ['host', 'guest', 'guest'],
  sourceRef: null, launchAuthorized: false,
  boundary: 'Local DEV actual Game, normal rAF/AI/authority; scripted Input with debug position observations. Not trusted public pointer-lock, human audio, phone or WAN acceptance.',
  ice: 'One optional S03-owned TTL/rotation/resume case within the same 180 seconds; no S04 network fault or credential implementation.',
});
export const sha256 = data => createHash('sha256').update(data).digest('hex');

export function requireCaptureGameGrant(env) {
  const source = env.S04_CAPTURE_SOURCE_REF;
  if (!/^[a-f0-9]{40}$/.test(source ?? '') || env.S04_CAPTURE_GPU_GRANT !== source)
    throw Error('No launch: require a new root S04_CAPTURE_GPU_GRANT equal to exact S04_CAPTURE_SOURCE_REF');
  if (!env.S04_CAPTURE_SOURCE_ROOT) throw Error('Frozen S04_CAPTURE_SOURCE_ROOT required');
  if (!env.S04_CAPTURE_FIXTURE_PLAN || !/^[a-f0-9]{64}$/.test(env.S04_CAPTURE_FIXTURE_SHA256 ?? ''))
    throw Error('S03 fixture plan and reviewed SHA256 required before launch');
  return source;
}

export function validateFixturePlan(plan) {
  if (plan?.owner !== 'S03' || plan.requireRelayReady !== true) throw Error('S03-owned normal relay-ready fixture required; do not patch Net');
  const service = new URL(plan.serviceUrl), frontend = new URL(plan.frontendOrigin);
  if (service.username || service.password || service.search || service.hash || service.pathname !== '/') throw Error('Clean network service origin required');
  if (service.protocol !== 'https:' && !(service.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(service.hostname))) throw Error('Unsafe network fixture URL');
  if (frontend.protocol !== 'http:' || frontend.hostname !== '127.0.0.1' || !frontend.port || frontend.origin !== plan.frontendOrigin) throw Error('Explicit loopback frontend origin required');
  if (plan.rotationResume !== null && plan.rotationResume !== undefined) {
    const r = plan.rotationResume;
    if (typeof r.path !== 'string' || !/^tools\/s03[^\\]*\.mjs$/.test(r.path) || r.path.split('/').includes('..') || !/^[a-f0-9]{64}$/.test(r.sha256 ?? '')) throw Error('Optional ICE adapter must be reviewed frozen S03 tool + SHA256');
  }
  return { serviceUrl: service.origin, port: Number(frontend.port), origin: frontend.origin };
}

export async function bounded(promise, ms, label) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`${label} timeout`)), Math.max(1, ms)); })]); }
  finally { clearTimeout(timer); }
}

// BrowserServer owns remote video artifacts until server.close(). Finalize all
// contexts, then copy via saveAs(), then close/kill server. Keep failure videos.
export async function finalizeCaptureVideos({ contexts, videos, server, out, bound = bounded }) {
  const result = { contextsClosed: [], videos: [], serverExited: false, audioRecorded: false };
  result.contextsClosed = await Promise.all(contexts.map(c => bound(Promise.resolve().then(() => c.close()), 10000, 'context video finalize').then(() => true, () => false)));
  result.videos = await Promise.all(videos.map(async (video, i) => {
    const path = `${out}/${i === 0 ? 'host' : 'guest'}-continuous.webm`;
    try {
      if (!video || !result.contextsClosed[i]) throw Error('recording context not finalized');
      await bound(video.saveAs(path), 15000, 'video saveAs');
      return { path, saved: true, audioRecorded: false };
    } catch (error) { return { path, saved: false, error: error.message, audioRecorded: false }; }
  }));
  if (server) {
    try { await bound(Promise.resolve().then(() => server.close()), 4000, 'BrowserServer close'); }
    catch {
      try { await bound(Promise.resolve().then(() => server.kill()), 2000, 'BrowserServer kill'); }
      catch { try { server.process()?.kill('SIGKILL'); } catch { /* Report exit failure below. */ } }
    }
    const proc = server.process();
    result.serverExited = !!proc && (proc.exitCode !== null || proc.signalCode !== null);
  }
  return result;
}

export function assessCaptureTrace(rows) {
  if (rows.length !== 2 || rows.some(r => !r?.id || !r.samples?.length || !Array.isArray(r.latest?.lifeEvents))) throw Error('Two observed real Games required');
  const host = rows[0], guest = rows[1], ledger = host.latest.lifeEvents;
  const checks = {}, issues = [];
  const check = (key, ok) => { checks[key] = !!ok; if (!ok) issues.push(key); };
  check('sameRound', host.roundId === guest.roundId && host.latest.roundId === guest.latest.roundId && Number.isInteger(host.seed) && host.seed === guest.seed);
  check('threeGhostCaptures', ledger.length === 3 && ledger.every((e, i) => e.reason === 'ghost_capture' && e.actorId === [host.id, guest.id, guest.id][i] && e.remaining === 2 - i));
  check('guestLedgerConverged', JSON.stringify(ledger) === JSON.stringify(guest.latest.lifeEvents));
  check('realTerminalLives', rows.every(r => r.latest.phase === 'lost' && r.latest.teamLives === 0));
  check('normalClocksAndAI', rows.every(r => r.latest.gameSeconds > r.samples[0].gameSeconds + 30) && host.latest.aiDistance > .5);
  for (const [index, row] of rows.entries()) {
    const local = ledger.filter(e => e.actorId === row.id);
    const faces = row.events.filter(e => e.kind === 'face-start');
    check(`actor${index}LocalFaceOnly`, faces.length === local.length && faces.every(f => local.some(e => e.eventId === f.eventId)));
    check(`actor${index}NoReplay`, new Set(faces.map(f => f.eventId)).size === faces.length);
    check(`actor${index}SelectedGhostLow`, row.latest.captureAssetStatus === 'selected-ghost-rigged-derivative' && row.latest.renderSettings?.quality === 'low');
    check(`actor${index}NoFaceOverEndPanel`, !row.samples.some(s => s.faceActive && s.endVisible) && row.endOverlap !== true);
    check(`actor${index}AudioReady`, row.samples.some(s => s.audio.prepared && s.audio.horrorReady && s.audio.ctxState === 'running' && s.audio.captureHasScream));
    check(`actor${index}CaptureAudio`, row.latest.audio.captureCount === local.length);
    const cues = row.events.filter(e => e.kind === 'capture-audio-count');
    check(`actor${index}AudioTimestamps`, cues.length === local.length && cues.every((c, i) => c.count === i + 1 && faces.some(f => f.eventId === c.eventId && Math.abs(f.perfMs - c.perfMs) <= 200)));
    check(`actor${index}NoControllerFailure`, row.stopReason === null || row.stopReason === 'terminal');
  }
  const final = ledger[2], victim = rows.find(r => r.id === final?.actorId);
  const start = victim?.events.find(e => e.kind === 'face-start' && e.eventId === final.eventId);
  const end = victim?.events.find(e => e.kind === 'face-end' && e.eventId === final.eventId);
  const panel = victim?.events.find(e => e.kind === 'end-panel');
  check('thirdLifeFaceBeforeEnd', !!start && !!end && !!panel && start.perfMs < end.perfMs && end.perfMs <= panel.perfMs && end.perfMs - start.perfMs >= 700 && end.perfMs - start.perfMs <= 1500);
  return { structuralPassed: issues.length === 0, checks, issues, visualReviewRequired: true, audioListeningProven: false };
}
