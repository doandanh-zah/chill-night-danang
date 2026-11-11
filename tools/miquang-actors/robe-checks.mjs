import * as T from 'three';
import {createHash} from 'node:crypto';
const materials=m=>Array.isArray(m.material)?m.material.map(x=>x.name).join('|'):m.material.name;
const rounded=n=>Math.round(n*1e6);
export function protectedGeometrySignature(gltf){
 gltf.scene.updateMatrixWorld(true);const head=[],hands=[];
 gltf.scene.traverse(m=>{if(!m.isMesh)return;const pos=m.geometry.attributes.position,uv=m.geometry.attributes.uv,index=m.geometry.index,vertices=[];
  for(let i=0;i<pos.count;i++){const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);vertices.push({p,key:[...p.toArray(),uv?.getX(i)||0,uv?.getY(i)||0].map(rounded).join(',')});}
  for(let i=0;i<index.count;i+=3){const triangle=[0,1,2].map(k=>vertices[index.getX(i+k)]),key=materials(m)+'|'+triangle.map(v=>v.key).sort().join('|');if(triangle.every(v=>v.p.y>=1.30))head.push(key);if(triangle.every(v=>Math.abs(v.p.x)>=.24&&v.p.y>=.52&&v.p.y<=.78))hands.push(key);}
 });
 const digest=xs=>createHash('sha256').update(xs.sort().join('\n')).digest('hex');return {headTriangles:head.length,headSha256:digest(head),handTriangles:hands.length,handSha256:digest(hands)};
}
export function animationSignature(gltf,name){
 const clip=gltf.animations.find(c=>c.name.toLowerCase()===name),hash=createHash('sha256');
 for(const t of [...clip.tracks].sort((a,b)=>a.name.localeCompare(b.name))){hash.update(t.name);hash.update(Buffer.from(t.times.buffer,t.times.byteOffset,t.times.byteLength));hash.update(Buffer.from(t.values.buffer,t.values.byteOffset,t.values.byteLength));}
 return {duration:clip.duration,tracks:clip.tracks.length,sha256:hash.digest('hex')};
}
export function captureClipSignature(gltf){return animationSignature(gltf,'capture');}
export function unchangedBufferSignature(gltf){
 const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex'),meshes=[];
 gltf.scene.traverse(m=>{if(!m.isSkinnedMesh)return;const attributes={};for(const name of Object.keys(m.geometry.attributes).sort())if(!['skinIndex','skinWeight'].includes(name)){const a=m.geometry.attributes[name];attributes[name]={count:a.count,itemSize:a.itemSize,sha256:digest(a.array)};}meshes.push({name:m.name,material:materials(m),attributes,indicesSha256:digest(m.geometry.index.array),bindMatrixSha256:createHash('sha256').update(JSON.stringify(m.bindMatrix.toArray())).digest('hex'),inverseBindSha256:createHash('sha256').update(JSON.stringify(m.skeleton.bones.map((b,i)=>({name:b.name,matrix:m.skeleton.boneInverses[i].toArray()})))).digest('hex')});});
 return {meshes:meshes.sort((a,b)=>a.name.localeCompare(b.name)),clips:gltf.animations.map(c=>({name:c.name,...animationSignature(gltf,c.name.toLowerCase())})).sort((a,b)=>a.name.localeCompare(b.name))};
}
function setClip(mixer,clip,time){mixer.stopAllAction();const a=mixer.clipAction(clip).reset().play();a.setLoop(T.LoopOnce,1);a.time=time;mixer.update(0);mixer.getRoot().updateMatrixWorld(true);}
export function glideMotionMetrics(gltf){
 const root=gltf.scene,mixer=new T.AnimationMixer(root),hips=root.getObjectByName('Hips'),foot=root.getObjectByName('LeftFoot'),head=root.getObjectByName('Head');const results=[];
 for(const name of ['walk','run','chase']){const clip=gltf.animations.find(c=>c.name.toLowerCase()===name);setClip(mixer,clip,0);const hip0=hips.getWorldPosition(new T.Vector3()),relative0=foot.getWorldPosition(new T.Vector3()).sub(hip0),head0=head.getWorldPosition(new T.Vector3());let maxFootExcursion=0,maxHipBob=0,maxHeadMotion=0;
  for(let i=0;i<=16;i++){setClip(mixer,clip,clip.duration*i/16);const hip=hips.getWorldPosition(new T.Vector3()),relative=foot.getWorldPosition(new T.Vector3()).sub(hip);maxFootExcursion=Math.max(maxFootExcursion,relative.distanceTo(relative0));maxHipBob=Math.max(maxHipBob,Math.abs(hip.y-hip0.y));maxHeadMotion=Math.max(maxHeadMotion,head.getWorldPosition(new T.Vector3()).distanceTo(head0));}
  results.push({clip:name,maxFootExcursion,maxHipBob,maxHeadMotion});
 }mixer.stopAllAction();mixer.uncacheRoot(root);return results;
}
function worldVertices(mesh,inverseFrame){mesh.skeleton?.update();const out=[];for(let i=0;i<mesh.geometry.attributes.position.count;i++){const p=new T.Vector3();mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);if(inverseFrame)p.applyMatrix4(inverseFrame);out.push(p);}return out;}
// Project the front cloth envelope into XY bins, then compare exact barycentric depth
// at actual thigh vertices. This is a narrow mesh probe, not a cloth physics solver.
function clothEnvelope(meshes,vertices){
 const cells=new Map(),size=.025;
 meshes.forEach((m,k)=>{const ix=m.geometry.index,v=vertices[k];for(let i=0;i<ix.count;i+=3){const a=v[ix.getX(i)],b=v[ix.getX(i+1)],c=v[ix.getX(i+2)];const minY=Math.min(a.y,b.y,c.y),maxY=Math.max(a.y,b.y,c.y),minX=Math.min(a.x,b.x,c.x),maxX=Math.max(a.x,b.x,c.x);// Back cloth seen through an existing Low-LOD hole is not the front envelope.
 if(maxY<.52||minY>.91||minX>.23||maxX<-.23||Math.max(a.z,b.z,c.z)<.015)continue;const denominator=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(denominator)<1e-12)continue;const t={a,b,c,denominator};for(let x=Math.floor(Math.max(-.23,minX)/size);x<=Math.floor(Math.min(.23,maxX)/size);x++)for(let y=Math.floor(Math.max(.52,minY)/size);y<=Math.floor(Math.min(.91,maxY)/size);y++){const key=x+','+y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(t);}}});
 return p=>{let front=-Infinity;for(const {a,b,c,denominator}of cells.get(Math.floor(p.x/size)+','+Math.floor(p.y/size))||[]){const u=((b.y-c.y)*(p.x-c.x)+(c.x-b.x)*(p.y-c.y))/denominator,w=((c.y-a.y)*(p.x-c.x)+(a.x-c.x)*(p.y-c.y))/denominator,v=1-u-w;if(u>=-1e-6&&w>=-1e-6&&v>=-1e-6)front=Math.max(front,u*a.z+w*b.z+v*c.z);}return front;};
}
export function createThighClothProbe(root,{frame,followHips=false}={}){
 const body=[],cloth=[];root.traverse(m=>{if(!m.isSkinnedMesh)return;if(materials(m).includes('25'))body.push(m);if(materials(m).includes('28'))cloth.push(m);});root.updateMatrixWorld(true);
 const inverseFrame=frame?new T.Matrix4().copy(frame.matrixWorld).invert():undefined;
 const hips=followHips?root.getObjectByName('Hips'):null,hipRest=hips?.position.clone(),offset=new T.Vector3(),linear=new T.Matrix3();
 const read=m=>{const points=worldVertices(m,inverseFrame);if(hips)for(const p of points)p.sub(offset);return points;};
 const samples=[];body.forEach((m,k)=>{const rest=read(m),indices=m.geometry.attributes.skinIndex,weights=m.geometry.attributes.skinWeight;rest.forEach((p,i)=>{let thighWeight=0;for(let j=0;j<4;j++)if(/UpLeg$/.test(m.skeleton.bones[indices.getComponent(i,j)].name))thighWeight+=weights.getComponent(i,j);if(p.y>=.58&&p.y<=.86&&Math.abs(p.x)<.21&&thighWeight>.35)samples.push({mesh:k,index:i});});});
 return ()=>{if(frame)inverseFrame.copy(frame.matrixWorld).invert();if(hips){offset.copy(hips.position).sub(hipRest).applyMatrix3(linear.setFromMatrix4(hips.parent.matrixWorld));if(frame)offset.applyMatrix3(linear.setFromMatrix4(inverseFrame));}const bs=body.map(read),cs=cloth.map(read),front=clothEnvelope(cloth,cs);let maxPenetration=0,tested=0,missingEnvelope=0,over5mm=0;for(const sample of samples){const p=bs[sample.mesh][sample.index],z=front(p);if(!Number.isFinite(z)){missingEnvelope++;continue;}tested++;const depth=Math.max(0,p.z-z);maxPenetration=Math.max(maxPenetration,depth);if(depth>.005)over5mm++;}return {sampledThighVertices:samples.length,tested,missingEnvelope,maxPenetration,over5mm};};
}
export function thighClothMetrics(gltf){
 const root=gltf.scene,mixer=new T.AnimationMixer(root),probe=createThighClothProbe(root);
 const results=[];for(const name of ['walk','run','chase']){const clip=gltf.animations.find(c=>c.name.toLowerCase()===name);for(let phase=0;phase<=8;phase++){setClip(mixer,clip,clip.duration*phase/8);results.push({clip:name,phase:phase/8,...probe()});}}
 mixer.stopAllAction();mixer.uncacheRoot(root);return results;
}
export function cuffIslandOwners(gltf){
 const root=gltf.scene,points=[],lookup=new Map(),adj=[],records=[],mats=[];root.updateMatrixWorld(true);
 root.traverse(m=>{if(!m.isSkinnedMesh)return;const pos=m.geometry.attributes.position,local=[];for(let i=0;i<pos.count;i++){const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld),key=p.toArray().map(v=>Math.round(v*1e5)).join(',');if(!lookup.has(key)){lookup.set(key,points.length);points.push(p);adj.push(new Set());records.push([]);mats.push(new Set());}const q=lookup.get(key);local.push(q);records[q].push({mesh:m,index:i});mats[q].add(materials(m));}const ix=m.geometry.index;for(let i=0;i<ix.count;i+=3){const t=[0,1,2].map(k=>local[ix.getX(i+k)]);for(let k=0;k<3;k++){adj[t[k]].add(t[(k+1)%3]);adj[t[(k+1)%3]].add(t[k]);}}});
 const seen=new Set(),out=[];for(let i=0;i<points.length;i++){if(seen.has(i))continue;const comp=[],todo=[i];seen.add(i);while(todo.length){const q=todo.pop();comp.push(q);for(const n of adj[q])if(!seen.has(n)){seen.add(n);todo.push(n);}}if(comp.length>20||!comp.every(q=>[...mats[q]].every(n=>n.includes('28'))&&points[q].y>=.74&&points[q].y<=.90&&Math.abs(points[q].x)>=.20&&Math.abs(points[q].x)<=.32))continue;
  const bones=new Map();for(const q of comp)for(const {mesh,index}of records[q])for(let j=0;j<4;j++){const w=mesh.geometry.attributes.skinWeight.getComponent(index,j);if(w>.001){const name=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getComponent(index,j)].name;bones.set(name,(bones.get(name)||0)+w);}}
  out.push({vertices:comp.length,min:[0,1,2].map(k=>Math.min(...comp.map(q=>points[q].getComponent(k)))),max:[0,1,2].map(k=>Math.max(...comp.map(q=>points[q].getComponent(k)))),bones:Object.fromEntries(bones)});
 }return out;
}
export function assertRobeCorrection(result,before){
 // Kept alongside data generation so portable CI tests actual committed GLBs.
 const same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+' changed');};
 same(result.protectedGeometry,before.protectedGeometry,'Protected face/hand geometry+UV');
 same(result.captureClip,before.captureClip,'Capture clip bytes');
 if(result.glide.length!==3)throw Error('Missing robe glide clips');
 for(const m of result.glide)if(!(m.maxFootExcursion>.004&&m.maxFootExcursion<=.08&&m.maxHipBob>.002))throw Error(`Robe glide foot excursion out of range ${m.clip}: ${m.maxFootExcursion}`);
 if(result.thighCloth.length!==27)throw Error('Missing full robe phase samples');
 for(const m of result.thighCloth){if(m.sampledThighVertices<100||m.tested/m.sampledThighVertices<.99)throw Error(`Insufficient front-cloth envelope coverage ${m.clip} phase${m.phase}`);if(!Number.isFinite(m.maxPenetration)||m.maxPenetration>.005)throw Error(`Thigh/front-cloth depth exceeds5mm ${m.clip} phase${m.phase}: ${m.maxPenetration}`);}
 if(result.cuffIslands.length!==before.cuffIslands.length)throw Error('Cuff island geometry count changed');
 for(const island of result.cuffIslands){const side=island.min[0]+island.max[0]>0?'Left':'Right',armChain=new RegExp('^'+side+'(Shoulder|Arm|ForeArm|Hand)$');if(Object.keys(island.bones).some(n=>!armChain.test(n)))throw Error('Detached cuff island still owned by torso/skirt or opposite arm');}
}

