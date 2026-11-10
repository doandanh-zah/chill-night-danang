import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startCaptureProfile } from './capture-game-profile.mjs';

class Session extends EventEmitter {
  calls = []; chunks = [{ data: '{"traceEvents":[]}', eof: true }];
  async send(name) {
    this.calls.push(name);
    if (name === 'Tracing.end') this.emit('Tracing.tracingComplete', { stream: 'owned', dataLossOccurred: this.loss ?? false });
    if (name === 'IO.read') return this.chunks.shift();
    return {};
  }
  async detach() { this.calls.push('detach'); }
}
test('trace collection ends before deferred stream drain, finalization is idempotent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 's04-profile-'));
  try {
    const s = new Session(), path = join(dir, 'trace.json'), p = await startCaptureProfile(s, path);
    await p.end(); assert(!s.calls.includes('IO.read'));
    const a = p.finish(), b = p.finish(); assert.equal(a, b);
    const r = await a; assert.equal(r.status, 'saved'); assert(r.detached); assert.equal(r.fpsAcceptance, false);
    assert.deepEqual(JSON.parse(await readFile(path)), { traceEvents: [] });
    assert(s.calls.indexOf('IO.close') < s.calls.indexOf('detach'));
    assert.equal(s.calls.filter(c => c === 'Tracing.end').length, 1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('byte cap and data loss preserve failure evidence and still close owned stream/session', async () => {
  const dir = await mkdtemp(join(tmpdir(), 's04-profile-'));
  try {
    for (const cap of [4, 1024]) {
      const s = new Session(); s.loss = true;
      const p = await startCaptureProfile(s, join(dir, `${cap}.json`), { maxBytes: cap });
      const r = await p.finish(); assert.equal(r.status, cap === 4 ? 'failed' : 'data-loss');
      assert(s.calls.includes('IO.close')); assert(r.detached); assert.equal(s.listenerCount('Tracing.tracingComplete'), 0);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('automatic duration cap stops collection without waiting for runner polling', async () => {
  const dir = await mkdtemp(join(tmpdir(), 's04-profile-'));
  try {
    const s = new Session(), p = await startCaptureProfile(s, join(dir, 'trace.json'), { durationMs: 5 });
    await new Promise(resolve => setTimeout(resolve, 20));
    assert(s.calls.includes('Tracing.end')); assert(!s.calls.includes('IO.read')); await p.finish();
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('start rejection detaches and never silently reuses another active trace', async () => {
  const s = new Session(), original = s.send.bind(s);
  s.send = async name => { if (name === 'Tracing.start') throw Error('another trace owns browser'); return original(name); };
  await assert.rejects(startCaptureProfile(s, '/unused'), /another trace/);
  assert(s.calls.includes('detach')); assert(!s.calls.includes('Tracing.end'));
});
