// Capture assets from the actual game. Harness-only injection never ships in main.js.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
await mkdir('design/brand', { recursive: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'high', vol: 0, ambVol: 0 })));
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll('randomSeed()', '48271')
      .replace('step(true);\n}', 'if (!window.__brandFreeze) step(true);\n}')
      + '\nwindow.__brandRender = () => post.render(4, 0.08, 0, 0);\n';
    await route.fulfill({ response, body });
  });
  await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5201');
  await page.waitForSelector('#title.show', { timeout: 90000 });
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 90000 });
  const share = await page.evaluate(async () => {
    window.__brandFreeze = true;
    const g = __cnd.game;
    g.started = false; __cnd.input.enabled = false; g.me.camOverride = true;
    document.exitPointerLock?.();
    document.querySelectorAll('body > :not(canvas):not(script):not(link)').forEach(e => e.style.display = 'none');
    const f = g.level.frame, mid = (f.start + f.end) / 2;
    const from = f.world(mid - 65, -11), to = f.world(mid + 120, -11);
    const y = g.level.heightAt(from.x, from.z);
    const position = [from.x, y + 1.7, from.z];
    const target = [to.x, y + 6, to.z];
    g.camera.position.set(...position); g.camera.lookAt(...target);
    // Stage the existing ghost on the bridge, using the game's model and animation.
    const direction = to.x - from.x, dz = to.z - from.z, length = Math.hypot(direction, dz);
    const gx = from.x + direction / length * 8 - dz / length * 2;
    const gz = from.z + dz / length * 8 + direction / length * 2;
    g.mview.root.visible = true;
    g.mview.root.position.set(gx, g.level.heightAt(gx, gz), gz);
    g.mview.root.rotation.y = Math.atan2(from.x - gx, from.z - gz);
    g.mview.play('idle', 0, 0.5); g.mview.update(0.016);
    g.flashlight.intensity = 46;
    g.world.nextLightUpdate = -1; g.world.update(4, g.camera.position);
    window.__brandRender();
    // Reuse the actual menu logo and subheading, with a small caption describing the capture.
    const label = document.createElement('div');
    label.id = 'capture-title';
    label.style.cssText = 'position:fixed;left:54px;bottom:48px;z-index:999;pointer-events:none';
    label.innerHTML = '<div class="logo" style="font-size:78px;animation:none">CHILL NIGHT</div><div class="sub" style="margin-top:16px;font-size:22px;color:#ddd">DANANG · 2:00 AM <span class="rec" style="animation:none">● REC</span></div><div style="margin-top:18px;font:18px var(--font);color:#aaa">CHUYẾN ĐÒ CUỐI · CO-OP 1–8 NGƯỜI</div>';
    document.body.append(label);
    await document.fonts.ready;
    return { position, target, ghost: [gx, g.level.heightAt(gx, gz), gz], flashlight: 46, seed: 48271, time: 4, quality: 'high' };
  });
  await page.screenshot({ path: 'design/brand/share-master.png', animations: 'disabled' });
  await page.setViewportSize({ width: 1024, height: 1024 });
  const icon = await page.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js');
    document.querySelector('#capture-title').remove();
    const g = __cnd.game, p = g.props;
    p.setLit(p.lantern, true);
    const model = p.lantern.group.clone(true);
    model.visible = true; model.position.set(0, 0, 0);
    // Keep the game's geometry, material parameters and flame texture. Inventory-style lighting.
    model.traverse(o => { if (o.material) o.material = o.material.clone(); });
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070a12);
    scene.add(model, new THREE.AmbientLight(0x7d8cab, 1.6));
    const light = new THREE.DirectionalLight(0xffe6bd, 3); light.position.set(1, 3, 2); scene.add(light);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 10);
    camera.position.set(0.32, 0.48, 0.55); camera.lookAt(0, 0.10, 0);
    g.renderer.setPixelRatio(1); g.renderer.setSize(1024, 1024, false);
    g.renderer.render(scene, camera);
    return { source: 'QuestProps.buildLantern()', lit: true, camera: camera.position.toArray(), lighting: 'inventory render; original mesh, materials and glow texture' };
  });
  await page.screenshot({ path: 'design/brand/icon-master.png' });
  assert.deepEqual(errors, []);
  const sources = {};
  for (const file of ['src/quest-props.js', 'src/world.js', 'src/main.js', 'src/postfx.js', 'src/style.css'])
    sources[file] = createHash('sha256').update(await readFile(file)).digest('hex');
  await writeFile('design/brand/capture.json', JSON.stringify({ share, icon, sources, errors }, null, 2) + '\n');
  console.log('Captured actual game scene and quest lantern into design/brand.');
} finally { await browser.close(); }