export function calfWeightProfile(gltf) {
  gltf.scene.updateMatrixWorld(true); const profiles = [];
  for (const side of ['Left', 'Right']) {
    const sums = {}, dominant = {}; let vertices = 0; const p = new T.Vector3();
    gltf.scene.traverse(mesh => {
      if (!mesh.isSkinnedMesh || !mesh.material.name.includes('25')) return;
      const indices = mesh.geometry.attributes.skinIndex, weights = mesh.geometry.attributes.skinWeight;
      for (let i = 0; i < indices.count; i++) {
        p.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld);
        if (p.y < .15 || p.y >= .5 || p.x * (side === 'Left' ? 1 : -1) < .04 || Math.abs(p.x) > .20) continue;
        vertices++; let max = -1, owner;
        for (let k = 0; k < 4; k++) {
          const name = mesh.skeleton.bones[indices.getComponent(i, k)].name, weight = weights.getComponent(i, k);
          sums[name] = (sums[name] || 0) + weight; if (weight > max) { max = weight; owner = name; }
        }
        dominant[owner] = (dominant[owner] || 0) + 1;
      }
    });
    profiles.push({side, vertices, meanWeights: Object.fromEntries(Object.entries(sums).map(([name, total]) => [name, total / vertices])), dominant});
  }
  return profiles;
}
