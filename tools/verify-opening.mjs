// Browser evidence for the prologue, lifecycle and real PeerJS readiness gate.
// Shots are explicitly sought for visual review; the first run plays naturally.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { OPENING_DURATION, openingFrame } from '../src/opening-timeline.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.DANANG_URL || 'http://127.0.0.1:5180';
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const out = 'raw/verification/opening';
await mkdir(out, { recursive: true });
const report = { url, duration: OPENING_DURATION, checks: [], errors: [], shots: [] };
async function tab(name, options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  await ctx.addInitScript(() => {
    localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low' }));
    localStorage.setItem('cnd.lang', 'vi');
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(`${name}: ${e.message}`));
  await page.goto(url);
  await page.waitForSelector('#title.show', { timeout: 90000 });
  await page.fill('#name', name);
  return page;
}
async function opening(page) {
  await page.waitForSelector('#opening.show', { timeout: 60000 });
  assert.deepEqual(await page.evaluate(() => ({ started: __cnd.game.started, elapsed: __cnd.game.elapsed, input: __cnd.input.enabled })), { started: false, elapsed: 0, input: false });
  assert(await page.locator('#hud').evaluate((e) => e.classList.contains('hidden')));
}
async function seekShot(page, time, name) {
  await page.evaluate((t) => { __cnd.opening.time = t; __cnd.renderNow(); }, time);
  const path = `${out}/${name}.png`;
  await page.screenshot({ path }); report.shots.push(path);
}
async function buttonsFit(page) {
  const controls = await page.locator('#opening button:visible').evaluateAll((els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return { id: e.id, x: r.x, y: r.y, w: r.width, h: r.height, viewport: [innerWidth, innerHeight] };
  }));
  for (const r of controls) {
    assert(r.h >= 44 && r.w >= 44, `${r.id} touch target`);
    assert(r.x >= 0 && r.y >= 0 && r.x + r.w <= r.viewport[0] + 1 && r.y + r.h <= r.viewport[1] + 1, `${r.id} in viewport`);
  }
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const a = controls[i], b = controls[j];
    assert(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${a.id} overlaps ${b.id}`);
  }
}

try {
  const p = await tab('Solo');
  await p.click('#btn-solo');
  await opening(p);
  const start = Date.now();
  await p.waitForFunction(() => __cnd.game?.started, null, { timeout: 85000 });
  report.naturalSeconds = (Date.now() - start) / 1000;
  assert(report.naturalSeconds >= 48, 'Film did not jump to gameplay');
  assert(await p.evaluate(() => __cnd.opening === null && __cnd.game.elapsed < 3));
  report.checks.push('Natural film completion starts solo with a fresh simulation clock');
  // Replay and leave while a cutscene is active, via the actual controls.
  await p.evaluate(() => { document.exitPointerLock?.(); });
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#btn-quit').click());
  await p.waitForSelector('#title.show');
  await p.click('#btn-solo'); await opening(p);
  await buttonsFit(p);
  const owned = await p.evaluate(() => {
    const v = __cnd.opening.visual;
    window.__openingOwned = v;
    let instances = 0, boxes = 0;
    for (const b of v.instances) { instances++; boxes += b.count; }
    return { instances, boxes };
  });
  assert(owned.instances < 40 && owned.boxes > 500, 'Static set is batched');
  report.batches = owned;
  for (const [name, time] of [['house', 5], ['photo', 12], ['phone', 20], ['window', 28], ['door', 36], ['bag', 44], ['blackout', 50]]) await seekShot(p, time, `desktop-${name}`);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => __cnd.game?.started);
  assert(await p.evaluate(() => __openingOwned.disposed && __cnd.opening === null));
  report.checks.push('Seven shots, Escape skip, replay and scene disposal');
  await p.context().close();

  for (const [name, viewport] of [['portrait', { width: 375, height: 812 }], ['landscape', { width: 844, height: 390 }], ['tablet', { width: 768, height: 1024 }]]) {
    const phone = await tab(name, { viewport, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    await phone.click('#btn-solo'); await opening(phone); await buttonsFit(phone);
    assert(await phone.evaluate(() => __cnd.opening.reduced));
    const a = openingFrame(25, true).position, b = openingFrame(30, true).position;
    assert.deepEqual(a, b, 'Reduced motion locks each camera shot');
    await seekShot(phone, 28, name);
    await phone.locator('#opening-motion').tap();
    assert.equal(await phone.locator('#opening-motion').getAttribute('aria-pressed'), 'false');
    await phone.locator('#opening-leave').tap();
    await phone.waitForSelector('#title.show');
    assert(await phone.evaluate(() => __cnd.game === null && __cnd.opening === null));
    report.checks.push(`${name}: reduced motion, controls fit, touch exit, cleanup`);
    await phone.context().close();
  }

  // Two real network contexts, no mocked Net transport.
  const host = await tab('OpeningHost');
  await host.click('#btn-host'); await host.waitForSelector('#lobby.show', { timeout: 30000 });
  const code = await host.locator('#lobby-code').textContent();
  const client = await tab('OpeningClient');
  await client.fill('#code', code); await client.click('#btn-join');
  await client.waitForSelector('#lobby.show', { timeout: 30000 });
  await host.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2);
  await host.click('#btn-start'); await Promise.all([opening(host), opening(client)]);
  // Stale readiness must not release the host. Then a current completion must.
  await client.evaluate(() => __cnd.game.net.send({ t: 'ready', seed: -1 }));
  await host.click('#opening-skip');
  await host.waitForTimeout(500);
  assert(await host.evaluate(() => !__cnd.game.started && __cnd.game.elapsed === 0 && __cnd.opening.completed));
  await client.click('#opening-skip');
  await Promise.all([host, client].map((page) => page.waitForFunction(() => __cnd.game?.started)));
  report.checks.push('PeerJS: stale ready rejected; first skip waits; both peers begin after second skip');
  // Start another round and disconnect a still-watching peer.
  await host.evaluate(() => {
    __cnd.game.net.broadcast({ t: 'lobbyback' });
    document.querySelector('#btn-again').click();
  });
  await Promise.all([host, client].map((page) => page.waitForSelector('#lobby.show')));
  await host.click('#btn-start'); await Promise.all([opening(host), opening(client)]);
  await host.click('#opening-skip');
  await client.click('#opening-leave');
  await host.waitForFunction(() => __cnd.game?.started, null, { timeout: 20000 });
  report.checks.push('PeerJS: a leaving viewer releases the remaining ready player');
  await Promise.all([host.context().close(), client.context().close()]);
  assert.deepEqual(report.errors, [], 'No browser runtime errors');
} catch (e) {
  report.failure = e.stack;
  throw e;
} finally {
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
  console.log(JSON.stringify(report, null, 2));
}
