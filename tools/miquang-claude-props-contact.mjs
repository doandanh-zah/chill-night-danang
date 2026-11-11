// Renders contact sheets of every prop through the real adapter, in Chromium.
//   PLAYWRIGHT_MODULE=/abs/playwright/index.mjs node tools/miquang-claude-props-contact.mjs [outDir] [neutral|night|hero|all]
// A single page rendering stills; this is not a frame-time benchmark.
import { mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchPropsBrowser, repoRoot as root, startPropsServer } from './miquang-claude-props-serve.mjs';

const outDir = resolve(process.argv[2] || join(root, 'docs/miquang-v2/claude-art'));
const which = process.argv[3] || 'all';
mkdirSync(outDir, { recursive: true });
const { server, url } = await startPropsServer();
const browser = await launchPropsBrowser();
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 } });
page.setDefaultTimeout(600000);
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });
await page.goto(url); await page.waitForFunction('window.ready===true');
await page.evaluate(async () => { window.assets = await window.props.loadPropAssets({ baseUrl: '/assets/miquang/claude/' }); });
const all = await page.evaluate(() => [...window.props.PROP_VISUAL_IDS]);
const heroes = ['mi_quang', 'banh_bao', 'shrimp', 'pork', 'rice_noodles', 'bottled_water', 'stove_frame', 'pot', 'flowers', 'altar_table', 'herbs', 'peanuts'];
const shots = [
  ['contact-neutral-high', { ids: all, mode: 'neutral', quality: 'high', cols: 6, cell: 300 }],
  ['contact-streetlight-high', { ids: all, mode: 'street', quality: 'high', cols: 6, cell: 300 }],
  ['contact-flashlight-high', { ids: all, mode: 'flash', quality: 'high', cols: 6, cell: 300 }],
  ['contact-streetlight-low', { ids: all, mode: 'street', quality: 'low', cols: 6, cell: 300 }],
  ['contact-flashlight-low', { ids: all, mode: 'flash', quality: 'low', cols: 6, cell: 300 }],
  ['contact-hero-closeups', { ids: heroes, mode: 'neutral', quality: 'high', cols: 4, cell: 450, zoom: 1.12 }],
];
const focus = ['bottled_water', 'stove_frame', 'rice_noodles'];
for (const [label, mode] of [['neutral', 'neutral'], ['streetlight', 'street'], ['flashlight', 'flash']]) {
  for (const quality of ['high', 'low']) shots.push([`focus-${label}-${quality}`, { ids: focus, mode, quality, cols: 3, cell: 460, zoom: 1.08 }]);
}
shots.push(['focus-back-neutral-high', { ids: focus, mode: 'neutral', quality: 'high', cols: 3, cell: 460, zoom: 1.08, az: .62 + Math.PI }]);
const pick = which === 'all' ? shots : shots.filter(([n]) => n.includes(which));
for (const [name, opts] of pick) {
  const { w, h } = await page.evaluate(async o => window.contactSheet({ ...o, assets: window.assets }), opts);
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(150);
  await page.evaluate(async o => window.contactSheet({ ...o, assets: window.assets }), opts);
  const path = join(outDir, `${name}.jpg`);
  await page.screenshot({ path, type: 'jpeg', quality: 78, fullPage: false });
  console.log('wrote', path, statSync(path).size);
}
if (which === 'all' || which === 'assembly') {
  for (const [name, mode] of [['assembly-altar-stove-streetlight', 'street'], ['assembly-altar-stove-neutral', 'neutral']]) {
    await page.setViewportSize({ width: 1520, height: 760 });
    await page.evaluate(async m => window.assemblyShot({ assets: window.assets, mode: m }), mode);
    await page.waitForTimeout(150);
    await page.evaluate(async m => window.assemblyShot({ assets: window.assets, mode: m }), mode);
    const path = join(outDir, `${name}.jpg`);
    await page.screenshot({ path, type: 'jpeg', quality: 78 });
    console.log('wrote', path, statSync(path).size);
  }
}
await browser.close(); server.close();
