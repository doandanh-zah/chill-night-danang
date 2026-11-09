import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { generateMiquangLevel } from '../src/level.js';
import { buildMiquangAnchors } from '../src/miquang/city/anchors.js';
import { buildMiquangFuelAnchors } from '../src/miquang/city/fuel.js';
import { createMiquangWorldQueries } from '../src/miquang/city/queries.js';
import { economyAnchors } from '../src/miquang/gameplay/adapters.js';
import { VENDOR_ID } from '../src/miquang/street/simulation.js';
import * as E from '../src/miquang/economy/index.js';
import { validateWorldFuelSites, validateEconomyDrop } from '../src/miquang/network/fuel.js';
import { loadPropAssets, createItemVisual } from '../src/miquang/claude/props/index.js';
import { seedWorldFuelOnce, getWorldDropPosition, getNearbyWorldFuelTargets, createWorldFuelView } from '../src/miquang/gameplay/world-fuel.js';

// Actual S01 generator/anchors + actual S07/S03 APIs. No GPU/browser/ghost run.
const level = generateMiquangLevel(48271), anchors = buildMiquangAnchors(level), sites = buildMiquangFuelAnchors(level, anchors), world = createMiquangWorldQueries(level);
const ROUND = 'fuel-smoke-round';
const fresh = () => E.createEconomy({ seed: 48271, playerIds: ['p0', 'p1'], anchors: economyAnchors(anchors, { VENDOR_ID }), roundId: ROUND });
const host = { roundId: ROUND, now: 0, approvedFuelSiteIds: sites.map(s => s.id) };
const seed = (economy = fresh(), extra = {}) => seedWorldFuelOnce(economy, { sites, context: host, seedWorldFuelDrops: E.seedWorldFuelDrops, ...extra });
const freeze = o => { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
const take = (economy, actorId, dropId, qty, now, pos) => E.reduceEconomy(economy, actorId,
  { kind: 'take_item', roundId: ROUND, actionId: `${actorId}:take:${now}`, expectedRevision: economy.revision, dropId, qty },
  { now, roundId: ROUND, playerPos: pos, alivePlayers: ['p0', 'p1'], nearDropIds: getNearbyWorldFuelTargets(economy, pos, { canReach: world.lineOfSight }).map(t => t.dropId) });

test('actual S01 approved sites seed actual S07 once, S03 validates projection and drops', () => {
  const base = freeze(fresh()), before = JSON.stringify(base), r = seed(base);
  assert(r.accepted); assert(r.seeded); assert.equal(JSON.stringify(base), before);
  assert.equal(sites.length, 4); assert.equal(Object.keys(r.state.drops).length, 4);
  const snap = E.economySnapshot(r.state);
  assert(validateWorldFuelSites(snap.fuelSites, snap.cashSites));
  for (const drop of Object.values(snap.drops)) {
    assert(validateEconomyDrop(drop, snap)); const site = sites.find(s => s.id === drop.siteId);
    assert(site); assert.equal(drop.qty, 2); assert(world.canMove(site.approach, site)); assert(world.lineOfSight(site.approach, site));
    assert.deepEqual(getWorldDropPosition(drop, snap), { siteId: site.id, x: site.x, z: site.z, approach: site.approach });
  }
  const again = seed(r.state); assert(again.accepted); assert.equal(again.seeded, false); assert.equal(again.state, r.state); assert.deepEqual(again.events, []);
});

test('missing approval, bad quantities/coordinates, stale round and conflicting manifest fail closed', () => {
  const base = fresh();
  assert.equal(seed(base, { context: { ...host, approvedFuelSiteIds: [] } }).accepted, false);
  assert.equal(seed(base, { context: { ...host, roundId: 'other-round' } }).accepted, false);
  assert.equal(seed(base, { sites: [{ ...sites[0], qty: 21 }] }).accepted, false);
  assert.equal(seed(base, { sites: [{ ...sites[0], x: NaN }] }).accepted, false);
  assert.equal(seed(base, { sites: [sites[0], sites[0]] }).accepted, false);
  assert.equal(seed(base, { seedWorldFuelDrops: null }).accepted, false);
  const seeded = seed(base).state;
  assert.equal(seed(seeded, { sites: sites.map((s, i) => i ? s : { ...s, x: s.x + 1 }) }).reason, 'fuel_manifest_conflict');
  assert.equal(seed(seeded, { sites: sites.slice(1) }).reason, 'fuel_manifest_conflict');
  assert.equal(seedWorldFuelOnce(null, { sites, context: host }).accepted, false);
});

test('host near targets use actual pile distance, LOS and generated drop IDs, never site IDs', () => {
  const economy = seed().state, site = sites[0];
  const near = getNearbyWorldFuelTargets(economy, site.approach, { canReach: world.lineOfSight });
  assert.equal(near.length, 1); assert.notEqual(near[0].dropId, site.id); assert.equal(near[0].action.kind, 'take_item'); assert.equal(near[0].action.qty, 1);
  assert.equal(getNearbyWorldFuelTargets(economy, { x: site.x + 10, z: site.z }, { canReach: () => true }).length, 0);
  assert.equal(getNearbyWorldFuelTargets(economy, site).length, 0, 'missing host LOS/collision authority fails closed');
  assert.equal(getNearbyWorldFuelTargets(economy, site, { canReach: () => false }).length, 0);
  assert.equal(getNearbyWorldFuelTargets(economy, { x: Infinity, z: 0 }).length, 0);
  assert.equal(getNearbyWorldFuelTargets(economy, site, { radius: 99 }).length, 0);
  const bad = structuredClone(economy), drop = Object.values(bad.drops)[0]; drop.itemId = 'mi_quang';
  assert.equal(getWorldDropPosition(drop, bad), null); assert.equal(getNearbyWorldFuelTargets(bad, site, { canReach: () => true }).length, 0);
});

test('actual take_item exhausts finite fuel, repeated setup never refills or grants', () => {
  let economy = seed().state; const original = E.economySnapshot(economy);
  const drop = Object.values(economy.drops)[0], site = sites.find(s => s.id === drop.siteId);
  const first = take(economy, 'p0', drop.id, 1, 250, site.approach); assert(first.accepted, first.reason); economy = first.state;
  const second = take(economy, 'p1', drop.id, 1, 500, site.approach); assert(second.accepted, second.reason); economy = second.state;
  assert(!economy.drops[drop.id]); assert.equal(economy.inventories.p0[site.itemId], 1); assert.equal(economy.inventories.p1[site.itemId], 1);
  const again = seed(economy, { context: { ...host, now: 500 } }); assert(again.accepted); assert.equal(again.state, economy); assert.equal(again.seeded, false);
  const duplicate = take(economy, 'p0', drop.id, 1, 750, site.approach); assert.equal(duplicate.accepted, false);
  assert.equal(Object.keys(original.drops).length, 4, 'earlier public snapshot must remain unchanged');
});

test('actual disconnect recovery keeps carried fuel at approved cash site, not world pile', () => {
  let economy = seed().state; const drop = Object.values(economy.drops)[0], site = sites.find(s => s.id === drop.siteId);
  const taken = take(economy, 'p0', drop.id, 2, 250, site.approach); assert(taken.accepted); economy = taken.state;
  const recovered = E.recoverPlayerEconomy(economy, 'p0', { roundId: ROUND, now: 500 }, { disconnect: true }); assert(recovered.accepted); economy = recovered.state;
  const recoveryDrop = Object.values(economy.drops).find(d => d.itemId === site.itemId && d.siteId === economy.recoverySiteId);
  assert(recoveryDrop); assert.equal(getWorldDropPosition(recoveryDrop, economy), null, 'coordinate-free availability is not a guessed position');
  const location = getWorldDropPosition(recoveryDrop, economy, anchors.cashSites), cash = anchors.cashSites.find(s => s.id === economy.recoverySiteId);
  assert.equal(location.x, cash.x); assert.equal(location.z, cash.z); assert.equal(getNearbyWorldFuelTargets(economy, cash, { canReach: () => true }).length, 0);
});

function fixtureView(options = {}) {
  const scene = new THREE.Scene(), library = { disposed: false }, created = [], disposed = [], prepared = [], restored = [], gaps = [];
  const view = createWorldFuelView({ scene, sites, assets: library, heightAt: (x, z) => level.heightAt(x, z),
    createItemVisual: ({ itemId, assets }) => { assert.equal(assets, library); const root = new THREE.Group(); root.name = itemId; created.push(root); return { root, dispose() { disposed.push(root); } }; },
    onAssetGap: gap => gaps.push(gap), ...options });
  const prepare = root => { prepared.push(root); return { restore: () => restored.push(root) }; };
  return { scene, library, view, created, disposed, prepared, restored, prepare, gaps };
}

test('injected view mirrors remaining drops, prepares new roots once and cleans instance leases only', () => {
  let economy = seed().state; const f = fixtureView(); f.view.update(E.economySnapshot(economy));
  assert.equal(f.created.length, 4); assert.equal(f.view.root.children.length, 4); f.view.prepareNewRoots(f.prepare); f.view.prepareNewRoots(f.prepare); assert.equal(f.prepared.length, 4);
  f.view.update(E.economySnapshot(economy)); assert.equal(f.created.length, 4);
  const drop = Object.values(economy.drops)[0], site = sites.find(s => s.id === drop.siteId);
  economy = take(economy, 'p0', drop.id, 1, 250, site.approach).state; f.view.update(economy); assert.equal(f.created.length, 4);
  assert.equal(f.created[0].userData.worldFuel.qty, 1); assert.equal(f.created[0].position.y, level.heightAt(site.x, site.z));
  economy = take(economy, 'p1', drop.id, 1, 500, site.approach).state; f.view.update(economy); assert.equal(f.view.root.children.length, 3); assert.equal(f.disposed.length, 1); assert.equal(f.restored.length, 1);
  f.view.dispose(); f.view.dispose(); assert.equal(f.disposed.length, 4); assert.equal(f.restored.length, 4); assert.equal(f.scene.children.length, 0); assert.equal(f.library.disposed, false);
  f.view.update(seed().state); assert.equal(f.created.length, 4);
});

test('missing finished props or terrain fail visibly with no cube or phantom stock; reset clears scene', () => {
  const f = fixtureView({ createItemVisual() { throw Error('pack unavailable'); } }); f.view.update(seed().state); f.view.update(seed().state);
  assert.equal(f.view.root.children.length, 0); assert.equal(f.gaps.length, 2); assert(f.gaps.every(g => g.reason === 'finished_fuel_asset_unavailable')); f.view.dispose();
  const height = fixtureView({ heightAt: () => NaN }); height.view.update(seed().state); assert.equal(height.created.length, 0); height.view.dispose();
  const reset = fixtureView(); reset.view.update(seed().state); reset.view.update(fresh()); assert.equal(reset.view.root.children.length, 0); assert.equal(reset.disposed.length, 4); reset.view.dispose();
});

test('view rejects relocated/spoofed snapshot sites and constructor requires final factory', () => {
  const f = fixtureView(), economy = seed().state; economy.fuelSites[sites[0].id].x += 20; f.view.update(economy);
  assert.equal(f.created.length, 3); f.view.dispose(); assert.throws(() => createWorldFuelView({ scene: new THREE.Scene(), sites }));
});

test('actual C2 kitchen GLB geometry + factory instances survive removal without disposing library', async () => {
  // CPU parse: texture image decoding is stubbed, so this proves GLB geometry,
  // indexing, factory and ownership only; not material appearance/GPU rendering.
  const bytes = await readFile(new URL('../public/assets/miquang/claude/kitchen.glb', import.meta.url));
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'CPU_NO_IMAGE_DECODE', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const library = await loadPropAssets({ packs: ['kitchen'], loader: { loadAsync: async () => gltf } });
  assert(library.hasItem('firewood')); assert(library.hasItem('charcoal'));
  let freed = 0; for (const g of library.ownedGeometries) g.addEventListener('dispose', () => freed++);
  const scene = new THREE.Scene(), prepared = [], view = createWorldFuelView({ scene, sites, assets: library, createItemVisual, heightAt: (x, z) => level.heightAt(x, z), prepareRoot: root => prepared.push(root) });
  const economy = seed().state; view.update(economy); view.update(economy); assert.equal(prepared.length, 4);
  for (const child of view.root.children) { assert(child.name.startsWith('miquang-prop:')); const box = new THREE.Box3().setFromObject(child), size = box.getSize(new THREE.Vector3()); assert(size.x > 0 && size.z > 0 && size.x <= 1 && size.z <= 1, 'must fit S01 approved 1m footprint'); }
  view.dispose(); assert.equal(scene.children.length, 0); assert.equal(freed, 0); assert.equal(library.disposed, false); library.dispose(); assert(freed > 0);
});

test('invalid factory results free partial resources before reporting the gap', () => {
  let released = 0;
  const f = fixtureView({ createItemVisual() { return { root: { isObject3D: false }, dispose() { released++; } }; } });
  f.view.update(seed().state); assert.equal(released, sites.length); assert.equal(f.view.root.children.length, 0);
  assert(f.gaps.every(g => g.reason === 'invalid_fuel_instance')); f.view.dispose(); assert.equal(f.library.disposed, false);
});

test('many valid IDs per site render one pile only, diagnose extras and bound ID replacement', () => {
  const economy = seed().state, originalDrops = Object.values(economy.drops), warnings = [];
  for (let i = 0; i < 100; i++) { const source = originalDrops[i % sites.length], id = `duplicate_${i}`; economy.drops[id] = { ...source, id }; assert(validateEconomyDrop(economy.drops[id], economy)); }
  const before = JSON.stringify(economy), f = fixtureView({ onDiagnostic: d => warnings.push(d) });
  let maxRoots = 0;
  f.view.root.addEventListener('childadded', () => { maxRoots = Math.max(maxRoots, f.view.root.children.length); });
  f.view.update(economy); f.view.update(economy);
  assert.equal(f.created.length, sites.length); assert.equal(f.view.root.children.length, sites.length); assert.equal(warnings.length, sites.length); assert.equal(f.view.diagnostics.length, sites.length);
  assert(warnings.every(d => d.reason === 'duplicate_fuel_site_drops'));
  assert.equal(JSON.stringify(economy), before, 'render dedupe must not mutate quantities or transaction IDs');
  for (const drop of originalDrops) delete economy.drops[drop.id];
  f.view.update(economy); assert.equal(f.view.root.children.length, sites.length); assert.equal(f.disposed.length, sites.length); assert(maxRoots <= sites.length); assert(maxRoots <= 16);
  f.view.dispose(); assert.equal(f.disposed.length, sites.length * 2);
  assert.throws(() => createWorldFuelView({ scene: new THREE.Scene(), sites: Array.from({ length: 17 }, (_, i) => ({ ...sites[0], id: `overbudget_${i}` })), createItemVisual() {} }));
});
