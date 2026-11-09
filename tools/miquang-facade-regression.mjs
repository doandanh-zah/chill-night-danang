// CPU mesh/ray regression on actual city.js, never a WebGL renderer or Level.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import * as T from 'three';
import {CITY,inside} from '../src/geography.js';
import {exposedBuildingEdges} from '../src/building-massing.js';
import {exteriorWallNormal} from '../src/miquang/city/facade.js';
const baselineRef=process.argv[2]??'80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6';
const hash=x=>createHash('sha256').update(x).digest('hex');
const beforeDataHash=hash(JSON.stringify(CITY.buildings)),beforeSpans=hash(JSON.stringify([...exposedBuildingEdges(CITY.buildings)]));
// Canvas drawing is stubbed only for texture creation. No image appearance or
// texture decoding is claimed; actual source mesh buffers/material sides run.
const context={fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
const originalDocument=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>context})};
const current=await import('../src/city.js');
const oldText=execFileSync('git',['show',`${baselineRef}:src/city.js`],{encoding:'utf8'}),entry=pathToFileURL(resolve('src/city.js'));
const oldResolved=oldText.replace(/from '([^']+)'/g,(_,s)=>`from '${s.startsWith('.')?new URL(s,entry).href:import.meta.resolve(s)}'`);
const baseline=await import('data:text/javascript;base64,'+Buffer.from(oldResolved).toString('base64'));
const make=builder=>{
 const root=new T.Group(),tex=new T.Texture(),start=performance.now(),w={tex:new Proxy({},{get:()=>tex}),level:{size:{x:1600,z:1200}},mat:o=>new T.MeshStandardMaterial(o),add:o=>root.add(o)};
 builder(w);root.updateMatrixWorld(true);
 const walls=[],stats={meshes:0,vertices:0,triangles:0,geometryBytes:0};root.traverse(o=>{if(!o.isMesh)return;stats.meshes++;stats.vertices+=o.geometry.attributes.position.count;stats.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;for(const a of Object.values(o.geometry.attributes))stats.geometryBytes+=a.array.byteLength;if(o.geometry.index)stats.geometryBytes+=o.geometry.index.array.byteLength;if(o.name==='city-walls'){assert.equal(o.material.side,T.FrontSide);walls.push(o);}});
 stats.buildMs=performance.now()-start;return{root,w,walls,stats,tex};
};
const old=make(baseline.buildCityBuildings),next=make(current.buildCityBuildings);
const ray=(scene,from,to,far)=>new T.Raycaster(new T.Vector3(...from),new T.Vector3(...to).sub(new T.Vector3(...from)).normalize(),0,far??Math.hypot(...to.map((v,i)=>v-from[i]))+.03).intersectObjects(scene.walls,false);
const camera=[445.9259,1.62,475.0498],results=[];
for(const id of ['infill/231/3595','infill/231/3597','infill/231/3598','infill/231/3599','infill/231/3600','infill/231/3601']){
 const b=CITY.buildings.find(b=>b.id===id),i=b.frontage.edge,a=b.points[i],c=b.points[i+1],x=(a[0]+c[0])/2,z=(a[1]+c[1])/2;
 assert(inside(x+.1,z,b.points),'Independent known interior east of this real frontage');assert(!inside(x-.1,z,b.points),'Road lies west of real frontage');
 const target=[x,3,z],before=ray(old,camera,target),after=ray(next,camera,target);
 assert.equal(before.length,0,`${id} must reproduce baseline exterior hole`);assert(after.length>0,`${id} exterior ray must hit FrontSide plaster`);
 const reverseBefore=ray(old,[x+.1,3,z],[x-.2,3,z]),reverseAfter=ray(next,[x+.1,3,z],[x-.2,3,z]);
 assert(reverseBefore.length>0,`${id} baseline wrongly faces interior`);assert.equal(reverseAfter.length,0,`${id} corrected wall must remain single-sided`);
 results.push({id,beforeExteriorHits:before.length,afterExteriorHits:after.length,afterHit:after[0].point.toArray(),baselineInteriorHits:reverseBefore.length,afterInteriorHits:reverseAfter.length});
}
const control=CITY.buildings.find(b=>b.id==='infill/231/3596'),i=control.frontage.edge,a=control.points[i],b=control.points[i+1],target=[(a[0]+b[0])/2,3,(a[1]+b[1])/2];assert(ray(old,camera,target).length>0);assert(ray(next,camera,target).length>0);
// Genuine shared walls and unequal-height upper returns keep existing semantics.
const one={id:'one',height:10,points:[[0,0],[4,0],[4,4],[0,4],[0,0]]},two={id:'two',height:6,points:[[4,0],[8,0],[8,4],[4,4],[4,0]]};
const party=exposedBuildingEdges([one,two]);assert(party.get('one').some(e=>e.index===1&&e.base===6.8));assert(!party.get('two').some(e=>e.index===3));
assert.equal(hash(JSON.stringify(CITY.buildings)),beforeDataHash);assert.equal(hash(JSON.stringify([...exposedBuildingEdges(CITY.buildings)])),beforeSpans);
// Real valid canopy keeps its direction; no canopy workaround or map rewrite.
const canopy=CITY.buildings.find(b=>b.id==='infill/216/3309'),ca=canopy.points[0],cb=canopy.points[1],normal=exteriorWallNormal(canopy.points,ca,cb);assert(normal[0]>.99);
const canopyFixture=[[445.31992304273274,3.2,475.20499768031533],[445.2920769572673,3.2,481.66900231968464],[446.1420690703394,2.8,481.67266397439346],[446.16991515580486,2.8,475.20865933502415]];
for(const s of [old,next]){let found=false;s.root.traverse(o=>{if(o.name!=='city-awnings')return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i+=4)if(canopyFixture.every((v,k)=>Math.hypot(p.getX(i+k)-v[0],p.getY(i+k)-v[1],p.getZ(i+k)-v[2])<.0001))found=true;});assert(found,'Actual valid canopy vertices remain in both builds');}
const wallNormalChanged=[];for(const building of CITY.buildings){const p=building.points.slice(0,-1);for(let i=1;i<building.points.length;i++){const a=building.points[i-1],b=building.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.2)continue;let n=[-(b[1]-a[1])/len,0,(b[0]-a[0])/len];if(inside((a[0]+b[0])/2+n[0]*.1,(a[1]+b[1])/2+n[2]*.1,p))n=n.map(v=>-v);const fixed=exteriorWallNormal(p,a,b);if(n[0]*fixed[0]+n[2]*fixed[2]<0)wallNormalChanged.push({id:building.id,edge:i-1});}}
const square=one.points;for(const p of [square,[...square].reverse()]){const n=exteriorWallNormal(p,[0,0],[4,0]);assert(n[2]<-.99,'Outward side is unchanged by ring winding');}
const report={pass:true,baselineRef,baselineCitySha256:hash(oldText),currentCitySha256:hash(await readFile('src/city.js')),helperSha256:hash(await readFile('src/miquang/city/facade.js')),buildingDataHashUnchanged:beforeDataHash,partyWallSpanHashUnchanged:beforeSpans,results,control:'infill/231/3596 exterior hit before/after',before:old.stats,after:next.stats,geometryDelta:{meshes:next.stats.meshes-old.stats.meshes,vertices:next.stats.vertices-old.stats.vertices,triangles:next.stats.triangles-old.stats.triangles,bytes:next.stats.geometryBytes-old.stats.geometryBytes},changedOutlineEdgeDirections:wallNormalChanged,limits:'CPU actual full city mesh and independent Three FrontSide ray intersections. No texture drawing, Level generation, browser, GPU, exact image acceptance or black-panel turning proof. Boundary/collision inputs and party-wall spans unchanged; thin appendage topology remains a separate data-quality issue.'};
for(const s of [old,next]){const geometries=new Set(),materials=new Set(),textures=new Set([s.tex]);s.root.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);if(m.map)textures.add(m.map);}}});for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();s.root.clear();}
globalThis.document=originalDocument;
await writeFile('docs/miquang-v2/S01-evidence/facade-normal-regression.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,changedOutlineEdgeDirections:wallNormalChanged.length},null,2));
