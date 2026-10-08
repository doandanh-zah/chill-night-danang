// Print per-mesh world bounds/triangle counts and height profiles of a GLB.
// Usage: node probe-glb.mjs ../raw/cau-rong/sms_cau_rong.glb
import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
// world matrices
const scene = root.listScenes()[0];
const stats = {};
const mul = (m, v) => [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]];
scene.traverse((node) => {
  const mesh = node.getMesh(); if (!mesh) return;
  const m = node.getWorldMatrix();
  const name = mesh.getName();
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'); const n = pos.getCount();
    const s = stats[name] ||= { min:[1e9,1e9,1e9], max:[-1e9,-1e9,-1e9], samples: [] , tris:0};
    s.tris += (p.getIndices()?.getCount() ?? n)/3;
    const v=[0,0,0];
    for (let i=0;i<n;i++){ pos.getElement(i,v); const w=mul(m,v); for(let k=0;k<3;k++){ s.min[k]=Math.min(s.min[k],w[k]); s.max[k]=Math.max(s.max[k],w[k]); } if (i%Math.max(1,Math.floor(n/400))===0) s.samples.push(w); }
  }
});
for (const [k,s] of Object.entries(stats)) console.log(k.padEnd(48), 'tris', Math.round(s.tris).toString().padStart(7), 'x', s.min[0].toFixed(0), s.max[0].toFixed(0), 'y', s.min[1].toFixed(0), s.max[1].toFixed(0), 'z', s.min[2].toFixed(0), s.max[2].toFixed(0));
// deck profile from asphalt
for (const key of ['nhua duong_nhua duong_0','be tong cau to_be tong cau to_0','than rong_than rong_0','16 - Default_than rong_0','CA_CA_0']) {
  const s = stats[key]; if (!s) continue;
  const bins = {};
  for (const w of s.samples) { const b = Math.round(w[0]/2500); (bins[b] ||= []).push(w[1]); }
  console.log('\nprofile', key, Object.keys(bins).sort((a,b)=>a-b).map(b=>`${b*25}m:${(Math.max(...bins[b])/100).toFixed(1)}/${(Math.min(...bins[b])/100).toFixed(1)}`).join('  '));
}
