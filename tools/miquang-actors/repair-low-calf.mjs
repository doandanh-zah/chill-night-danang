// Bounded CPU-only weight transfer. Preserve the GLB byte-for-byte outside the
// selected body calf's JOINTS_0 / WEIGHTS_0 entries; no Blender/re-rig/repacking.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
import {cpuGLTF} from './verify.mjs';
import {calfWeightProfile as calfProfile} from './robe-checks.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
const inLeftCalf = p => p.y >= .15 && p.y < .5 && p.x >= .04 && p.x <= .20;
function accessorLocation(buffer, document, accessorIndex, vertex) {
  const accessor = document.accessors[accessorIndex], view = document.bufferViews[accessor.bufferView];
  if (accessor.sparse || accessor.type !== 'VEC4' || view.buffer !== 0) throw Error('Unsupported calf skin accessor');
  const bytes = accessor.componentType === 5121 ? 1 : accessor.componentType === 5126 ? 4 : 0;
  if (!bytes) throw Error('Unsupported calf skin component type');
  const start = 28 + buffer.readUInt32LE(12);
  return {offset: start + (view.byteOffset || 0) + (accessor.byteOffset || 0) + vertex * (view.byteStride || bytes * 4), bytes};
}

export async function repairLowCalf({high = 'public/assets/miquang/actors/pursuer-high.glb', low = 'public/assets/miquang/actors/pursuer-low.glb', output = low} = {}) {
  const [highGltf, lowGltf, original] = await Promise.all([cpuGLTF(high), cpuGLTF(low), fs.readFile(low)]);
  highGltf.scene.updateMatrixWorld(true); lowGltf.scene.updateMatrixWorld(true);
  const document = JSON.parse(original.subarray(20, 20 + original.readUInt32LE(12))), out = Buffer.from(original);
  const triangles = [], p = new T.Vector3(), closest = new T.Vector3(), barycentric = new T.Vector3();
  highGltf.scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.material.name.includes('25')) return;
    const positions = mesh.geometry.attributes.position, indices = mesh.geometry.index;
    for (let i = 0; i < indices.count; i += 3) {
      const ids = [0, 1, 2].map(k => indices.getX(i + k));
      const points = ids.map(v => new T.Vector3().fromBufferAttribute(positions, v).applyMatrix4(mesh.matrixWorld));
      const bounds = new T.Box3().setFromPoints(points);
      if (bounds.max.x < .02 || bounds.min.x > .23 || bounds.max.y < .12 || bounds.min.y > .53) continue;
      triangles.push({mesh, ids, bounds, triangle: new T.Triangle(...points)});
    }
  });
  const records = []; let maxSurfaceDistance = 0;
  lowGltf.scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.material.name.includes('25')) return;
    const association = lowGltf.parser.associations.get(mesh), primitive = document.meshes[association.meshes].primitives[association.primitives];
    const lowBones = new Map(mesh.skeleton.bones.map((bone, i) => [bone.name, i]));
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      p.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld);
      if (!inLeftCalf(p)) continue;
      let nearest, distanceSq = .02 ** 2;
      for (const candidate of triangles) {
        if (candidate.bounds.distanceToPoint(p) ** 2 > distanceSq) continue;
        candidate.triangle.closestPointToPoint(p, closest); const d = closest.distanceToSquared(p);
        if (d < distanceSq) { nearest = candidate; distanceSq = d; }
      }
      if (!nearest) throw Error(`No High calf surface within 20mm of Low vertex ${i}`);
      nearest.triangle.closestPointToPoint(p, closest); nearest.triangle.getBarycoord(closest, barycentric);
      const influences = new Map(), indices = nearest.mesh.geometry.attributes.skinIndex, weights = nearest.mesh.geometry.attributes.skinWeight;
      for (let v = 0; v < 3; v++) for (let k = 0; k < 4; k++) {
        const name = nearest.mesh.skeleton.bones[indices.getComponent(nearest.ids[v], k)].name;
        const mapped = lowBones.get(name); if (mapped === undefined) throw Error(`Missing Low bone ${name}`);
        const contribution = Math.max(0, barycentric.getComponent(v)) * weights.getComponent(nearest.ids[v], k);
        influences.set(mapped, (influences.get(mapped) || 0) + contribution);
      }
      const ranked = [...influences].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4);
      const total = ranked.reduce((sum, entry) => sum + entry[1], 0); if (!(total > 0)) throw Error('Empty High calf weights');
      const joint = accessorLocation(out, document, primitive.attributes.JOINTS_0, i), weight = accessorLocation(out, document, primitive.attributes.WEIGHTS_0, i);
      if (joint.bytes !== 1 || weight.bytes !== 4) throw Error('Unexpected selected-model skin layout');
      const beforeBytes = [{offset: joint.offset, hex: original.subarray(joint.offset, joint.offset + 4).toString('hex')}, {offset: weight.offset, hex: original.subarray(weight.offset, weight.offset + 16).toString('hex')}];
      for (let k = 0; k < 4; k++) { out.writeUInt8(ranked[k]?.[0] || 0, joint.offset + k); out.writeFloatLE((ranked[k]?.[1] || 0) / total, weight.offset + k * 4); }
      records.push({mesh: mesh.name, vertex: i, position: p.toArray(), surfaceDistance: Math.sqrt(distanceSq), beforeBytes});
      maxSurfaceDistance = Math.max(maxSurfaceDistance, Math.sqrt(distanceSq));
    }
  });
  if (records.length < 20 || records.length > 100) throw Error(`Unexpected bounded calf region: ${records.length} vertices`);
  const allowed = new Set(records.flatMap(record => record.beforeBytes.flatMap(block => [...Buffer.from(block.hex, 'hex')].map((_, i) => block.offset + i))));
  let changedBytes = 0;
  for (let i = 0; i < out.length; i++) if (out[i] !== original[i]) { if (!allowed.has(i)) throw Error('Write outside calf skin'); changedBytes++; }
  await fs.writeFile(output, out);
  return {scope: 'Only Low body Left calf skin tuples, source-rest y[0.15,0.50), x[0.04,0.20] metres. High surface barycentric transfer. No motion/geometry/material/bind/image/clip bytes changed.', beforeSha256: sha(original), afterSha256: sha(out), highSha256: sha(await fs.readFile(high)), bytes: out.length, affectedVertices: records.length, changedBytes, maxSurfaceDistance, beforeProfile: calfProfile(lowGltf), afterProfile: calfProfile(await cpuGLTF(output)), records};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await repairLowCalf();
  // Preserve the first repair's reversible provenance on an idempotent rerun.
  if(report.changedBytes)await fs.writeFile('docs/miquang-v2/s06-evidence/low-calf-repair.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({...report, records: undefined}));
}
