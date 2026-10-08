// A-owned fixed camera check: dragon LEDs must not illuminate the entire deck.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const phase = process.env.A_PHASE || 'after';
const out = `raw/verification/A-dragon-${phase}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
const report = { seed: 48271, time: 4, phase, qualities: {}, limits: 'Local headless Chromium, no physical device/GPU performance measurement.' };
try {
  for (const quality of ['high', 'low']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(q => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll('randomSeed()', '48271').replace('elapsed += dt;', 'elapsed = 4;') });
    });
    await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5179');
    await page.waitForSelector('#title.show', { timeout: 90000 });
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 90000 });
    const setup = await page.evaluate(async () => {
      const THREE = await import('/node_modules/.vite/deps/three.js');
      const g = __cnd.game;
      g.started = false; __cnd.input.enabled = false; g.me.camOverride = true;
      g.mview.root.visible = false; document.exitPointerLock?.();
      document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map').forEach(e => e.style.display = 'none');
      const materials = [];
      g.world.tex.bridgeModel.traverse(o => {
        if (!o.isMesh) return;
        const b = new THREE.Box3().setFromObject(o);
        materials.push({ mesh: o.name, material: o.material.name, bounds: [b.min.toArray(), b.max.toArray()] });
      });
      return { materials, frame: { start: g.level.frame.start, end: g.level.frame.end } };
    });
    const captures = [];
    for (const view of ['side', 'deck']) for (const flashlight of [false, true]) {
      const result = await page.evaluate(({ view, flashlight }) => {
        const g = __cnd.game, w = g.world, L = g.level, f = L.frame, mid = (f.start + f.end) / 2;
        const p = f.world(view === 'side' ? mid : mid - 65, view === 'side' ? -360 : -11);
        const target = f.world(view === 'side' ? mid : mid + 120);
        const y = L.heightAt(p.x, p.z);
        g.camera.position.set(p.x, view === 'side' ? 17 : y + 1.7, p.z);
        g.camera.lookAt(target.x, view === 'side' ? 17 : y + 7, target.z);
        g.flashlight.intensity = flashlight ? 24 : 0;
        w.nextLightUpdate = -1; w.update(4, g.camera.position); __cnd.renderNow();
        let bridgeEmitters = 0;
        for (let c = 0; c < L.kind.length; c++) if (L.kind[c] === 5 && w.lightValue[c] > 0) bridgeEmitters++;
        const emissiveLayers = [];
        w.dragon.group.traverse(o => { if (o.isMesh && o.material.emissiveIntensity > 0 && o.material.emissive?.getHex() > 0) emissiveLayers.push(o.name); });
        return { position: g.camera.position.toArray(), target: [target.x, view === 'side' ? 17 : y + 7, target.z], bridgeEmitters, emissiveLayers, pool: w.pool.map(l => ({ intensity: l.intensity, cellKind: L.kind[L.cellAt(l.position.x, l.position.z)] })) };
      }, { view, flashlight });
      const path = `${out}/${quality}-${view}-${flashlight ? 'on' : 'off'}.png`;
      await page.screenshot({ path });
      captures.push({ view, flashlight, path, ...result });
      if (phase !== 'before') {
        assert.equal(result.bridgeEmitters, 0, 'Bridge deck cells never act as LED emitters');
        assert(result.pool.every(l => !l.intensity || l.cellKind !== 5), 'No artificial bridge LED point lights');
        assert(result.emissiveLayers.length > 0, 'Dragon still glows');
      }
    }
    if (phase !== 'before') {
      // Other lamps flicker over time; compare only the bridge interior, away from banks.
      const bridgeCheck = await page.evaluate(() => {
        const w = __cnd.game.world, L = w.level, f = L.frame, mid = (f.start + f.end) / 2;
        const p = f.world(mid), cell = L.cellAt(p.x, p.z);
        w.nextLightUpdate = -1; w.update(4, __cnd.game.camera.position);
        const a = [...w.lm.data.slice(cell * 4, cell * 4 + 3)], dragonGold = w.dragon.mat.emissive.toArray();
        w.nextLightUpdate = -1; w.update(8, __cnd.game.camera.position);
        const b = [...w.lm.data.slice(cell * 4, cell * 4 + 3)], dragonBlue = w.dragon.mat.emissive.toArray();
        return { gold: a, blue: b, dragonGold, dragonBlue };
      });
      assert.deepEqual(bridgeCheck.gold, [0, 0, 0]); assert.deepEqual(bridgeCheck.blue, [0, 0, 0]);
      assert.notDeepEqual(bridgeCheck.dragonGold, bridgeCheck.dragonBlue, 'Dragon LED color still cycles');
      setup.colorCheck = bridgeCheck;
    }
    assert.deepEqual(errors, []);
    report.qualities[quality] = { ...setup, captures, errors };
    await page.close();
  }
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(`PASS ${out}/report.json`);
} finally { await browser.close(); }
