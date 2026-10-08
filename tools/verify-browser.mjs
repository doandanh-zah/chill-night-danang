// Requires Playwright (or PLAYWRIGHT_MODULE pointing at its installed index.mjs).
// No production mutation. Evidence stays under ignored raw/verification/.
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
});
const low = process.env.DANANG_QUALITY === 'low';
const page = await browser.newPage({
  viewport: low ? { width: 844, height: 390 } : { width: 1440, height: 900 },
  hasTouch: low,
  isMobile: low,
});
await page.addInitScript(
  (quality) => {
    if (!localStorage.getItem('cnd.settings')) localStorage.setItem('cnd.settings', JSON.stringify({ quality }));
  },
  low ? 'low' : 'high',
);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(`${m.text()} ${m.location().url}`);
    console.error(m.text());
  }
});
page.on('response', (r) => {
  if (r.status() >= 400) console.log('HTTP failure', r.status(), r.url());
});
await mkdir('raw/verification', { recursive: true });
try {
  await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5179', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title.show', { timeout: 60000 });
  await page.click('#btn-settings');
  const volume = await page.evaluate(() => {
    const slider = document.querySelector('#set-amb-vol');
    slider.value = '0';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    return { saved: JSON.parse(localStorage.getItem('cnd.settings')), label: slider.parentElement.textContent.trim() };
  });
  if (volume.saved.ambVol !== 0 || volume.saved.vol !== 0.8 || !volume.label)
    throw new Error('Independent ambience setting failed');
  // Reload without overwriting saved settings to check persistence and migration
  // from the earlier settings object, which lacked ambVol.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title.show', { timeout: 60000 });
  await page.click('#btn-settings');
  if ((await page.inputValue('#set-amb-vol')) !== '0') throw new Error('Ambience setting did not persist');
  await page.evaluate(() => {
    const slider = document.querySelector('#set-amb-vol');
    slider.value = '0.6';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#settings .back');
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 60000 });
  await page.evaluate(() => {
    document.exitPointerLock();
    __cnd.input.enabled = false;
    __cnd.game.me.camOverride = true;
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('show'));
  });
  const info = await page.evaluate(() => {
    const g = __cnd.game,
      L = g.level,
      f = L.frame;
    return {
      spawn: L.center(L.spawnCell),
      exit: L.exit,
      shrines: L.fuses.length,
      questStage: g.quest.stage,
      hides: L.hides.length,
      props: L.props.length,
      walkable: L.walkable.length,
      profile: { start: f.start, end: f.end, offY: f.offY, k: f.k },
      sources: g.world.lightSources.length,
      lightTargets: g.world.lightTargets.length,
      streetDetails: g.world.streetDetailCounts,
      landmarks: g.world.landmarks.children.map((c) => c.name),
      drops: L.drops.length,
      bikes: L.props.filter((p) => p.type === 'bike').length,
    };
  });
  console.log('Loaded', JSON.stringify(info));
  await page.evaluate(() => {
    __cnd.input.enabled = true;
    __cnd.game.navigation.open = false;
  });
  await page.keyboard.press('m');
  await page.waitForFunction(() => __cnd.game.navigation.open);
  await page.click('#btn-map');
  await page.waitForFunction(() => !__cnd.game.navigation.open);
  await page.evaluate(() => {
    __cnd.input.enabled = false;
  });
  const gameplay = await page.evaluate(async () => {
    const { verifyGameplay } = await import('/tools/browser-gameplay-checks.js');
    return verifyGameplay(__cnd.game);
  });
  console.log('Gameplay', JSON.stringify(gameplay));
  const frameTimes = await page.evaluate(async () => {
    const times = [];
    let last = performance.now();
    for (let i = 0; i < 90; i++)
      await new Promise((resolve) =>
        requestAnimationFrame((t) => {
          times.push(t - last);
          last = t;
          resolve();
        }),
      );
    times.sort((a, b) => a - b);
    return { medianMs: times[45], p95Ms: times[85], fps: 1000 / times[45] };
  });
  console.log('Headless frame timing', JSON.stringify(frameTimes));
  for (const [name, position, target] of [
    ['river-overview', [790, 220, 1050], [790, 16, 540]],
    ['dragon-deck', null, null],
    ['han-bridge', [800, 38, 510], [777, 15, -635]],
    ['han-bridge-close', [800, 22, -485], [744, 18, -630]],
    ['tran-thi-ly', [840, 55, 620], [1084, 60, 1800]],
    ['west-street', [346, 1.7, 658], [476, 10, 600]],
    ['apec', [358, 1.7, 968], [359, 7, 933]],
    ['cham-museum', [387, 1.7, 714], [364, 4, 676]],
    ['carp-pier', [1072, 1.7, 405], [1063.8, 4, 396.8]],
    ['riverside-frontage', [1085, 1.7, 340], [1160, 7, 340]],
    ['scooter', null, null],
  ]) {
    await page.evaluate(
      ({ name, position, target }) => {
        const g = __cnd.game,
          f = g.level.frame;
        if (name === 'dragon-deck') {
          const p = f.world(5, 11);
          position = [p.x, f.heightAt(p.x, p.z) + 1.7, p.z];
          const q = f.world(120, 0);
          target = [q.x, 27, q.z];
        } else if (name === 'scooter') {
          const p = g.level.props.find((p) => p.type === 'bike' && p.color === 0) || g.level.props.find((p) => p.type === 'bike');
          const y = g.level.heightAt(p.x, p.z);
          position = [p.x - Math.cos(p.rot) * 2.5, y + 1.2, p.z + Math.sin(p.rot) * 2.5];
          target = [p.x, y + 0.78, p.z];
        }
        g.camera.position.set(...position);
        g.camera.lookAt(...target);
        __cnd.renderNow();
      },
      { name, position, target },
    );
    await page.screenshot({ path: `raw/verification/${low ? 'low-' : ''}${name}.png` });
  }
  const audio = await page.evaluate(async () => {
    const checks = await import('/tools/browser-audio-checks.js');
    return { ambience: await checks.verifyAmbienceSpectrum(), round: checks.verifyRoundAudio(__cnd.game) };
  });
  console.log('Audio checks', JSON.stringify(audio));
  // The whole story through Game.update: real walking/riding and host request
  // validation (tools/verify-gameplay-driver.js). The ghost is frozen meanwhile.
  const solo = await page.evaluate(async () => {
    const g = __cnd.game;
    g.me.camOverride = false;
    const { playFullRound } = await import('/tools/verify-gameplay-driver.js');
    const r = await playFullRound(g);
    return { stage: g.quest.stage, power: g.power, escaped: g.local.escaped, walked: r.metrics.walked, ridden: r.metrics.ridden, teleports: r.metrics.teleports.length };
  });
  if (solo.stage !== 'dawn' || !solo.power || !solo.escaped || solo.teleports) throw new Error(`Solo flow failed: ${JSON.stringify(solo)}`);
  console.log('Solo objective flow', JSON.stringify(solo));
  await page.waitForSelector('#end.show', { timeout: 20000 });
  await page.click('#btn-end-menu');
  await page.waitForSelector('#title.show', { timeout: 30000 });
  await page.click('#btn-solo');
  await page.waitForFunction(() => __cnd.game?.started, null, { timeout: 60000 });
  await page.evaluate(() => __cnd.renderNow());
  const replay = await page.evaluate(() => ({ started: __cnd.game.started, shrines: __cnd.game.level.fuses.length, stage: __cnd.game.quest.stage, wallet: __cnd.game.quest.wallet }));
  if (!replay.started || replay.shrines !== 1 || replay.stage !== 'arrive' || replay.wallet !== 0) throw new Error('Replay after disposing the previous World failed');
  console.log('Replay after World disposal', JSON.stringify(replay));
  const replayHan = await page.evaluate(() => {
    let n = 0;
    __cnd.game.scene.traverse((o) => {
      if (o.name === 'Cầu Sông Hàn') n++;
    });
    return n;
  });
  if (replayHan !== 1) throw new Error('Han Bridge duplicates after starting another round');
  console.log('Errors', JSON.stringify(errors));
  await writeFile(
    `raw/verification/${low ? 'low-' : ''}browser-report.json`,
    JSON.stringify({ info, frameTimes, audio, gameplay, volume, solo, replay, errors }, null, 2),
  );
  if (errors.length) throw new Error('Browser console errors');
} finally {
  await browser.close();
}
