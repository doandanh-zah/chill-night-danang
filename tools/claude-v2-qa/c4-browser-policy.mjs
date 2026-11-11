// Gate and post-run assessment for the C4 actual-Game browser pass. Pure functions:
// no browser, server or GPU. See docs/miquang-v2/claude-v2-qa/C4-BROWSER-PLAN.md.
export const C4_BROWSER_PLAN = Object.freeze({
  version: 'c4-browser-reconnect-1', evidenceLevel: 'actual Game', contexts: 2, attempts: 1,
  scenarioMs: 180000, cleanupMs: 45000, stepLimits: Object.freeze({ evaluateMs: 5000, screenshotMs: 5000, contextCloseMs: 8000, videoSaveMs: 8000, browserCloseMs: 5000, serverCloseMs: 5000, viteCloseMs: 5000, fallbackReserveMs: 8000, fallbackTermMs: 3000, fallbackKillMs: 2000, reportMs: 3000 }), viewport: { width: 1000, height: 700 }, quality: 'low', fps: 30, iceTtlSeconds: 120,
  expectedResumeNotBeforeMs: 45000, expectedResumeNotAfterMs: 90000,
  boundary: 'Local DEV actual Game, scripted normal Input, S03-owned local service with short real TURN lease. Not trusted public pointer lock, human listening, phones or WAN.',
});

export function requireBrowserGrant(env) {
  const source = env.C4_BROWSER_SOURCE_REF;
  if (!/^[a-f0-9]{40}$/.test(source ?? '') || env.C4_BROWSER_GPU_GRANT !== source) throw Error('No launch: C4_BROWSER_GPU_GRANT must equal the exact C4_BROWSER_SOURCE_REF');
  for (const name of ['C4_BROWSER_SOURCE_ROOT', 'C4_BROWSER_FIXTURE', 'C4_BROWSER_OUT']) if (!env[name]) throw Error(`No launch: ${name} required`);
  if (!/^[a-f0-9]{64}$/.test(env.C4_BROWSER_FIXTURE_SHA256 ?? '')) throw Error('No launch: reviewed C4_BROWSER_FIXTURE_SHA256 required');
  return source;
}

export function validateBrowserFixture(fixture) {
  if (fixture?.owner !== 'S03' || fixture.requireRelayReady !== true) throw Error('S03-owned relay-ready fixture required');
  if (fixture.iceTtlSeconds !== C4_BROWSER_PLAN.iceTtlSeconds) throw Error('Fixture must declare the short real TURN lease this pass depends on');
  const service = new URL(fixture.serviceUrl), frontend = new URL(fixture.frontendOrigin);
  if (service.hostname !== '127.0.0.1' || frontend.hostname !== '127.0.0.1' || !frontend.port) throw Error('Loopback service and frontend required');
  return { serviceUrl: service.origin, origin: frontend.origin, port: Number(frontend.port) };
}

// A snapshot is only silent on purpose when it was primed after a real interruption.
// Bounds how long after the interruption ends a ledger entry may still first appear
// (one 200 ms snapshot period plus rAF delay before the page observer records it).
export const SILENT_HISTORY_SETTLE_MS = 1500;
const SILENT_EVIDENCE = Object.freeze({ 'data-gap': 'needs-prime-observed', background: 'document-hidden' });

function qualifiedGaps(trace) {
  return (Array.isArray(trace.presentationGaps) ? trace.presentationGaps : []).filter((gap) =>
    SILENT_EVIDENCE[gap?.kind] !== undefined && gap.silentEvidence === SILENT_EVIDENCE[gap.kind]
    && Number.isFinite(gap.fromMs) && Number.isFinite(gap.toMs) && gap.toMs >= gap.fromMs);
}

function firstSeenMs(events, eventId) {
  const seen = events.filter((e) => e.kind === 'ledger' && Number.isFinite(e.epochMs) && e.lifeEvents?.some((entry) => entry.eventId === eventId)).map((e) => e.epochMs);
  return seen.length ? Math.min(...seen) : null;
}

