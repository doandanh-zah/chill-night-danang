import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { CAPTURE_GAME_PLAN, requireCaptureGameGrant, validateFixturePlan, finalizeCaptureVideos, assessCaptureTrace } from './capture-game-policy.mjs';

const source = 'a'.repeat(40), fixtureHash = 'b'.repeat(64);
test('new exact-source grant and reviewed S03 fixture are mandatory', () => {
  const env = { S04_CAPTURE_SOURCE_REF: source, S04_CAPTURE_GPU_GRANT: source, S04_CAPTURE_SOURCE_ROOT: '/frozen', S04_CAPTURE_FIXTURE_PLAN: '/s03/fixture.json', S04_CAPTURE_FIXTURE_SHA256: fixtureHash };
  assert.equal(requireCaptureGameGrant(env), source);
  for (const bad of [{ S04_CAPTURE_GPU_GRANT: '' }, { S04_CAPTURE_SOURCE_REF: 'abc' }, { S04_CAPTURE_SOURCE_ROOT: '' }, { S04_CAPTURE_FIXTURE_SHA256: '' }]) assert.throws(() => requireCaptureGameGrant({ ...env, ...bad }));
  assert.equal(CAPTURE_GAME_PLAN.contexts, 2); assert.equal(CAPTURE_GAME_PLAN.scenarioMs, 180000);
});

test('prepare and refused run open no browser/server and need no frozen source', () => {
  const runner = new URL('capture-game-run.mjs', import.meta.url);
  const prepared = JSON.parse(execFileSync(process.execPath, [runner.pathname, '--prepare'], { encoding: 'utf8' }));
  assert(prepared.prepared); assert.equal(prepared.gpuLaunched, false); assert.equal(prepared.serversStarted, false); assert.equal(prepared.httpSent, false);
  const refused = spawnSync(process.execPath, [runner.pathname, '--run'], { encoding: 'utf8', env: { ...process.env, S04_CAPTURE_SOURCE_REF: '', S04_CAPTURE_GPU_GRANT: '' } });
  assert.equal(refused.status, 1); assert.match(refused.stderr, /No launch: require a new root/); assert.equal(refused.stdout, '');
  const profileRefused = spawnSync(process.execPath, [runner.pathname, '--run'], { encoding: 'utf8', env: { ...process.env,
    S04_CAPTURE_SOURCE_REF: source, S04_CAPTURE_GPU_GRANT: source, S04_CAPTURE_SOURCE_ROOT: '/absent',
    S04_CAPTURE_FIXTURE_PLAN: '/absent.json', S04_CAPTURE_FIXTURE_SHA256: fixtureHash,
    S04_CAPTURE_PROFILE: '1', S04_CAPTURE_PROFILE_GRANT: '' } });
  assert.equal(profileRefused.status, 1); assert.match(profileRefused.stderr, /Separate exact-source profile grant required/);
});

test('fixture accepts ordinary S03 URL config and only a frozen owned optional ICE adapter', () => {
  const p = { owner: 'S03', requireRelayReady: true, serviceUrl: 'http://127.0.0.1:60441', frontendOrigin: 'http://127.0.0.1:60440', rotationResume: null };
  assert.equal(validateFixturePlan(p).port, 60440);
  assert.doesNotThrow(() => validateFixturePlan({ ...p, rotationResume: { path: 'tools/s03-capture-ice-case.mjs', sha256: fixtureHash } }));
  for (const bad of [{ owner: 'S04' }, { requireRelayReady: false }, { serviceUrl: 'https://user:secret@host.test' }, { serviceUrl: 'https://host.test/?token=secret' }, { frontendOrigin: 'https://public.test' }, { rotationResume: { path: 'tools/s03/../../src/net.js', sha256: fixtureHash } }]) assert.throws(() => validateFixturePlan({ ...p, ...bad }));
});

test('both contexts finalize and both videos saveAs before owning BrowserServer closes', async () => {
  const log = [], contexts = [0, 1].map(i => ({ async close() { log.push(`context${i}`); } }));
  const videos = [0, 1].map(i => ({ path() { throw Error('remote path unavailable'); }, async saveAs(path) { log.push(`save${i}`); assert.match(path, /continuous.webm$/); } }));
  const proc = { exitCode: null, signalCode: null }, server = { async close() { log.push('server'); proc.exitCode = 0; }, process: () => proc };
  const result = await finalizeCaptureVideos({ contexts, videos, server, out: '/evidence' });
  assert(log.indexOf('save0') > log.indexOf('context1')); assert(log.indexOf('save1') < log.indexOf('server')); assert(result.videos.every(v => v.saved)); assert(result.serverExited); assert.equal(result.audioRecorded, false);
});

test('a failed video copy preserves the other video and still releases BrowserServer', async () => {
  let copied = false, closed = false;
  const result = await finalizeCaptureVideos({ contexts: [{ close: async () => {} }, { close: async () => {} }],
    videos: [{ saveAs: async () => { throw Error('copy failed'); } }, { saveAs: async () => { copied = true; } }],
    server: { close: async () => { closed = true; }, process: () => ({ exitCode: 0, signalCode: null }) }, out: '/evidence' });
  assert(copied && closed); assert(!result.videos[0].saved); assert(result.videos[1].saved);
});

function traces() {
  const lifeEvents = ['host', 'guest', 'guest'].map((actorId, i) => ({ eventId: `ghost:${i}`, actorId, reason: 'ghost_capture', remaining: 2 - i, at: 40000 + i * 15000 }));
  return ['host', 'guest'].map((id, index) => ({ id, roundId: 'r', seed: 123, stopReason: 'terminal', endOverlap: false,
    samples: [{ gameSeconds: 0, faceActive: false, endVisible: false, audio: { prepared: true, horrorReady: true, ctxState: 'running', captureHasScream: true } }],
    latest: { roundId: 'r', phase: 'lost', teamLives: 0, gameSeconds: 80, lifeEvents, aiDistance: 20, captureAssetStatus: 'selected-ghost-rigged-derivative', renderSettings: { quality: 'low' }, audio: { captureCount: index === 0 ? 1 : 2 } },
    events: [...lifeEvents.filter(e => e.actorId === id).flatMap((e, i) => [{ kind: 'face-start', eventId: e.eventId, perfMs: e.at }, { kind: 'capture-audio-count', eventId: e.eventId, count: i + 1, perfMs: e.at }, { kind: 'face-end', eventId: e.eventId, perfMs: e.at + 1100 }]), { kind: 'end-panel', perfMs: 71120 }],
  }));
}
test('acceptance joins real life ledger, local face intervals, audio counts and final UI order', () => {
  const ok = assessCaptureTrace(traces()); assert(ok.structuralPassed); assert(ok.visualReviewRequired); assert.equal(ok.audioListeningProven, false);
  for (const mutate of [
    rows => rows[0].events.push({ kind: 'face-start', eventId: 'ghost:1', perfMs: 55000 }),
    rows => rows[1].events.find(e => e.kind === 'end-panel').perfMs = 70001,
    rows => rows[1].endOverlap = true,
    rows => rows[1].latest.audio.captureCount = 1,
    rows => rows[1].events.find(e => e.kind === 'capture-audio-count').perfMs += 1000,
    rows => rows[0].latest.aiDistance = 0,
  ]) { const rows = traces(); mutate(rows); assert(!assessCaptureTrace(rows).structuralPassed); }
});
