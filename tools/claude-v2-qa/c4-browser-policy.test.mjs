// Evidence level: CPU module. Tests only the refusal gate and the post-run assessment
// of the prepared browser pass. It does not start a browser and is not browser evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireBrowserGrant, validateBrowserFixture, assessBrowserTrace, C4_BROWSER_PLAN } from './c4-browser-policy.mjs';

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

function passingTrace() {
  const ledger = [{ eventId: 'e1', actorId: 'host', reason: 'ghost_capture', remaining: 2, at: 30000 }, { eventId: 'e2', actorId: 'guest', reason: 'ghost_capture', remaining: 1, at: 50000 }, { eventId: 'e3', actorId: 'guest', reason: 'ghost_capture', remaining: 0, at: 78000 }];
  const trace = (id, faces) => ({ id, events: faces.map((eventId) => ({ kind: 'face-start', eventId })), latest: { lifeEvents: ledger }, captureCueCount: faces.length, gameInstanceStable: true, leftRound: false, errors: [], transport: [] });
  const host = trace('host', ['e1']); host.transport = [{ reason: 'data-admitted', resumed: true, at: 60000 }];
  return { host, guest: trace('guest', ['e2', 'e3']), startedAtMs: 0 };
}

test('[CPU module] browser assessment accepts a coherent trace and fails closed on each defect it exists to catch', () => {
  assert.deepEqual(assessBrowserTrace(passingTrace()).failures, []);
  const passed = assessBrowserTrace(passingTrace());
  assert.equal(passed.humanAudioVerified, false); assert.equal(passed.visualReviewRequired, true);
  const mutate = (fn) => { const t = passingTrace(); fn(t); return assessBrowserTrace(t); };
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
  };
  for (const [name, fn] of Object.entries(cases)) assert.equal(mutate(fn).structuralPassed, false, name);
});
