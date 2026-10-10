// B: full solo round in a real browser, plus touch controls on a phone-sized viewport.
// Needs the dev server (DANANG_URL, default http://127.0.0.1:5179) and Playwright
// (PLAYWRIGHT_MODULE / DANANG_CHROMIUM as in docs/DANANG_MAP.md).
// The route run freezes the ghost so the scripted rider is not killed; ghost
// behaviour against riders is covered by tools/verify-quest-logic.mjs.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const URL = process.env.DANANG_URL || 'http://127.0.0.1:5179';
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const out = 'raw/verification';
await mkdir(out, { recursive: true });
const report = { seed: 42, url: URL, desktop: null, touch: null, errors: [] };

async function open(opts, quality) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript((q) => {
    localStorage.setItem('cnd.settings', JSON.stringify({ quality: q }));
    localStorage.setItem('cnd.lang', 'vi');
  }, quality);
  const page = await ctx.newPage();
  // Reproducible physical-route fixture; other seeds/house counts are covered
  // by the logic suite. Replace only the test-served randomSeed function.
  await page.route('**/src/rng.js*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('return (Math.random() * 0xffffffff) >>> 0;', 'return 42;');
    await route.fulfill({ response, body });
  });
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title.show', { timeout: 60000 });
  return { ctx, page };
}

async function startSolo(page) {
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 60000 });
  await page.evaluate(async () => {
    // Headless lock grants are asynchronous: let the release (which opens Pause)
    // land before clearing the screens, or Pause covers the HUD afterwards.
    document.exitPointerLock?.();
    for (let i = 0; i < 20 && document.pointerLockElement; i++) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 300));
    document.querySelector('#lock-hint')?.classList.add('hidden');
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('show'));
  });
}

