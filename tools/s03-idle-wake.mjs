// Read-only natural-idle acceptance. Never suspends/restarts/deploys or allocates rooms.
import { performance } from 'node:perf_hooks';
import fs from 'node:fs/promises';
import { NetworkSession } from '../src/web-demo/network/session.js';

const target = 'https://chillnight-network-test-20261109.onrender.com';
const output = process.env.S03_IDLE_PROOF || 'docs/web-demo/S03-evidence/idle-wake.json';
const started = performance.now(), nativeFetch = globalThis.fetch;
const elapsed = () => Math.round(performance.now() - started);
const proof = { observedAt: new Date().toISOString(), target,
  scope: 'Read-only public readiness using NetworkSession in Node; no room allocation, signaling/media or browser UI claim',
  deadlineMs: 90000, hardWallMs: 105000, requests: [], cancelledStatuses: [], retryStatuses: [] };
let current;
const hardWall = setTimeout(() => { current?.close(); proof.hardWallReached = true; }, proof.hardWallMs);
try {
  // Render documents this path as edge-served and non-waking when spun down.
  const response = await nativeFetch(target + '/robots.txt', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  const body = await response.text();
  proof.idleProbe = { status: response.status, contentType: response.headers.get('content-type'),
    atMs: elapsed(), renderSpunDownSignature: response.status === 200 && /^User-agent:\s*\*\s+Disallow:\s*\/\s*$/i.test(body) };
  if (!proof.idleProbe.renderSpunDownSignature) {
    proof.outcome = 'deferred-service-not-confirmed-asleep';
    // A warm service can have active rooms. Do not force idle or continue probing it.
  } else {
    proof.noLiveRoomsBasis = 'Provider spun-down signature; registry exists only in service-process memory. No room enumeration endpoint used.';
    globalThis.fetch = async (url, options = {}) => {
      const parsed = new URL(url);
      if (parsed.origin !== target || parsed.pathname !== '/readyz' || (options.method || 'GET') !== 'GET') throw new Error('readiness-only-guard');
      const record = { path: '/readyz', method: 'GET', startMs: elapsed() }; proof.requests.push(record);
      try {
        const r = await nativeFetch(url, options); record.status = r.status; record.durationMs = elapsed() - record.startMs; return r;
      } catch (error) { record.error = error.name; record.durationMs = elapsed() - record.startMs; throw error; }
    };
    const make = (statuses) => new NetworkSession({ serviceUrl: target, gameplay: 's03-idle-observation', mapVersion: 's03-idle-observation',
      warmupTimeoutMs: 90000, onStatus: (s) => statuses.push({ ...s, atMs: elapsed() }) });
    current = make(proof.cancelledStatuses);
    proof.firstWakeRequestAt = new Date().toISOString();
    const firstStarted = elapsed();
    const cancel = setTimeout(() => { proof.cancelIssuedMs = elapsed(); current.close(); }, 750);
    try { await current.warmup(); proof.cancelResult = 'ready-before-cancel'; }
    catch (error) { proof.cancelResult = error.message; }
    finally { clearTimeout(cancel); current.close(); proof.cancelCompletedMs = elapsed(); }
    current = make(proof.retryStatuses);
    const retryStarted = elapsed();
    try { await current.warmup(); proof.retryResult = 'ready'; }
    catch (error) { proof.retryResult = error.message; }
    proof.retryDurationMs = elapsed() - retryStarted;
    proof.firstWakeToReadyMs = proof.retryResult === 'ready' ? elapsed() - firstStarted : null;
    proof.passed = proof.cancelResult === 'closed' && proof.retryResult === 'ready' &&
      proof.cancelCompletedMs - proof.cancelIssuedMs < 1500 && proof.retryDurationMs < proof.deadlineMs + 1000 && !proof.hardWallReached;
    proof.outcome = proof.passed ? 'natural-sleep-cancel-retry-ready' : 'natural-sleep-observed-check-results';
  }
} catch (error) { proof.outcome = 'experiment-error'; proof.error = error.message; }
finally {
  current?.close(); globalThis.fetch = nativeFetch; clearTimeout(hardWall);
  proof.completedAt = new Date().toISOString(); proof.totalDurationMs = elapsed();
  await fs.writeFile(output, JSON.stringify(proof, null, 2) + '\n');
  console.log(JSON.stringify(proof, null, 2));
}
if (proof.passed !== true) process.exitCode = 1;
