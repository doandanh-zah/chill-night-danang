// Finished item props for the Mi Quang round. Runtime adapter over the GLB packs
// authored by tools/miquang-claude-props-build.py; depends only on three and the
// frozen contract. Metres, Y up, origin at the item's foot, front towards +Z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ITEM_IDS } from '../../contract.js';

export const PACK_ITEMS = Object.freeze({
  street: Object.freeze(['bottled_water', 'cash_drop']),
  food: Object.freeze(['rice_noodles', 'pork', 'shrimp', 'seasoning', 'herbs', 'peanuts', 'sesame_cracker', 'banh_bao', 'mi_quang']),
  kitchen: Object.freeze(['pot', 'bowl_set', 'firewood', 'charcoal', 'stove_frame', 'lighter']),
  altar: Object.freeze(['altar_table', 'incense', 'candles', 'flowers', 'offering_plate']),
});
/** Visual-only keys that are not contract item IDs. */
export const EXTRA_VISUAL_IDS = Object.freeze(['cash_drop']);
export const PROP_VISUAL_IDS = Object.freeze([...ITEM_IDS, ...EXTRA_VISUAL_IDS]);

const PACK_OF = new Map(Object.entries(PACK_ITEMS).flatMap(([pack, ids]) => ids.map(id => [id, pack])));
const MESH_NAME = /^([a-z_]+?)__lod([01])__([a-z_]+)__([a-z]+)(?:_\d+)?$/;
const PROMPT_CLEARANCE = 0.25;
const viteBase = () => { try { return import.meta.env?.BASE_URL ?? '/'; } catch { return '/'; } };
export const defaultPropBaseUrl = () => `${viteBase().replace(/\/?$/, '/')}assets/miquang/claude/`;

function indexPack(library, gltf) {
  const found = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(object => {
    if (!object.isMesh) return;
    const match = MESH_NAME.exec(object.name);
    if (!match) return;
    const [, itemId, lod, node, material] = match;
    if (!PACK_OF.has(itemId)) return;
    object.geometry.computeBoundingBox();
    object.geometry.computeBoundingSphere();
    library.ownedGeometries.add(object.geometry);
    library.ownedMaterials.add(object.material);
    if (!found.has(itemId)) found.set(itemId, [[], []]);
    found.get(itemId)[Number(lod)].push({ geometry: object.geometry, material: object.material, node, materialKind: material });
  });
  for (const [itemId, lods] of found) {
    const box = new THREE.Box3();
    for (const part of lods[0]) box.union(part.geometry.boundingBox);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const bounds = {
      min: box.min.toArray(), max: box.max.toArray(), size: size.toArray(), center: center.toArray(),
      radius: Math.hypot(size.x, size.z) / 2,
      promptHeight: box.max.y + PROMPT_CLEARANCE,
    };
    library.items.set(itemId, { lods, bounds });
  }
  for (const material of library.ownedMaterials) {
    for (const value of Object.values(material)) {
      if (!value?.isTexture) continue;
      value.anisotropy = Math.max(value.anisotropy, 4);
      library.ownedTextures.add(value);
    }
  }
}

/**
 * Load prop packs. `packs` limits what loads now (default all); `assets.loadPack(name)`
 * loads more later. onProgress receives {pack, loaded, total, fraction} (fraction 0–1).
 */
