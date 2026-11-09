import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const url = process.env.S05_URL || 'http://localhost:5196/src/web-demo/vietnam/preview.html';
const out = 'raw/verification/S05'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { url, fixture: 'Standalone scene, synchronized two-peer event fixture; not PeerJS or internet evidence', profiles: {}, audio: null, peers: null, lifecycle: null };
try {
  for (const profile of ['desktop', 'touch']) {
    const p = await browser.newPage({ viewport: profile === 'desktop' ? { width: 1280, height: 900 } : { width: 390, height: 844 }, isMobile: profile === 'touch', hasTouch: profile === 'touch', reducedMotion: profile === 'touch' ? 'reduce' : 'no-preference' });
    const errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto(url); await p.waitForFunction(() => !!window.__S05);
    await p.click('#pause');
    const advance = seconds => p.evaluate(t => __S05.advance(t), seconds);
    await advance(10); await advance(1.05);
    assert.match(await p.locator('#caption').textContent(), /Bánh bao nóng/);
    const bao = await p.evaluate(() => ({ state: __S05.snapshot(), calls: __S05.renderer.info.render.calls, triangles: __S05.renderer.info.render.triangles }));
    await p.screenshot({ path: `${out}/${profile}-bao.png`, fullPage: true });
    await p.click('[data-beat=rowdy]'); await advance(22); await advance(5.1);
    assert.match(await p.locator('#caption').textContent(), /mắc dây/);
    const rowdy = await p.evaluate(() => ({ calls: __S05.renderer.info.render.calls, triangles: __S05.renderer.info.render.triangles }));
    await p.screenshot({ path: `${out}/${profile}-rowdy.png`, fullPage: true });
    await advance(3); assert.match(await p.locator('#caption').textContent(), /xếp ghế/);
    await p.selectOption('#language', 'en'); await advance(.01); assert.match(await p.locator('#caption').textContent(), /Stack these stools/);
    await p.click('#blackout'); assert.equal(await p.locator('#caption').textContent(), '');
    assert.equal(await p.evaluate(() => __S05.snapshot().active), null);
    await p.selectOption('#language', 'vi'); await p.click('[data-beat=rest]'); await advance(12); await advance(4);
    assert.match(await p.locator('#caption').textContent(), /tình đồng đội/);
    await p.screenshot({ path: `${out}/${profile}-rest.png`, fullPage: true });
    const layout = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, buttons: [...document.querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44), canvas: document.querySelector('canvas').getBoundingClientRect().toJSON() }));
    assert(!layout.overflow && layout.buttons, 'responsive layout and touch targets');
    await p.selectOption('#quality', 'high'); await advance(22); await advance(5.1); await p.screenshot({ path: `${out}/${profile}-high.png`, fullPage: true });
    assert.deepEqual(errors, []); report.profiles[profile] = { bao: { calls: bao.calls, triangles: bao.triangles }, rowdy, layout, errors };
    if (profile === 'desktop') {
      report.audio = await p.evaluate(async () => {
        const { AudioEngine } = await import('/src/audio.js');
        async function render({ mute = false, ambientMute = false, x = -4 } = {}) {
          const ctx = new OfflineAudioContext(2, 48000 * 4, 48000), engine = Object.create(AudioEngine.prototype);
          Object.assign(engine, { ctx, master: ctx.createGain(), ambLevel: ctx.createGain(), oneShots: new Set(), panModel: 'equalpower' });
          engine.master.connect(ctx.destination); engine.ambLevel.connect(engine.master); engine.master.gain.value = mute ? 0 : .65; engine.ambLevel.gain.value = ambientMute ? 0 : .6;
          const h = engine.streetCue('bao', { pos: [x, 0, -3] }); h.setPosition(x, 0, -3);
          const b = await ctx.startRendering();
          let peak = 0; const energy = [0, 0];
          for (let ch = 0; ch < 2; ch++) for (const s of b.getChannelData(ch)) { energy[ch] += s * s; peak = Math.max(peak, Math.abs(s)); }
          return { peak, energy, remaining: engine.oneShots.size, ended: h.ended };
        }
        const left = await render(), right = await render({ x: 4 }), muted = await render({ mute: true }), ambientMuted = await render({ ambientMute: true });
        return { left, right, muted, ambientMuted };
      });
      const a = report.audio;
      assert(a.left.peak > 0 && a.left.peak < .2); assert(a.left.energy[0] > a.left.energy[1]); assert(a.right.energy[1] > a.right.energy[0]);
      assert.equal(a.muted.peak, 0); assert.equal(a.ambientMuted.peak, 0); assert(a.left.ended && !a.left.remaining);
      report.lifecycle = await p.evaluate(async () => {
        const THREE = await import('/node_modules/.vite/deps/three.js'); const { createVietnamStreetLife } = await import('/src/web-demo/vietnam/index.js');
        const scene = new THREE.Scene(), renderer = __S05.renderer, camera = new THREE.PerspectiveCamera(50, 1, .1, 100); camera.position.set(0, 5, 10); camera.lookAt(0, 1, 0);
        const anchors = { bao: [[-5, 0], [5, 0]], rowdy: [0, 0], rest: [0, 0] };
        const baselines = [], peaks = []; let maxCalls = 0, maxTriangles = 0, offscreenCalls = -1, offscreenContinues = false;
        for (let i = 0; i < 12; i++) {
          const life = createVietnamStreetLife({ scene, seed: 1, isHost: true, anchors }); life.spawn({ now: 0, stage: 'seek' });
          const heard = life.snapshot(); life.restore({ ...heard, counts: { ...heard.counts, bao: 1 } });
          for (const now of [22, 27.1, 30.3, 31.5, 38]) {
            life.update({ now, stage: 'seek', players: [{ id: 'a', x: 0, z: 0 }], listener: { x: 0, z: 0 } }); renderer.render(scene, camera);
            maxCalls = Math.max(maxCalls, renderer.info.render.calls); maxTriangles = Math.max(maxTriangles, renderer.info.render.triangles);
          }
          life.update({ now: 38.5, stage: 'seek', listener: { x: 1000, z: 1000 } }); renderer.render(scene, camera); offscreenCalls = renderer.info.render.calls;
          life.update({ now: 40, stage: 'seek', listener: { x: 1000, z: 1000 } }); offscreenContinues = life.snapshot().active === null;
          peaks.push(renderer.info.memory.geometries); life.dispose(); life.dispose(); renderer.render(scene, camera); baselines.push(renderer.info.memory.geometries);
          if (scene.children.length !== 0) throw new Error('street root survives disposal');
        }
        return { cycles: 12, baselines, peaks, childrenAfter: scene.children.length, maxCalls, maxTriangles, offscreenCalls, offscreenContinues };
      });
      assert(new Set(report.lifecycle.baselines).size === 1, 'no geometry growth across replay');
      assert(report.lifecycle.maxCalls <= 18 && report.lifecycle.offscreenCalls === 0 && report.lifecycle.offscreenContinues, 'bounded rendering; offscreen state continues');
    }
    await p.close();
  }
  // Protocol fixture needs no third WebGL context; keep it on the same origin.
  const p = await browser.newPage(); await p.goto(new URL('/src/web-demo/vietnam/night1-base.json', url).href);
  report.peers = await p.evaluate(async () => {
    const { createStreetEvents, eventPose } = await import('/src/web-demo/vietnam/events.js');
    const queue = [], host = createStreetEvents({ seed: 55, isHost: true, onEvent: e => queue.push(e) }), client = createStreetEvents({ seed: 55 }); host.spawn(); client.spawn();
    host.update({ now: 10, stage: 'prologue', players: [{ id: 'a', x: 451, z: 560 }] }); client.applyEvent(queue.shift());
    const same = JSON.stringify(eventPose(host.active, 17)) === JSON.stringify(eventPose(client.active, 17));
    host.update({ now: 18, stage: 'call' }); client.applyEvent(queue.shift());
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const { createVietnamStreetLife } = await import('/src/web-demo/vietnam/index.js');
    let plays = 0, stops = 0;
    const life = createVietnamStreetLife({ scene: new THREE.Scene(), seed: 55, isHost: true, audio: { streetCue() { plays++; return { stop() { stops++; }, setPosition() {} }; } } });
    life.spawn(); const context = now => ({ now, stage: 'prologue', players: [{ id: 'a', x: 451, z: 560 }], listener: { x: 451, z: 560 } });
    life.update(context(10)); life.update(context(11));
    const before = plays;
    for (let i = 0; i < 10; i++) { life.restore(life.snapshot()); life.update(context(11.01 + i * .01)); }
    const preservesAudio = plays === before && stops === 0 && before === 1;
    life.dispose();
    return { samePose: same, hostCancelled: host.active === null, clientCancelled: client.active === null, repeatedSnapshotPreservesAudio: preservesAudio, teardownStopsAudio: stops === 1 };
  });
  assert(Object.values(report.peers).every(Boolean)); await p.close();
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally { await browser.close(); }
