import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const phase = process.env.STREETS_PHASE || 'after';
const out = `raw/verification/streets-${phase}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
});
const report = {
  phase,
  seed: 48271,
  qualities: {},
  limits: 'Fixed-camera local Chromium rendering; no physical-device FPS or multiplayer proof.',
};
try {
  for (const quality of ['high', 'low']) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && /shader|WebGLProgram/.test(m.text())) errors.push(m.text());
    });
    await page.addInitScript((q) => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    await page.route('**/src/main.js*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text())
          .replaceAll('randomSeed()', '48271')
          .replace(/elapsed \+= (?:dt|raw);/, 'elapsed = 12;')
          .replace('function frame(now) {', 'function frame(now) { if (window.__visualFreeze) return;'),
      });
    });
    await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5179');
    await page.waitForSelector('#title.show');
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game);
    if (await page.locator('#opening-skip').isVisible()) await page.click('#opening-skip');
    await page.waitForFunction(() => window.__cnd?.game?.started);
    report.version = await page.evaluate(async () => (await import('/src/geography.js')).MAP_VERSION);
    await page.evaluate(() => {
      window.__visualFreeze = true;
      const g = __cnd.game;
      g.started = false;
      __cnd.input.enabled = false;
      g.me.camOverride = true;
      g.mview.root.visible = false;
      document.exitPointerLock?.();
      document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map').forEach((e) => (e.style.display = 'none'));
    });
    const captures = [];
    for (const view of [
      { name: 'west-blocks', position: [330, 220, 620], target: [330, 0, 340] },
      {
        name: 'east-blocks',
        position: [1380, 190, 770],
        target: [1360, 0, 470],
      },
      { name: 'west-street', position: [295, 1.7, 475], target: [295, 4, 620] },
      {
        name: 'east-street',
        position: [1310, 1.7, 343],
        target: [1430, 3, 344],
      },
      { name: 'bridge-mouth', position: [580, 25, 650], target: [650, 0, 560] },
    ]) {
      const info = await page.evaluate(
        ({ view }) => {
          const g = __cnd.game;
          g.camera.position.set(...view.position);
          g.camera.lookAt(...view.target);
          g.flashlight.intensity = 0;
          g.world.nextLightUpdate = -1;
          g.world.update(12, g.camera.position);
          g.renderer.info.autoReset = false;
          g.renderer.info.reset();
          __cnd.renderNow();
          const draw = { ...g.renderer.info.render };
          g.renderer.info.autoReset = true;
          return {
            draw,
            camera: g.camera.position.toArray(),
            chunks: g.world.cityChunks.filter((c) => c.group.visible).length,
          };
        },
        { view },
      );
      const path = `${out}/${quality}-${view.name}.png`;
      await page.screenshot({ path });
      captures.push({ ...view, path, ...info });
    }
    report.qualities[quality] = { captures, errors };
    assert.equal(errors.length, 0, errors.join('\n'));
    await page.close();
  }
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(`Street visual captures passed: ${out}`);
} finally {
  await browser.close();
}