export async function loadPropAssets({ baseUrl = defaultPropBaseUrl(), onProgress, packs = Object.keys(PACK_ITEMS), loader } = {}) {
  const gltfLoader = loader ?? new GLTFLoader();
  const url = String(baseUrl).replace(/\/?$/, '/');
  const pending = new Map();
  const library = {
    baseUrl: url, items: new Map(), loadedPacks: new Set(),
    ownedGeometries: new Set(), ownedMaterials: new Set(), ownedTextures: new Set(),
    disposed: false, createItemVisual,
    hasItem: itemId => library.items.has(itemId),
    packOf: itemId => PACK_OF.get(itemId) ?? null,
    /** Fetch a pack if needed. Repeat calls share one request. */
    loadPack(pack, progress) {
      if (!PACK_ITEMS[pack]) return Promise.reject(new Error(`Unknown prop pack: ${pack}`));
      if (library.disposed) return Promise.reject(new Error('Prop library has been disposed'));
      if (library.loadedPacks.has(pack)) return Promise.resolve(library);
      if (!pending.has(pack)) {
        pending.set(pack, gltfLoader.loadAsync(`${url}${pack}.glb`, progress).then(gltf => {
          if (library.disposed) { disposeGltf(gltf); return library; }
          indexPack(library, gltf); library.loadedPacks.add(pack); return library;
        }).finally(() => pending.delete(pack)));
      }
      return pending.get(pack);
    },
    /** Frees everything in the library. Call once at round teardown, after instances are disposed. */
    dispose() {
      if (library.disposed) return;
      library.disposed = true;
      for (const geometry of library.ownedGeometries) geometry.dispose();
      for (const material of library.ownedMaterials) material.dispose();
      for (const texture of library.ownedTextures) texture.dispose();
      library.ownedGeometries.clear(); library.ownedMaterials.clear(); library.ownedTextures.clear();
      library.items.clear(); library.loadedPacks.clear();
    },
  };
  const requested = [...new Set(packs)];
  const fractions = new Map(requested.map(pack => [pack, 0]));
  await Promise.all(requested.map(pack => library.loadPack(pack, event => {
    if (event?.lengthComputable) fractions.set(pack, event.loaded / event.total);
    report(pack, event);
  }).then(() => { fractions.set(pack, 1); report(pack); })));
  function report(pack, event) {
    if (!onProgress) return;
    const fraction = [...fractions.values()].reduce((sum, value) => sum + value, 0) / (requested.length || 1);
    onProgress({ pack, loaded: event?.loaded ?? 0, total: event?.total ?? 0, fraction });
  }
  return library;
}

function disposeGltf(gltf) {
  gltf.scene.traverse(object => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    for (const value of Object.values(object.material)) if (value?.isTexture) value.dispose();
    object.material.dispose();
  });
}

/**
 * Build one static instance. Throws on an unknown id or a pack that has not loaded.
 * The returned dispose() only detaches this instance; shared GPU resources stay in
 * the library until assets.dispose().
 */
export function createItemVisual({ itemId, assets, quality = 'medium' } = {}) {
  if (!PACK_OF.has(itemId)) throw new Error(`Unknown prop visual: ${itemId}`);
  if (!assets?.items) throw new Error('createItemVisual needs the library from loadPropAssets');
  if (assets.disposed) throw new Error('Prop library has been disposed');
  const entry = assets.items.get(itemId);
  if (!entry) throw new Error(`Prop pack "${PACK_OF.get(itemId)}" for ${itemId} is not loaded`);

  const lod = quality === 'low' ? 1 : 0;
  const root = new THREE.Group();
  root.name = `miquang-prop:${itemId}`;
  const nodes = {};
  for (const part of entry.lods[lod]) {
    let parent = nodes[part.node];
    if (!parent) {
      parent = new THREE.Group();
      parent.name = part.node;
      nodes[part.node] = parent;
      root.add(parent);
    }
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.name = `${itemId}:${part.node}:${part.materialKind}`;
    mesh.castShadow = part.materialKind === 'atlas';
    mesh.receiveShadow = part.materialKind === 'atlas';
    parent.add(mesh);
  }
  root.userData = {
    itemId, quality: lod ? 'low' : 'high', nodes,
    interaction: {
      size: [...entry.bounds.size], center: [...entry.bounds.center], min: [...entry.bounds.min], max: [...entry.bounds.max],
      radius: entry.bounds.radius, promptHeight: entry.bounds.promptHeight,
    },
  };
  let disposed = false;
  return {
    root,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      root.clear();
    },
  };
}
