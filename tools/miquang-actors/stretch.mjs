import assert from 'node:assert/strict';
import * as T from 'three';
// Edge ratios compare the same bound mesh before/after skinning. Ignore sub-2mm scan noise,
// and test all triangle edges above it, not just a few sampled vertices/radius bounds.
export function measureCaptureStretch(gltf){
 const root=gltf.scene,meshes=[];root.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const mixer=new T.AnimationMixer(root),clip=gltf.animations.find(c=>c.name.toLowerCase()==='capture');assert.ok(clip);
 const p=new T.Vector3();const positions=m=>{m.skeleton.update();const out=new Float32Array(m.geometry.attributes.position.count*3);for(let i=0;i<out.length/3;i++){m.getVertexPosition(i,p);p.toArray(out,i*3);}return out;};
 root.updateMatrixWorld(true);const rest=meshes.map(positions);
 const edgeLength=(a,i,j)=>Math.hypot(a[i*3]-a[j*3],a[i*3+1]-a[j*3+1],a[i*3+2]-a[j*3+2]);
 const results=[];
 for(const time of [.25,.5,.65,.85,.99]){
  mixer.stopAllAction();const action=mixer.clipAction(clip).reset().play();action.setLoop(T.LoopOnce,1);action.time=time; mixer.update(0);root.updateMatrixWorld(true);
  const ratios=[];let omitted=0;
  meshes.forEach((m,k)=>{const now=positions(m),idx=m.geometry.index;const count=idx?.count||m.geometry.attributes.position.count;
   for(let n=0;n<count;n+=3){const triangle=[0,1,2].map(d=>idx?idx.getX(n+d):n+d);for(let e=0;e<3;e++){const i=triangle[e],j=triangle[(e+1)%3],before=edgeLength(rest[k],i,j);if(before<.002){omitted++;continue;}ratios.push(edgeLength(now,i,j)/before);}}
  });ratios.sort((a,b)=>a-b);const r={time,checkedEdges:ratios.length,omittedSub2mmEdges:omitted,maxStretch:ratios.at(-1),p99Stretch:ratios[Math.floor(ratios.length*.99)],edgesAbove3x:ratios.filter(r=>r>3).length};results.push(r);
 }
 mixer.stopAllAction();mixer.uncacheRoot(root);return results;
}
export function assertCaptureStretch(samples){
 assert.ok(Array.isArray(samples)&&samples.length>=5,'Capture stretch requires all five sample times');
 for(const s of samples){assert.ok(Number.isFinite(s.maxStretch)&&s.maxStretch<=4,`Capture edge stretch ${s.maxStretch} exceeds 4x at ${s.time}s`);assert.ok(Number.isFinite(s.p99Stretch)&&s.p99Stretch<=2,`Capture p99 edge stretch ${s.p99Stretch} exceeds 2x at ${s.time}s`);assert.ok(s.checkedEdges>10000,'Capture stretch must inspect complete LOD edges');}
}
