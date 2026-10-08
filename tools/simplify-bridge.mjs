// Simplify + compress the Sketchfab Dragon Bridge GLB.
// Usage: node simplify-bridge.mjs ../raw/cau-rong/sms_cau_rong.glb ../public/assets/models/cau-rong.glb 0.1 0.01
// Keeps deck/concrete/markings intact, the gold dragon at 50%, rails and cables at `ratio`.
// Positions only are kept; normals are recomputed. Output uses meshopt + quantization.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, normals, prune, dedup, join, flatten, meshopt, quantize, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
const [,, input, output, ratio, error] = process.argv;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
let before = 0, after = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  before += p.getIndices().getCount() / 3;
  for (const s of p.listSemantics()) if (s !== 'POSITION') p.setAttribute(s, null);
}
await doc.transform(dedup(), weld({ tolerance: 0.0002 }));
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const idx = p.getIndices(); const pos = p.getAttribute('POSITION');
  const ia = new Uint32Array(idx.getArray());
  const pa = pos.getArray() instanceof Float32Array ? pos.getArray() : new Float32Array(pos.getArray());
  // Deck, concrete and markings stay intact; the dragon keeps half; rails and cables go to ~10%.
  const mat = p.getMaterial()?.getName() || '';
  const tris = ia.length / 3;
  let r = +ratio;
  if (/^(than_rong|vay_rong|material)$/.test(mat)) r = 0.5;
  else if (/^(nhua_duong|vach_ke_duong|be_tong|bo_via|ach_do|19_-_Default|CHAN_DEN|TRU_DEN|luoi)/.test(mat) || tris < 3000) r = 1;
  if (r >= 1) { after += tris; continue; }
  const target = Math.max(3, Math.floor((ia.length * r) / 3) * 3);
  try {
    const [out] = MeshoptSimplifier.simplify(ia, pa, 3, target, +error, []);
    idx.setArray(out.length ? out : ia.slice(0, 3));
  } catch (e) {
    console.log('skip', m.getName(), ia.length, pa.length, e.message);
  }
  after += idx.getCount() / 3;
}
await doc.transform(prune(), flatten(), join({ keepNamed: false }), weld(), normals({ overwrite: true }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, doc);
console.log('tris', Math.round(before), '->', Math.round(after));
