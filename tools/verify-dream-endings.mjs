// Ending shots use explicit setup events; the natural solo win is separately
// covered by verify-gameplay-solo. No claim of a physical-device playtest.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const out = 'raw/verification/dream';
await mkdir(out, { recursive: true });
const report = { checks: [], errors: [], shots: [], setupEvents: ['host escape for ending shots', 'host kill for nightmare ending'] };
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => report.errors.push(e.message));
await page.addInitScript(() => { localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('cnd.lang', 'vi'); });
async function start() {
  await page.waitForSelector('#opening.show', { timeout: 60000 });
  await page.click('#opening-skip');
  await page.waitForFunction(() => __cnd.game?.started);
  await page.evaluate(() => { document.exitPointerLock?.(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('show'));
    __cnd.game.ai.update = () => {};
  });
}
async function shot(time, name) {
  await page.evaluate((t) => { __cnd.opening.time = t; __cnd.renderNow(); }, time);
  assert(await page.locator('#big').evaluate((e) => getComputedStyle(e).display === 'none'), 'Legacy escape/death text does not cover the waking scene');
  assert(await page.locator('#fade').evaluate((e) => Number(getComputedStyle(e).opacity) < 0.01), 'Legacy full-screen fade does not cover the waking scene');
  const path = `${out}/${name}.png`;
  await page.screenshot({ path }); report.shots.push(path);
}
try {
  await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5181');
  await page.waitForSelector('#title.show', { timeout: 90000 });
  await page.click('#btn-solo'); await start();
  const before = await page.evaluate(() => {
    const g = __cnd.game;
    g.elapsed = 120;
    const calm = g.aiCtx().elapsed;
    g.me.yaw = Math.atan2(-(g.quest.sites.home.x - g.me.x), -(g.quest.sites.home.z - g.me.z));
    return { calm, machines: g.quest.sites.machines.length, stations: g.quest.sites.stations.length, bikes: g.quest.bikes.length, wallet: g.quest.wallet,
      lights: g.level.light.reduce((n, v) => n + (v > 0), 0), cash: g.level.drops.filter((d) => d.type === 'cash').length };
  });
  assert.equal(before.calm, 0, 'No danger clock while deciding whether to investigate');
  assert.deepEqual([before.machines, before.stations, before.bikes, before.wallet, before.cash], [3, 3, 12, 10000, 0]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/house-doorstep.png` }); report.shots.push(`${out}/house-doorstep.png`);
  const after = await page.evaluate(() => {
    const g = __cnd.game, p = g.quest.sites.bag;
    Object.assign(g.me, { x: p.x, z: p.z }); Object.assign(g.local, { x: p.x, z: p.z });
    g.request({ k: 'bag' });
    return { stage: g.quest.stage, dream: g.level.dream, lights: g.level.light.reduce((n, v) => n + (v > 0), 0), grace: g.aiCtx().elapsed };
  });
  assert(after.stage === 'home' && after.dream && after.lights < before.lights && after.grace < 1);
  report.blackout = { before, after };
  report.checks.push('House spawn, dispersed interactive amenities, brought cash, bag-triggered blackout/grace');
  // Forced success here is solely a camera/ending lifecycle fixture.
  await page.evaluate(() => __cnd.game.hostEvent({ k: 'escape', id: __cnd.game.myId }));
  await page.waitForFunction(() => __cnd.opening?.kind === 'win', null, { timeout: 15000 });
  await shot(3, 'wake-daylight'); await shot(10, 'morning-river'); await shot(16, 'wet-hairpin');
  assert(await page.evaluate(() => __cnd.opening.visual.keepsake.visible));
  await page.click('#opening-skip'); await page.waitForSelector('#end.show');
  assert.match(await page.locator('#end-title').textContent(), /TRỜI ĐÃ SÁNG/);
  const endTime = await page.evaluate(() => __cnd.game.time);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => __cnd.game.time), endTime, 'Old nightmare world stays frozen after waking');
  report.checks.push('Daylight, morning river, wet keepsake, success result and frozen final frame');
  await page.click('#btn-again'); await start();
  await page.evaluate(() => __cnd.game.hostEvent({ k: 'kill', id: __cnd.game.myId }));
  await page.waitForFunction(() => __cnd.opening?.kind === 'lose', null, { timeout: 15000 });
  await shot(3, 'nightmare-wake'); await shot(10, 'back-to-sleep'); await shot(16, '0217-loop');
  assert(!(await page.evaluate(() => __cnd.opening.visual.keepsake.visible)));
  // Allow the remaining ending to finish without clicking; no automatic new round.
  await page.waitForSelector('#end.show', { timeout: 12000 });
  assert.match(await page.locator('#end-title').textContent(), /ĐÊM CHƯA QUA/);
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => __cnd.game.finished && __cnd.opening === null));
  report.checks.push('Nightmare wake, sleep again, repeated voice at 02:17, natural end with no automatic restart');
  assert.deepEqual(report.errors, []);
} catch (e) { report.failure = e.stack; throw e; }
finally { await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2)); await browser.close(); console.log(JSON.stringify(report, null, 2)); }
