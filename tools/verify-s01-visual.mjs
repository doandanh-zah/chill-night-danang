import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const out = 'docs/web-demo/S01-evidence'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
const report = { fixture: 'Isolated production World/Level, fixed seed 48271, no gameplay/AI, no microphone/signaling.', qualities: {} };
try {
  for (const quality of ['high', 'low']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && /shader|WebGLProgram|mergeGeometries/.test(m.text())) errors.push(m.text()); });
    // No external traffic is needed by this map fixture.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/@vite/client') return route.fulfill({ contentType: 'application/javascript', body: 'export const injectQuery=(url,q)=>url+(url.includes("?")?"&":"?")+q; // No HMR in map verification.' });
      return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
    });
    await page.goto(`${process.env.S01_URL || 'http://127.0.0.1:5191'}/src/web-demo/map/preview.html?quality=${quality}`);
    await page.waitForSelector('#status[data-ready=true]', { timeout: 90000 });
    const captures = [];
    for (const [name, state] of [
      ['spawn', { view: 'spawn' }], ['river-view', { view: 'view' }], ['clear-view', { view: 'clearView' }],
      ['failed-fire', { view: 'head', showTime: 4.3, time: 4.3 }],
      ['failed-smoke', { view: 'head', showTime: 7, time: 7 }],
      ['led-wipe', { view: 'view', showTime: 10.9, time: 10.9 }],
      ['blackout', { view: 'view', stage: 'seek', time: 24 }],
      ['safe-stall', { view: 'stalls', stage: 'seek', time: 25 }],
      ['dawn', { view: 'view', stage: 'dawn', dawn: 1, time: 40 }],
      ['dawn-ember', { view: 'head', stage: 'dawn', dawn: 0.8, time: 40 }],
      ['bridge-surface', { view: 'bridge', stage: 'dawn', dawn: 1, time: 42 }],
      ['west-bank', { view: 'overview', stage: 'dawn', dawn: 1, time: 43 }],
    ]) {
      const result = await page.evaluate(state => __s01.render(state), state);
      const path = `${out}/${quality}-${name}.png`; await page.screenshot({ path });
      captures.push({ name, path, ...result });
    }
    const checks = await page.evaluate(() => {
      const { world: w, level: L, scene, render } = __s01;
      render({ stage: 'seek', view: 'stalls', time: 50 });
      const pixels = () => L.night1.stalls.map(s => {
        const c = L.cellAt(s.x, s.z); return [...w.lm.data.slice(c * 4, c * 4 + 3)];
      });
      const a = pixels(); w.nextLightUpdate = -1; w.update(51, __s01.camera.position); const b = pixels();
      const unsafeEmitters = w.lightSources.filter(c => w.lightValue[c] > 0 && !L.night1.stalls.some(s => L.cellAt(s.x, s.z) === c));
      const blackoutFog = scene.fog.density;
      const alpha = L.night1.stalls.map(s => w.lm.data[L.cellAt(s.x, s.z) * 4 + 3]);
      render({ stage: 'dawn', dawn: 1, time: 60 });
      const dawnFog = scene.fog.density;
      const emberVisible = w.dragon.nightEffects.ember.filter(s => s.visible).length;
      const mouthScreen = w.dragon.mouth.clone().project(__s01.camera);
      const emberScreen = w.dragon.nightEffects.ember[0].position.clone().project(__s01.camera);
      const emberScreenError = Math.hypot(mouthScreen.x - emberScreen.x, mouthScreen.y - emberScreen.y);
      render({ stage: 'prologue', showTime: -1, dawn: 0, time: 65 });
      const resetFog = scene.fog.density;
      const stack = {};
      w.group.traverse(o => {
        if (['street-asphalt','dragon-approach-surface','dragon-approach-markings'].includes(o.name)) stack[o.name] = [o.material.polygonOffsetFactor, o.material.polygonOffsetUnits];
      });
      const furniture = [];
      w.group.traverse(o => { if (o.isInstancedMesh && /static-instances:chunk/.test(o.name)) furniture.push(o.boundingSphere.radius); });
      const initialObjects = w.group.children.length;
      for (let i = 0; i < 20; i++) { w.setNight1State({ stage: 'seek', dawn: 0 }); w.setNight1State({ stage: 'prologue', showTime: -1, dawn: 0 }); }
      const stableObjects = w.group.children.length === initialObjects;
      w.dispose(); w.dispose();
      return { a, b, unsafeEmitters: unsafeEmitters.length, alpha, blackoutFog, dawnFog, resetFog, emberVisible, emberScreenError, stack, furniture, stableObjects, detached: !scene.children.includes(w.group), remainingPointLights: scene.children.filter(o => o.isPointLight).length };
    });
    assert.deepEqual(checks.a, checks.b, 'Stall lightmap does not accumulate between updates');
    for (const rgb of checks.a) assert(rgb[0] >= 250 && rgb[1] >= 130 && rgb[2] < rgb[1], 'Stalls stay warm');
    assert.equal(checks.unsafeEmitters, 0, 'Blackout has no street/bridge emitters');
    assert.equal(checks.emberVisible, 7);
    assert(checks.emberScreenError < 1e-6, 'Ember pulls toward camera without drifting off the snout');
    assert(Math.abs(checks.blackoutFog - 0.00054 * 2.4) < 1e-9);
    assert(Math.abs(checks.dawnFog / checks.blackoutFog - 0.45) < 1e-9);
    assert(Math.abs(checks.resetFog - 0.00054) < 1e-9);
    assert.deepEqual(checks.stack['street-asphalt'], [-1, -1]);
    assert.deepEqual(checks.stack['dragon-approach-surface'], [-2, -2]);
    assert.deepEqual(checks.stack['dragon-approach-markings'], [-3, -4]);
    assert.equal(checks.furniture.length, 46, 'S04 measured 320m static-furniture partition');
    assert(checks.furniture.every(r => r < 160));
    assert(checks.stableObjects && checks.detached); assert.equal(checks.remainingPointLights, 0);
    assert.deepEqual(errors, []);
    report.qualities[quality] = { captures, checks, errors };
    await page.close();
  }
  // Save the route SVG as a viewable raster without altering its source data.
  const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
  await page.goto(`${process.env.S01_URL || 'http://127.0.0.1:5191'}/${out}/west-bank-routes.svg`);
  await page.screenshot({ path: `${out}/west-bank-routes.png` }); await page.close();
  await writeFile(`${out}/visual-checks.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: true, captures: 25, qualities: Object.fromEntries(Object.entries(report.qualities).map(([q, v]) => [q, { unsafeEmitters:v.checks.unsafeEmitters, fog:v.checks.blackoutFog, furnitureChunks:v.checks.furniture.length, ember:v.checks.emberVisible, stableObjects:v.checks.stableObjects, disposed:v.checks.detached, errors:v.errors }])) }, null, 2));
} finally { await browser.close(); }
