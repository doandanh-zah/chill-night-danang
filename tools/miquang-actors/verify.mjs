import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createMiquangActor,loadMiquangCharacterAssets,ACTOR_KINDS,ACTOR_BUDGETS} from '../../src/miquang/actors/index.js';
import {createVendorVehicle} from '../../src/miquang/actors/vehicle.js';
import {inspect} from './inspect.mjs';
import {measureCaptureStretch,assertCaptureStretch} from './stretch.mjs';
import {protectedGeometrySignature,captureClipSignature,glideMotionMetrics,thighClothMetrics,cuffIslandOwners,assertRobeCorrection,unchangedBufferSignature,calfWeightProfile} from './robe-checks.mjs';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {RECORDED_SOURCE_HASH,auditOriginalSource} from './source-audit.mjs';
// CPU-only parser: keep exact runtime geometry/skin/motion, strip image references.
// Embedded image integrity/dimensions are checked independently by sharp/inspect.
export async function cpuGLTF(path){
 const b=await fs.readFile(path),len=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+len));
 const binary=b.subarray(28+len);j.materials=j.materials?.map(m=>({name:m.name,doubleSided:m.doubleSided,pbrMetallicRoughness:{baseColorFactor:m.pbrMetallicRoughness?.baseColorFactor,roughnessFactor:1,metallicFactor:0}}));delete j.textures;delete j.images;
 const jb=Buffer.from(JSON.stringify(j)),jp=Buffer.alloc((4-jb.length%4)%4,32),json=Buffer.concat([jb,jp]),h=Buffer.alloc(20),bh=Buffer.alloc(8);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(28+json.length+binary.length,8);h.writeUInt32LE(json.length,12);h.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(binary.length,0);bh.writeUInt32LE(0x004e4942,4);
 const out=Buffer.concat([h,json,bh,binary]);return new GLTFLoader().parseAsync(out.buffer.slice(out.byteOffset,out.byteOffset+out.length),'');
}
const triangles=root=>{let n=0,draws=0;root.traverse(o=>{if(o.isMesh){n+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;draws+=Array.isArray(o.material)?o.material.length:1;assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));}});return {triangles:n,draws};};
export async function verify({source,reportPath='docs/miquang-v2/s06-evidence/cpu-verification.json'}={}){
 const sourceAudit=source===undefined?{originalSourceVerified:false,recordedSourceHash:RECORDED_SOURCE_HASH,actualSourceHash:null,sourceAuditMode:'not-requested'}:await auditOriginalSource(source);
 const report={scope:'CPU import/geometry/skin/motion/lifecycle. No GPU/FPS or gameplay validation.',...sourceAudit,vehicles:[],motions:[],lifecycle:{}};
 for(const quality of ['high','low'])for(const cargo of [true,false]){
  const v=createVendorVehicle({quality,cargo}),stats=triangles(v.root);report.vehicles.push({quality,cargo,...stats});assert.ok(stats.triangles<ACTOR_BUDGETS[quality==='high'?'vehicleHighTriangles':'vehicleLowTriangles']);
  const b=new T.Box3().setFromObject(v.root),d=b.getSize(new T.Vector3());assert.ok(d.y>1.4&&d.y<1.8);assert.ok(d.z>1.6&&d.z<2.2);assert.ok(d.x<1.1);
  let disposed=0;const seen=new Set();v.root.traverse(o=>{if(o.isMesh&&!seen.has(o.geometry)){seen.add(o.geometry);o.geometry.addEventListener('dispose',()=>disposed++);}});
  v.update({speed:12,steer:.2},.016);assert.notEqual(v.wheels[0].rotation.x,0);v.dispose();v.dispose();assert.equal(disposed,seen.size);
 }
 const cache={};const loader={async loadAsync(url){let path='public/'+url;return cache[path] ||= await cpuGLTF(path);}};
 const assets=await loadMiquangCharacterAssets({loader});assert.match(assets.status.player,/missing/);
 for(const key of ['high','low']){
  const t=assets.templates[key];assert.deepEqual(Object.keys(t.clips).sort(),['capture','chase','death','idle','run','turn','walk']);
  const calves=calfWeightProfile({scene:t.root});
  for(const profile of calves){assert.ok(profile.vertices>=20);assert.ok(profile.meanWeights[profile.side+'Leg']>.5,'Calf must follow its knee bone, not the thigh/foot');assert.ok((profile.dominant[profile.side+'Leg']||0)/profile.vertices>.6,'Calf knee ownership lost');}
  assert.ok(t.height>1.8&&t.height<2.0);
  const probeMixer=new T.AnimationMixer(t.root);const bonePoint=(name,clip,time)=>{probeMixer.stopAllAction();const action=probeMixer.clipAction(t.clips[clip]);action.setLoop(T.LoopOnce,1).play();action.time=time;probeMixer.update(0);t.root.updateMatrixWorld(true);return t.root.getObjectByName(name).getWorldPosition(new T.Vector3());};
  const hand0=bonePoint('LeftHand','capture',0),hand1=bonePoint('LeftHand','capture',.6);assert.ok(hand0.distanceTo(hand1)>.4,'Capture must reach forward');
  // Root-approved robed-ghost glide intentionally replaces the old human stride.
  // New full-cycle bounded-foot/cloth probes below verify motion without changing capture gates.
  probeMixer.stopAllAction();probeMixer.uncacheRoot(t.root);
  const skinMeshes=[];t.root.traverse(o=>{if(o.isSkinnedMesh)skinMeshes.push(o);});assert.equal(skinMeshes.length,4);
  for(const m of skinMeshes){const w=m.geometry.attributes.skinWeight;for(let i=0;i<w.count;i++){const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);assert.ok(Math.abs(sum-1)<.002);}}
  const actor=createMiquangActor({kind:'pursuer',id:key,assets,quality:key==='low'?'low':'high'});
  for(const state of Object.keys(t.clips)){
   let maxSpan=0;
   for(let i=0;i<24;i++){
    actor.update({x:2,y:0,z:3,yaw:.3,state,cameraDistance:key==='low'?60:2},1/24);assert.equal(actor.root.visible,true);assert.deepEqual(actor.root.position.toArray(),[2,0,3]);actor.root.updateMatrixWorld(true);
    actor.root.traverse(o=>{if(!o.isSkinnedMesh||!o.parent.visible)return;o.skeleton.update();const p=new T.Vector3();for(let n=0;n<o.geometry.attributes.position.count;n+=257){o.getVertexPosition(n,p);assert.ok(p.toArray().every(Number.isFinite));maxSpan=Math.max(maxSpan,p.length());}});
   }
   report.motions.push({lod:key,state,maxVertexLocalRadius:maxSpan});assert.ok(maxSpan<4,'Exploding skin '+state);
  }
  actor.update({x:10,y:2,z:-4,yaw:Math.PI/2,pitch:.1,on:true,firstPerson:true},.016);assert.equal(actor.root.visible,false);assert.equal(actor.on,true);assert.ok(actor.lightOrigin.x>10);assert.ok(actor.lightDir.x>.9);assert.ok(Math.abs(actor.lightDir.length()-1)<1e-6);
  actor.dispose();
 }
 let sharedDisposals=0;const shared=new Set();for(const t of Object.values(assets.templates))t.root.traverse(o=>{if(o.isMesh&&!shared.has(o.geometry)){shared.add(o.geometry);o.geometry.addEventListener('dispose',()=>sharedDisposals++);}});
 const actors=ACTOR_KINDS.map((kind,i)=>createMiquangActor({kind,id:i,assets,appearance:kind==='player'?{color:0x886622}:{}}));const survivor=actors[1];actors[0].dispose();assert.equal(sharedDisposals,0);survivor.update({speed:5,state:'chasing'},.1);assets.dispose();assert.equal(assets.disposed,false);assert.throws(()=>createMiquangActor({kind:'player',assets}),/disposed/);
 for(const a of actors){a.dispose();a.dispose();}assert.equal(assets.activeActors,0);assert.equal(assets.disposed,true);assert.equal(sharedDisposals,shared.size);report.lifecycle={actors:ACTOR_KINDS.length+2,sharedGeometries:shared.size,disposedExactlyOnce:true,deferredBundleDestruction:true};
 let cleanedAfterFailure=0;const partial=[];
 await assert.rejects(loadMiquangCharacterAssets({onProgress:()=>{throw Error('UI callback');},loader:{async loadAsync(url){if(url.endsWith('pursuer-low.glb'))throw Error('missing selected ghost LOD');const g=await cpuGLTF('public/'+url);g.scene.traverse(o=>{if(o.isMesh){partial.push(o.geometry);o.geometry.addEventListener('dispose',()=>cleanedAfterFailure++);}});return g;}}}),/Character assets could not load: pursuer low/);
 assert.equal(cleanedAfterFailure,new Set(partial).size);report.lifecycle.failedSelectedLoadRejectsWithoutFallback=true;report.lifecycle.partialLoadCleaned=true;
 const before=JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/before-capture-stretch.json','utf8'));assert.throws(()=>assertCaptureStretch(before.samples),/stretch/);report.beforeDefectRejected=true;report.captureStretch={};
 for(const lod of ['high','low']){const samples=measureCaptureStretch(await cpuGLTF(`public/assets/miquang/actors/pursuer-${lod}.glb`));assertCaptureStretch(samples);report.captureStretch[lod]=samples;}
 for(const [lod,budget] of [['high',52000],['low',14000]]){const p=await inspect(`public/assets/miquang/actors/pursuer-${lod}.glb`);assert.ok(p.triangles<budget);assert.ok(p.bytes<5e6);assert.ok(p.images.every(i=>i.width<=(lod==='high'?1024:512)));assert.ok(p.materials.every(m=>!m.alphaMode||m.alphaMode==='OPAQUE'));}
 const robeBefore=JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/before-robe-correction.json','utf8'));report.robeCorrection={};
 for(const lod of ['high','low']){
  const g=await cpuGLTF(`public/assets/miquang/actors/pursuer-${lod}.glb`);
  const result={protectedGeometry:protectedGeometrySignature(g),captureClip:captureClipSignature(g),glide:glideMotionMetrics(g),thighCloth:thighClothMetrics(g),cuffIslands:cuffIslandOwners(g)};
  assertRobeCorrection(result,robeBefore.lods[lod]);assert.throws(()=>assertRobeCorrection(robeBefore.lods[lod],robeBefore.lods[lod]),/Robe glide|Thigh\/front-cloth|island/);report.robeCorrection[lod]=result;
 }
 const residualBefore=JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/before-residual-low.json','utf8'));
 assert.deepEqual(unchangedBufferSignature(await cpuGLTF('public/assets/miquang/actors/pursuer-low.glb')),residualBefore.unchangedBuffers);
 assert.throws(()=>assertRobeCorrection(residualBefore.result,robeBefore.lods.low),/cuff island/);
 report.lowNonSkinBuffersAndAllClipsUnchanged=true;report.residualLowBeforeRejected=true;
 report.robeBeforeRejected=true;
 await fs.writeFile(reportPath,JSON.stringify(report,null,2)+'\n');return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {values}=parseArgs({options:{source:{type:'string'},report:{type:'string'}}});
 console.log(JSON.stringify(await verify({source:values.source??process.env.S06_ACTOR_SOURCE,reportPath:values.report}),null,2));
}
