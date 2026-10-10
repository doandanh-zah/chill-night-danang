// Local browser lifecycle proof. Ending setup uses host events; the physical
// route (with paused AI) is verified separately by verify-gameplay-solo.mjs.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const report = { checks: [], errors: [], setupEvents: ['teleport to bag and house to check host transitions', 'host escape/kill for result lifecycle'] };
const out = 'raw/verification/dream-direct';
await mkdir(out, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => report.errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' }));
  localStorage.setItem('cnd.lang', 'vi');
});
async function start(button = '#btn-solo') {
  const at = Date.now();
  await page.click(button);
  await page.waitForFunction(() => __cnd.game?.started, null, { timeout: 30000 });
  assert.equal(await page.locator('#opening').count(), 0);
  assert.equal(await page.locator('video').count(), 0);
  await page.evaluate(() => { document.exitPointerLock?.(); __cnd.game.ai.update = () => {}; });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelectorAll('.screen').forEach((s) => s.classList.remove('show')));
  return Date.now() - at;
}
try {
  await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5183');
  await page.waitForSelector('#title.show', { timeout: 90000 });
  report.startMs = await start();
  const state = await page.evaluate(() => {
    const g = __cnd.game, q = g.quest;
    g.elapsed = 120;
    const before = { calm: g.aiCtx().elapsed, wallet: q.wallet, machines: q.sites.machines.length, stations: q.sites.stations.length, bikes: q.bikes.length, cash: g.level.drops.filter((d) => d.type === 'cash').length };
    const place = (p) => { Object.assign(g.me, p); Object.assign(g.local, p); };
    place(q.sites.bag); g.request({ k: 'bag' });
    const after = { stage: q.stage, dream: g.level.dream, grace: g.aiCtx().elapsed };
    place(q.homeFront()); g.request({ k: 'home' });
    return { before, after, stage: q.stage, interiors: g.level.interiors.length };
  });
  assert.deepEqual(state.before, { calm: 0, wallet: 10000, machines: 3, stations: 3, bikes: 12, cash: 0 });
  assert.deepEqual(state.after, { stage: 'home', dream: true, grace: 0 });
  assert.equal(state.stage, 'bike'); assert(state.interiors >= 2);
  report.gameplay = state;
  report.checks.push('Direct start without cinematic UI; dream timing, brought cash, all amenities and locked-house stage; upstream interiors retained');
  await page.evaluate(() => __cnd.game.hostEvent({ k: 'escape', id: __cnd.game.myId }));
  await page.waitForSelector('#end.show', { timeout: 30000 });
  assert.match(await page.locator('#end-stats').innerText(), /06:12/);
  assert.match(await page.locator('#end-title').innerText(), /TRỜI ĐÃ SÁNG/);
  assert(await page.locator('#big').evaluate((e) => getComputedStyle(e).display === 'none'));
  await page.screenshot({ path: `${out}/win.png` });
  const frozen = await page.evaluate(() => __cnd.game.time);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => __cnd.game.time), frozen);
  report.replayMs = await start('#btn-again');
  assert.equal(await page.evaluate(() => __cnd.game.quest.stage), 'arrive');
  await page.evaluate(() => __cnd.game.hostEvent({ k: 'kill', id: __cnd.game.myId }));
  await page.waitForSelector('#end.show', { timeout: 30000 });
  assert.match(await page.locator('#end-stats').innerText(), /02:17/);
  assert.match(await page.locator('#end-title').innerText(), /ĐÊM CHƯA QUA/);
  assert(await page.locator('#fade').evaluate((e) => Number(getComputedStyle(e).opacity) < 0.01));
  await page.screenshot({ path: `${out}/lose.png` });
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => __cnd.game.finished));
  await page.click('#btn-end-menu'); await page.waitForSelector('#title.show');
  assert(await page.evaluate(() => __cnd.game === null));
  report.checks.push('Immediate text results, no ending movie, frozen finished round, replay restores initial quest, loss does not auto restart, menu cleanup');
  assert.deepEqual(report.errors, []);
} catch (e) { report.failure = e.stack; throw e; }
finally { await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2)); await browser.close(); console.log(JSON.stringify(report, null, 2)); }