try {
  // ---------- desktop: the complete story by walking and riding ----------
  {
    const { ctx, page } = await open({ viewport: { width: 1280, height: 800 } }, 'high');
    await startSolo(page);
    // Journal via the real keyboard, before the scripted run takes over input.
    await page.evaluate(() => (__cnd.input.enabled = true));
    await page.keyboard.press('j');
    await page.waitForFunction(() => !document.querySelector('#journal').classList.contains('hidden'));
    const journalText = await page.locator('#journal').innerText();
    assert(/Rằm tháng Bảy/.test(journalText), 'Journal shows the opening entry in Vietnamese');
    await page.click('#btn-journal');
    await page.waitForFunction(() => document.querySelector('#journal').classList.contains('hidden'));
    const shots = [];
    await page.exposeFunction('__shoot', async (name) => {
      const file = `${out}/B-solo-${name}.png`;
      await page.screenshot({ timeout: 120000, path: file });
      shots.push(file);
      if (name === 'puzzle') {
        await page.locator('[data-choice="bell"]').focus();
        for (const key of ['bell', 'depart', 'sink']) {
          assert.equal(await page.evaluate(() => document.activeElement?.dataset?.choice), key, 'Puzzle keyboard focus follows event order');
          await page.keyboard.press('Enter');
          if (key !== 'sink') await page.keyboard.press('Tab');
        }
      }
    });
    const result = await page.evaluate(async () => {
      const { playFullRound } = await import('/tools/verify-gameplay-driver.js');
      const g = __cnd.game;
      return playFullRound(g, async (name) => {
        __cnd.renderNow();
        await window.__shoot(name);
      });
    });
    const end = await page.evaluate(() => ({
      over: __cnd.game.over,
      escaped: __cnd.game.local.escaped,
      stage: __cnd.game.quest.stage,
      power: __cnd.game.power,
    }));
    assert(end.over && end.escaped && end.stage === 'dawn' && end.power);
    await page.waitForSelector('#end.show', { timeout: 15000 });
    const endTitle = await page.locator('#end-title').innerText();
    report.desktop = { ...result, end, endTitle, shots, journalOpenedByKey: true };
    await page.screenshot({ timeout: 120000, path: `${out}/B-solo-end.png` });
    await ctx.close();
  }

  // ---------- phone: joystick + buttons through real touch events ----------
  {
    const { ctx, page } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, 'low');
    await startSolo(page);
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    const centre = async (sel) => {
      const b = await page.locator(sel).boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    // HUD controls must not overlap each other on a phone.
    const boxes = await page.evaluate(() =>
      Object.fromEntries(
        ['#btn-map', '#btn-journal', '#nav-guide', '#inv', '#objective', '.t-interact', '.t-sprint', '.t-menu', '.t-mic'].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect();
          return [s, { x: r.x, y: r.y, w: r.width, h: r.height }];
        }),
      ),
    );
    const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [a, b] of [
      ['#btn-map', '#btn-journal'],
      ['#btn-journal', '#inv'],
      ['#nav-guide', '#btn-journal'],
      ['.t-interact', '.t-sprint'],
      ['#objective', '.t-menu'],
      ['#objective', '.t-mic'],
      ['#objective', '#btn-journal'],
    ])
      assert(!overlap(boxes[a], boxes[b]), `${a} overlaps ${b} on a phone`);
    for (const b of Object.values(boxes)) assert(b.x >= 0 && b.x + b.w <= 844 && b.y >= 0 && b.y + b.h <= 390, 'HUD inside the screen');
    // Walk to the bag with the driver (setup), then open it by HOLDING the touch button.
    await page.evaluate(async () => {
      const { Driver } = await import('/tools/verify-gameplay-driver.js');
      const g = __cnd.game;
      const D = new Driver(g);
      await D.walkTo(g.quest.sites.bag, 1.3, 'walk-bag');
      D.face(g.quest.sites.bag);
      D.restore();
      __cnd.input.enabled = true;
    });
    const btn = await centre('.t-interact');
    await page.waitForFunction(() => __cnd.game.interactTarget?.kind === 'bag');
    const promptBag = await page.locator('#prompt').innerText();
    // Headless software GL runs ~7 FPS here and main.js clamps dt to 0.05 s, so game
    // time is slower than wall time: hold until the action completes (max 20 s).
    await touch('touchStart', [{ x: btn.x, y: btn.y, id: 1 }]);
    await page.waitForFunction(() => __cnd.game.quest.stage === 'bike', null, { timeout: 20000 });
    await touch('touchEnd', []);
    // Cash + rent setup by driver, then mount via the touch interact button.
    await page.evaluate(async () => {
      const { Driver } = await import('/tools/verify-gameplay-driver.js');
      const g = __cnd.game,
        q = g.quest;
      const D = new Driver(g);
      for (const d of g.level.drops.filter((d) => d.type === 'cash' && Math.hypot(d.x - q.sites.machine.x, d.z - q.sites.machine.z) < 6)) {
        await D.walkTo(d, 1.0);
        await D.use(d, 'drop');
      }
      await D.walkTo(q.stationFront(), 1.2);
      D.face(q.sites.station);
      D.restore();
      __cnd.input.enabled = true;
    });
    await page.waitForFunction(() => __cnd.game.interactTarget?.kind === 'rent');
    await touch('touchStart', [{ x: btn.x, y: btn.y, id: 2 }]);
    await page.waitForTimeout(120);
    await touch('touchEnd', []);
    await page.waitForFunction(() => !!__cnd.game.riding, null, { timeout: 10000 });
    // Push the left joystick fully forward for 3 s: the bike must really move.
    const start = await page.evaluate(() => ({ x: __cnd.game.me.x, z: __cnd.game.me.z }));
    await touch('touchStart', [{ x: 150, y: 290, id: 3 }]);
    for (let i = 0; i < 6; i++) {
      await touch('touchMove', [{ x: 150, y: 290 - i * 12, id: 3 }]);
      await page.waitForTimeout(30);
    }
    await page.waitForFunction((s) => Math.hypot(__cnd.game.me.x - s.x, __cnd.game.me.z - s.z) > 8, start, { timeout: 30000 });
    const ride = await page.evaluate(
      (s) => ({
        moved: Math.hypot(__cnd.game.me.x - s.x, __cnd.game.me.z - s.z),
        speed: __cnd.game.riding?.pose.speed,
        hud: document.querySelector('#bike-hud').innerText,
      }),
      start,
    );
    await touch('touchEnd', []);
    assert(ride.moved > 6 && ride.speed > 2, `Joystick pedals the bike (${ride.moved.toFixed(1)} m)`);
    await page.screenshot({ timeout: 120000, path: `${out}/B-touch-riding.png` });
    // Brake: pull the stick back until the bike stops, then tap E to get off.
    await touch('touchStart', [{ x: 150, y: 250, id: 5 }]);
    for (let i = 0; i < 6; i++) {
      await touch('touchMove', [{ x: 150, y: 250 + i * 12, id: 5 }]);
      await page.waitForTimeout(30);
    }
    await page.waitForFunction(() => Math.abs(__cnd.game.riding?.pose.speed ?? 0) < 0.3, null, { timeout: 30000 });
    await touch('touchEnd', []);
    const braked = await page.evaluate(() => __cnd.game.riding.pose.speed);
    await touch('touchStart', [{ x: btn.x, y: btn.y, id: 4 }]);
    await page.waitForTimeout(100);
    await touch('touchEnd', []);
    await page.waitForFunction(() => !__cnd.game.riding, null, { timeout: 10000 });
    // Journal button by touch.
    const jb = await centre('#btn-journal');
    await page.touchscreen.tap(jb.x, jb.y);
    await page.waitForFunction(() => !document.querySelector('#journal').classList.contains('hidden'));
    await page.screenshot({ timeout: 120000, path: `${out}/B-touch-journal.png` });
    const blocked = await page.evaluate(() => {
      const j = document.querySelector('#journal').getBoundingClientRect();
      return ['.t-interact', '.t-flash', '.t-crouch', '.t-sprint'].filter((s) => {
        const b = document.querySelector(s).getBoundingClientRect();
        return b.x < j.right && j.x < b.right && b.y < j.bottom && j.y < b.bottom;
      });
    });
    assert.deepEqual(blocked, [], 'Open journal leaves the action buttons reachable');
    report.touch = {
      promptBag,
      ride: { moved: +ride.moved.toFixed(1), speed: +ride.speed.toFixed(2), hud: ride.hud, brakedTo: +braked.toFixed(2) },
      journalByTouch: true,
      boxes,
    };
    await ctx.close();
  }
  assert.equal(report.errors.length, 0, `Console/page errors: ${report.errors.join(' | ')}`);
  await writeFile(`${out}/B-gameplay-solo-report.json`, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({ desktop: { metrics: report.desktop.metrics, endTitle: report.desktop.endTitle }, touch: report.touch.ride, errors: report.errors.length }),
  );
  console.log('verify-gameplay-solo: OK');
} catch (e) {
  await writeFile(`${out}/B-gameplay-solo-report.json`, JSON.stringify({ ...report, failure: e.message }, null, 2));
  throw e;
} finally {
  await browser.close();
}