// Every local ghost capture is live and owed a face and a cue unless the trace holds
// positive evidence it first arrived inside a real gap. Absent evidence means missing.
function classifyLocalCaptures(name, trace, ledger, need) {
  const events = Array.isArray(trace.events) ? trace.events : [];
  const faces = events.filter((e) => e.kind === 'face-start').map((e) => e.eventId);
  const cueIds = events.filter((e) => e.kind === 'capture-audio-count').map((e) => e.eventId);
  const gaps = qualifiedGaps(trace);
  const out = { presented: [], missing: [], silent: [], finalLife: 'not-local' };
  need(faces.every((id) => id) && new Set(faces).size === faces.length, `${name}: duplicate or unattributed face`);
  for (const entry of ledger.filter((e) => e.actorId === trace.id && e.reason === 'ghost_capture')) {
    const tag = `${name}: local capture ${entry.eventId}${entry.remaining === 0 ? ' (final life)' : ''}`;
    let status;
    if (faces.includes(entry.eventId)) {
      status = 'presented';
      out.presented.push(entry.eventId);
      const cues = cueIds.filter((id) => id === entry.eventId).length;
      need(cues === 1, `${tag} has a face and ${cues} attributed capture cues, expected 1`);
    } else {
      const seenAt = firstSeenMs(events, entry.eventId);
      const gap = seenAt === null ? undefined : gaps.find((g) => seenAt >= g.fromMs && seenAt <= g.toMs + SILENT_HISTORY_SETTLE_MS);
      if (gap) {
        status = 'intentionally-silent';
        out.silent.push({ eventId: entry.eventId, remaining: entry.remaining, gapKind: gap.kind, firstSeenMs: seenAt });
        need(!cueIds.includes(entry.eventId), `${tag} was primed silently but still produced a capture cue`);
      } else {
        status = 'missing';
        out.missing.push(entry.eventId);
        need(false, `${tag} was deliverable live but produced no face${cueIds.includes(entry.eventId) ? '' : ' and no cue'}`);
      }
    }
    if (entry.remaining === 0) out.finalLife = status;
  }
  const local = new Set(ledger.filter((e) => e.actorId === trace.id && e.reason === 'ghost_capture').map((e) => e.eventId));
  need(faces.every((id) => local.has(id)), `${name}: face without a local ledger event`);
  need(trace.captureCueCount === out.presented.length, `${name}: capture cue count ${trace.captureCueCount} differs from ${out.presented.length} presented captures`);
  return out;
}

// Input is two per-context traces from the page observer; fails closed on any gap.
// Three outcomes: `failed` (a defect), `inconclusive-silent-history` (no defect, but at
// least one capture was legitimately not presented, so presentation of it is unproven)
// and `passed`. structuralPassed is true only for `passed`.
export function assessBrowserTrace({ host, guest, startedAtMs }) {
  const failures = [];
  const need = (ok, message) => { if (!ok) failures.push(message); };
  const resumes = (host.transport ?? []).filter((e) => e.reason === 'data-admitted' && e.resumed === true);
  need(resumes.length >= 1, 'no real ICE-driven resume was observed');
  for (const resume of resumes) {
    const offset = resume.at - startedAtMs;
    need(offset >= C4_BROWSER_PLAN.expectedResumeNotBeforeMs && offset <= C4_BROWSER_PLAN.expectedResumeNotAfterMs, `resume at ${offset} ms outside the expected rotation window`);
  }
  need(!(host.transport ?? []).some((e) => e.reason === 'remote-bye'), 'guest announced _bye during the round');
  need(guest.gameInstanceStable === true && host.gameInstanceStable === true, 'Game instance replaced during the round');
  need(guest.leftRound !== true, 'guest reached title or lobby during the round');
  need(Boolean(host.id) && Boolean(guest.id) && host.id !== guest.id, 'traces do not identify two distinct players');
  const ledgerOf = (trace) => trace.latest?.lifeEvents ?? [];
  const presentation = {};
  for (const [name, trace] of [['host', host], ['guest', guest]]) {
    const ledger = ledgerOf(trace);
    need(ledger.length === 3, `${name}: ledger incomplete`);
    need(ledger.every((e) => e.reason === 'ghost_capture'), `${name}: ledger holds a non-ghost loss, this pass needs three ghost captures`);
    need(ledger.every((e) => e.actorId === host.id || e.actorId === guest.id), `${name}: ledger entry for an unknown victim`);
    need(ledger.some((e) => e.remaining === 0), `${name}: ledger has no final-life entry`);
    presentation[name] = classifyLocalCaptures(name, trace, ledger, need);
  }
  need(JSON.stringify(ledgerOf(host)) === JSON.stringify(ledgerOf(guest)), 'host and guest ledgers differ');
  need((host.errors ?? [1]).length === 0 && (guest.errors ?? [1]).length === 0, 'page or console errors present');
  const silentHistory = ['host', 'guest'].flatMap((actor) => presentation[actor].silent.map((entry) => ({ actor, ...entry })));
  const verdict = failures.length ? 'failed' : silentHistory.length ? 'inconclusive-silent-history' : 'passed';
  return { verdict, structuralPassed: verdict === 'passed', failures, resumeCount: resumes.length, presentation, silentHistory,
    presentationComplete: verdict === 'passed', visualReviewRequired: true, humanAudioVerified: false, evidenceLevel: C4_BROWSER_PLAN.evidenceLevel };
}
