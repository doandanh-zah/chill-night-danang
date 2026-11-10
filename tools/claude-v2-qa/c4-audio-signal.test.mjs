// Evidence level: CPU module. Real createMiquangAudio routing/dedupe and real
// createCaptureSignal. The AudioContext is a counting stand-in: nothing is rendered,
// mixed or heard, so this is not OfflineAudio and not audible-sound evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMiquangAudio } from '../../src/miquang/audio/index.js';
import { createCaptureSignal, CAPTURE_DURATION } from '../../src/miquang/render/capture-signal.js';

const param = (value = 1) => ({ value, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {}, cancelAndHoldAtTime() {} });
const node = () => ({ connect() {}, disconnect() {} });
function fakeContext() {
  const c = { state: 'running', currentTime: 0, sampleRate: 8000, started: [],
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    destination: node(),
    createBufferSource: () => { const s = { ...node(), buffer: null, loop: false, playbackRate: param(), onended: null, stops: 0, start() { c.started.push(s); }, stop() { s.stops++; } }; return s; },
    createBuffer: (channels, length, sampleRate) => buffer(length, sampleRate),
    decodeAudioData: async () => buffer(8000, 8000),
  };
  return c;
}
function buffer(length, sampleRate) { const data = new Float32Array(length); return { length, sampleRate, numberOfChannels: 1, duration: length / sampleRate, getChannelData: () => data }; }
async function adapter() {
  const ctx = fakeContext();
  const engine = { ctx, sfx: node(), ambLevel: node(), buffers: { creak1: buffer(8000, 8000), metalhit: buffer(8000, 8000), moan1: buffer(8000, 8000), fscream2: buffer(8000, 8000) } };
  const api = createMiquangAudio({ engine, recordings: {}, fetcher: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }), vendorSpeech: null });
  await api.prepare();
  api.start({ roundId: 'round-audio-1' });
  return { api, ctx };
}
const ROUND = 'round-audio-1';

test('[CPU module] audio routing: a stable life ID plays the capture sting once, alias included; foreign round refused', async () => {
  const { api } = await adapter();
  const id = `${ROUND}:life:2`;
  assert.equal(api.event('capture', { id }), true);
  assert.equal(api.event('capture', { id }), false, 'exact replay is silent');
  assert.equal(api.event('jumpscare', { id }), false, 'alias shares the dedupe slot');
  assert.equal(api.event('capture', { id: 'other-round:life:2' }), false);
  assert.equal(api.diagnostics().captureCount, 1);
});

test('[CPU module] audio routing: capture is independent of the ordinary failure and breath cooldown, generic failure never creates capture', async () => {
  const { api } = await adapter();
  assert.equal(api.event('failure', { id: `${ROUND}:life:2` }), true);
  assert.equal(api.diagnostics().captureCount, 0, 'non-ghost loss does not count as capture');
  assert.equal(api.event('capture', { id: `${ROUND}:life:1` }), true, 'immediately after a generic failure');
  assert.equal(api.diagnostics().captureCount, 1);
});

test('[CPU module] audio routing: terminal stop leaves the capture source running and an ordinary stop ends it', async () => {
  const captureSource = (ctx) => ctx.started.find((s) => Math.abs(s.buffer.duration - 2.4) < 0.01);
  const preserved = await adapter();
  preserved.api.event('capture', { id: `${ROUND}:life:0` });
  const held = captureSource(preserved.ctx);
  assert.equal(held.stops, 1, 'only its own scheduled end');
  preserved.api.stop({ preserveCapture: true });
  assert.equal(held.stops, 1, 'terminal stop does not cut the sting');
  assert.equal(preserved.api.event('capture', { id: `${ROUND}:life:1` }), false, 'no new events after stop');
  const cut = await adapter();
  cut.api.event('capture', { id: `${ROUND}:life:0` });
  const source = captureSource(cut.ctx);
  cut.api.stop();
  assert.ok(source.stops > 1, 'ordinary stop ends it');
});

test('[CPU module] FINDING F4: audio dedupe does not survive a stop and same-round restart', async () => {
  const { api } = await adapter();
  const id = `${ROUND}:life:2`;
  assert.equal(api.event('capture', { id }), true);
  api.stop();
  assert.equal(api.start({ roundId: ROUND }), true);
  assert.equal(api.event('capture', { id }), true, 'same stable ID plays again after background/foreground');
  assert.equal(api.diagnostics().captureCount, 1, 'diagnostic counter is reset, not cumulative');
});

const receipt = (over = {}) => ({ accepted: true, roundId: 'round-signal-1', eventId: 'e1', actorId: 'me', reason: 'ghost_capture', ...over });
function signal(reducedMotion = false) { const s = createCaptureSignal({ roundId: 'round-signal-1', localActorId: 'me', reducedMotion }); s.sample(0); return s; }

test('[CPU module] capture clock: wrong victim, reason, round, unaccepted and duplicate receipts are refused', () => {
  const s = signal();
  for (const bad of [{ actorId: 'other' }, { reason: 'convoy_hit' }, { roundId: 'round-signal-2' }, { accepted: false }, { eventId: '' }]) assert.equal(s.trigger(receipt(bad)), false);
  assert.equal(s.trigger(receipt()), true);
  assert.equal(s.trigger(receipt()), false);
});

test('[CPU module] capture clock: effect ends by the contract duration at any frame rate and consumes overlapping receipts', () => {
  for (const hz of [20, 30, 60, 144]) {
    const s = signal();
    s.trigger(receipt());
    let t = 0, active = true;
    while (active && t < 3) { t += 1 / hz; active = s.sample(t).active; }
    assert.ok(t >= CAPTURE_DURATION - 0.0001 && t <= CAPTURE_DURATION + 1 / hz + 0.0001, `${hz} Hz ended at ${t}`);
  }
  const s = signal();
  s.trigger(receipt()); s.sample(0.5);
  assert.equal(s.trigger(receipt({ eventId: 'e2' })), false, 'overlap consumed');
  s.sample(2);
  assert.equal(s.trigger(receipt({ eventId: 'e2' })), false, 'consumed receipt never reschedules');
  s.sample(3.5);
  assert.equal(s.trigger(receipt({ eventId: 'e3' })), true, 'cooldown released');
});
