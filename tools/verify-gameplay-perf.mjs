// B: rough headless cost of the quest props (bikes, rack, machine, landing).
// Same camera/frame, props visible vs hidden. Not a phone measurement.
import { writeFile, mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const out = {};
for (const quality of ['high', 'low']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript((q) => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q })), quality);
  await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5191');
  await page.waitForSelector('#title.show', { timeout: 120000 });
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 60000 });
  out[quality] = await page.evaluate(async () => {
    const g = __cnd.game,
      s = g.quest.sites.station;
    g.me.camOverride = true;
    g.camera.position.set(s.x + s.nx * 7 + s.nz * 4, 1.7, s.z + s.nz * 7 - s.nx * 4);
    g.camera.lookAt(s.x, 0.8, s.z);
    const measure = async () => {
      const t = [];
      let last = performance.now();
      for (let i = 0; i < 90; i++)
        await new Promise((r) =>
          requestAnimationFrame((now) => {
            t.push(now - last);
            last = now;
            r();
          }),
        );
      t.sort((a, b) => a - b);
      return { medianMs: +t[45].toFixed(1), p95Ms: +t[85].toFixed(1), calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles };
    };
    let meshes = 0;
    g.props.root.traverse((o) => o.isMesh && meshes++);
    const withProps = await measure();
    g.props.root.visible = false;
    const without = await measure();
    g.props.root.visible = true;
    return { questMeshes: meshes, withProps, without };
  });
  await page.close();
}
await mkdir('raw/verification', { recursive: true });
await writeFile('raw/verification/B-gameplay-perf.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out));
await browser.close();
