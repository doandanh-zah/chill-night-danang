// Loads every prop through the real adapter in Chromium, checks mesh/material
// integrity and budgets, exercises instance/library disposal, and writes
// public/assets/miquang/claude/manifest.json when --write-manifest is given.
//   PLAYWRIGHT_MODULE=/abs/playwright/index.mjs node tools/miquang-claude-props-verify.mjs --write-manifest
// CPU and resource checks only; this does not measure frame time.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchPropsBrowser, repoRoot as root, startPropsServer } from './miquang-claude-props-serve.mjs';

const assetDir = join(root, 'public/assets/miquang/claude');
const artDir = join(root, 'docs/miquang-v2/claude-art');
const BUDGET = { heroTris: 6500, smallTris: 2600, lowTrisRatio: .62, draws: 3, textureMax: 2048, packBytes: 12 * 1024 * 1024, drawsWarn: 2 };
const HEROES = new Set(['altar_table', 'mi_quang', 'banh_bao', 'flowers', 'stove_frame', 'rice_noodles', 'herbs', 'shrimp', 'pork', 'peanuts', 'seasoning', 'pot', 'bowl_set', 'firewood', 'charcoal']);

const { server, url } = await startPropsServer();
const browser = await launchPropsBrowser();
const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
page.setDefaultTimeout(240000);
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));
page.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });
await page.goto(url); await page.waitForFunction('window.ready===true');

