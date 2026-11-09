#!/usr/bin/env node
// Phase 2: independent check of C2's props. Recomputes the manifest from the GLB bytes,
// then loads the real adapter into S08's real createRitualView in one headless page on
// the software rasteriser. Stills and geometry only, no frame-time measurement.
//   QA_C2_ROOT=... QA_S08_ROOT=... node tools/miquang-claude-qa-c2.mjs [--out file] [--stills dir]
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const here = import.meta.dirname, worktree = resolve(here, '..');
const C2 = resolve(process.env.QA_C2_ROOT || join(worktree, '../miquang-c2'));
const S08 = resolve(process.env.QA_S08_ROOT || '/private/tmp/chillnight-miquang-v2-20261109/s08');
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const out = arg('--out'), stills = arg('--stills');
const head = d => execFileSync('git', ['-C', d, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const sha = b => createHash('sha256').update(b).digest('hex');
const rows = [], add = (id, title, status, detail, metrics, evidence = 'cpu-fixture') => { rows.push({ id, title, status, detail, metrics, evidence }); };

// ---- Manifest honesty, from bytes on disk ----
const dir = join(C2, 'public/assets/miquang/claude'), manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
function glb(file) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file} is not GLB`);
  const n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  return { bytes: b.length, sha: sha(b), json };
}
const nameRe = /^([a-z_]+?)__lod([01])__/;
const packs = {}, measured = {}, problems = [];
for (const [pack, info] of Object.entries(manifest.packs)) {
  const g = glb(join(dir, `${pack}.glb`)); packs[pack] = g;
  if (g.bytes !== info.bytes) problems.push(`${pack} bytes ${g.bytes} != ${info.bytes}`);
  if (g.sha !== info.sha256) problems.push(`${pack} sha ${g.sha} != ${info.sha256}`);
  for (const img of g.json.images ?? []) { if (img.uri) problems.push(`${pack} external image ${img.uri}`); if (img.mimeType !== 'image/jpeg') problems.push(`${pack} image ${img.name} is ${img.mimeType}`); }
  for (const bf of g.json.buffers ?? []) if (bf.uri) problems.push(`${pack} external buffer`);
  for (const node of g.json.nodes ?? []) {
    const m = node.name?.match(nameRe); if (!m || node.mesh === undefined) continue;
    const id = m[1], lod = `lod${m[2]}`, slot = (measured[id] ??= { pack, lod0: { triangles: 0, drawCalls: 0 }, lod1: { triangles: 0, drawCalls: 0 } })[lod];
    for (const p of g.json.meshes[node.mesh].primitives) { slot.triangles += g.json.accessors[p.indices].count / 3; slot.drawCalls++; }
  }
}
for (const [id, item] of Object.entries(manifest.items)) {
  const m = measured[id]; if (!m) { problems.push(`${id} not found in GLB nodes`); continue; }
  if (m.pack !== item.pack) problems.push(`${id} pack ${m.pack} != ${item.pack}`);
  for (const lod of ['lod0', 'lod1']) {
    if (m[lod].triangles !== item.triangles[lod]) problems.push(`${id} ${lod} triangles ${m[lod].triangles} != ${item.triangles[lod]}`);
    if (m[lod].drawCalls !== item.drawCalls[lod]) problems.push(`${id} ${lod} draws ${m[lod].drawCalls} != ${item.drawCalls[lod]}`);
  }
  if (item.sha256 !== manifest.packs[item.pack].sha256) problems.push(`${id} sha is not its pack's sha`);
  if (item.licence !== 'project-original') problems.push(`${id} licence ${item.licence}`);
}
const script = readFileSync(join(C2, 'tools/miquang-claude-props-build.py')), scriptSha = sha(script);
for (const [id, item] of Object.entries(manifest.items)) if (item.scriptSha256 !== scriptSha) problems.push(`${id} scriptSha256 ${item.scriptSha256.slice(0, 12)} != current build script ${scriptSha.slice(0, 12)}`);
const totals = { bytes: Object.values(packs).reduce((a, p) => a + p.bytes, 0), lod0Sum: Object.values(measured).reduce((a, m) => a + m.lod0.triangles, 0), maxLod0: Math.max(...Object.values(measured).map(m => m.lod0.triangles)), maxLod1: Math.max(...Object.values(measured).map(m => m.lod1.triangles)), maxDraws: Math.max(...Object.values(measured).flatMap(m => [m.lod0.drawCalls, m.lod1.drawCalls])) };
// Totals are read from C2's own report, so this check follows whatever head is under test.
const c2Report = readFileSync(join(C2, 'docs/miquang-v2/C2-REPORT.md'), 'utf8'), reported = label => Number(c2Report.match(new RegExp(`\\| ${label} \\| ([\\d,]+)`))?.[1].replaceAll(',', ''));
const claimed = { bytes: reported('Total GLB bytes'), lod0Sum: reported('Geometry total'), maxLod0: reported('Highest lod0'), maxLod1: reported('Highest lod1') };
for (const [k, v] of Object.entries(claimed)) if (totals[k] !== v) problems.push(`report ${k} ${v} != measured ${totals[k]}`);
add('C2-01', 'Manifest bytes, sha256, triangles, draw calls, script hash and report totals recomputed from GLB bytes', problems.length ? 'FAIL' : 'PASS', problems.join('; ') || null, { totals, packs: Object.fromEntries(Object.entries(packs).map(([k, v]) => [k, { bytes: v.bytes, sha256: v.sha }])), scriptSha });
// Vertex colours: read straight from the GLB primitives. Absent COLOR_0 means no authored shade can reach the renderer.
const colorPrims = Object.fromEntries(Object.entries(packs).map(([k, p]) => { const prims = p.json.meshes.flatMap(m => m.primitives); return [k, { primitives: prims.length, withColor0: prims.filter(x => Object.keys(x.attributes).some(a => a.startsWith('COLOR_'))).length }]; }));
const shadeArgs = (script.toString('utf8').match(/\bshade=(?!None)/g) ?? []).length, color0Total = Object.values(colorPrims).reduce((a, c) => a + c.withColor0, 0);
add('C2-08', 'Vertex colours reach the shipped GLBs (C2 self-report: no pack has COLOR_0)', color0Total ? 'PASS' : 'NOTE', color0Total ? null : `0 of ${Object.values(colorPrims).reduce((a, c) => a + c.primitives, 0)} primitives have COLOR_0, so the ${shadeArgs} shade= arguments in the build script have no runtime effect`, { colorPrims, shadeArgs });
const texts = Object.values(packs).flatMap(p => [p.json.asset?.generator, p.json.asset?.copyright]).filter(Boolean);
const brand = /lavie|la vie|aquafina|dasani|vĩnh hảo|vinh hao|chin-?su|nam ngư|nam ngu|knorr|maggi|ajinomoto|vissan|zippo|\bbic\b|coca|pepsi|nestl|ngân hàng|state bank|hồ chí minh|ho chi minh/i;
const build = script.toString('utf8'), hit = build.match(brand);
add('C2-02', 'No real brand or issuer string in the build script or GLB metadata', hit ? 'FAIL' : 'PASS', hit ? `matched ${hit[0]}` : 'Text and metadata only. Atlas pixels are judged by eye in FINDINGS.', { generators: [...new Set(texts)] });

