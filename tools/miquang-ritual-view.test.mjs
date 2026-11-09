import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRitual, ALTAR_ITEMS } from '../src/miquang/ritual/state.js';
import { createRitualView } from '../src/miquang/ritual/view.js';
import { createRitualProp } from '../src/miquang/ritual/props.js';
const anchors = { kitchenSites: [{ id: 'test', x: 4, z: 5 }], altar: { x: 10, z: 20, heading: Math.PI / 2 } };
const ready = () => {
  const state = createRitual({ anchors });
  state.kitchen = { ...state.kitchen, siteId: 'test', stove: true, pot: true, fuel: 'firewood' };
  state.altar = { items: [...ALTAR_ITEMS], offerings: ['mi_quang', 'banh_bao'] };
  return state;
};
test('all original fallback silhouettes have finite geometry, no box proxy and bounded draws', () => {
  for (const itemId of ['stove_frame', 'pot', 'firewood', 'charcoal', ...ALTAR_ITEMS, 'bowl_set', 'mi_quang', 'banh_bao']) {
    const v = createRitualProp({ itemId }); let meshes = 0, triangles = 0, disposed = 0;
    v.root.traverse(o => { if (!o.isMesh) return; meshes++; assert.notEqual(o.geometry.type, 'BoxGeometry'); const positions = o.geometry.attributes.position.array; assert([...positions].every(Number.isFinite)); triangles += o.geometry.index ? o.geometry.index.count / 3 : positions.length / 9; o.geometry.addEventListener('dispose', () => disposed++); });
    assert(meshes > 0 && meshes <= 12, `${itemId}: ${meshes} draw calls`); assert(triangles < 20000, `${itemId}: ${triangles} triangles`);
    v.dispose(); assert.equal(disposed, meshes); v.dispose(); assert.equal(disposed, meshes);
  }
});
test('factory injection, placement, replay update, reset and idempotent disposal', () => {
  const scene = new THREE.Scene(); let created = 0, released = 0;
  const view = createRitualView({ scene, createItemVisual({ itemId }) { created++; const root = new THREE.Group(); root.name = itemId; return { root, dispose() { released++; root.removeFromParent(); } }; } });
  view.update(ready(), .1); assert.equal(created, 10); assert.equal(view.root.children.length, 10);
  view.update(ready(), .1); assert.equal(created, 10);
  const table = view.root.children.find(o => o.name === 'altar_table'); assert.deepEqual(table.position.toArray(), [10, 0, 20]);
  assert.equal(table.rotation.y, Math.PI / 2); assert.deepEqual(view.assetGaps, []);
  view.update(createRitual({ anchors }), .1); assert.equal(released, 10); assert.equal(view.root.children.length, 0);
  view.update(ready(), .1); assert.equal(created, 20); view.dispose(); view.dispose(); assert.equal(released, 20); assert.equal(scene.children.length, 0);
  view.update(ready(), .1); assert.equal(created, 20);
});
test('missing/broken C2 assets explicitly report gaps and use recognizable interim props', () => {
  const scene = new THREE.Scene(), gaps = [];
  const view = createRitualView({ scene, createItemVisual() { throw new Error('unavailable'); }, onAssetGap: gap => gaps.push(gap) });
  view.update(ready(), .1); view.update(ready(), .1);
  assert.equal(gaps.length, 10); assert.equal(view.assetGaps.length, 10);
  assert(view.root.children.every(o => o.name.startsWith('ritual-fallback:')));
  view.dispose(); assert.equal(scene.children.length, 0);
});

test('new snapshot replaces fuel kind and removes nodes even if factory only frees resources', () => {
  const scene = new THREE.Scene(); let released = 0;
  const view = createRitualView({ scene, createItemVisual({ itemId }) { const root = new THREE.Group(); root.name = itemId; return { root, dispose() { released++; } }; } });
  const snapshot = ready(); view.update(snapshot, .1); snapshot.kitchen.fuel = 'charcoal'; view.update(snapshot, .1);
  assert.equal(released, 1); assert(!view.root.children.some(o => o.name === 'firewood')); assert(view.root.children.some(o => o.name === 'charcoal'));
  view.update(createRitual({ anchors }), .1); assert.equal(view.root.children.length, 0); view.dispose();
});
