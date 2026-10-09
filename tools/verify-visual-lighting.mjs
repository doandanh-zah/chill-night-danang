// Lighting/flashlight/character visual evidence: same seed and cameras, high/low,
// flashlight off/on, local torch and a remote survivor's torch, plus a lineup of
// eight survivor looks. Run once with LIGHT_PHASE=before on the old code and once
// with LIGHT_PHASE=after; the after run also builds side-by-side sheets.
// Requires Vite DEV (DANANG_URL) plus Playwright/Sharp. Output in raw/ (ignored).
import assert from 'node:assert/strict';
import { mkdir, writeFile, access } from 'node:fs/promises';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const { default: sharp } = await import(process.env.SHARP_MODULE || `${runtime}/sharp/dist/index.mjs`);
const phase = process.env.LIGHT_PHASE || 'after';
const seed = 48271, fixedTime = 12;
const out = `raw/verification/lighting-${phase}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
const report = { phase, seed, fixedTime, viewport: [1280, 720], qualities: {}, limits: 'Headless local Chromium (SwiftShader/ANGLE), frozen simulation. Not a phone/GPU or real-monitor brightness check; luma metrics do not replace looking at the images.' };

// Luma stats over the whole frame and over the centre where the torch points.
async function stats(path) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, ch = info.channels;
  let total = 0, dark = 0, white = 0, cTotal = 0, cN = 0, fTotal = 0, fN = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * ch, l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    total += l; if (l < 8) dark++; if (l > 245) white++;
    const dx = (x - W / 2) / W, dy = (y - H * 0.55) / H;
    if (dx * dx + dy * dy < 0.035) { cTotal += l; cN++; }
    // Upper-middle band: the far end of the street, where a longer throw shows.
    if (Math.abs(dx) < 0.12 && y > H * 0.36 && y < H * 0.5) { fTotal += l; fN++; }
  }
  const px = W * H;
  return { meanLuma: +(total / px).toFixed(2), blackPercent: +(dark / px * 100).toFixed(2), clippedPercent: +(white / px * 100).toFixed(3), centreLuma: +(cTotal / cN).toFixed(2), farLuma: +(fTotal / fN).toFixed(2) };
}

const cameras = [
  { name: 'street', position: [1085, 1.7, 340], target: [1160, 5, 340] },
  { name: 'river', position: [1062, 1.7, 445], target: [730, 20, 584] },
  { name: 'alley', position: [200.9, 1.7, 290.4], target: [188, 1.5, 365.4] },
  { name: 'spawn', spawn: true },
  { name: 'shrine', shrine: true },
];

try {
  for (const quality of ['high', 'low']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(q => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    // Test-only route fixes level seed and postprocessing time.
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch();
      const source = (await response.text()).replaceAll('randomSeed()', String(seed)).replace('elapsed += dt;', `elapsed = ${fixedTime};`);
      await route.fulfill({ response, body: source });
    });
    await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5183', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#title.show', { timeout: 90000 });
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 90000 });
    const setup = await page.evaluate(() => {
      const g = __cnd.game;
      g.started = false; __cnd.input.enabled = false; g.me.camOverride = true;
      g.mview.root.visible = false;
      document.exitPointerLock?.();
      document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map, #journal, #prompt').forEach(e => e.style.display = 'none');
      // The real per-frame flashlight value (game.update sets it while running).
      const fl = g.flashlight;
      const flash = { intensity: null, distance: fl.distance, angleDeg: +(fl.angle * 180 / Math.PI).toFixed(1), penumbra: fl.penumbra, decay: fl.decay };
      const rl = g.remoteLights[0];
      const remote = rl ? { distance: rl.distance, angleDeg: +(rl.angle * 180 / Math.PI).toFixed(1), penumbra: rl.penumbra, decay: rl.decay } : null;
      return { seed: g.level.seed, flash, remote, remoteLights: g.remoteLights.length, exposure: g.renderer.toneMappingExposure, fog: g.scene.fog.density };
    });
    assert.equal(setup.seed, seed, 'test route fixes seed');
    // Measure the live torch intensity by stepping one real game update.
    setup.flash.intensity = await page.evaluate(() => {
      const g = __cnd.game; g.started = true; g.me.flash = true;
      let peak = 0;
      for (let i = 0; i < 30; i++) { g.update(1 / 60, {}); peak = Math.max(peak, g.flashlight.intensity); }
      g.started = false;
      return +peak.toFixed(1); // flicker peaks at the base value
    });

    const captures = [];
    for (const view of cameras) for (const flashlight of [false, true]) {
      const pose = await page.evaluate(({ view, flashlight, fixedTime, torch }) => {
        const g = __cnd.game, L = g.level;
        let position = view.position, target = view.target;
        if (view.spawn) {
          const [x, z] = L.center(L.spawnCell);
          const yaw = g.bestSpawnYaw();
          position = [x, L.heightAt(x, z) + 1.7, z]; target = [x - Math.sin(yaw) * 20, L.heightAt(x, z) + 1.2, z - Math.cos(yaw) * 20];
        }
        if (view.shrine) {
          const f = L.fuses[0], y = L.heightAt(f.x, f.z);
          position = [f.x + f.nx * 3.4, y + 1.7, f.z + f.nz * 3.4]; target = [f.x, y + 1.1, f.z];
        }
        g.camera.position.set(...position); g.camera.lookAt(...target);
        g.flashlight.intensity = flashlight ? torch : 0;
        g.world.nextLightUpdate = -1;
        g.world.update(fixedTime, g.camera.position);
        __cnd.renderNow();
        return { position, target };
      }, { view, flashlight, fixedTime, torch: setup.flash.intensity });
      const path = `${out}/${quality}-${view.name}-${flashlight ? 'on' : 'off'}.png`;
      await page.screenshot({ path });
      const s = await stats(path);
      captures.push({ name: view.name, flashlight, path, ...pose, ...s });
      console.log(`${phase} ${quality} ${view.name.padEnd(6)} ${flashlight ? 'on ' : 'off'} luma=${s.meanLuma} centre=${s.centreLuma} far=${s.farLuma} black=${s.blackPercent}% clip=${s.clippedPercent}%`);
    }

    // A second survivor 3 m ahead, torch on, seen from behind: uses Game's own
    // remote-view code (pose + pooled SpotLight constants in game.js).
    const remoteResult = await page.evaluate(async ({ x0, z0, fixedTime }) => {
      const { PlayerView } = await import('/src/characters.js');
      const g = __cnd.game, L = g.level;
      const yaw = -Math.PI / 2;
      const p = { id: 'lighting-test', name: 'B', index: 1, color: '#7fd1ff', x: x0 + 3, z: z0, yaw, pitch: -0.05, flags: 2, hidden: null, alive: true, escaped: false, tx: x0 + 3, tz: z0, tyaw: yaw, bikeYaw: 0, view: null };
      p.view = new PlayerView(g.human, p.index, p.name, p.color, g.world.lm.uniforms);
      g.scene.add(p.view.root);
      g.players.set(p.id, p);
      const y = L.heightAt(x0, z0);
      g.camera.position.set(x0 - 1.5, y + 1.75, z0 + 0.8); g.camera.lookAt(x0 + 40, y + 1.2, z0);
      for (let i = 0; i < 40; i++) g.updateRemoteViews(1 / 60);
      g.flashlight.intensity = 0;
      g.world.nextLightUpdate = -1; g.world.update(fixedTime, g.camera.position); __cnd.renderNow();
      window.__lightingRemote = p;
      const l = g.remoteLights[0];
      return { remoteLight: l ? { intensity: l.intensity, distance: l.distance, angleDeg: +(l.angle * 180 / Math.PI).toFixed(1) } : 'low quality: no remote SpotLight pool, beam mesh only', beamVisible: p.view.beam.visible };
    }, { x0: 1085, z0: 340, fixedTime });
    const remotePath = `${out}/${quality}-remote-torch.png`;
    await page.screenshot({ path: remotePath });
    captures.push({ name: 'remote-torch', flashlight: 'remote', path: remotePath, ...remoteResult, ...(await stats(remotePath)) });
    await page.evaluate(() => {
      const g = __cnd.game, p = window.__lightingRemote;
      g.players.delete(p.id); g.scene.remove(p.view.root); p.view.dispose(); delete window.__lightingRemote;
      g.updateRemoteViews(0); // releases the pooled remote SpotLight
    });

    // Eight survivor looks side by side, torch-lit and lamp-lit, from the front.
    const lineup = await page.evaluate(async ({ fixedTime }) => {
      const { PlayerView } = await import('/src/characters.js');
      const g = __cnd.game, L = g.level;
      const [x0, z0] = [1085, 340], y = L.heightAt(x0, z0);
      const views = [];
      for (let i = 0; i < 8; i++) {
        const v = new PlayerView(g.human, i, `P${i + 1}`, '#ffffff', g.world.lm.uniforms);
        const x = x0 + 4.2, z = z0 - 3.15 + i * 0.9;
        for (let k = 0; k < 30; k++) v.pose({ dt: 1 / 60, x, y, z, yaw: Math.PI / 2, pitch: 0, crouch: 0, flash: false, bike: null, eye: g.camera.position });
        g.scene.add(v.root);
        views.push(v);
      }
      g.camera.position.set(x0, y + 1.45, z0); g.camera.lookAt(x0 + 4.2, y + 1.05, z0);
      g.flashlight.intensity = 0;
      g.world.nextLightUpdate = -1; g.world.update(fixedTime, g.camera.position);
      // Lineup is a model review: add a neutral key so the outfits are judged, not the night.
      const THREE = await import('/node_modules/.vite/deps/three.js');
      const key = new THREE.PointLight(0xfff0dd, 16, 16, 1); key.position.set(x0 - 1, y + 3.2, z0); g.scene.add(key);
      __cnd.renderNow();
      window.__lineup = { views, key };
      const skins = new Set(views.map(v => v.bodyMaterial.map?.uuid ?? v.look));
      return { distinctLooks: skins.size };
    }, { fixedTime });
    const lineupPath = `${out}/${quality}-lineup.png`;
    await page.screenshot({ path: lineupPath });
    await page.evaluate(() => {
      const g = __cnd.game, { views, key } = window.__lineup;
      for (const v of views) { g.scene.remove(v.root); v.dispose(); }
      g.scene.remove(key); key.dispose(); delete window.__lineup;
    });
    report.qualities[quality] = { setup, captures, lineup: { path: lineupPath, ...lineup }, errors };
    await page.close();
    assert.equal(errors.length, 0, errors.join('\n'));
    if (phase !== 'before') assert(lineup.distinctLooks >= 8, `Eight distinct survivor looks (got ${lineup.distinctLooks})`);
  }

  // Before/after sheets: one per quality and torch state.
  const before = 'raw/verification/lighting-before';
  if (phase !== 'before' && await access(`${before}/high-street-off.png`).then(() => true, () => false)) {
    const names = [...cameras.map(c => c.name)];
    for (const quality of ['high', 'low']) for (const torch of ['off', 'on']) {
      const layers = [];
      names.forEach((name, row) => ['before', phase].forEach((ph, col) => {
        layers.push({ input: `raw/verification/lighting-${ph}/${quality}-${name}-${torch}.png`, left: col * 640, top: 32 + row * 392, resize: true });
        const label = `${name} — ${ph.toUpperCase()} — ${quality} / torch ${torch.toUpperCase()}`;
        layers.push({ input: Buffer.from(`<svg width="640" height="26"><rect width="640" height="26" fill="#10131a"/><text x="12" y="18" font-family="sans-serif" font-size="15" fill="#e5e9ed">${label}</text></svg>`), left: col * 640, top: row * 392 + 6 });
      }));
      for (const l of layers) if (l.resize) { l.input = await sharp(l.input).resize(640, 360).toBuffer(); delete l.resize; }
      await sharp({ create: { width: 1280, height: 32 + names.length * 392, channels: 3, background: '#10131a' } }).composite(layers).png().toFile(`${out}/compare-${quality}-torch-${torch}.png`);
    }
    for (const extra of ['remote-torch', 'lineup']) {
      const layers = [];
      ['high', 'low'].forEach((quality, row) => ['before', phase].forEach((ph, col) => layers.push({ file: `raw/verification/lighting-${ph}/${quality}-${extra}.png`, left: col * 640, top: row * 360 })));
      for (const l of layers) { l.input = await sharp(l.file).resize(640, 360).toBuffer(); delete l.file; }
      await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#10131a' } }).composite(layers).png().toFile(`${out}/compare-${extra}.png`);
    }
  }
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(`PASS lighting ${phase}: ${out}/report.json`);
} finally { await browser.close(); }
