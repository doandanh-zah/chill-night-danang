// Map-owner fixed-camera check: bridge approaches, block density and the two
// Han River towers. A_PHASE=before only captures; other phases also assert.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const phase = process.env.A_PHASE || 'after';
const qualities = (process.env.DANANG_QUALITIES || 'high,low').split(',');
const out = `raw/verification/landmarks-${phase}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.DANANG_CHROMIUM ||
    '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
});
// World coordinates: x east, z south (metres, OSM projection). y is absolute
// unless `ground` is set, in which case it is added to level.heightAt.
const VIEWS = [
  { name: 'dragon-west-street', from: [430, 1.7, 607, 'ground'], to: [560, 6, 601] },
  { name: 'dragon-west-aerial', from: [420, 70, 660], to: [560, 0, 598] },
  { name: 'dragon-east-aerial', from: [1300, 70, 630], to: [1160, 0, 582] },
  { name: 'dragon-east-street', from: [1290, 1.7, 578, 'ground'], to: [1160, 6, 583] },
  { name: 'han-west-aerial', from: [430, 90, -520], to: [560, 0, -610] },
  { name: 'han-east-aerial', from: [1110, 90, -560], to: [990, 0, -665] },
  { name: 'han-west-street', from: [492, 1.7, -596, 'ground'], to: [640, 8, -618] },
  { name: 'han-east-street', from: [1075, 1.7, -676, 'ground'], to: [930, 8, -660] },
  { name: 'admin-centre-river', from: [600, 40, -860], to: [325, 90, -1168] },
  // Approximations of the owner's reference photos (09/10/2026): an 8th-floor
  // view from the east bank towards the flag tower, and the river view west.
  { name: 'photo-east-bank', from: [1010, 28, -330], to: [470, 75, -640] },
  { name: 'photo-admin-from-river', from: [760, 12, -1060], to: [330, 75, -1170] },
  { name: 'han-from-west-bank', from: [535, 1.7, 30, 'ground'], to: [470, 60, -700] },
  { name: 'towers-from-east-bank', from: [1080, 1.7, 230, 'ground'], to: [420, 70, -800] },
  { name: 'towers-from-dragon-deck', from: [700, 1.7, 598, 'ground'], to: [400, 60, -900] },
  { name: 'street-hai-chau', from: [300, 1.7, 360, 'ground'], to: [300, 6, 250] },
  { name: 'street-an-hai', from: [1500, 1.7, 470, 'ground'], to: [1500, 6, 360] },
  { name: 'block-aerial-west', from: [180, 220, 520], to: [330, 0, 330] },
  { name: 'block-aerial-east', from: [1600, 220, 700], to: [1450, 0, 500] },
  // Straight-down plans (target nudged 1 m so lookAt is not degenerate).
  { name: 'plan-dragon-west', from: [520, 260, 600], to: [520, 0, 599] },
  { name: 'plan-dragon-east', from: [1180, 260, 580], to: [1180, 0, 579] },
  { name: 'plan-han-west', from: [560, 300, -620], to: [560, 0, -621] },
  { name: 'plan-east-bank', from: [1120, 300, 250], to: [1120, 0, 249] },
];
const report = { seed: 48271, time: 4, phase, views: VIEWS, qualities: {}, limits: 'Local headless Chromium; no physical phone GPU timing.' };
try {
  for (const quality of qualities) {
    const page = await browser.newPage({ viewport: quality === 'low' ? { width: 844, height: 390 } : { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript((q) => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    await page.route('**/src/main.js*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll('randomSeed()', '48271').replace('elapsed += dt;', 'elapsed = 4;') });
    });
    await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5191');
    await page.waitForSelector('#title.show', { timeout: 90000 });
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 90000 });
    const stats = await page.evaluate(() => {
      const g = __cnd.game;
      g.started = false;
      __cnd.input.enabled = false;
      g.me.camOverride = true;
      if (g.mview?.root) g.mview.root.visible = false;
      document.exitPointerLock?.();
      document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map, #objective, #prompt').forEach((e) => (e.style.display = 'none'));
      const w = g.world;
      let triangles = 0, meshes = 0;
      w.group.traverse((o) => {
        if (!o.isMesh) return;
        meshes++;
        const geo = o.geometry;
        triangles += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      });
      const named = (n) => {
        let found = null;
        w.group.traverse((o) => { if (!found && o.name === n) found = o; });
        return found && { name: n, children: found.children.length, position: found.position.toArray().map((v) => Math.round(v)) };
      };
      return {
        meshes,
        triangles: Math.round(triangles),
        chunks: w.cityChunks?.length,
        cityStats: w.cityStats || null,
        roadStats: w.roadStats || null,
        towers: ['Trung tâm Hành chính TP Đà Nẵng', 'M Landmark / Courtyard Danang Han River', 'Novotel Danang Premier Han River'].map(named),
        hanBridge: named('Cầu Sông Hàn'),
      };
    });
    const captures = [];
    for (const v of VIEWS) for (const lit of [false, true]) {
      if (lit && quality === 'low') continue;
      const timing = await page.evaluate(async ({ v, lit }) => {
        const THREE = await import('/node_modules/.vite/deps/three.js');
        const g = __cnd.game, L = g.level;
        const [x, y, z, ground] = v.from;
        g.camera.position.set(x, ground ? L.heightAt(x, z) + y : y, z);
        g.camera.lookAt(...v.to);
        g.flashlight.intensity = 0;
        const w = g.world;
        // Diagnostic geometry pass only: a flat ambient light, never in gameplay.
        if (lit && !w.__diagLight) w.__diagLight = new THREE.AmbientLight(0xffffff, 2.6);
        if (w.__diagLight) w.__diagLight.parent ? !lit && w.__diagLight.removeFromParent() : lit && g.scene.add(w.__diagLight);
        g.scene.fog.density = lit ? 0.00018 : 0.00054;
        w.nextLightUpdate = -1;
        w.update(4, g.camera.position);
        __cnd.renderNow();
        // Scene-only pass (no post-processing) for comparable draw/triangle counts.
        const r = g.renderer,
          gl = r.getContext(),
          px = new Uint8Array(4);
        r.info.autoReset = false;
        r.info.reset();
        r.render(g.scene, g.camera);
        const calls = r.info.render.calls,
          triangles = r.info.render.triangles;
        r.info.autoReset = true;
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const t0 = performance.now();
        for (let i = 0; i < 5; i++) r.render(g.scene, g.camera);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const ms = Math.round(((performance.now() - t0) / 5) * 10) / 10;
        __cnd.renderNow();
        return { ms, calls, triangles };
      }, { v, lit });
      const path = `${out}/${quality}-${v.name}${lit ? '-lit' : ''}.png`;
      if (process.env.VERBOSE) console.log(path, timing);
      await page.screenshot({ path });
      captures.push({ view: v.name, lit, path, ...timing });
    }
    if (phase !== 'before') {
      // Contracts: towers at OSM coordinates/heights; level.interiors leaves doors.
      stats.contract = await page.evaluate(async () => {
        const THREE = await import('/node_modules/.vite/deps/three.js');
        const g = __cnd.game,
          L = g.level,
          CITY = L.geography;
        const find = (n) => {
          let f;
          g.world.group.traverse((o) => { if (!f && o.name === n) f = o; });
          return f;
        };
        const mean = (pts) => pts.slice(0, -1).reduce((c, p, _, a) => [c[0] + p[0] / a.length, c[1] + p[1] / a.length], [0, 0]);
        const admin = find('Trung tâm Hành chính TP Đà Nẵng'),
          flag = find('M Landmark / Courtyard Danang Han River');
        const part = CITY.buildingParts.find((p) => p.id === 'way/1101626174'),
          court = CITY.buildings.find((b) => b.id === 'way/754677605');
        const novotel = find('Novotel Danang Premier Han River'),
          novPart = CITY.buildingParts.find((p) => p.id === 'way/1101626317');
        const towers = {
          novotelTop: new THREE.Box3().setFromObject(novotel).max.y,
          novotelOffset: Math.hypot(...novotel.userData.center.map((v, i) => v - mean(novPart.points)[i])),
          adminTop: new THREE.Box3().setFromObject(admin).max.y,
          adminOffset: Math.hypot(...admin.userData.center.map((v, i) => v - mean(part.points)[i])),
          flagTop: new THREE.Box3().setFromObject(flag).max.y,
          flagBodyHeight: flag.userData.height,
          flagBox: new THREE.Box3().setFromObject(flag),
          courtBounds: court.points.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]),
        };
        const inPlay = (b) => b.points.every(([x, z]) => x > 150 && x < 1450 && z > 150 && z < 1050);
        const osm = CITY.buildings.find((b) => !b.infill && !b.procedural && inPlay(b) && b.points.length === 5 && b.height == null);
        const lot = CITY.infillLots.find((b) => inPlay(b) && Math.hypot(b.points[b.frontage?.edge ?? 0][0] - b.points[(b.frontage?.edge ?? 0) + 1][0], b.points[b.frontage?.edge ?? 0][1] - b.points[(b.frontage?.edge ?? 0) + 1][1]) > 4);
        const other = CITY.buildings.find((b) => !b.infill && b !== osm && inPlay(b) && b.points.length >= 5);
        const saved = L.interiors;
        // Three entry shapes: plain id, { id, door }, and E's { id: n, osmId, door: { x, z, edge, width } }.
        const a = other.points[0], b = other.points[1], lotEdge = lot.frontage?.edge ?? 0, la = lot.points[lotEdge], lb = lot.points[lotEdge + 1];
        L.interiors = [
          osm.id,
          { id: lot.id, door: { x: (la[0] + lb[0]) / 2, z: (la[1] + lb[1]) / 2 }, doorWidth: 1.8 },
          { id: 0, osmId: other.id, door: { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, edge: 0, width: 1.2 } },
        ];
        const World = g.world.constructor,
          w2 = new World(new THREE.Scene(), L, g.tex, 'low');
        const doors = w2.cityStats.interiorDoors;
        w2.dispose();
        L.interiors = saved;
        return { ...towers, interiorDoors: doors, interiorIds: [osm.id, lot.id] };
      });
      const c = stats.contract;
      assert(Math.abs(c.adminTop - 166.8) < 0.5, `Admin Centre top ${c.adminTop} m is the OSM 166.8 m`);
      assert(c.adminOffset < 0.5, 'Admin tower centred on its OSM building:part');
      assert.equal(c.flagBodyHeight, 150, 'M Landmark body keeps its OSM 150 m height');
      assert(Math.abs(c.flagTop - 154) < 0.5, `M Landmark top ${c.flagTop} m includes the current 4 m rooftop volume`);
      assert(Math.abs(c.flagBox.min.x - c.courtBounds[0]) < 0.6 && Math.abs(c.flagBox.max.z - c.courtBounds[3]) < 0.6, 'Courtyard on its OSM outline');
      assert(Math.abs(c.novotelTop - 166) < 0.6, `Novotel frame top ${c.novotelTop} m is the OSM 166 m`);
      assert(c.novotelOffset < 0.5, 'Novotel tower centred on its OSM building:part');
      assert.equal(c.interiorDoors, 3, 'OSM footprints (plain id and E-style osmId entry) and an infill lot get door openings');
      const [admin, flag] = stats.towers;
      assert(admin, 'Administrative Centre tower is in the scene');
      assert(flag, 'Courtyard flag tower is in the scene');
      assert(stats.cityStats?.infill > 0, 'Infill tube houses fill unmapped street frontage');
      assert.equal(stats.roadStats?.drawnUnderRamp, 0, 'No street strip is drawn through a Dragon Bridge ramp');
      assert(stats.roadStats.joined && stats.roadStats.approachCutArea > 0, 'Streets that met the ramp were clipped at its edge');
      assert(stats.roadStats.carriageBoundaries > 0, 'Kerbs stop at crossing carriageways');
      assert.equal(stats.towers[0].position.join(), '0,0,0', 'Towers keep OSM world coordinates (no group offset)');
    }
    assert.deepEqual(errors, []);
    report.qualities[quality] = { stats, captures, errors };
    await page.close();
  }
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(`PASS ${out}/report.json`);
} finally {
  await browser.close();
}
