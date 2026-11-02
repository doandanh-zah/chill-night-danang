import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const models = new Map();
export const realismTextures = new Set();
let loading;
export function loadRealismAssets() {
  return loading ||= Promise.all(['torch', 'crate', 'censer'].map(async key => {
    const { scene } = await new GLTFLoader().loadAsync(`assets/models/realism/${key}.glb`);
    scene.traverse(o => {
      if (!o.isMesh) return;
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const value of Object.values(mat)) if (value?.isTexture) {
          value.anisotropy = 4;
          realismTextures.add(value);
        }
      }
    });
    models.set(key, scene);
  }));
}

// Geometry/materials are owned by the instance. Textures are application assets,
// retained through round disposal just like the existing bridge and ground maps.
export function realismModel(key, makeMaterial) {
  const source = models.get(key);
  if (!source) return null;
  const root = source.clone(true), materials = new Map();
  root.name = `realism:${key}`;
  root.traverse(o => {
    if (!o.isMesh) return;
    o.geometry = o.geometry.clone();
    const convert = original => {
      if (!materials.has(original)) {
        const params = {
          map: original.map, normalMap: original.normalMap, normalScale: original.normalScale?.clone(),
          roughnessMap: original.roughnessMap, metalnessMap: original.metalnessMap,
          color: original.color.clone(), roughness: original.roughness, metalness: original.metalness,
          side: original.side, alphaTest: original.alphaTest, transparent: original.transparent,
          opacity: original.opacity,
        };
        materials.set(original, makeMaterial(params));
      }
      return materials.get(original);
    };
    o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
  });
  return root;
}

export function fitRealismModel(root, size) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), d = box.getSize(new THREE.Vector3());
  root.scale.set(size[0]/d.x, size[1]/d.y, size[2]/d.z);
  root.position.set(-(box.min.x+box.max.x)*.5*root.scale.x, -box.min.y*root.scale.y, -(box.min.z+box.max.z)*.5*root.scale.z);
  const group = new THREE.Group();group.add(root);return group;
}
