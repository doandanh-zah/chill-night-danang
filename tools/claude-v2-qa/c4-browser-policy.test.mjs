// Evidence level: CPU module. Tests only the refusal gate and the post-run assessment
// of the prepared browser pass. It does not start a browser and is not browser evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireBrowserGrant, validateBrowserFixture, assessBrowserTrace, C4_BROWSER_PLAN, SILENT_HISTORY_SETTLE_MS } from './c4-browser-policy.mjs';
import { passingTrace, presentedEvents } from './lib/c4-trace-fixture.mjs';

const SHA = 'a'.repeat(40);
const grant = { C4_BROWSER_SOURCE_REF: SHA, C4_BROWSER_GPU_GRANT: SHA, C4_BROWSER_SOURCE_ROOT: '/frozen', C4_BROWSER_FIXTURE: '/f.json', C4_BROWSER_FIXTURE_SHA256: 'b'.repeat(64), C4_BROWSER_OUT: '/out' };
const RUNNER = fileURLToPath(new URL('./c4-browser-reconnect.mjs', import.meta.url));

test('[CPU module] browser runner defaults to a no-launch plan and refuses --run without a grant', () => {
  const plan = spawnSync(process.execPath, [RUNNER], { encoding: 'utf8' });
  assert.equal(plan.status, 0, plan.stderr);
  const parsed = JSON.parse(plan.stdout);
  assert.equal(parsed.executed, false); assert.equal(parsed.gpuLaunched, false);
  const refused = spawnSync(process.execPath, [RUNNER, '--run'], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /No launch/);
});

test('[CPU module] grant must match the exact source SHA and fixture must declare the short real TURN lease', () => {
  assert.equal(requireBrowserGrant(grant), SHA);
  assert.throws(() => requireBrowserGrant({ ...grant, C4_BROWSER_GPU_GRANT: 'c'.repeat(40) }), /No launch/);
  assert.throws(() => requireBrowserGrant({ ...grant, C4_BROWSER_SOURCE_ROOT: '' }), /No launch/);
  const fixture = { owner: 'S03', requireRelayReady: true, iceTtlSeconds: C4_BROWSER_PLAN.iceTtlSeconds, serviceUrl: 'http://127.0.0.1:60441', frontendOrigin: 'http://127.0.0.1:60440' };
  assert.equal(validateBrowserFixture(fixture).port, 60440);
  assert.throws(() => validateBrowserFixture({ ...fixture, iceTtlSeconds: 600 }), /short real TURN/);
  assert.throws(() => validateBrowserFixture({ ...fixture, owner: 'C4' }), /S03-owned/);
});

const mutate = (fn) => { const t = passingTrace(); fn(t); return assessBrowserTrace(t); };
const dropEvent = (trace, kind, eventId) => { trace.events = trace.events.filter((e) => !(e.kind === kind && e.eventId === eventId)); };

test('[CPU module] browser assessment accepts a coherent trace and fails closed on each defect it exists to catch', () => {
  const passed = assessBrowserTrace(passingTrace());
  assert.deepEqual(passed.failures, []);
  assert.equal(passed.verdict, 'passed'); assert.equal(passed.structuralPassed, true); assert.equal(passed.presentationComplete, true);
  assert.deepEqual(passed.silentHistory, []);
  assert.deepEqual(passed.presentation.guest.presented, ['e2', 'e3']);
  assert.equal(passed.presentation.guest.finalLife, 'presented');
  assert.equal(passed.humanAudioVerified, false); assert.equal(passed.visualReviewRequired, true);
  const cases = {
    'no resume': (t) => { t.host.transport = []; },
    'guest left': (t) => { t.guest.leftRound = true; },
    'bye observed': (t) => { t.host.transport.push({ reason: 'remote-bye', at: 60100 }); },
    'replayed face': (t) => { t.guest.events.push({ kind: 'face-start', eventId: 'e2' }); },
    'face without local event': (t) => { t.host.events.push({ kind: 'face-start', eventId: 'e3' }); },
    'cue count differs': (t) => { t.guest.captureCueCount = 3; },
    'ledger diverged': (t) => { t.guest.latest = { lifeEvents: t.guest.latest.lifeEvents.slice(0, 2) }; },
    'game replaced': (t) => { t.host.gameInstanceStable = false; },
    'page error': (t) => { t.host.errors = [{}]; },
    'resume outside window': (t) => { t.host.transport[0].at = 10000; },
    'unknown victim': (t) => { for (const trace of [t.host, t.guest]) trace.latest.lifeEvents[0].actorId = 'stranger'; },
    'non-ghost ledger': (t) => { for (const trace of [t.host, t.guest]) trace.latest.lifeEvents[2].reason = 'other'; },
    'unidentified trace': (t) => { delete t.guest.id; },
    'errors field absent': (t) => { delete t.host.errors; },
  };
  for (const [name, fn] of Object.entries(cases)) {
    const result = mutate(fn);
    assert.equal(result.verdict, 'failed', name); assert.equal(result.structuralPassed, false, name); assert.ok(result.failures.length > 0, name);
  }
});

test('[CPU module] all three ghost captures with no face events and cue 0 is a failure, not a structural pass (PR69 review)', () => {
  const result = mutate((t) => { for (const trace of [t.host, t.guest]) { trace.events = []; trace.captureCueCount = 0; } });
  assert.equal(result.structuralPassed, false);
  assert.equal(result.verdict, 'failed');
  assert.deepEqual(result.presentation.host.missing, ['e1']);
  assert.deepEqual(result.presentation.guest.missing, ['e2', 'e3']);
  assert.equal(result.presentation.guest.finalLife, 'missing');
  assert.ok(result.failures.some((f) => /e3 \(final life\).*no face and no cue/.test(f)), result.failures.join('|'));
});

