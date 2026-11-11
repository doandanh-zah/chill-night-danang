// Actual current city buffers/materials, level collision/navigation and torch
// transforms. Canvas is stubbed for texture creation only; no pixels/GPU claim.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {PLAN} from './policy.mjs';
import {CITY} from '../../src/geography.js';
import {generateMiquangLevel} from '../../src/level.js';
import {createMiquangWorldQueries} from '../../src/miquang/city/queries.js';
import {createNavigator} from '../s02-coop-v2/tactics.mjs';
import {cullTiny,resetTinyCulling} from '../../src/culling.js';
import {createFlashlightPool,FLASHLIGHT_PROFILE} from '../../src/miquang/render/flashlights.js';
const hash=x=>createHash('sha256').update(x).digest('hex');
const runtimeFiles=['src/city.js','src/culling.js','src/world.js','src/miquang/city/facade.js','src/miquang/render/flashlights.js','src/main.js','src/game.js','src/config.js'];
const sourceHashes={};for(const p of runtimeFiles){const b=await readFile(p);assert.equal(hash(b),hash(execFileSync('git',['show',`${PLAN.source}:${p}`])));sourceHashes[p]=hash(b);}
const L=generateMiquangLevel(48271),world=createMiquangWorldQueries(L),nav=createNavigator(L,world),routes=[];let from=L.spawn;
for(const target of PLAN.stations){const r=nav.path(from,target);assert(r,`No CPU path to ${target.id}`);let length=0,last=from;for(const p of r.points){assert(world.canMove(last,p,{radius:.3}));length+=Math.hypot(last.x-p.x,last.z-p.z);last=p;}routes.push({id:target.id,length,points:r.points,pass:true});from=target;}
const context={fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
globalThis.document={createElement:()=>({getContext:()=>context})};
const {buildCityBuildings}=await import('../../src/city.js'),scene=new T.Scene(),tex=new T.Texture(),w={tex:new Proxy({},{get:()=>tex}),level:L,mat:o=>new T.MeshStandardMaterial(o),add:o=>scene.add(o)};buildCityBuildings(w);scene.updateMatrixWorld(true);
const walls=[],shells=[],awnings=[];scene.traverse(o=>{if(o.name==='city-walls')walls.push(o);if(o.userData.cityShell)shells.push(o);if(o.name==='city-awnings')awnings.push(o);});
assert(walls.length&&shells.length&&awnings.length);for(const o of shells){assert(o.userData.keepVisible);assert.equal(o.material.side,T.FrontSide);}
let checkedTriangles=0,opposedNormals=0,outsideSphereVertices=0;
const va=new T.Vector3(),vb=new T.Vector3(),vc=new T.Vector3(),normal=new T.Vector3(),cross=new T.Vector3();
for(const o of shells){const geometry=o.geometry,p=geometry.attributes.position,n=geometry.attributes.normal,index=geometry.index;geometry.computeBoundingSphere();
  for(let i=0;i<p.count;i++){va.fromBufferAttribute(p,i);if(va.distanceTo(geometry.boundingSphere.center)>geometry.boundingSphere.radius+1e-3)outsideSphereVertices++;}
  for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);va.fromBufferAttribute(p,a);vb.fromBufferAttribute(p,b);vc.fromBufferAttribute(p,c);normal.fromBufferAttribute(n,a);cross.crossVectors(vb.sub(va),vc.sub(va));if(cross.dot(normal)<-1e-5)opposedNormals++;checkedTriangles++;}
}
assert.equal(opposedNormals,0,'Shell triangle winding opposes normals');assert.equal(outsideSphereVertices,0,'Native frustum bounds exclude vertices');
const camera=new T.PerspectiveCamera(72,1000/700,.12,18000);camera.position.set(445.9259,1.62,475.0498);const facade=[];
for(const id of ['infill/231/3595','infill/231/3597','infill/231/3598','infill/231/3599','infill/231/3600','infill/231/3601']){
  const b=CITY.buildings.find(b=>b.id===id),a=b.points[b.frontage.edge],c=b.points[b.frontage.edge+1],target=new T.Vector3((a[0]+c[0])/2,3,(a[1]+c[1])/2),d=target.clone().sub(camera.position);
  const hits=new T.Raycaster(camera.position,d.clone().normalize(),0,d.length()+.03).intersectObjects(walls,false);assert(hits.length,`${id} exterior hole`);facade.push({id,exteriorHits:hits.length,nearest:hits[0].point.toArray()});
}
const canopy=[[445.31992304273274,3.2,475.20499768031533],[445.2920769572673,3.2,481.66900231968464],[446.1420690703394,2.8,481.67266397439346],[446.16991515580486,2.8,475.20865933502415]];
assert(awnings.some(o=>{const p=o.geometry.attributes.position;for(let i=0;i<p.count;i+=4)if(canopy.every((v,k)=>Math.hypot(p.getX(i+k)-v[0],p.getY(i+k)-v[1],p.getZ(i+k)-v[2])<.0001))return true;return false;}),'Approved canopy changed');
const pool=createFlashlightPool({scene,camera,quality:PLAN.quality,optimizeMaterials:false});
for(let i=0;i<720;i++){
  camera.rotation.y=i*Math.PI/180;camera.updateMatrixWorld(true);cullTiny(scene,camera,700,3);pool.update({local:{on:i%2===0},remotes:[]});
  for(const o of shells)assert(o.layers.isEnabled(0),'Shell lost default layer during rotation');
  assert.equal(pool.lights.filter(l=>l.intensity>0).length,i%2===0?1:0);
  assert(pool.lights.every(l=>l.position.toArray().every(Number.isFinite)&&l.target.position.toArray().every(Number.isFinite)));
}
resetTinyCulling(scene);pool.dispose();
const report={source:PLAN.source,pass:true,sourceHashes,seed:48271,routes,routeMetres:routes.reduce((n,r)=>n+r.length,0),wallRays:facade,approvedCanopyRetained:true,shellMeshes:shells.length,checkedTriangles,opposedNormals,outsideSphereVertices,cpuRotationSteps:720,flashlightProfile:FLASHLIGHT_PROFILE,limits:'CPU buffer/ray/layer/torch-transform checks only. Texture drawing, black-panel repro, GPU/post pixels, continuous video and flashlight appearance remain untested. CPU routes exclude runtime shop colliders; native navigator recomputes using actual Game world. No runtime bug established or source fix made.'};
await writeFile('docs/miquang-v2/S01-evidence/rotation-ee47be9/cpu-audit.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,source:PLAN.source,routeMetres:report.routeMetres,shellMeshes:shells.length,wallRays:facade.length,cpuRotationSteps:720}));
