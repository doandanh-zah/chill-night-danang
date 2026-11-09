// Gate and post-run assessment for the C4 actual-Game browser pass. Pure functions:
// no browser, server or GPU. See docs/miquang-v2/claude-v2-qa/C4-BROWSER-PLAN.md.
export const C4_BROWSER_PLAN = Object.freeze({
  version: 'c4-browser-reconnect-1', evidenceLevel: 'actual Game', contexts: 2, attempts: 1,
  scenarioMs: 180000, cleanupMs: 45000, viewport: { width: 1000, height: 700 }, quality: 'low', fps: 30, iceTtlSeconds: 120,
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

// Input is two per-context traces from the page observer; fails closed on any gap.
export function assessBrowserTrace({ host, guest, startedAtMs }) {
  const failures = [];
  const need = (ok, message) => { if (!ok) failures.push(message); };
  const faceEvents = (trace) => trace.events.filter((e) => e.kind === 'face-start').map((e) => e.eventId);
  const resumes = host.transport.filter((e) => e.reason === 'data-admitted' && e.resumed === true);
  need(resumes.length >= 1, 'no real ICE-driven resume was observed');
  for (const resume of resumes) {
    const offset = resume.at - startedAtMs;
    need(offset >= C4_BROWSER_PLAN.expectedResumeNotBeforeMs && offset <= C4_BROWSER_PLAN.expectedResumeNotAfterMs, `resume at ${offset} ms outside the expected rotation window`);
  }
  need(!host.transport.some((e) => e.reason === 'remote-bye'), 'guest announced _bye during the round');
  need(guest.gameInstanceStable === true && host.gameInstanceStable === true, 'Game instance replaced during the round');
  need(guest.leftRound !== true, 'guest reached title or lobby during the round');
  for (const [name, trace] of [['host', host], ['guest', guest]]) {
    const faces = faceEvents(trace);
    need(faces.every((id) => id) && new Set(faces).size === faces.length, `${name}: duplicate or unattributed face`);
    const ledger = trace.latest?.lifeEvents ?? [];
    need(ledger.length === 3, `${name}: ledger incomplete`);
    const local = ledger.filter((e) => e.actorId === trace.id && e.reason === 'ghost_capture').map((e) => e.eventId);
    need(faces.every((id) => local.includes(id)), `${name}: face without a local ledger event`);
    need(trace.captureCueCount === faces.length, `${name}: capture cue count ${trace.captureCueCount} differs from ${faces.length} faces`);
  }
  need(JSON.stringify(host.latest?.lifeEvents) === JSON.stringify(guest.latest?.lifeEvents), 'host and guest ledgers differ');
  need(host.errors.length === 0 && guest.errors.length === 0, 'page or console errors present');
  return { structuralPassed: failures.length === 0, failures, resumeCount: resumes.length, visualReviewRequired: true, humanAudioVerified: false, evidenceLevel: C4_BROWSER_PLAN.evidenceLevel };
}
