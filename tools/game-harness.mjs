// Shared Playwright harness for the realism-upgrade tools: launches Chromium on
// the real GPU, boots a solo round on the dev server with a fixed seed, freezes
// the loop and installs window.__bl (cameras, studio scene, measurements).
// Used by capture-baseline.mjs and preview-candidates.mjs.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

export const URL = process.env.DANANG_URL || 'http://127.0.0.1:5179';
export const SEED = 48271;
export const VIEW = { width: 1280, height: 720 };
export const JPEG = { type: 'jpeg', quality: 82 };

export const browser = await chromium.launch({
  headless: true,
  args: ['--enable-precise-memory-info', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
  ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}),
});

export async function boot(quality) {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1 });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|THREE/.test(m.text())) errors.push(m.text());
  });
  await page.addInitScript((q) => {
    localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0, fps: 60 }));
    window.__fixedRes = true;
  }, quality);
  // Fixed seed, fixed pixel ratio (no dynamic resolution), and a freeze switch
  // that keeps rAF alive so the live loop can be measured afterwards.
  await page.route('**/src/main.js*', async (route) => {
    const response = await route.fetch();
    const src = await response.text();
    const patched = src
      .replaceAll('randomSeed()', String(SEED))
      .replace('function adaptResolution(interval) {', 'function adaptResolution(interval) { if (window.__fixedRes) return;')
      .replace('elapsed += raw;', 'elapsed += raw; if (window.__visualFreeze) elapsed = 12;')
      .replace('function frame(now) {', 'function frame(now) { if (window.__visualFreeze) { requestAnimationFrame(frame); return; }');
    if ((patched.match(/__fixedRes|__visualFreeze/g) || []).length < 3) throw new Error('main.js hooks changed; update capture-baseline patches');
    await route.fulfill({ response, body: patched });
  });
  const t0 = Date.now();
  await page.goto(URL);
  await page.waitForSelector('#title.show');
  const tTitle = Date.now() - t0;
  const t1 = Date.now();
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__cnd?.game);
  if (await page.locator('#opening-skip').isVisible().catch(() => false)) await page.click('#opening-skip');
  await page.waitForFunction(() => window.__cnd?.game?.started);
  const tStart = Date.now() - t1;
  await page.evaluate(installHelpers);
  const env = await page.evaluate(() => __bl.env());
  return { page, errors, load: { titleMs: tTitle, soloStartMs: tStart, mode: 'vite dev (unbundled)' }, env };
}

