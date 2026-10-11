// Exercise the shipped build, without development hooks or source imports.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
});
const url = process.env.DANANG_URL || 'http://127.0.0.1:5181';
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const mapResponse = page.waitForResponse((r) => r.url().endsWith('/assets/data/danang-map.json'));
  const streetResponse = page.waitForResponse((r) => r.url().endsWith('/assets/data/danang-streets.json'));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const response = await mapResponse;
  assert.equal(response.status(), 200);
  const database = await response.json();
  const streets = await streetResponse;
  assert.equal(streets.status(), 200);
  const layout = await streets.json();
  assert.equal(layout.sourceSha256, database.sourceSha256);
  assert(layout.infill.length > 1000 && layout.sidewalkWidth === 3, 'Production street layout loaded');

  // OSM footprints only (main extract + north strip, 2026-10-09); infill rows are separate.
  assert.equal(database.buildings.length, 4629);
  assert(database.infill?.rows?.length > 0, 'database v2 infill rows');
  assert.equal(database.streetNodes.length, 1374);
  assert.equal(database.places.length, 1071);
  await page.waitForSelector('#title.show', { timeout: 60000 });
  assert.equal(await page.evaluate(() => typeof window.__cnd), 'undefined');
  await page.click('#btn-solo');
  assert.equal(await page.locator('#opening').count(), 0, 'Cinematic UI is absent from the gameplay build');
  await page.waitForSelector('#hud:not(.hidden)', { timeout: 60000 });
  await page.waitForSelector('#loading.show', { state: 'hidden', timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.waitForFunction(()=>document.querySelector('#nav-target').textContent.length>0);
  await page.keyboard.press('m');
  await page.waitForSelector('#route-panel:not(.hidden)');
  await mkdir('raw/verification', { recursive: true });
  await page.screenshot({ path: 'raw/verification/production-solo.png' });
  assert.deepEqual(errors, []);

  const unavailable = await browser.newPage();
  await unavailable.route('**/assets/data/danang-map.json', (route) => route.fulfill({ status: 503, body: 'Map unavailable' }));
  await unavailable.goto(url, { waitUntil: 'domcontentloaded' });
  await unavailable.waitForFunction(() => document.querySelector('#boot')?.textContent.includes('Map unavailable'));
  assert.equal(await unavailable.locator('#title.show').count(), 0);
  const noStreets = await browser.newPage();
  await noStreets.route('**/assets/data/danang-streets.json', (route) => route.fulfill({ status: 503, body: 'Streets unavailable' }));
  await noStreets.goto(url, { waitUntil: 'domcontentloaded' });
  await noStreets.waitForFunction(() => document.querySelector('#boot')?.textContent.includes('Map unavailable'));
  assert.equal(await noStreets.locator('#title.show').count(), 0);
  const report = {
    localProductionBuild: true,
    bakedMapFetched: true,
    bakedStreetsFetched: true,
    infillBuildings: layout.infill.length,
    streetFailureDisplayed: true,
    buildings: database.buildings.length,
    streetNodes: database.streetNodes.length,
    soloLoaded: true,
    cinematicsAbsent: true,
    routeHudAndMapLoaded:true,
    noDevelopmentHook: true,
    mapFailureDisplayed: true,
    errors,
  };
  await writeFile('raw/verification/production-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
