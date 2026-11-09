import * as THREE from 'three';

// Build-time only: split a STATIC InstancedMesh, keeping local matrices/colors
// exactly. Three.js then culls each chunk normally. Never splits moving actors,
// lamp-head color buffers, morphs, custom instance attributes or callbacks.
// Caller owns replacement and source.dispose(); geometry/material stay shared.
export function splitStaticInstances(source, cellSize = 320) {
  if (!(cellSize > 0 && Number.isFinite(cellSize))) throw new RangeError('cellSize must be positive');
  if (!source.isInstancedMesh || source.userData.renderDynamic || source.morphTexture ||
      Object.values(source.geometry.attributes).some(a => a.isInstancedBufferAttribute) ||
      source.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
      source.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return [source];
  const cells = new Map(), matrix = new THREE.Matrix4(), p = new THREE.Vector3();
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, matrix);
    p.setFromMatrixPosition(matrix);
    const key = `${Math.floor(p.x / cellSize)},${Math.floor(p.z / cellSize)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  if (cells.size < 2) return [source];
  const chunks = [], color = new THREE.Color();
  for (const [key, indices] of cells) {
    const chunk = new THREE.InstancedMesh(source.geometry, source.material, indices.length);
    THREE.Object3D.prototype.copy.call(chunk, source, false);
    chunk.name = `${source.name || 'static-instances'}:chunk:${key}`;
    chunk.instanceMatrix.setUsage(source.instanceMatrix.usage);
    for (let j = 0; j < indices.length; j++) {
      source.getMatrixAt(indices[j], matrix);
      chunk.setMatrixAt(j, matrix);
      if (source.instanceColor) { source.getColorAt(indices[j], color); chunk.setColorAt(j, color); }
    }
    chunk.instanceMatrix.needsUpdate = true;
    if (chunk.instanceColor) chunk.instanceColor.needsUpdate = true;
    chunk.computeBoundingBox();
    chunk.computeBoundingSphere();
    chunks.push(chunk);
  }
  return chunks;
}
