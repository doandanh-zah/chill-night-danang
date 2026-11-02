// Bakes the web game's city, quest props and gameplay data for the Unity port.
//
//   npm run dev -- --port 5179 --strictPort      (in another terminal)
//   PLAYWRIGHT_MODULE=/abs/playwright/index.mjs DANANG_CHROMIUM=/abs/chrome \
//     node tools/export-unity.mjs <unity project>/Assets/Baked
//
// Boots a solo round with a fixed seed on high quality, skips the opening and
// runs tools/unity-export/page.js in the page. Output: level.json, city_N.bytes,
// props_N.bytes and tex_N.png (see page.js for the layout).
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const URL = process.env.DANANG_URL || 'http://127.0.0.1:5179';
const SEED = Number(process.env.DANANG_SEED || 48271);
const out = process.argv[2];
if (!out) throw new Error('usage: node tools/export-unity.mjs <output dir>');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (/^(level\.json|city_\d+\.bytes|props_\d+\.bytes|tex_\d+\.png)(\.meta)?$/.test(f) && !f.endsWith('.meta')) rmSync(join(out, f));

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
page.on('pageerror', (e) => console.error('[page]', e.message));
let bytes = 0;
await page.exposeFunction('__save', (name, base64) => {
  const buf = Buffer.from(base64, 'base64');
  writeFileSync(join(out, name), buf);
  bytes += buf.length;
});
await page.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'high', vol: 0, ambVol: 0, fps: 60 })));
await page.route('**/src/main.js*', async (route) => {
  const response = await route.fetch();
  const src = await response.text();
  if (!src.includes('randomSeed()')) throw new Error('main.js no longer calls randomSeed(); update the seed patch');
  await route.fulfill({ response, body: src.replaceAll('randomSeed()', String(SEED)) });
});
await page.goto(URL);
await page.waitForSelector('#title.show');
await page.click('#btn-solo');
await page.waitForFunction(() => window.__cnd?.game);
if (await page.locator('#opening-skip').isVisible().catch(() => false)) await page.click('#opening-skip');
await page.waitForFunction(() => window.__cnd?.game?.started);
const report = await page.evaluate(async () => (await import('/tools/unity-export/page.js')).exportAll());
console.log(JSON.stringify({ seed: SEED, ...report, mb: +(bytes / 1048576).toFixed(1) }));
await browser.close();
