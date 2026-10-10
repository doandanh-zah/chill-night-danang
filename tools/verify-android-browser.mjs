import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.DANANG_URL || 'http://127.0.0.1:5199';
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const errors = [];
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36' });
const page = await context.newPage();
page.on('pageerror', e => errors.push(e.message));
await mkdir('raw/verification', { recursive: true });
try {
  const downloads = [];
  async function saveDownload(target, selector, label, metadata) {
    const pending = target.waitForEvent('download', { timeout: 20000 });
    await target.locator(selector).click();
    const item = await pending;
    assert.equal(await item.failure(), null);
    assert.equal(item.suggestedFilename(), metadata.file);
    const saved = `raw/verification/${label}-${metadata.file}`;
    await item.saveAs(saved);
    const bytes = await readFile(saved);
    assert.equal(bytes.length, metadata.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), metadata.sha256);
    downloads.push({ label, file: item.suggestedFilename(), bytes: bytes.length, sha256: metadata.sha256 });
  }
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
  await saveDownload(page, '#download', 'android-chrome', metadata);
  assert((await page.locator('#download-status').innerText()).includes('Đã yêu cầu tải APK'));
  await saveDownload(page, '#direct-download', 'direct-fallback', metadata);
  await page.screenshot({ path: 'raw/verification/android-download-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'raw/verification/android-download-desktop.png', fullPage: true });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(`${url}/android/`);
  await saveDownload(desktopPage, '#download', 'desktop', metadata);
  await desktop.close();
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto(`${url}/android/`);
  await saveDownload(noJsPage, '#download', 'no-javascript', metadata);
  await noJs.close();
  await page.route('**/android/release.json', route => route.abort());
  await page.reload();
  await saveDownload(page, '#download', 'metadata-unavailable', metadata);
  await page.unroute('**/android/release.json');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(`${url}/`);
  await page.waitForSelector('#title.show', { timeout: 60000 });
  assert.equal(await page.getAttribute('meta[property="og:image"]', 'content'), 'https://chillnight.thezah.space/brand/share-gameplay-v2.jpg');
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
  const result = { url, downloads, mobileWidth: 375, menuLandscape: [844, 390], lifecycleChecked: process.env.ANDROID_CHECK_DEV === '1', errors,
    limits: 'Actual saved files in Chromium desktop and Android browser emulation; no physical Android device.' };
  await writeFile('raw/verification/android-browser.json', JSON.stringify(result, null, 2));
  console.log('PASS Android browser/download checks', JSON.stringify(result));
} finally { await browser.close(); }