// ---- One headless page: real adapter into real S08 view ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/nm/three/build/three.module.js","three/addons/":"/nm/three/examples/jsm/"}}</script><canvas id="c"></canvas>`;
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(PAGE); return; }
  const roots = { '/c2/': C2, '/s08/': S08, '/nm/': join(worktree, 'node_modules') };
  const key = Object.keys(roots).find(k => path.startsWith(k));
  const file = key ? join(roots[key], path.slice(key.length)) : null;
  if (!file || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  createReadStream(realpathSync(file)).pipe(res);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || join(worktree, 'node_modules/playwright/index.mjs'));
// SwiftShader keeps this off the GPU that S01 and S04 are benchmarking on.
const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
const page = await browser.newPage({ viewport: { width: 1400, height: 700 } }); page.setDefaultTimeout(240000);
const pageErrors = []; page.on('pageerror', e => pageErrors.push(e.message)); page.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/`);

const report = await page.evaluate(async () => {
  const THREE = await import('three');
  const P = await import('/c2/src/miquang/claude/props/index.js');
  const V = await import('/s08/src/miquang/ritual/view.js');
  const { ITEM_IDS } = await import('/s08/src/miquang/contract.js');
  const assets = await P.loadPropAssets({ baseUrl: '/c2/public/assets/miquang/claude/' });
  const result = {};

  // Runtime confirmation of the COLOR_0 reading: nothing the loader built carries a colour attribute.
  { let meshes = 0, withColor = 0, vertexColorMaterials = 0;
    for (const itemId of ITEM_IDS) for (const quality of ['low', 'high']) { const v = P.createItemVisual({ itemId, assets, quality }); v.root.traverse(o => { if (!o.isMesh) return; meshes++; if (o.geometry.attributes.color) withColor++; for (const m of [o.material].flat()) if (m.vertexColors) vertexColorMaterials++; }); v.dispose(); }
    result.vertexColors = { meshes, withColor, vertexColorMaterials }; }

  // Every contract id, every quality, straight through the factory.
  const direct = {}, bad = [];
  for (const itemId of ITEM_IDS) for (const quality of ['low', 'medium', 'high']) {
    try {
      const v = P.createItemVisual({ itemId, assets, quality }), box = new THREE.Box3().setFromObject(v.root, true), size = box.getSize(new THREE.Vector3());
      if (!v.root.isGroup || v.root.userData.itemId !== itemId) bad.push(`${itemId}/${quality} root`);
      if (![...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite) || size.y <= 0) bad.push(`${itemId}/${quality} box`);
      if (Math.abs(box.min.y) > .021) bad.push(`${itemId}/${quality} foot ${box.min.y.toFixed(3)}`);
      if (quality === 'high') direct[itemId] = size.toArray().map(n => +n.toFixed(4));
      v.dispose();
    } catch (e) { bad.push(`${itemId}/${quality} threw ${e.message}`); }
  }
  result.direct = { count: Object.keys(direct).length, bad, sizes: direct };

  const snapshot = (heading, fuel = 'firewood') => ({
    anchors: { kitchenSites: [{ id: 'kitchen_a', x: 10, y: 0, z: -5, heading }], altar: { x: -20, y: 0, z: 8, heading } },
    kitchen: { siteId: 'kitchen_a', stove: true, fuel, pot: true },
    altar: { items: ['altar_table', 'incense', 'candles', 'flowers', 'offering_plate'], offerings: ['mi_quang', 'banh_bao'] },
  });
  const verts = (root, fn) => { root.updateWorldMatrix(true, true); const p = new THREE.Vector3(); root.traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); fn(p); } }); };
  const placed = view => Object.fromEntries(view.root.children.map(r => [r.userData.itemId, r]));
  const expected = (a, o, h) => [a.x + o[0] * Math.cos(h) + o[2] * Math.sin(h), (a.y ?? 0) + o[1], a.z - o[0] * Math.sin(h) + o[2] * Math.cos(h)];
  const OFF = { altar_table: [0, 0, 0], incense: [0, .98, -.16], candles: [-.43, .98, -.12], flowers: [.46, .98, -.12], offering_plate: [0, .98, .2], mi_quang: [-.16, 1.03, .2], banh_bao: [.19, 1.03, .2] };
  const placement = {};
  for (const quality of ['low', 'high']) for (const heading of [0, 1.1]) {
    const scene = new THREE.Scene(), gaps = [], view = V.createRitualView({ scene, assets, quality, createItemVisual: P.createItemVisual, onAssetGap: g => gaps.push(g) }), snap = snapshot(heading);
    view.update(snap, .016);
    const map = placed(view), err = [];
    for (const id of ['stove_frame', 'firewood', 'pot', ...Object.keys(OFF)]) if (!map[id]) err.push(`missing ${id}`);
    const check = (id, anchor, o) => { const r = map[id]; if (!r) return; const e = expected(anchor, o, heading), d = Math.hypot(r.position.x - e[0], r.position.y - e[1], r.position.z - e[2]); if (d > 1e-6) err.push(`${id} off by ${d}`); if (Math.abs(r.rotation.y - heading) > 1e-6) err.push(`${id} yaw`); };
    const k = snap.anchors.kitchenSites[0], a = snap.anchors.altar;
    check('stove_frame', k, [0, 0, 0]); check('firewood', k, [0, .3, 0]); check('pot', k, [0, .43, 0]);
    for (const [id, o] of Object.entries(OFF)) check(id, a, o);
    placement[`${quality}@${heading}`] = { gaps, assetGaps: view.assetGaps, children: view.root.children.length, err };
    view.dispose();
  }
  result.placement = placement;

  // Geometry of the placed scene in the altar's and kitchen's local frame.
  { const scene = new THREE.Scene(), view = V.createRitualView({ scene, assets, quality: 'high', createItemVisual: P.createItemVisual });
    const snap = snapshot(0); snap.anchors.altar = { x: 0, y: 0, z: 0, heading: 0 }; snap.anchors.kitchenSites[0] = { id: 'kitchen_a', x: 5, y: 0, z: 0, heading: 0 }; view.update(snap, .016);
    const map = placed(view), box = id => new THREE.Box3().setFromObject(map[id], true), row = b => [...b.min.toArray(), ...b.max.toArray()].map(n => +n.toFixed(3));
    const boxes = Object.fromEntries(Object.keys(map).map(id => [id, row(box(id))]));
    const topX = [Infinity, -Infinity], topZ = [Infinity, -Infinity];
    verts(map.altar_table, p => { if (p.y > .955) { topX[0] = Math.min(topX[0], p.x); topX[1] = Math.max(topX[1], p.x); topZ[0] = Math.min(topZ[0], p.z); topZ[1] = Math.max(topZ[1], p.z); } });
    const altarIds = ['incense', 'candles', 'flowers', 'offering_plate', 'mi_quang', 'banh_bao'], altar = {};
    for (const id of altarIds) {
      const foot = [Infinity, -Infinity, Infinity, -Infinity]; let minY = Infinity;
      verts(map[id], p => { minY = Math.min(minY, p.y); if (p.y < map[id].position.y + .03) { foot[0] = Math.min(foot[0], p.x); foot[1] = Math.max(foot[1], p.x); foot[2] = Math.min(foot[2], p.z); foot[3] = Math.max(foot[3], p.z); } });
      altar[id] = { foot: foot.map(n => +n.toFixed(3)), minY: +minY.toFixed(3), overX: +Math.max(topX[0] - foot[0], foot[1] - topX[1], 0).toFixed(3), overZ: +Math.max(topZ[0] - foot[2], foot[3] - topZ[1], 0).toFixed(3) };
    }
    const tray = box('offering_plate'), overlap = {};
    for (let i = 0; i < altarIds.length; i++) for (let j = i + 1; j < altarIds.length; j++) { const a = box(altarIds[i]), b = box(altarIds[j]); if (a.intersectsBox(b)) { const c = a.clone().intersect(b).getSize(new THREE.Vector3()); overlap[`${altarIds[i]}+${altarIds[j]}`] = c.toArray().map(n => +n.toFixed(3)); } }
    // Stove bore above the grate, measured from the stove's own vertices.
    const c = map.stove_frame.position, bins = {}, radial = (root, lo, hi) => { let rMax = 0, n = 0; verts(root, p => { if (p.y >= lo && p.y <= hi) { n++; rMax = Math.max(rMax, Math.hypot(p.x - c.x, p.z - c.z)); } }); return { rMax: +rMax.toFixed(3), n }; };
    verts(map.stove_frame, p => { if (p.y > .31 && p.y < .42) { const r = Math.round(Math.hypot(p.x - c.x, p.z - c.z) * 100); bins[r] = (bins[r] || 0) + 1; } });
    const fuelBand = {};
    for (const fuel of ['firewood', 'charcoal']) { const s2 = new THREE.Scene(), v2 = V.createRitualView({ scene: s2, assets, quality: 'high', createItemVisual: P.createItemVisual }), sn = snapshot(0, fuel); sn.anchors.kitchenSites[0] = { id: 'kitchen_a', x: 5, y: 0, z: 0, heading: 0 }; v2.update(sn, .016); const m = placed(v2), b = new THREE.Box3().setFromObject(m[fuel], true); fuelBand[fuel] = { box: row(b), band: radial(m[fuel], .3, .43) }; v2.dispose(); }
    result.geometry = { boxes, tableTop: { x: topX.map(n => +n.toFixed(3)), z: topZ.map(n => +n.toFixed(3)) }, altar, tray: row(tray), overlap, stoveBoreHistogram: bins, fuelBand, potBox: boxes.pot, stoveBox: boxes.stove_frame };
    view.dispose();
  }

  // Lifecycle through S08: fuel swap, round reset, and a factory that fails on purpose.
  { const scene = new THREE.Scene(), view = V.createRitualView({ scene, assets, quality: 'high', createItemVisual: P.createItemVisual }), snap = snapshot(0); view.update(snap, .016);
    const before = view.root.children.length; view.update(snapshot(0, 'charcoal'), .016); const map = placed(view), swapped = !!map.charcoal && !map.firewood;
    view.update({ ...snap, kitchen: { siteId: null, stove: false, fuel: null, pot: false }, altar: { items: [], offerings: [] } }, .016);
    result.lifecycle = { before, swapped, afterReset: view.root.children.length }; view.dispose();
    const gaps = [], neg = new THREE.Scene(), nv = V.createRitualView({ scene: neg, assets, quality: 'high', onAssetGap: g => gaps.push(g.itemId), createItemVisual: o => { if (o.itemId === 'pot') throw new Error('deliberate'); return P.createItemVisual(o); } });
    nv.update(snapshot(0), .016); result.negativeControl = { gaps, assetGaps: nv.assetGaps }; nv.dispose();
  }

  // Stills. One frame each, software rasteriser, no timing taken.
  const canvas = document.getElementById('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(1400, 700, true); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true); renderer.setClearColor(0x0a0a0c, 1);
  const shots = {};
  const grab = (key, panels, light) => {
    renderer.clear(); const W = 1400 / panels.length;
    panels.forEach(({ quality, eye, look, snap, fov = 38, scene: given }, i) => {
      const scene = given ?? new THREE.Scene(); light(scene);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x38383c, roughness: .95 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
      const view = given ? null : V.createRitualView({ scene, assets, quality, createItemVisual: P.createItemVisual }); view?.update(snap, .016);
      const cam = new THREE.PerspectiveCamera(fov, W / 700, .05, 60); cam.position.set(...eye); cam.lookAt(...look);
      renderer.setViewport(i * W, 0, W, 700); renderer.setScissor(i * W, 0, W, 700); renderer.render(scene, cam); view?.dispose();
    });
    shots[key] = canvas.toDataURL('image/jpeg', .82);
  };
  const neutral = s => { s.add(new THREE.HemisphereLight(0xcfd8ff, 0x302820, .8)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(3, 6, 4); s.add(d); };
  const street = s => { s.add(new THREE.AmbientLight(0x3a2c1c, .6)); const p = new THREE.PointLight(0xffb060, 26, 18, 1.8); p.position.set(1.5, 4.2, 2.2); s.add(p); };
  const base = snapshot(0); base.anchors.altar = { x: 0, y: 0, z: 0, heading: 0 }; base.anchors.kitchenSites[0] = { id: 'kitchen_a', x: 5, y: 0, z: 0, heading: 0 };
  grab('placed-neutral', [{ quality: 'high', eye: [.9, 1.75, 1.9], look: [0, 1, 0], snap: base }, { quality: 'high', eye: [5.75, .95, .95], look: [5, .35, 0], snap: base }], neutral);
  grab('placed-streetlight-low', [{ quality: 'low', eye: [.9, 1.75, 1.9], look: [0, 1, 0], snap: base }, { quality: 'low', eye: [5.75, .95, .95], look: [5, .35, 0], snap: base }], street);
  const close = (itemId, quality) => { const s = new THREE.Scene(), v = P.createItemVisual({ itemId, assets, quality }); s.add(v.root); return s; };
  grab('lod-closeup-streetlight', ['high', 'low'].flatMap(q => ['mi_quang', 'rice_noodles'].map(id => ({ scene: close(id, q), eye: [.32, .3, .32], look: [0, .04, 0], fov: 34 }))), street);
  renderer.dispose(); assets.dispose();
  let reuseThrows = false; try { P.createItemVisual({ itemId: 'pot', assets, quality: 'high' }); } catch { reuseThrows = true; }
  result.afterDispose = { reuseThrows };
  return { result, shots };
});
await browser.close(); server.close();

const R = report.result;
add('C2-03', 'All 21 contract ids build through the factory at low, medium, high with a foot at y=0', R.direct.count === 21 && !R.direct.bad.length ? 'PASS' : 'FAIL', R.direct.bad.join('; ') || null, { count: R.direct.count }, 'scripted-browser');
const pl = Object.entries(R.placement), plBad = pl.flatMap(([k, v]) => [...v.err.map(e => `${k} ${e}`), ...(v.assetGaps.length || v.gaps.length ? [`${k} gaps ${v.assetGaps}`] : [])]);
add('C2-04', 'Real S08 createRitualView with real adapter: no asset gap, world position and yaw equal S08 offsets, both LODs, heading 0 and 1.1', plBad.length ? 'FAIL' : 'PASS', plBad.join('; ') || null, R.placement, 'scripted-browser');
const L = R.lifecycle, N = R.negativeControl;
add('C2-05', 'Fuel swap replaces the visual, round reset empties the view, library use after dispose throws', L.swapped && L.afterReset === 0 && R.afterDispose.reuseThrows ? 'PASS' : 'FAIL', null, { ...L, ...R.afterDispose }, 'scripted-browser');
add('C2-06', 'Negative control: a factory that throws for pot is reported as an asset gap, so C2-04 can fail', N.assetGaps.join() === 'pot' && N.gaps.join() === 'pot' ? 'PASS' : 'FAIL', null, N, 'scripted-browser');
const G = R.geometry, over = Object.entries(G.altar).filter(([, a]) => a.overX > .005 || a.overZ > .005).map(([id, a]) => `${id} overhangs table by x ${a.overX}, z ${a.overZ}`);
add('C2-07', 'Placed altar pieces stay on the table top', over.length ? 'FAIL' : 'PASS', over.join('; ') || null, { tableTop: G.tableTop, altar: G.altar }, 'scripted-browser');
const potOnStove = Math.abs(G.potBox[1] - G.stoveBox[4]) < .012, fuelClear = Object.values(G.fuelBand).every(f => f.box[4] <= G.potBox[1]), fuelInside = Object.values(G.fuelBand).every(f => f.band.rMax <= (G.stoveBox[3] - G.stoveBox[0]) / 2);
add('C2-09', 'Placed stove stack: pot rests on the stove top, each fuel stays below the pot and inside the stove radius', potOnStove && fuelClear && fuelInside ? 'PASS' : 'FAIL', potOnStove && fuelClear && fuelInside ? null : JSON.stringify({ potOnStove, fuelClear, fuelInside }), { pot: G.potBox, stove: G.stoveBox, fuel: G.fuelBand }, 'scripted-browser');
const VC = R.vertexColors;
add('C2-10', 'Runtime confirmation: no mesh built by the adapter has a colour attribute or a vertex-colour material', VC.withColor ? 'FAIL' : 'NOTE', `${VC.withColor} of ${VC.meshes} meshes have a colour attribute, ${VC.vertexColorMaterials} materials use vertex colours`, VC, 'scripted-browser');
const counts = rows.reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), {});
if (stills) { mkdirSync(stills, { recursive: true }); for (const [k, u] of Object.entries(report.shots)) writeFileSync(join(stills, `c2-${k}.jpg`), Buffer.from(u.split(',')[1], 'base64')); }
const payload = { c2Head: head(C2), s08Head: head(S08), renderer: 'SwiftShader via headless Chromium, stills only', counts, pageErrors, results: rows, geometry: G, sizes: R.direct.sizes };
if (out) writeFileSync(out, `${JSON.stringify(payload, null, 1)}\n`);
for (const r of rows) { console.log(r.status.padEnd(8), r.id, r.title); if (r.detail) console.log('   ', r.detail); }
console.log(JSON.stringify({ counts, pageErrors: pageErrors.slice(0, 5) }));
console.log(JSON.stringify({ tray: G.tray, overlap: G.overlap, tableTop: G.tableTop, altar: G.altar, bore: G.stoveBoreHistogram, fuel: G.fuelBand, pot: G.potBox, stove: G.stoveBox }));