// ---------------------------------------------------------------- in-page code
async function installHelpers() {
  const src = await (await fetch('/src/main.js')).text();
  const threeUrl = src.match(/["'](\/node_modules\/\.vite\/deps\/three\.js[^"']*)["']/)?.[1];
  const THREE = await import(threeUrl);
  const { CITY, DRAGON_AXIS, MAP_VERSION } = await import('/src/geography.js');
  const { PlayerView, MonsterView } = await import('/src/characters.js');
  const { buildDrops } = await import('/src/drops.js');
  // The app's own GLTFLoader build (same three instance), found through dragon.js.
  const dragonSrc = await (await fetch('/src/dragon.js')).text();
  const gltfUrl = dragonSrc.match(/["'](\/node_modules\/\.vite\/deps\/three_addons_loaders_GLTFLoader[^"']*)["']/)?.[1];
  const g = __cnd.game;
  const R = g.renderer;
  const gl = R.getContext();
  const px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ground = (x, z) => g.level.heightAt(x, z);
  // Items and props stand on the drawn paving, like quest-props.js and drops.js.
  const surface = (x, z) => g.level.visualHeightAt?.(x, z) ?? ground(x, z);
  const O = CITY.origin;
  const rDeg = (6378137 * Math.PI) / 180;
  const latLon = (x, z) => [+(O.lat - (z - O.z) / rDeg).toFixed(6), +(O.lon + (x - O.x) / (rDeg * Math.cos((O.lat * Math.PI) / 180))).toFixed(6)];
  const heading = (dx, dz) => +(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360).toFixed(1);
  const W = CITY.playable.width,
    D = CITY.playable.depth;
  const zoneOf = (x, z) => (x < DRAGON_AXIS.cx ? 'W' : 'E') + '-' + (z < 400 ? 'N' : z < 800 ? 'C' : 'S');

  window.__visualFreeze = true;
  g.started = false;
  __cnd.input.enabled = false;
  g.me.camOverride = true;
  g.mview.root.visible = false;
  document.exitPointerLock?.();
  document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map, #spectate, #big').forEach((e) => (e.style.display = 'none'));

  // Studio: a separate neutral scene so model quality is judged without night grading.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x5d6168);
  studio.add(new THREE.HemisphereLight(0xffffff, 0x3a3d42, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 5, 4);
  studio.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 0.9);
  rim.position.set(-4, 3, -3);
  studio.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  studio.add(floor);
  const scam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.01, 200);

  const info = (fn) => {
    R.info.autoReset = false;
    R.info.reset();
    fn();
    const r = { calls: R.info.render.calls, triangles: R.info.render.triangles, geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs?.length ?? null };
    R.info.autoReset = true;
    return r;
  };
  const timeRenders = (fn, n) => {
    for (let i = 0; i < 3; i++) (fn(), sync());
    const t = [];
    for (let i = 0; i < n; i++) {
      const a = performance.now();
      fn();
      sync();
      t.push(performance.now() - a);
    }
    t.sort((a, b) => a - b);
    return { n, p50: +t[Math.floor(n * 0.5)].toFixed(2), p95: +t[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(2), max: +t[n - 1].toFixed(2) };
  };
  const gameRender = () => __cnd.renderNow();
  const placeGameCam = (pos, target, flash) => {
    g.camera.position.set(...pos);
    g.camera.lookAt(...target);
    g.camera.updateMatrixWorld(true);
    g.flashlight.intensity = flash ? 24 : 0;
    g.world.nextLightUpdate = -1;
    g.world.update(12, g.camera.position);
  };

  const named = (re) => {
    let hit = null;
    g.scene.traverse((o) => {
      if (!hit && re.test(o.name)) hit = o;
    });
    return hit;
  };

  // ---- shot list generation (only used when no SHOTS file is supplied)
  function streetShots() {
    const inP = (p) => p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= D;
    const by = new Map();
    for (const r of CITY.roads) {
      if (!r.name || r.bridge) continue;
      for (let i = 1; i < r.points.length; i++) {
        const a = r.points[i - 1],
          b = r.points[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!inP(a) || !inP(b) || len < 8) continue;
        // OSM spells one street several ways ("Trần Phú" / "Đường Trần Phú"): group by slug.
        const key = slug(r.name);
        if (!by.has(key)) by.set(key, { segs: [], total: 0, kinds: new Set(), ids: new Set(), names: new Set() });
        const s = by.get(key);
        s.names.add(r.name);
        s.segs.push({ a, b, len });
        s.total += len;
        s.kinds.add(r.kind);
        s.ids.add(r.id);
      }
    }
    const shots = [];
    for (const [key, s] of [...by].sort((x, y) => y[1].total - x[1].total)) {
      const name = [...s.names].sort((a, b) => b.length - a.length)[0];
      const n = Math.max(1, Math.min(4, Math.round(s.total / 300)));
      const picked = [];
      for (let i = 0; i < n; i++) {
        let want = ((i + 0.5) / n) * s.total;
        for (const seg of s.segs) {
          if (want > seg.len) {
            want -= seg.len;
            continue;
          }
          const t = Math.min(0.85, Math.max(0.15, want / seg.len));
          const x = seg.a[0] + (seg.b[0] - seg.a[0]) * t,
            z = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
          if (picked.some((p) => Math.hypot(p.x - x, p.z - z) < 60)) break;
          const ux = (seg.b[0] - seg.a[0]) / seg.len,
            uz = (seg.b[1] - seg.a[1]) / seg.len;
          picked.push({ x, z, ux, uz });
          break;
        }
      }
      picked.forEach((p, i) => {
        const y = ground(p.x, p.z) + 1.7;
        shots.push({
          kind: 'street',
          id: `${key}-${i + 1}`,
          street: name,
          streetNames: [...s.names],
          roadKinds: [...s.kinds],
          osmWays: [...s.ids].slice(0, 12),
          inPlayLengthM: Math.round(s.total),
          zone: zoneOf(p.x, p.z),
          pos: [+p.x.toFixed(1), +y.toFixed(2), +p.z.toFixed(1)],
          target: [+(p.x + p.ux * 40).toFixed(1), +(y + 1.5).toFixed(2), +(p.z + p.uz * 40).toFixed(1)],
          latLon: latLon(p.x, p.z),
          heading: heading(p.ux, p.uz),
        });
      });
    }
    return shots;
  }
  function slug(s) {
    return s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/^duong /, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }
  function zoneShots(streets) {
    const zones = {};
    for (const s of streets) (zones[s.zone] ||= []).push(s.pos);
    const out = [];
    for (const [zone, pts] of Object.entries(zones)) {
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length,
        cz = pts.reduce((a, p) => a + p[2], 0) / pts.length;
      out.push({ kind: 'zone', id: `${zone}-aerial`, zone, pos: [+cx.toFixed(1), 240, +(cz + 230).toFixed(1)], target: [+cx.toFixed(1), 0, +cz.toFixed(1)] });
      out.push({ kind: 'zone', id: `${zone}-oblique`, zone, pos: [+(cx + (zone[0] === 'W' ? -170 : 170)).toFixed(1), 70, +cz.toFixed(1)], target: [+cx.toFixed(1), 5, +cz.toFixed(1)] });
    }
    const a = DRAGON_AXIS;
    out.push({ kind: 'zone', id: 'R-river-north', zone: 'R', pos: [a.cx, 160, a.cz + 260], target: [a.cx, 0, a.cz - 500] });
    out.push({ kind: 'zone', id: 'R-river-south', zone: 'R', pos: [a.cx, 160, a.cz - 260], target: [a.cx, 0, a.cz + 600] });
    return out;
  }
  function landmarkShots() {
    const list = [
      ['apec', /^Cánh diều APEC$/],
      ['cham-museum', /^Bảo tàng Điêu khắc Chăm$/],
      ['carp-statue', /^Cá Chép Hóa Rồng$/],
      ['novotel', /^Novotel/],
      ['admin-centre', /^Trung tâm Hành chính Đà Nẵng$/],
      ['dragon-bridge', /^Sketchfab_Scene$/],
      ['dragon-head', /^Cầu Rồng — đầu thép/],
      ['han-bridge', /^Cầu Sông Hàn$/],
      ['tran-thi-ly-bridge', /^Cầu Trần Thị Lý$/],
      ['sun-wheel', /^Vòng quay Sun Wheel$/],
    ];
    const pc = [W / 2, D / 2];
    const out = [];
    // A street-level camera must stand on open ground and see the landmark
    // without a building in between (checked on the 4 m navigation grid).
    const L = g.level;
    const solid = (x, z) => x >= 0 && z >= 0 && x < W && z < D && L.kind[L.cellAt(x, z)] === 0;
    const clearView = (x, z, c, half) => {
      if (x < 0 || z < 0 || x >= W || z >= D || !L.isOpen(L.cellAt(x, z))) return false; // somewhere a player can stand
      const d = Math.hypot(c.x - x, c.z - z);
      for (let t = 2; t < d; t += 2) {
        const px = x + ((c.x - x) * t) / d,
          pz = z + ((c.z - z) * t) / d;
        if (Math.abs(px - c.x) < half && Math.abs(pz - c.z) < half) return true;
        if (solid(px, pz)) return false;
      }
      return true;
    };
    const findSpot = (c, near, half, base) => {
      for (const k of [1, 1.4, 2, 3])
        for (let i = 0; i < 16; i++) {
          const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
          const ex = c.x + Math.sin(a) * near * k,
            ez = c.z + Math.cos(a) * near * k;
          if (clearView(ex, ez, c, half)) return [ex, ez];
        }
      return null;
    };
    const add = (id, c, size, h, label) => {
      let dx = pc[0] - c.x,
        dz = pc[1] - c.z;
      let d = Math.hypot(dx, dz);
      if (d < 60) ((dx = 0.35), (dz = 1), (d = Math.hypot(dx, dz)));
      dx /= d;
      dz /= d;
      const far = size > 300 ? 0.55 * size : Math.max(30, 0.95 * Math.max(size, h));
      const gy = ground(c.x, c.z);
      const tgt = [c.x, gy + Math.min(h * 0.4, 60), c.z];
      out.push({ kind: 'landmark', id: `${id}-wide`, label, pos: [c.x + dx * far, gy + Math.max(10, h * 0.6), c.z + dz * far], target: tgt });
      const near = Math.max(16, 0.55 * size);
      const inGrid = c.x >= 0 && c.z >= 0 && c.x < W && c.z < D;
      // Outside the navigation grid there is nothing to test against: stand further back.
      const [ex, ez] = (inGrid && findSpot(c, near, size / 2 + 2, Math.atan2(dx, dz))) || [c.x + dx * near * (inGrid ? 1 : 2.5), c.z + dz * near * (inGrid ? 1 : 2.5)];
      out.push({ kind: 'landmark', id: `${id}-eye`, label, pos: [ex, ground(ex, ez) + 1.7, ez], target: [c.x, gy + Math.min(h * 0.5, 30), c.z] });
    };
    const box = new THREE.Box3(),
      v = new THREE.Vector3(),
      s = new THREE.Vector3();
    for (const [id, re] of list) {
      const o = named(re);
      if (!o) continue;
      box.setFromObject(o);
      box.getCenter(v);
      box.getSize(s);
      add(id, { x: v.x, z: v.z }, Math.max(s.x, s.z), s.y, o.name === 'Sketchfab_Scene' ? 'Cầu Rồng (model)' : o.name);
    }
    for (const p of CITY.piers) {
      const c = p.points.reduce((a, q) => [a[0] + q[0] / p.points.length, a[1] + q[1] / p.points.length], [0, 0]);
      add(`pier-${slug(p.id)}`, { x: c[0], z: c[1] }, 40, 6, `Bến/cầu đi bộ ${p.id}`);
    }
    // Dragon bridge from the deck and from the west riverbank.
    const a = DRAGON_AXIS;
    const deck = (t) => [a.a[0] + a.ux * a.length * t, a.a[1] + a.uz * a.length * t];
    const d1 = deck(0.22),
      d2 = deck(0.6);
    out.push({ kind: 'landmark', id: 'dragon-deck-eye', label: 'Cầu Rồng — mặt cầu', pos: [d1[0], ground(...d1) + 1.7, d1[1]], target: [d2[0], ground(...d2) + 8, d2[1]] });
    // From the west riverbank, looking across at the bridge over the water.
    const span = deck(0.4);
    const side = findSpot({ x: span[0], z: span[1] }, 150, 6, -Math.PI / 2 + 0.6) || [span[0] - 150, span[1] + 80];
    out.push({ kind: 'landmark', id: 'dragon-from-west-bank', label: 'Cầu Rồng từ bờ Tây', pos: [side[0], ground(...side) + 1.7, side[1]], target: [span[0], 12, span[1]] });
    return out.map((o) => ({ ...o, pos: o.pos.map((n) => +n.toFixed(2)), target: o.target.map((n) => +n.toFixed(2)) }));
  }

  // ---- characters
  const spawn = g.level.center(g.level.spawnCell);
  const stage = { x: spawn[0], z: spawn[1] };
  stage.y = ground(stage.x, stage.z);
  stage.itemY = surface(stage.x, stage.z);
  floor.position.set(stage.x, stage.y - 0.002, stage.z);
  const views = [];
  const newPlayer = (i) => {
    const v = new PlayerView(g.human, i, '', '#ffffff', g.world.lm.uniforms);
    v.tag.visible = false;
    views.push(v);
    return v;
  };
  const posePlayer = (v, { anim = 'idle', flash = false, crouch = false, bike = null, x = stage.x, z = stage.z, yaw = 0, eye }) => {
    const speed = anim === 'run' ? 5 : anim === 'walk' ? 1.4 : 0;
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    const steps = 45,
      dt = 1 / 30;
    v.last = null;
    for (let i = 0; i <= steps; i++) {
      const back = (steps - i) * dt * speed;
      v.pose({ dt, x: x - fx * back, y: stage.y, z: z - fz * back, yaw, pitch: -0.05, bikeYaw: yaw, crouch, flash, bike, eye: eye || g.camera.position });
    }
    v.root.updateMatrixWorld(true);
  };
  const ghost = new MonsterView(g.human);
  ghost.root.visible = false;
  views.push(ghost);
  const poseGhost = (x, z, yaw, reveal) => {
    ghost.root.visible = true;
    ghost.root.position.set(x, ground(x, z), z);
    ghost.root.rotation.y = yaw;
    ghost.reveal(!!reveal);
    ghost.play(reveal ? 'attack' : 'idle', 0, reveal ? 1.2 : 0.5);
    for (let i = 0; i < 20; i++) ghost.update(1 / 30);
    ghost.root.updateMatrixWorld(true);
  };

  // ---- items: a cash drop is built with the real drops.js code (seed has none on the map).
  const cashHost = { mat: (p) => g.world.mat(p), level: { drops: [{ id: 900, type: 'cash', value: 10000, x: stage.x + 3, z: stage.z }], heightAt: ground, visualHeightAt: surface }, add: (o) => g.world.add(o) };
  buildDrops(cashHost);
  const cash = cashHost.drops.get(900);
  cash.visible = false;

  window.__bl = {
    env() {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        canvas: [R.domElement.width, R.domElement.height],
        pixelRatio: R.getPixelRatio(),
        mapVersion: MAP_VERSION,
        quality: g.quality,
        seed: g.seed,
        spawn: stage,
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
        memory: { ...R.info.memory },
        programs: R.info.programs?.length ?? null,
      };
    },
    genShots() {
      const streets = streetShots();
      return [...zoneShots(streets), ...streets, ...landmarkShots()];
    },
    // Map/landmark/zone cameras in the real game scene at night.
    shootGame(shot, n = 24) {
      placeGameCam(shot.pos, shot.target, shot.flash);
      const draw = info(gameRender);
      const t = timeRenders(gameRender, n);
      const chunks = g.world.cityChunks?.filter((c) => c.group.visible).length ?? null;
      return { draw, renderMs: t, chunks };
    },
    // Characters and items: name -> setup in studio or in the night scene.
    subjects() {
      return [
        ...[0, 1, 2, 3, 4, 5].map((i) => `player-skin-${i}`),
        'player',
        'ghost',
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
    },
    // ---- candidate models (realism-upgrade/02-models/candidates)
    async loadCandidate(url) {
      const { GLTFLoader } = await import(gltfUrl);
      const gltf = await new GLTFLoader().loadAsync(url);
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const mats = new Set(),
        texs = new Set();
      let tris = 0,
        meshes = 0,
        skinned = false;
      root.traverse((o) => {
        if (!o.isMesh) return;
        meshes++;
        skinned ||= !!o.isSkinnedMesh;
        o.frustumCulled = false;
        const geo = o.geometry;
        tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
        for (const m of [].concat(o.material)) {
          mats.add(m);
          for (const k of Object.keys(m)) if (m[k]?.isTexture) texs.add(m[k]);
        }
      });
      const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
      const maxTex = Math.max(0, ...[...texs].map((t) => t.image?.width || 0));
      window.__cand = { root, base: root.scale.clone() };
      return { tris: Math.round(tris), meshes, materials: mats.size, textures: texs.size, maxTex, animations: gltf.animations.length, skinned, size: size.toArray().map((v) => +v.toFixed(3)) };
    },
    // Scale (fit: {axis: 'y' | 'max', size} in metres, or null to keep the file's
    // units) and stand the candidate on the floor at (x, z).
    placeCandidate(x, y, z, fit, parent, quat) {
      const { root, base } = window.__cand;
      root.scale.copy(base);
      root.position.set(0, 0, 0);
      root.quaternion.copy(quat || new THREE.Quaternion());
      root.updateMatrixWorld(true);
      if (fit) {
        const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
        const cur = fit.axis === 'y' ? s.y : Math.max(s.x, s.y, s.z);
        if (cur > 0) root.scale.multiplyScalar(fit.size / cur);
        root.updateMatrixWorld(true);
      }
      const b = new THREE.Box3().setFromObject(root);
      const c = b.getCenter(new THREE.Vector3());
      root.position.set(x - c.x, y - b.min.y, z - c.z);
      parent.add(root);
      root.updateMatrixWorld(true);
      this.restore.push(() => root.parent?.remove(root));
      return root;
    },
    // Studio: candidate on the right; the current game object (pairKind) on the
    // left at its real size; a 1.75 m player for scale when asked.
    // view 'detail' = the candidate alone, framed close; 'compare' = with the pair/scale figure.
    candidateStudio({ fit, pairKind, scaleRef, view = 'compare' }) {
      const S = stage;
      const objs = [];
      if (view === 'detail') pairKind = scaleRef = null;
      const off = pairKind || scaleRef ? 1 : 0;
      const cand = this.placeCandidate(S.x, S.y, S.z, fit, studio);
      const cs = new THREE.Box3().setFromObject(cand).getSize(new THREE.Vector3());
      const gap = Math.max(0.25, Math.max(cs.x, cs.z) * 0.75);
      cand.position.x += off * gap;
      cand.updateMatrixWorld(true);
      objs.push(cand);
      if (pairKind) {
        const o = this.item(pairKind);
        if (o) {
          const vis = o.visible;
          o.visible = true;
          o.updateMatrixWorld(true);
          const copy = o.clone(true);
          o.visible = vis;
          copy.traverse((m) => m.geometry?.type === 'RingGeometry' && (m.visible = false));
          studio.add(copy);
          copy.position.copy(o.getWorldPosition(new THREE.Vector3()));
          copy.quaternion.copy(o.getWorldQuaternion(new THREE.Quaternion()));
          copy.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(copy);
          const c = b.getCenter(new THREE.Vector3());
          copy.position.x += S.x - gap - c.x;
          copy.position.z += S.z - c.z;
          copy.position.y += S.y - b.min.y;
          copy.updateMatrixWorld(true);
          objs.push(copy);
          this.restore.push(() => studio.remove(copy));
        }
      }
      if (scaleRef) {
        const v = newPlayer(0);
        studio.add(v.root);
        posePlayer(v, { x: S.x - gap - (pairKind ? 1.2 : 0.2), z: S.z - 0.4, yaw: Math.PI });
        objs.push(v.root);
      }
      const box = new THREE.Box3();
      for (const o of objs) box.expandByObject(o);
      const c = box.getCenter(new THREE.Vector3()),
        sz = box.getSize(new THREE.Vector3());
      const r = Math.max(0.15, sz.length() / 2);
      const dir = new THREE.Vector3(0.75, 0.5, 1);
      dir.normalize();
      floor.position.set(c.x, S.y - 0.002, c.z);
      floor.scale.setScalar(Math.max(1, r / 2));
      scam.fov = 35;
      scam.aspect = innerWidth / innerHeight;
      scam.position.copy(c).addScaledVector(dir, r * 2.6);
      scam.lookAt(c);
      scam.updateProjectionMatrix();
      R.setRenderTarget(null);
      R.render(studio, scam);
      floor.position.set(S.x, S.y - 0.002, S.z);
      floor.scale.setScalar(1);
      return { gap };
    },
    // Night: the candidate replaces the current object in place (or stands on the
    // spawn sidewalk), seen from eye height with the torch on.
    candidateNight({ fit, pairKind }) {
      let x = stage.x + 1.5,
        z = stage.z,
        y = stage.y,
        rot = 0;
      const o = pairKind && this.item(pairKind);
      if (o) {
        const b = new THREE.Box3().setFromObject(o);
        const c = b.getCenter(new THREE.Vector3());
        ((x = c.x), (z = c.z), (y = b.min.y));
        rot = o.getWorldQuaternion(new THREE.Quaternion());
        const vis = o.visible;
        o.visible = false;
        this.restore.push(() => (o.visible = vis));
      }
      const cand = this.placeCandidate(x, y, z, fit, g.scene, rot || null);
      return this.gameplayShot(cand);
    },
    restore: [],
    cleanup() {
      for (const f of this.restore.splice(0).reverse()) f();
      for (const v of views) v.root.parent?.remove(v.root);
      ghost.root.visible = false;
    },
    // Moves an object into the studio scene for one render, then back.
    borrow(o) {
      const parent = o.parent,
        vis = o.visible;
      studio.attach(o);
      o.visible = true;
      this.restore.push(() => {
        parent ? parent.attach(o) : studio.remove(o);
        o.visible = vis;
      });
    },
    lineup() {
      const out = [];
      [0, 1, 2, 3, 4, 5].forEach((i) => {
        const v = newPlayer(i);
        studio.add(v.root);
        posePlayer(v, { x: stage.x + (i - 2.5) * 0.85, z: stage.z, yaw: Math.PI });
        out.push(v);
      });
      return out;
    },
    studioShot(kind) {
      const box = new THREE.Box3();
      let frame = null;
      const S = stage;
      const flat = (o) => o.visible !== false;
      if (kind === 'lineup') {
        this.lineup();
        frame = { pos: [S.x, S.y + 1.2, S.z + 5.6], target: [S.x, S.y + 0.9, S.z], fov: 35 };
      } else if (kind.startsWith('player-') || kind.startsWith('ghost-')) {
        const [who, view] = kind.split(/-(.+)/);
        const ang = { front: 0, 'three-quarter': 0.75, side: Math.PI / 2, back: Math.PI }[view] ?? 0.6;
        const isGhost = who === 'ghost';
        let headY = S.y + (isGhost ? 1.62 : 1.6);
        if (isGhost) {
          studio.attach(ghost.root);
          poseGhost(S.x, S.z, 0, view === 'face');
          this.restore.push(() => {
            ghost.root.visible = false;
            ghost.reveal(false);
          });
          ghost.root.position.y += 0.15; // she floats in game; keep feet visible above floor
          ghost.root.updateMatrixWorld(true);
        } else {
          const v = newPlayer(0);
          studio.add(v.root);
          const opts = { idle: {}, walk: { anim: 'walk' }, run: { anim: 'run' }, torch: { flash: true }, crouch: { crouch: true }, ride: {} }[view] || {};
          if (view === 'ride') {
            const bike = g.props.bikes[0];
            const bg = bike.group,
              p0 = bg.position.clone(),
              r0 = bg.rotation.y;
            const par = bg.parent;
            studio.attach(bg);
            bg.position.set(S.x, S.y, S.z);
            bg.rotation.y = -Math.PI / 2;
            bg.updateMatrixWorld(true);
            this.restore.push(() => {
              par.attach(bg);
              bg.position.copy(p0);
              bg.rotation.y = r0;
            });
            posePlayer(v, { bike, yaw: -Math.PI / 2 + Math.PI, eye: new THREE.Vector3(S.x + 3, S.y + 1.5, S.z + 3) });
            frame = { pos: [S.x + 0.4, S.y + 1.2, S.z + 3.4], target: [S.x, S.y + 0.85, S.z], fov: 35 };
          } else posePlayer(v, { ...opts, yaw: Math.PI, eye: new THREE.Vector3(S.x, S.y + 1.6, S.z + 4) });
        }
        if (!frame) {
          if (view === 'face') {
            frame = isGhost
              ? { pos: [S.x, headY + 0.05, S.z + 1.1], target: [S.x, headY, S.z], fov: 40 }
              : { pos: [S.x, headY, S.z + 0.9], target: [S.x, headY, S.z], fov: 30 };
          } else {
            const dist = 4.2;
            frame = { pos: [S.x + Math.sin(ang) * dist, S.y + 1.05, S.z + Math.cos(ang) * dist], target: [S.x, S.y + 0.9, S.z], fov: 35 };
          }
        }
      } else {
        const o = this.item(kind);
        if (!o) return null;
        this.borrow(o);
        o.updateMatrixWorld(true);
        box.makeEmpty();
        o.traverse((c) => {
          if (c.isMesh && flat(c) && !(c.geometry?.type === 'RingGeometry')) box.expandByObject(c);
        });
        if (box.isEmpty()) box.setFromObject(o);
        const c = box.getCenter(new THREE.Vector3()),
          sz = box.getSize(new THREE.Vector3());
        const r = Math.max(0.12, sz.length() / 2);
        floor.position.set(c.x, box.min.y - 0.002, c.z);
        frame = { pos: [c.x + r * 1.9, c.y + r * 1.25, c.z + r * 2.3], target: [c.x, c.y, c.z], fov: 35 };
      }
      scam.fov = frame.fov;
      scam.aspect = innerWidth / innerHeight;
      scam.position.set(...frame.pos);
      scam.lookAt(...frame.target);
      scam.updateProjectionMatrix();
      const render = () => {
        R.setRenderTarget(null);
        R.render(studio, scam);
      };
      const draw = info(render);
      render();
      floor.position.set(stage.x, stage.y - 0.002, stage.z);
      return { draw, frame };
    },
    item(kind) {
      const P = g.props;
      const drop = (t) => [...g.world.drops.values()].find((d) => d.name.startsWith(`drop:${t}:`));
      const lantern = () => {
        const L = P.lantern.group;
        L.position.set(stage.x, stage.itemY, stage.z);
        return L;
      };
      return (
        {
          'drop-water': () => drop('water'),
          'drop-map': () => drop('map'),
          'drop-cash': () => cash,
          'wet-bag': () => P.bag.group,
          'vending-machine': () => named(/^vending-machine$/),
          'rental-bike': () => P.bikes[0].group,
          'bike-rack': () => named(/^bike-rental-rack$/),
          'house-door': () => named(/^rented-house-door$/),
          'ferry-landing': () => named(/^old-ferry-landing$/),
          'ferry-crate': () => named(/^ferry-crate$/),
          'ferry-boat': () => named(/^ferry-boat$/),
          'ferry-cabinet': () => named(/^ferry-cabinet$/),
          hairpin: () => {
            const h = P.hairpin.group;
            h.position.set(stage.x, stage.itemY + 0.01, stage.z);
            return h;
          },
          'paper-lantern': lantern,
          'lantern-lit': () => {
            const L = lantern();
            const flame = L.children.find((c) => c.isSprite);
            const petals = [];
            L.traverse((c) => c.isMesh && c.material === P.mats.lantern && petals.push(c));
            if (flame) flame.visible = true;
            petals.forEach((m) => (m.material = P.mats.lanternLit));
            this.restore.push(() => {
              if (flame) flame.visible = false;
              petals.forEach((m) => (m.material = P.mats.lantern));
            });
            return L;
          },
          'shrine-incense': () => named(/^am-tho-0$/),
        }[kind]?.() ?? null
      );
    },
    // The same subject seen in the game at night, from a player's eye height,
    // with the torch on. Items stay where the round placed them.
    gameplayShot(kind) {
      let tgt, from;
      const eye = 1.7;
      if (kind === 'player' || kind === 'ghost') {
        const x = stage.x,
          z = stage.z;
        if (kind === 'player') {
          const v = newPlayer(1);
          g.scene.add(v.root);
          posePlayer(v, { x, z, yaw: Math.PI, flash: true, eye: new THREE.Vector3(x, stage.y + eye, z + 3.5) });
        } else {
          g.scene.attach(ghost.root);
          poseGhost(x, z, 0, false);
          ghost.root.position.y += 0.15;
          this.restore.push(() => (ghost.root.visible = false));
        }
        tgt = [x, stage.y + 1.0, z];
        from = [x + 0.5, stage.y + eye, z + 3.5];
      } else {
        const o = typeof kind === 'string' ? this.item(kind) : kind; // or an Object3D (candidate model)
        if (!o) return null;
        const vis = o.visible;
        o.visible = true;
        this.restore.push(() => (o.visible = vis));
        const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
        const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
        const d = Math.max(1.4, sz.length() * 1.6);
        // Approach from open ground: try 8 headings, keep the first with line of sight.
        let best = null;
        for (let k = 0; k < 8 && !best; k++) {
          const a = (k / 8) * Math.PI * 2 + 0.4;
          const x = c.x + Math.sin(a) * d,
            z = c.z + Math.cos(a) * d;
          if (g.level.los(x, z, c.x, c.z)) best = [x, ground(x, z) + eye, z];
        }
        from = best || [c.x + d, ground(c.x + d, c.z) + eye, c.z];
        tgt = [c.x, c.y, c.z];
      }
      placeGameCam(from, tgt, true);
      const draw = info(gameRender);
      gameRender();
      return { draw, pos: from, target: tgt };
    },
    // Fixed street-level route: Bạch Đằng (W riverfront) -> Cầu Rồng -> Trần Hưng Đạo
    // (E riverfront) -> Ngô Quyền (E inner) -> Trưng Nữ Vương (W inner).
    route() {
      const inP = (p) => p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= D;
      const along = (re, north) => {
        const pts = CITY.roads.filter((r) => re.test(r.name || '') && !r.bridge).flatMap((r) => r.points.filter(inP));
        pts.sort((a, b) => (north ? b[1] - a[1] : a[1] - b[1]));
        const out = [];
        for (const p of pts) if (!out.length || Math.hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) > 6) out.push(p);
        return out;
      };
      const a = DRAGON_AXIS;
      const legs = [
        along(/Bạch Đằng/, false).filter((p) => p[1] <= a.a[1]),
        [a.a, a.b],
        along(/Trần Hưng Đạo/, false),
        along(/Ngô Quyền/, true),
        along(/Trưng Nữ Vương/, false),
      ];
      const path = legs.flat();
      const samples = [];
      for (let i = 1; i < path.length; i++) {
        const [x0, z0] = path[i - 1],
          [x1, z1] = path[i];
        const len = Math.hypot(x1 - x0, z1 - z0);
        if (len > 400 && i !== path.indexOf(a.b)) continue; // skip teleports between legs
        for (let s = 0; s < len; s += 10) samples.push([x0 + ((x1 - x0) * s) / len, z0 + ((z1 - z0) * s) / len, (x1 - x0) / len, (z1 - z0) / len]);
      }
      return samples;
    },
    runRoute(samples) {
      const rows = [];
      for (const [x, z, ux, uz] of samples) {
        const y = ground(x, z) + 1.7;
        placeGameCam([x, y, z], [x + ux * 30, y + 1, z + uz * 30], false);
        const a = performance.now();
        R.info.autoReset = false;
        R.info.reset();
        gameRender();
        sync();
        const ms = performance.now() - a;
        rows.push({ ms, calls: R.info.render.calls, tri: R.info.render.triangles });
        R.info.autoReset = true;
      }
      return rows;
    },
    async liveLoop(seconds) {
      // Unfreeze: the real loop (simulation + render, 60 fps cap) standing at spawn.
      for (const f of this.restore.splice(0).reverse()) f();
      g.me.camOverride = false;
      g.flashlight.intensity = 0;
      g.started = true;
      window.__visualFreeze = false;
      const t = [];
      let last = performance.now();
      const end = last + seconds * 1000;
      while (performance.now() < end)
        await new Promise((r) =>
          requestAnimationFrame((now) => {
            t.push(now - last);
            last = now;
            r();
          }),
        );
      window.__visualFreeze = true;
      g.started = false;
      g.me.camOverride = true;
      return t.slice(5);
    },
  };
}