const report = await page.evaluate(async () => {
  const { THREE, loadPropAssets, createItemVisual, PROP_VISUAL_IDS } = window.props;
  const renderer = window.ensureRenderer(640, 640); renderer.setScissorTest(false);
  const progress = [];
  const assets = await loadPropAssets({ baseUrl: '/assets/miquang/claude/', onProgress: p => progress.push(p.fraction) });
  const errors = []; const fail = (id, msg) => errors.push(`${id}: ${msg}`);
  const items = {}; const geomStats = new Map();
  function componentSignedVolumes(geo) {
    const pos = geo.attributes.position, idx = geo.index.array, parent = new Int32Array(pos.count).map((_, i) => i);
    const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    // Positions are welded first so UV seams do not split a component.
    const key = new Map(), canon = new Int32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`; if (!key.has(k)) key.set(k, i); canon[i] = key.get(k); }
    for (let t = 0; t < idx.length; t += 3) { const a = find(canon[idx[t]]); parent[find(canon[idx[t + 1]])] = a; parent[find(canon[idx[t + 2]])] = a; }
    const comps = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const r = find(canon[idx[t]]);
      if (!comps.has(r)) comps.set(r, { tris: [], box: new THREE.Box3(), edges: new Map() });
      const c = comps.get(r); c.tris.push(idx[t], idx[t + 1], idx[t + 2]);
      for (const [u, v] of [[t, t + 1], [t + 1, t + 2], [t + 2, t]]) { const a = canon[idx[u]], b = canon[idx[v]], e = a < b ? `${a}_${b}` : `${b}_${a}`; c.edges.set(e, (c.edges.get(e) || 0) + 1); }
      for (let k = 0; k < 3; k++) c.box.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, idx[t + k]));
    }
    const res = [];
    for (const c of comps.values()) {
      const center = c.box.getCenter(new THREE.Vector3()); let vol = 0;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
      for (let t = 0; t < c.tris.length; t += 3) {
        a.fromBufferAttribute(pos, c.tris[t]).sub(center); b.fromBufferAttribute(pos, c.tris[t + 1]).sub(center); d.fromBufferAttribute(pos, c.tris[t + 2]).sub(center);
        vol += a.dot(b.clone().cross(d)) / 6;
      }
      const s = c.box.getSize(new THREE.Vector3());
      res.push({ tris: c.tris.length / 3, vol, boxVol: s.x * s.y * s.z, closed: [...c.edges.values()].every(n => n === 2) });
    }
    return res;
  }
  function checkMesh(id, lod, mesh) {
    const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, m = mesh.material;
    let bad = 0;
    for (let i = 0; i < p.count; i++) if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) bad++;
    if (bad) fail(id, `lod${lod} ${bad} non-finite positions`);
    if (!n) fail(id, `lod${lod} missing normals`);
    else for (let i = 0; i < n.count; i++) {
      const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i));
      if (!Number.isFinite(l) || Math.abs(l - 1) > .02) { fail(id, `lod${lod} non-unit normal ${l}`); break; }
    }
    if (m.map && !uv) fail(id, `lod${lod} textured mesh without UVs`);
    if (uv) for (let i = 0; i < uv.count; i++) {
      const a = uv.getX(i), b = uv.getY(i);
      if (!Number.isFinite(a + b) || a < -1e-4 || a > 1.0001 || b < -1e-4 || b > 1.0001) { fail(id, `lod${lod} UV out of range ${a},${b}`); break; }
    }
    if (m.isMeshStandardMaterial) {
      if (!(m.roughness >= 0 && m.roughness <= 1)) fail(id, `roughness ${m.roughness}`);
      if (!(m.metalness >= 0 && m.metalness <= 1)) fail(id, `metalness ${m.metalness}`);
    } else fail(id, `unexpected material ${m.type}`);
    const kind = mesh.name.split(':').at(-1);
    if (kind === 'clear') {
      if (!m.transparent || m.opacity >= 1 || m.depthWrite) fail(id, `clear material alpha setup transparent=${m.transparent} opacity=${m.opacity} depthWrite=${m.depthWrite}`);
    } else if (m.transparent || m.alphaTest > 0) fail(id, `${kind} should be opaque`);
    if (kind === 'atlas' && (!m.map || !m.normalMap || !m.roughnessMap || m.roughnessMap !== m.metalnessMap)) fail(id, 'atlas material lost PBR maps');
    if (kind === 'flame' && m.emissive.r <= 0) fail(id, 'flame is not emissive');
    for (const c of componentSignedVolumes(g)) if (c.closed && c.tris > 12 && c.vol < -Math.max(1e-10, c.boxVol * .02)) fail(id, `lod${lod} inward-wound component: ${c.tris} tris, volume ${c.vol.toExponential(2)} of box ${c.boxVol.toExponential(2)}`);
    return { tris: g.index.count / 3, verts: p.count };
  }
  const textures = new Map();
  for (const id of PROP_VISUAL_IDS) {
    if (!assets.hasItem(id)) { fail(id, 'not loaded'); continue; }
    const stats = {};
    for (const [lod, quality] of [[0, 'high'], [1, 'low']]) {
      const v = createItemVisual({ itemId: id, assets, quality });
      let tris = 0, verts = 0, draws = 0; const box = new THREE.Box3().setFromObject(v.root);
      v.root.traverse(o => {
        if (!o.isMesh) return;
        const s = checkMesh(id, lod, o); tris += s.tris; verts += s.verts; draws++;
        for (const t of [o.material.map, o.material.normalMap, o.material.roughnessMap]) if (t) textures.set(t.uuid, { w: t.image.width, h: t.image.height, name: t.name, pack: assets.packOf(id) });
      });
      if (!(box.min.y > -.02 && box.min.y < .02)) fail(id, `lod${lod} base y=${box.min.y.toFixed(4)}`);
      const size = box.getSize(new THREE.Vector3());
      if (!(size.x > .01 && size.y > .002 && size.z > .01)) fail(id, `lod${lod} degenerate bounds ${size.toArray()}`);
      if (!(Math.max(size.x, size.y, size.z) < 2)) fail(id, `lod${lod} implausible size ${size.toArray()}`);
      stats[`lod${lod}`] = { tris, verts, draws, size: size.toArray().map(n => +n.toFixed(4)) };
      if (v.root.userData.interaction.radius <= 0 || !(v.root.userData.interaction.promptHeight > size.y)) fail(id, 'interaction bounds');
      v.dispose();
    }
    const itemBytes = (lod) => {
      let bytes = 0; const v = createItemVisual({ itemId: id, assets, quality: lod ? 'low' : 'high' });
      v.root.traverse(o => { if (o.isMesh) { for (const a of Object.values(o.geometry.attributes)) bytes += a.array.byteLength; bytes += o.geometry.index.array.byteLength; } });
      v.dispose(); return bytes;
    };
    stats.geometryBytes = itemBytes(0) + itemBytes(1);
    stats.pack = assets.packOf(id);
    items[id] = stats;
  }
  // heights the ritual view relies on, measured on the actual meshes
  const heightAt = (itemId, x, z) => {
    const v = createItemVisual({ itemId, assets, quality: 'high' }); v.root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0)); ray.firstHitOnly = false;
    const hit = ray.intersectObject(v.root, true)[0]; v.dispose();
    return hit ? hit.point.y : null;
  };
  const near = (id, value, want, tol) => { if (value === null || Math.abs(value - want) > tol) errors.push(`placement ${id}: ${value} expected ${want}±${tol}`); };
  const placement = {
    altarTop: heightAt('altar_table', 0, 0), offeringFloorCentre: heightAt('offering_plate', 0, 0), offeringFloorLeft: heightAt('offering_plate', -.16, 0), offeringFloorRight: heightAt('offering_plate', .19, 0),
    stoveGrate: heightAt('stove_frame', 0, 0), stovePotRest: heightAt('stove_frame', -.2, 0), potHeight: items.pot ? items.pot.lod0.size[1] : null,
    firewoodTop: items.firewood.lod0.size[1], charcoalTop: items.charcoal.lod0.size[1],
    altarFootprint: [items.altar_table.lod0.size[0], items.altar_table.lod0.size[2]],
    offeringFootprint: [items.offering_plate.lod0.size[0], items.offering_plate.lod0.size[2]],
  };
  near('altar top', placement.altarTop, .98, .012); near('offering floor', placement.offeringFloorCentre, .05, .004);
  near('offering floor left', placement.offeringFloorLeft, .05, .004); near('offering floor right', placement.offeringFloorRight, .05, .004);
  near('stove grate', placement.stoveGrate, .29, .012);
  const potRest = (() => { let best = -1; for (let a = 0; a < 3; a++) { const an = Math.PI / 2 + a * 2 * Math.PI / 3; const px = Math.cos(an) * .2, py = Math.sin(an) * .2; const y = heightAt('stove_frame', px, -py); if (y !== null && y > best) best = y; } return best; })();
  placement.stovePotRest = potRest; near('stove pot rest', potRest, .43, .012);
  if (placement.firewoodTop > .135) errors.push(`firewood ${placement.firewoodTop} would pierce the pot at y .43 from fuel y .3`);
  if (placement.charcoalTop > .135) errors.push(`charcoal ${placement.charcoalTop} would pierce the pot at y .43 from fuel y .3`);
  if (placement.altarFootprint[0] < 1.25 || placement.altarFootprint[1] < .6) errors.push(`altar footprint ${placement.altarFootprint}`);
  // unknown id / unloaded pack
  let unknownThrows = false; try { createItemVisual({ itemId: 'not_an_item', assets }); } catch { unknownThrows = true; }
  if (!unknownThrows) errors.push('unknown id did not throw');
  // shared resources survive sibling disposal
  const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(50, 1, .05, 20); cam.position.set(1, 1.6, 2); cam.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1));
  for (const quality of ['high', 'low']) for (const id of PROP_VISUAL_IDS) { const v = createItemVisual({ itemId: id, assets, quality }); scene.add(v.root); renderer.render(scene, cam); v.dispose(); }
  renderer.render(scene, cam);
  const memBase = { ...renderer.info.memory };
  const a = createItemVisual({ itemId: 'pot', assets }), b = createItemVisual({ itemId: 'pot', assets });
  const posB = b.root.userData.nodes.body.children[0].geometry;
  scene.add(a.root, b.root); renderer.render(scene, cam);
  a.dispose(); a.dispose();
  const siblingOk = !!posB.attributes.position.array.length && assets.hasItem('pot') && a.root.parent === null;
  renderer.render(scene, cam);
  if (!siblingOk) errors.push('disposing an instance broke a sibling or the library');
  if (b.root.userData.nodes.lid === undefined) errors.push('pot has no separable lid node');
  b.dispose();
  // create/render/dispose churn must not grow GPU resources
  const samples = [];
  for (let cycle = 0; cycle < 4; cycle++) {
    for (let k = 0; k < 40; k++) for (const id of PROP_VISUAL_IDS) { const v = createItemVisual({ itemId: id, assets, quality: k % 2 ? 'low' : 'high' }); scene.add(v.root); if (k % 13 === 0) renderer.render(scene, cam); v.dispose(); }
    renderer.render(scene, cam); samples.push({ ...renderer.info.memory });
  }
  const grew = samples.at(-1).geometries > memBase.geometries || samples.at(-1).textures > memBase.textures;
  if (grew) errors.push(`renderer resources grew ${JSON.stringify(memBase)} -> ${JSON.stringify(samples.at(-1))}`);
  // library-level disposal frees shared resources and locks the library
  const texturesBefore = renderer.info.memory.textures, geometriesBefore = renderer.info.memory.geometries;
  assets.dispose(); assets.dispose();
  renderer.render(scene, cam);
  const freed = { textures: texturesBefore - renderer.info.memory.textures, geometries: geometriesBefore - renderer.info.memory.geometries };
  if (freed.textures <= 0 || freed.geometries <= 0) errors.push(`library dispose freed nothing ${JSON.stringify(freed)}`);
  let afterThrows = false; try { createItemVisual({ itemId: 'pot', assets }); } catch { afterThrows = true; }
  if (!afterThrows) errors.push('createItemVisual worked on a disposed library');
  // partial pack loading and a clear not-loaded error
  const partial = await loadPropAssets({ baseUrl: '/assets/miquang/claude/', packs: ['street'] });
  let notLoaded = ''; try { createItemVisual({ itemId: 'pot', assets: partial }); } catch (e) { notLoaded = e.message; }
  if (!/not loaded/.test(notLoaded)) errors.push(`missing pack error unclear: ${notLoaded}`);
  await partial.loadPack('kitchen'); await partial.loadPack('kitchen');
  if (!partial.hasItem('pot')) errors.push('lazy pack load failed');
  partial.dispose();
  return { placement, items, errors, textures: [...textures.values()], memBase, samples, freed, progressFinal: progress.at(-1), progressCount: progress.length, renderer: renderer.getContext().getParameter(renderer.getContext().VERSION) };
});
await browser.close(); server.close();

const errors = [...report.errors, ...pageErrors.map(e => `page: ${e}`)];
const items = report.items;
const budget = [];
for (const [id, s] of Object.entries(items)) {
  const cap = HEROES.has(id) ? BUDGET.heroTris : BUDGET.smallTris;
  if (s.lod0.tris > cap) budget.push(`${id}: lod0 ${s.lod0.tris} tris over ${cap}`);
  if (s.lod1.tris > s.lod0.tris * BUDGET.lowTrisRatio) budget.push(`${id}: lod1 ${s.lod1.tris} not reduced from ${s.lod0.tris}`);
  if (s.lod0.draws > BUDGET.draws || s.lod1.draws > BUDGET.draws) budget.push(`${id}: draws ${s.lod0.draws}/${s.lod1.draws}`);
}
for (const t of report.textures) if (Math.max(t.w, t.h) > BUDGET.textureMax) budget.push(`texture ${t.name} ${t.w}x${t.h}`);
const files = readdirSync(assetDir).filter(f => f.endsWith('.glb'));
const packs = {};
let totalBytes = 0;
for (const f of files) {
  const buf = readFileSync(join(assetDir, f));
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
  const images = (json.images || []).map(img => ({ name: img.name, mimeType: img.mimeType, bytes: json.bufferViews[img.bufferView].byteLength }));
  packs[f.replace('.glb', '')] = { url: `assets/miquang/claude/${f}`, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), images };
  totalBytes += buf.length;
}
if (totalBytes > BUDGET.packBytes) budget.push(`total ${totalBytes} bytes over ${BUDGET.packBytes}`);
const maxTris = Math.max(...Object.values(items).map(s => s.lod0.tris));
const maxDraws = Math.max(...Object.values(items).map(s => s.lod0.draws));
const summary = { placement: report.placement, items: Object.keys(items).length, errors, budget, totalBytes, maxTris, maxDraws, textureDims: report.textures.map(t => `${t.pack}:${t.w}x${t.h}`), memBase: report.memBase, churnSamples: report.samples, freed: report.freed, progress: [report.progressCount, report.progressFinal] };
console.log(JSON.stringify(summary, null, 1));
if (process.argv.includes('--write-manifest')) {
  const scriptSha = createHash('sha256').update(readFileSync(join(root, 'tools/miquang-claude-props-build.py'))).digest('hex');
  const shots = existsSync(artDir) ? readdirSync(artDir).filter(f => /\.(jpe?g|png)$/.test(f)).sort().map(f => ({ path: `docs/miquang-v2/claude-art/${f}`, bytes: statSync(join(artDir, f)).size })) : [];
  const manifest = {
    schema: 'cnd-miquang-claude-props-1',
    packs, screenshots: shots,
    provenance: {
      source: 'Original work. Geometry and textures are generated by tools/miquang-claude-props-build.py; no third-party model, photo or texture is used.',
      licence: 'Project-original asset, distributed with Chill Night Da Nang (no third-party asset licence applies).',
      fontNote: 'Label glyphs rasterised into textures from Inter (SIL Open Font License 1.1), bundled with Blender 4.5.',
      fictionalMarkings: 'Bottle, sauce, matchbox and sachet labels and the 5.000 note are fictional; no real brand or banknote is reproduced.',
      authoringTool: 'Blender 4.5.7 LTS, Python API', buildScript: 'tools/miquang-claude-props-build.py', buildScriptSha256: scriptSha,
    },
    items: Object.fromEntries(Object.entries(items).map(([id, s]) => [id, {
      url: `assets/miquang/claude/${s.pack}.glb`, node: `${id}__lod0__*`, pack: s.pack,
      dimensions: { x: s.lod0.size[0], y: s.lod0.size[1], z: s.lod0.size[2] },
      triangles: { lod0: s.lod0.tris, lod1: s.lod1.tris }, drawCalls: { lod0: s.lod0.draws, lod1: s.lod1.draws },
      textures: packs[s.pack].images.map(i => i.name), textureBytesShared: packs[s.pack].images.reduce((a, i) => a + i.bytes, 0),
      geometryBytes: s.geometryBytes, packBytes: packs[s.pack].bytes, sha256: packs[s.pack].sha256,
      source: 'original, tools/miquang-claude-props-build.py', licence: 'project-original', authoringTool: 'Blender 4.5.7 LTS Python', scriptSha256: scriptSha,
    }])),
  };
  writeFileSync(join(assetDir, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  console.log('wrote manifest.json');
}
if (errors.length || budget.length) { console.error('VERIFY FAILED'); process.exit(1); }
console.log('VERIFY OK');
