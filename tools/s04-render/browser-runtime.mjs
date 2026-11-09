import { createServer } from 'vite';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// All generated files stay in this checkout's ignored raw directory. Never
// install dependencies or write into the shared node_modules symlink.
export async function openRuntime({ url = process.env.DANANG_URL } = {}) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const parent = resolve(ROOT, 'raw/verification/s04-render/runs');
  await mkdir(parent, { recursive: true });
  const runDir = await mkdtemp(`${parent}/run-`);
  let server;
  if (!url) {
    server = await createServer({ root: ROOT, configFile: false, cacheDir: `${runDir}/vite-cache`,
      optimizeDeps: { include: ['three/addons/postprocessing/UnrealBloomPass.js'] },
      logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false, watch: { ignored: ['**/raw/**', '**/docs/**'] } } });
    await server.listen();
    url = `http://127.0.0.1:${server.httpServer.address().port}`;
  }
  const browser = await chromium.launch({ headless: true, args: ['--enable-precise-memory-info', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
  return { browser, url, runDir, async close() { await browser.close(); await server?.close(); } };
}

export async function gamePage(runtime, quality, viewport = { width: 1000, height: 700 }) {
  const page = await runtime.browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /WebGL|shader|THREE/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(q => {
    window.__s04Freeze = true;
    let seed = 48271;
    window.__rngGet = () => seed;
    window.__rngSet = v => { seed = v; };
    Math.random = () => { let n = seed += 0x6d2b79f5; n = Math.imul(n ^ n >>> 15, n | 1); n ^= n + Math.imul(n ^ n >>> 7, n | 61); return ((n ^ n >>> 14) >>> 0) / 4294967296; };
    localStorage.setItem('cnd.lang', 'vi');
    localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, fps: 60, mode: 'casual', vol: 0, ambVol: 0 }));
  }, quality);
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    const source = await response.text();
    const patched = source.replaceAll('randomSeed()', '48271')
      .replace('function frame(now) {', 'function frame(now) { if(window.__s04Freeze){requestAnimationFrame(frame);return;}')
      .replace('function adaptResolution(interval) {', 'function adaptResolution(interval) { if(window.__s04Freeze)return;')
      .replace(/if \(document\.hidden && performance\.now\(\) - lastRaf > (100|200)\) step\(false\);/g, 'if (!window.__s04Freeze && document.hidden && performance.now() - lastRaf > 200) step(false);')
      + '\nwindow.__s04={THREE,renderer,scene,camera,get game(){return game;},get post(){return post;},setPost(v){post=v;}};';
    if (!patched.includes('if(window.__s04Freeze){requestAnimationFrame(frame);return;}')) throw new Error('main.js frame hook changed');
    await route.fulfill({ response, body: patched });
  });
  await page.goto(runtime.url);
  await page.waitForSelector('#title.show', { timeout: 180000 });
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__s04?.game, null, { timeout: 120000 });
  if (await page.locator('#opening-skip').isVisible().catch(() => false)) await page.click('#opening-skip');
  await page.waitForFunction(() => window.__s04?.game?.started, null, { timeout: 120000 });
  return { page, errors };
}