test('[CPU module] each local capture needs its own face and its own cue, the final life included', () => {
  const faceless = mutate((t) => { dropEvent(t.guest, 'face-start', 'e3'); t.guest.captureCueCount = 1; dropEvent(t.guest, 'capture-audio-count', 'e3'); });
  assert.equal(faceless.verdict, 'failed'); assert.equal(faceless.presentation.guest.finalLife, 'missing');
  assert.ok(faceless.failures.some((f) => f.includes('final life')));

  const cueless = mutate((t) => { dropEvent(t.guest, 'capture-audio-count', 'e2'); t.guest.captureCueCount = 1; });
  assert.equal(cueless.verdict, 'failed');
  assert.ok(cueless.failures.some((f) => /e2 has a face and 0 attributed capture cues/.test(f)), cueless.failures.join('|'));

  const finalCueless = mutate((t) => { dropEvent(t.guest, 'capture-audio-count', 'e3'); t.guest.captureCueCount = 1; });
  assert.ok(finalCueless.failures.some((f) => /e3 \(final life\) has a face and 0/.test(f)), finalCueless.failures.join('|'));

  // Right total, wrong capture: an aggregate count alone would accept this.
  const misattributed = mutate((t) => { t.guest.events.find((e) => e.kind === 'capture-audio-count' && e.eventId === 'e3').eventId = 'e2'; });
  assert.equal(misattributed.verdict, 'failed');

  const hostFinal = mutate((t) => {
    for (const trace of [t.host, t.guest]) trace.latest.lifeEvents[2].actorId = 'host';
    t.guest.events = presentedEvents(['e2']); t.guest.captureCueCount = 1;
    t.host.events = presentedEvents(['e1']); t.host.captureCueCount = 1;
  });
  assert.equal(hostFinal.verdict, 'failed'); assert.equal(hostFinal.presentation.host.finalLife, 'missing');
});

// e3 first reaches the guest inside a real gap: no face, no cue, primed on arrival.
function silentFinalLife(t, gap, seenAt = 5000) {
  dropEvent(t.guest, 'face-start', 'e3'); dropEvent(t.guest, 'capture-audio-count', 'e3');
  t.guest.captureCueCount = 1;
  t.guest.events.push({ kind: 'ledger', epochMs: seenAt, lifeEvents: t.guest.latest.lifeEvents });
  if (gap) t.guest.presentationGaps = [gap];
}
const REAL_GAP = { kind: 'data-gap', fromMs: 4000, toMs: 4800, silentEvidence: 'needs-prime-observed' };

test('[CPU module] history primed after a real gap neither fails nor counts as presented', () => {
  for (const gap of [REAL_GAP, { kind: 'background', fromMs: 4000, toMs: 4800, silentEvidence: 'document-hidden' }]) {
    const result = mutate((t) => silentFinalLife(t, gap));
    assert.deepEqual(result.failures, [], gap.kind);
    assert.equal(result.verdict, 'inconclusive-silent-history', gap.kind);
    assert.equal(result.structuralPassed, false, `${gap.kind}: not a pass`);
    assert.equal(result.presentationComplete, false, gap.kind);
    assert.deepEqual(result.presentation.guest.presented, ['e2'], `${gap.kind}: not counted as presented`);
    assert.equal(result.presentation.guest.finalLife, 'intentionally-silent', gap.kind);
    assert.deepEqual(result.silentHistory, [{ actor: 'guest', eventId: 'e3', remaining: 0, gapKind: gap.kind, firstSeenMs: 5000 }], gap.kind);
  }
});

test('[CPU module] silence is only excused by positive evidence of a real gap', () => {
  const cases = {
    'no gap recorded, as in a healthy rotation': [null],
    'gap evidence never observed': [{ ...REAL_GAP, silentEvidence: null }],
    'background claimed with data-gap evidence': [{ ...REAL_GAP, kind: 'background' }],
    'unknown gap kind': [{ ...REAL_GAP, kind: 'rotation' }],
    'gap never closed': [{ ...REAL_GAP, toMs: null }],
    'capture first seen before the gap': [REAL_GAP, 3999],
    'capture first seen after the settle window': [REAL_GAP, 4800 + SILENT_HISTORY_SETTLE_MS + 1],
  };
  for (const [name, [gap, seenAt]] of Object.entries(cases)) {
    const result = mutate((t) => silentFinalLife(t, gap, seenAt));
    assert.equal(result.verdict, 'failed', name);
    assert.deepEqual(result.silentHistory, [], name);
    assert.equal(result.presentation.guest.finalLife, 'missing', name);
  }
  const noLedgerEvidence = mutate((t) => { silentFinalLife(t, REAL_GAP); t.guest.events = t.guest.events.filter((e) => e.kind !== 'ledger'); });
  assert.equal(noLedgerEvidence.verdict, 'failed', 'first arrival must be recorded');
  const stillCued = mutate((t) => { silentFinalLife(t, REAL_GAP); t.guest.events.push({ kind: 'capture-audio-count', count: 2, eventId: 'e3' }); t.guest.captureCueCount = 1; });
  assert.equal(stillCued.verdict, 'failed', 'primed history must not cue');
  assert.ok(stillCued.failures.some((f) => /primed silently but still produced/.test(f)));
});
