// Extract the deck-top height profile (5 m bins, model centimetres) from the lane markings
// of the source GLB; paste the output into BRIDGE_MODEL.profile in src/config.js.
// Usage: node bridge-profile.mjs ../raw/cau-rong/sms_cau_rong.glb
import { NodeIO } from '@gltf-transform/core';
const doc = await new NodeIO().read(process.argv[2]);
const mul = (m, v) => [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]];
const bins = {}; const STEP = 500; // 5 m bins (model units are cm)
doc.getRoot().listScenes()[0].traverse((node) => {
  const mesh = node.getMesh(); if (!mesh || !/vach ke duong|nhua duong/.test(mesh.getName())) return;
  const m = node.getWorldMatrix(); const v = [0,0,0];
  for (const p of mesh.listPrimitives()) { const pos = p.getAttribute('POSITION');
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); const w = mul(m, v); if (Math.abs(w[2]) > 1500) continue; const b = Math.round(w[0] / STEP); bins[b] = Math.max(bins[b] ?? -1e9, w[1]); } }
});
const keys = Object.keys(bins).map(Number).sort((a,b)=>a-b);
const lo = keys[0], hi = keys[keys.length-1]; const out = [];
for (let k = lo; k <= hi; k++) {
  if (bins[k] !== undefined) { out.push(Math.round(bins[k])); continue; }
  let a = k - 1; while (bins[a] === undefined) a--; let b = k + 1; while (bins[b] === undefined) b++;
  out.push(Math.round(bins[a] + (bins[b] - bins[a]) * (k - a) / (b - a)));
}
console.log(JSON.stringify({ x0: lo * STEP, step: STEP, n: out.length, y: out }));
