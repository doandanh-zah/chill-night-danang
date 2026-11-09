// Realism-upgrade baseline: every named street (per zone), landmarks, characters
// and items from fixed cameras, plus render/frame/load metrics. The camera list is
// written to shots.json; pass it back with SHOTS=... after the upgrade so the
// "after" images use exactly the same angles even if the street data changes.
//
//   npm run dev -- --port 5179 --strictPort
//   PLAYWRIGHT_MODULE=/abs/playwright/index.mjs node tools/capture-baseline.mjs
//
// Env: OUT (default realism-upgrade/00-baseline), SHOTS (reuse cameras),
// DANANG_URL (dev server with the __cnd hook), PROD_URL (optional `vite preview`
// for production load metrics), QUALITIES (default high,low), DANANG_CHROMIUM.
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { browser, boot, URL, SEED, VIEW, JPEG } from './game-harness.mjs';

const OUT = process.env.OUT || 'realism-upgrade/00-baseline';
const PROD_URL = process.env.PROD_URL;
const QUALITIES = (process.env.QUALITIES || 'high,low').split(',');

async function sourceManifest() {
  const files = ['package.json', 'package-lock.json', 'index.html'];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) files.push(path);
    }
  }
  for (const dir of ['src', 'tools', 'public']) await walk(dir);
  const hashes = {};
  for (const file of files.sort()) hashes[file] = createHash('sha256').update(await readFile(file)).digest('hex');
  return hashes;
}
const sourceBefore = await sourceManifest();

const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null;
};


// ---------------------------------------------------------------- driver
const report = {
  createdAt: new Date().toISOString(),
  seed: SEED,
  viewport: VIEW,
  url: URL,
  conditions:
    'Local headless Chromium (GPU via ANGLE when available), fixed seed, game time frozen at 12 s, dynamic resolution disabled, flashlight off for map shots. renderMs = CPU+GPU time of one full post-processed frame, synchronised with readPixels; not a phone measurement.',
  qualities: {},
};
let shots = process.env.SHOTS ? JSON.parse(await readFile(process.env.SHOTS, 'utf8')) : null;
await mkdir(OUT, { recursive: true });
if (shots) await writeFile(`${OUT}/shots.json`, JSON.stringify(shots, null, 1));

