import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { PLAN, assessResume, requireGrant } from '../tools/s03-induced-resume.mjs';

// Synthetic assessment rows only; these tests do not represent a browser run.
function evidence(history = true) {
  const old = { event: 'old-event-fingerprint', actor: 'guest', reason: 'ghost_capture', remaining: 2, at: 2000 };
  const row = role => ({ role, round: 'round-fingerprint', roster: ['host-fingerprint', 'guest-fingerprint'],
    sameGame: true, sameIdentity: true, sameRound: true, destroyed: false, closed: false, started: true, finished: false,
    revision: 10, seconds: 8, link: 1, ledger: history ? [old] : [], lives: history ? 2 : 3,
    captureCount: role === 'guest' && history ? 1 : 0, faceStarts: role === 'guest' && history ? 1 : 0,
    faceActive: false, audioReady: true, visible: true, rejects: 0, hostLost: 0, applicationReject: null,
    trace: [], reconnected: 0, starts: 0, validStarts: 0, ready: 0, faultCount: 0 });
  const before = [row('host'), row('guest')], after = structuredClone(before);
  for (const r of after) Object.assign(r, { revision: 20, seconds: 9, link: 2, open: true, admitted: true,
    trace: [{ reason: 'data-admitted', resumed: true, link: 2 }] });
  Object.assign(after[0], { reconnected: 1, ready: 1 });
  Object.assign(after[1], { starts: 1, validStarts: 1, newLink: true, faultCount: 1 });
  after[1].trace.unshift({ reason: 'data-recovery-started' });
  const continued = structuredClone(after);
  for (const r of continued) Object.assign(r, { seconds: 15, revision: 30 });
  return { before, after, continued, faultCount: 1 };
}

test('both positive proof and old-history coverage require explicit observed evidence', () => {
  assert.equal(assessResume(evidence()).passed, true);
  assert.equal(assessResume(evidence()).oldCaptureHistory, 'observed-no-replay');
  const noHistory = assessResume(evidence(false));
  assert.equal(noHistory.passed, true); assert.equal(noHistory.oldCaptureHistory, 'not-exercised');
  assert.equal(assessResume({ before: [] }).passed, false);
});

test('rejects restored/replaced Games, missing handshake, stale snapshots and different ledgers', () => {
  const mutations = [
    e => { e.faultCount = 2; },
    e => { e.after[1].sameGame = false; },
    e => { e.continued[1].sameIdentity = false; },
    e => { e.after[1].validStarts = 0; },
    e => { e.after[0].ready = 0; },
    e => { e.after[0].reconnected = 0; },
    e => { e.after[1].trace = []; },
    e => { e.after[1].rejects = 1; },
    e => { e.continued[1].trace.push({ reason: 'remote-bye' }); },
    e => { e.continued[1].revision = e.after[1].revision; },
    e => { e.continued[1].seconds = e.after[1].seconds; },
    e => { e.continued[1].ledger[0].event = 'different-event'; },
    e => { for (const r of e.continued) r.ledger = []; },
  ];
  for (const mutate of mutations) { const e = evidence(); mutate(e); assert.equal(assessResume(e).passed, false, mutate.toString()); }
});

test('old capture sound or face replay fails; a new authority event can account for a new presentation', () => {
  for (const key of ['captureCount', 'faceStarts']) {
    const e = evidence(); e.continued[1][key]++;
    assert.equal(assessResume(e).checks.noCaptureReplay, false);
    assert.equal(assessResume(e).oldCaptureHistory, 'inconclusive-or-replay');
  }
  const e = evidence(false), event = { event: 'new-event', actor: 'guest', reason: 'ghost_capture', remaining: 2, at: 11000 };
  for (const r of e.continued) { r.ledger.push(event); r.lives = 2; }
  e.continued[1].captureCount++; e.continued[1].faceStarts++;
  assert.equal(assessResume(e).passed, true);
  const ambiguous = evidence();
  for (const r of ambiguous.continued) r.ledger.push({ ...event, remaining: 1 });
  assert.equal(assessResume(ambiguous).checks.noCaptureReplay, false, 'old and new cues cannot be attributed from counts');
});

test('launch grant fails closed and prepare starts no browser, HTTP or server', () => {
  const ref = 'a'.repeat(40), env = { S03_RESUME_SOURCE_REF: ref, S03_RESUME_GPU_GRANT: ref,
    S03_RESUME_SOURCE_ROOT: '/frozen', S03_RESUME_FIXTURE_PLAN: '/fixture.json',
    S03_RESUME_FIXTURE_SHA256: 'b'.repeat(64), S03_RESUME_OUT: '/unique-output' };
  assert.throws(() => requireGrant({}));
  assert.throws(() => requireGrant({ ...env, S03_RESUME_GPU_GRANT: 'c'.repeat(40) }));
  assert.equal(requireGrant(env), ref);
  assert.equal(requireGrant({...env,S03_RESUME_SCOPE:'resume-history'}),ref);
  assert.throws(()=>requireGrant({...env,S03_RESUME_SCOPE:'invalid'}));
  const tool = new URL('../tools/s03-induced-resume.mjs', import.meta.url);
  const prepared = JSON.parse(execFileSync(process.execPath, [tool.pathname, '--prepare'], { encoding: 'utf8' }));
  assert.equal(prepared.gpuLaunched, false); assert.equal(prepared.httpSent, false); assert.equal(prepared.serversStarted, false);
  const noGrant = spawnSync(process.execPath, [tool.pathname, '--run'], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(noGrant.status, 1); assert.match(noGrant.stderr, /Fresh S03_RESUME_GPU_GRANT/);
  assert.equal(PLAN.scenarioMs, 120000); assert.equal(PLAN.cleanupMs, 30000);
});
