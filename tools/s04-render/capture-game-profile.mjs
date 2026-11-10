// Optional diagnostic only. Caller owns the already-granted browser/session.
// Protocol checked against bundled playwright-core/types/protocol.d.ts.
import { open } from 'node:fs/promises';
import { bounded } from './capture-game-policy.mjs';

export const PROFILE = Object.freeze({ durationMs: 25000, maxBytes: 64 * 1024 * 1024,
  categories: ['toplevel', 'devtools.timeline', 'v8', 'v8.execute', 'blink.user_timing',
    'gpu', 'cc', 'disabled-by-default-devtools.timeline', 'disabled-by-default-v8.gc'] });

export async function startCaptureProfile(session, path, { durationMs = PROFILE.durationMs, maxBytes = PROFILE.maxBytes } = {}) {
  if (!(durationMs > 0 && durationMs <= PROFILE.durationMs && maxBytes > 0 && maxBytes <= PROFILE.maxBytes)) throw Error('Profile budget invalid');
  const report = { requested: true, status: 'starting', durationCapMs: durationMs, maxBytes, categories: PROFILE.categories,
    path, bytes: 0, startedEpochMs: Date.now(), dataLossOccurred: null, perturbation: true, fpsAcceptance: false };
  let timer, ending, completed, stream;
  const complete = new Promise(resolve => { completed = resolve; });
  const onComplete = value => { stream = value.stream; report.dataLossOccurred = value.dataLossOccurred; completed(value); };
  session.on('Tracing.tracingComplete', onComplete);
  const end = () => ending ??= (async () => {
    clearTimeout(timer);
    try {
      await bounded(session.send('Tracing.end'), 1000, 'trace end');
      await bounded(complete, 1500, 'trace completion');
      report.status = 'collected'; report.endedEpochMs = Date.now();
    } catch (error) { report.status = 'failed'; report.error = error.message; }
  })();
  try {
    await bounded(session.send('Tracing.start', { transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'none',
      traceConfig: { recordMode: 'recordContinuously', includedCategories: PROFILE.categories } }), 1500, 'trace start');
    report.status = 'recording'; timer = setTimeout(() => { void end(); }, durationMs);
  } catch (error) {
    // Do not end somebody else's existing trace on a rejected start. An
    // ambiguous timeout fails the scenario; owned browser teardown handles it.
    session.off('Tracing.tracingComplete', onComplete);
    await bounded(session.detach(), 500, 'trace detach').catch(() => {}); throw error;
  }
  let finalizing;
  return { report, end, finish: () => finalizing ??= (async () => {
    await end();
    let file;
    const deadline = Date.now() + 5000;
    try {
      if (report.status !== 'collected' || !stream) throw Error(report.error ?? 'Trace stream missing');
      file = await open(path, 'wx');
      while (true) {
        const left = deadline - Date.now(); if (left <= 0) throw Error('Trace drain deadline');
        const chunk = await bounded(session.send('IO.read', { handle: stream, size: 256 * 1024 }), Math.min(1000, left), 'trace read');
        const bytes = Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8');
        if (report.bytes + bytes.length > maxBytes) throw Error('Trace byte cap; partial file retained');
        await bounded(file.writeFile(bytes), Math.max(1, deadline - Date.now()), 'trace write'); report.bytes += bytes.length;
        if (chunk.eof) break;
      }
      report.status = report.dataLossOccurred === false ? 'saved' : 'data-loss';
    } catch (error) { report.status = 'failed'; report.error = error.message; }
    finally {
      await file?.close().catch(() => {});
      if (stream) report.streamClosed = await bounded(session.send('IO.close', { handle: stream }), 500, 'trace stream close').then(() => true, () => false);
      session.off('Tracing.tracingComplete', onComplete);
      report.detached = await bounded(session.detach(), 500, 'trace detach').then(() => true, () => false);
      report.finishedEpochMs = Date.now();
    }
    return report;
  })() };
}