for (const quality of QUALITIES) {
  console.log(`[${quality}] booting`);
  const { page, errors, load, env } = await boot(quality);
  const q = (report.qualities[quality] = { env, load, shots: {}, subjects: {}, errors });
  if (!shots) {
    shots = await page.evaluate(() => __bl.genShots());
    const dup = shots.map((s) => s.id).filter((id, i, a) => a.indexOf(id) !== i);
    if (dup.length) throw new Error(`duplicate shot ids: ${dup.join(', ')}`);
    await writeFile(`${OUT}/shots.json`, JSON.stringify(shots, null, 1));
  }
  // Streets at low quality are only captured for a representative subset (first shot per street).
  let list = quality === 'high' ? shots : shots.filter((s) => s.kind !== 'street' || s.id.endsWith('-1'));
  // LIMIT=n keeps n shots per kind (smoke test of the harness).
  if (process.env.LIMIT) list = ['zone', 'street', 'landmark'].flatMap((k) => list.filter((s) => s.kind === k).slice(0, +process.env.LIMIT));
  let i = 0;
  for (const s of list) {
    const dir = s.kind === 'street' ? `streets/${s.zone}` : s.kind === 'zone' ? 'zones' : 'landmarks';
    const path = `${OUT}/${dir}/${quality}/${s.id}.jpg`;
    await mkdir(`${OUT}/${dir}/${quality}`, { recursive: true });
    const m = await page.evaluate((s) => __bl.shootGame(s), s);
    await page.screenshot({ path, ...JPEG });
    q.shots[s.id] = { ...m, path: path.slice(OUT.length + 1) };
    if (++i % 25 === 0) console.log(`[${quality}] ${i}/${list.length} shots`);
  }

  // Characters and items: studio (neutral light) + in game at night.
  const studioKinds = [
    'lineup',
    ...['front', 'three-quarter', 'side', 'back', 'face', 'walk', 'run', 'torch', 'crouch', 'ride'].map((v) => `player-${v}`),
    ...['front', 'three-quarter', 'side', 'back', 'face'].map((v) => `ghost-${v}`),
    'drop-water',
    'drop-map',
    'drop-cash',
    'wet-bag',
    'vending-machine',
    'rental-bike',
    'bike-rack',
    'house-door',
    'ferry-landing',
    'ferry-crate',
    'ferry-boat',
    'ferry-cabinet',
    'hairpin',
    'paper-lantern',
    'lantern-lit',
    'shrine-incense',
  ];
  if (quality === 'high') {
    for (const k of studioKinds) {
      const dir = k === 'lineup' || k.startsWith('player') || k.startsWith('ghost') ? 'characters' : 'items';
      await mkdir(`${OUT}/${dir}/studio`, { recursive: true });
      const m = await page.evaluate((k) => {
        const r = __bl.studioShot(k);
        return r;
      }, k);
      if (m) await page.screenshot({ path: `${OUT}/${dir}/studio/${k}.jpg`, ...JPEG });
      await page.evaluate(() => __bl.cleanup());
      q.subjects[`studio:${k}`] = m;
    }
  }
  const nightKinds = ['player', 'ghost', 'drop-water', 'drop-map', 'drop-cash', 'wet-bag', 'vending-machine', 'bike-rack', 'house-door', 'ferry-landing', 'hairpin', 'lantern-lit', 'shrine-incense'];
  for (const k of nightKinds) {
    const dir = k === 'player' || k === 'ghost' ? 'characters' : 'items';
    await mkdir(`${OUT}/${dir}/night-${quality}`, { recursive: true });
    const m = await page.evaluate((k) => __bl.gameplayShot(k), k);
    if (m) await page.screenshot({ path: `${OUT}/${dir}/night-${quality}/${k}.jpg`, ...JPEG });
    await page.evaluate(() => __bl.cleanup());
    q.subjects[`night:${k}`] = m;
  }

  // Performance: fixed route, then the live loop.
  console.log(`[${quality}] route`);
  const samples = await page.evaluate(() => __bl.route());
  // The route is rendered ROUTE_RUNS times; the report keeps every run and the
  // median, because one run on a laptop varies by tens of percent.
  const runs = [];
  for (let r = 0; r < +(process.env.ROUTE_RUNS || 3); r++) runs.push(await page.evaluate((s) => __bl.runRoute(s), samples));
  const summary = (rows) => {
    const ms = rows.map((r) => r.ms);
    return { p50: pct(ms, 0.5), p95: pct(ms, 0.95), p99: pct(ms, 0.99), max: pct(ms, 1) };
  };
  const per = runs.map(summary);
  const med = (k) => pct(per.map((p) => p[k]), 0.5);
  const rows = runs[0];
  q.route = {
    samples: rows.length,
    pathM: rows.length * 10, // 10 m steps along the concatenated street polylines
    runs: per,
    renderMs: { p50: med('p50'), p95: med('p95'), p99: med('p99'), max: med('max') },
    calls: { p50: pct(rows.map((r) => r.calls), 0.5), max: pct(rows.map((r) => r.calls), 1) },
    triangles: { p50: pct(rows.map((r) => r.tri), 0.5), max: pct(rows.map((r) => r.tri), 1) },
  };
  await writeFile(`${OUT}/route-${quality}.json`, JSON.stringify({ samples, runs }, null, 0));
  const live = await page.evaluate(() => __bl.liveLoop(8));
  q.liveLoop = { frames: live.length, frameMs: { p50: pct(live, 0.5), p95: pct(live, 0.95), max: pct(live, 1) }, fpsMean: +(1000 / (live.reduce((a, b) => a + b, 0) / live.length)).toFixed(1), cap: 60 };
  q.envAfter = await page.evaluate(() => __bl.env());
  q.resources = await page.evaluate(() => {
    const by = {};
    for (const e of performance.getEntriesByType('resource')) {
      const ext = (new URL(e.name).pathname.match(/\.([a-z0-9]+)$/i)?.[1] || 'other').toLowerCase();
      const k = /^(js|mjs)$/.test(ext) ? 'js' : ext;
      (by[k] ||= { files: 0, decodedMB: 0 }).files++;
      by[k].decodedMB += e.decodedBodySize / 1048576;
    }
    for (const v of Object.values(by)) v.decodedMB = +v.decodedMB.toFixed(2);
    return by;
  });
  console.log(`[${quality}] done, errors: ${errors.length}`);
  await page.close();
}

// Production bundle load (no dev hooks): time to title and to a running round.
if (PROD_URL) {
  for (const quality of QUALITIES) {
    const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1 });
    page.setDefaultTimeout(180000);
    await page.addInitScript((q) => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    const t0 = Date.now();
    await page.goto(PROD_URL);
    await page.waitForSelector('#title.show');
    const titleMs = Date.now() - t0;
    const t1 = Date.now();
    await page.click('#btn-solo');
    if (await page.locator('#opening-skip').isVisible({ timeout: 15000 }).catch(() => false)) await page.click('#opening-skip');
    await page.waitForSelector('#hud:not(.hidden)');
    const soloStartMs = Date.now() - t1;
    const res = await page.evaluate(() => {
      let transfer = 0,
        decoded = 0;
      for (const e of performance.getEntriesByType('resource')) ((transfer += e.transferSize), (decoded += e.decodedBodySize));
      return { transferMB: +(transfer / 1048576).toFixed(2), decodedMB: +(decoded / 1048576).toFixed(2), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
    });
    report.qualities[quality].prodLoad = { url: PROD_URL, titleMs, soloStartMs, ...res };
    await page.close();
  }
}

const sourceAfter = await sourceManifest();
report.sourceStable = JSON.stringify(sourceBefore) === JSON.stringify(sourceAfter);
await writeFile(`${OUT}/source-manifest.json`, JSON.stringify({ before: sourceBefore, after: sourceAfter, stable: report.sourceStable }, null, 2));
if (!report.sourceStable) console.warn('Source changed during capture: do not use this run as a release comparison.');
await writeFile(`${OUT}/report.json`, JSON.stringify(report, null, 1));
await browser.close();
const errs = Object.values(report.qualities).flatMap((q) => q.errors);
console.log(`Baseline written to ${OUT} (${errs.length} page errors)`);
if (errs.length) console.log(errs.join('\n'));
