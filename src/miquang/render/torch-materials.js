import * as THREE from 'three';

const leases = new WeakMap();
const include = '#include <lights_fragment_begin>';
const assignment = 'spotLight = spotLights[ i ];';
const getInfo = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const native = THREE.ShaderChunk.lights_fragment_begin;
const start = native.indexOf(assignment), info = native.indexOf(getInfo, start), end = native.indexOf(direct, info);
// Guard exact local Three layout. Unknown versions/custom shader expansion keep
// native lighting; never silently drop a shadow, cookie, PBR or lightmap path.
const compatible = THREE.REVISION === '186' && start >= 0 && info > start && end > info && native.indexOf(getInfo, info + 1) < 0;
const optimized = compatible ? native.slice(0, start + assignment.length) +
  '\nif ( spotLight.color != vec3( 0.0 ) ) {\n' +
  native.slice(start + assignment.length, end) +
  `if ( directLight.visible ) { ${direct} }\n}\n` + native.slice(end + direct.length) : null;

export const TORCH_SHADER_SUPPORT = Object.freeze({ threeRevision: THREE.REVISION, compatible });

export function prepareTorchMaterials(root) {
  const materials = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (mat && (mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) materials.add(mat);
    }
  });
  const owned = [];
  if (compatible) for (const mat of materials) {
    let record = leases.get(mat);
    if (!record) {
      const previous = mat.onBeforeCompile, previousKey = mat.customProgramCacheKey;
      record = { refs: 0, previous, previousKey };
      record.hook = function(shader, renderer) {
        previous.call(this, shader, renderer);
        // Custom already-expanded lighting is intentionally left untouched.
        if (shader.fragmentShader.includes(include)) shader.fragmentShader = shader.fragmentShader.replace(include, optimized);
      };
      record.key = function() {
        const base = previousKey === THREE.Material.prototype.customProgramCacheKey ? previous.toString() : previousKey.call(this);
        return `${base}|miquang-visible-spots-r${THREE.REVISION}-1`;
      };
      mat.onBeforeCompile = record.hook;
      mat.customProgramCacheKey = record.key;
      mat.needsUpdate = true;
      leases.set(mat, record);
    }
    record.refs++;
    owned.push([mat, record]);
  }
  let restored = false;
  return {
    count: owned.length, supported: compatible,
    restore() {
      if (restored) return;
      restored = true;
      for (const [mat, record] of owned) {
        if (--record.refs) continue;
        // A later owning patch may intentionally replace either callback; do
        // not overwrite it during teardown. Its shader lifecycle stays its own.
        if (mat.onBeforeCompile === record.hook && mat.customProgramCacheKey === record.key) {
          mat.onBeforeCompile = record.previous;
          mat.customProgramCacheKey = record.previousKey;
          mat.needsUpdate = true;
        }
        leases.delete(mat);
      }
    },
  };
}
