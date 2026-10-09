import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.DANANG_URL || 'http://127.0.0.1:5199';
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const errors = [];
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.on('pageerror', e => errors.push(e.message));
await mkdir('raw/verification', { recursive: true });
try {
  await page.goto(`${url}/android/`);
  await page.waitForFunction(() => /^[a-f0-9]{64}$/.test(document.querySelector('#sha').textContent));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const cover = await page.locator('.cover').boundingBox();
  assert(cover.width / cover.height > 1.8 && cover.width / cover.height < 2, 'Share cover preserves its aspect ratio on mobile');
  const metadata = await (await page.request.get(`${url}/android/release.json`)).json();
  assert((await page.locator('#download').getAttribute('href')).endsWith(metadata.file));
  const download = await page.request.get(`${url}/android/${metadata.file}`);
  assert.equal(download.status(), 200);
  assert.equal((await download.body()).length, metadata.bytes);
  await page.screenshot({ path: 'raw/verification/android-download-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'raw/verification/android-download-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(`${url}/`);
  await page.waitForSelector('#title.show', { timeout: 60000 });
  assert.equal(await page.getAttribute('meta[property="og:image"]', 'content'), 'https://chillnight.thezah.space/brand/share-chill-night.jpg');
  assert.equal(await page.locator('link[rel="manifest"]').count(), 1);
  const iconLink = page.locator('.android-download');
  assert.equal(await iconLink.getAttribute('href'), '/android/');
  const box = await iconLink.boundingBox();
  assert(box && box.y >= 0 && box.y + box.height <= 390, 'APK link fits landscape menu');
  await page.screenshot({ path: 'raw/verification/android-game-menu.png' });
  if (process.env.ANDROID_CHECK_DEV === '1') {
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game?.started, { timeout: 90000 });
    await page.evaluate(() => {
      __cnd.input.touchHeld.add('interact'); __cnd.input.touchSprint = true;
      __cnd.input.joy.id = 9; __cnd.input.joy.x = 1; __cnd.input.keys.add('KeyW');
      dispatchEvent(new Event('chillnight:background'));
    });
    await page.waitForFunction(() => __cnd.audio.ctx.state === 'suspended');
    assert.deepEqual(await page.evaluate(() => ({ held: __cnd.input.touchHeld.size, sprint: __cnd.input.touchSprint })), { held: 0, sprint: false });
    assert.deepEqual(await page.evaluate(() => ({ joystick: __cnd.input.joy.x, key: __cnd.input.keys.size })), { joystick: 0, key: 0 });
    await page.evaluate(() => dispatchEvent(new Event('chillnight:foreground')));
    await page.waitForFunction(() => __cnd.audio.ctx.state === 'running');
  }
  assert.deepEqual(errors, []);
  const result = { url, downloadBytes: metadata.bytes, mobileWidth: 375, menuLandscape: [844, 390], lifecycleChecked: process.env.ANDROID_CHECK_DEV === '1', errors };
  await writeFile('raw/verification/android-browser.json', JSON.stringify(result, null, 2));
  console.log('PASS Android browser/download checks', JSON.stringify(result));
} finally { await browser.close(); }
