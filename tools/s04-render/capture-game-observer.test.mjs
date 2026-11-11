import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { installCaptureGameObserver } from './capture-game-observer.mjs';
import { decodeMarker } from '../s01-rotation/policy.mjs';

test('timecode decodes to actual pose snapshot and cleanup releases Input/overlay/rAF', async () => {
  let now = 0, raf, cancelled = false, removed = false, cleared = false;
  const rgb = Buffer.alloc(164 * 16 * 3), ctx = { fillStyle: '#000', fillRect(x, y, w, h) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) rgb.fill(this.fillStyle === '#fff' ? 255 : 0, (yy * 164 + xx) * 3, (yy * 164 + xx) * 3 + 3);
  } };
  const g = { started: true, capture: { active: false, timeRemaining: 0 }, seed: 123, elapsed: 1, now: 1000,
    myId: 'host', run: { roundId: 'round', lifeEvents: [], phase: 'running', teamLives: 3, players: { host: {} } },
    input: { keys: new Set(['KeyW']), lookDX: 1, enabled: true }, level: {}, worldAuthority: {},
    me: { x: 1, z: 2, yaw: .5 }, mon: { x: 3, z: 4, s: 'chase' },
    camera: { position: { toArray: () => [1, 1.62, 2] }, quaternion: { toArray: () => [0, 0, 0, 1] } },
    audio: { atmosphere: { diagnostics: () => ({ captureCount: 0 }) }, ctx: { state: 'running', currentTime: 0 } } };
  const sandbox = { window: { __cnd: { game: g, post: { renderer: { info: { render: { frame: 2 } } } } } },
    document: { hidden: false, body: { append() {} }, createElement: () => ({ style: {}, getContext: () => ctx, remove: () => { removed = true; } }), querySelector: () => null },
    performance: { now: () => now }, Date, Math, matchMedia: () => ({ matches: false }),
    requestAnimationFrame: fn => { raf = fn; return 1; }, cancelAnimationFrame: () => { cancelled = true; },
    setInterval: () => 1, clearInterval: () => { cleared = true; } };
  const fn = installCaptureGameObserver.toString().replace("await import('/tools/s02-coop-v2/tactics.mjs')", '({ createNavigator: () => ({}), drivePath() {} })');
  await vm.runInNewContext(`(${fn})`, sandbox)({ role: 'host' });
  const api = sandbox.window.__s04CaptureGame;
  assert.equal(decodeMarker(rgb), 1); assert.equal(api.export().videoSamples[0].me.x, 1);
  now = 17; raf(); assert.equal(api.export().videoSamples.length, 1); // no new rendered scene
  sandbox.window.__cnd.post.renderer.info.render.frame += 2; g.me.x = 7; now = 34; raf();
  assert.equal(decodeMarker(rgb), 2); assert.equal(api.export().videoSamples[1].me.x, 7);
  assert.equal(g.run.teamLives, 3); assert.equal(g.elapsed, 1); // observer cannot advance Game
  api.stop(); assert(removed && cancelled && cleared); assert.equal(g.input.keys.size, 0); assert.equal(g.input.lookDX, 0);
});
