import assert from 'node:assert/strict';
import{readFile,writeFile,mkdir}from'node:fs/promises';
import{createHash}from'node:crypto';
import{generateMiquangLevel}from'../src/level.js';
import{CITY,inside,MAP_VERSION}from'../src/geography.js';
import{buildMiquangAnchors}from'../src/miquang/city/anchors.js';
import{cleanBuildingRing}from'../src/miquang/city/rings.js';
import{GeoBuilder}from'../src/world.js';
import{exposedBuildingEdges}from'../src/building-massing.js';
import{inCarriageway}from'../src/street-space.js';
import{createMiquangWorldQueries}from'../src/miquang/city/queries.js';
import{compactRoadSamples,smoothRoadSamples}from'../src/miquang/city/routes.js';
import{partySpawnOffset}from'../src/config.js';
const out='docs/miquang-v2/S01-evidence';await mkdir(out,{recursive:true});
const hash=x=>createHash('sha256').update(x).digest('hex');
const mapText=await readFile('public/assets/data/danang-map.json','utf8'),streetText=await readFile('public/assets/data/danang-streets.json','utf8');
const map=JSON.parse(mapText),streets=JSON.parse(streetText),{layoutSha256,...body}=streets;
assert.equal(streets.sourceSha256,map.sourceSha256);assert.equal(hash(JSON.stringify(body)),layoutSha256);assert(MAP_VERSION.startsWith('danang-6-miquang-city-'));
const area=p=>Math.abs(p.slice(1).reduce((s,b,i)=>s+p[i][0]*b[1]-b[0]*p[i][1],0)/2);
let removedVertices=0,maxAreaChange=0;
for(const [i,b]of [...streets.buildings,...streets.infill].entries()){
 const clean=CITY.buildings[i];assert.equal(clean.id,b.id);assert(clean.points.length>=4);assert.deepEqual(clean.points[0],clean.points.at(-1));assert(clean.points.flat().every(Number.isFinite));
 const delta=Math.abs(area(b.points)-area(clean.points));maxAreaChange=Math.max(maxAreaChange,delta);assert(delta<1,`Boundary cleanup area drift ${b.id}: ${delta}`);
 removedVertices+=b.points.length-clean.points.length;
 if(clean.frontage)assert(clean.frontage.edge>=0&&clean.frontage.edge<clean.points.length-1);
}
const spike=[[0,0],[4,0],[8,0],[5,0],[4,0],[4,4],[0,4],[0,0]],clean=cleanBuildingRing(spike);
assert.equal(area(spike),area(clean));assert(!clean.some(([x])=>x>4));
const square=[[0,0],[4,0],[4,4],[0,4],[0,0]],walls=exposedBuildingEdges([{id:'one',points:square,height:10},{id:'same-side',points:square,height:10}]);assert.equal(walls.get('one').length,4,'Same-side outlines retain exterior skin');
const next=[[4,0],[8,0],[8,4],[4,4],[4,0]],party=exposedBuildingEdges([{id:'one',points:square,height:10},{id:'adjacent',points:next,height:10}]);assert.equal(party.get('one').length,3,'Opposite interiors hide only actual party wall');
const g=new GeoBuilder();g.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,-1],[[0,0],[1,0],[1,1],[0,1]]);assert.deepEqual(g.idx,[0,2,1,0,3,2]);
const line=Array.from({length:41},(_,i)=>({id:`line-${i}`,x:i*4,z:0}));
assert.deepEqual(compactRoadSamples(line).map(p=>p.x),[0,64,128,160]);
const turn=[{x:0,z:0},{x:4,z:0},{x:8,z:0},{x:4,z:0},{x:4,z:4}];
assert.deepEqual(compactRoadSamples(turn),[turn[0],turn[2],turn[3],turn[4]],'Keep reversal and bend, not just endpoints');
const corner=[{x:0,z:0},{x:4,z:0},{x:8,z:0},{x:8,z:4},{x:8,z:8}];
assert.deepEqual(smoothRoadSamples(corner,()=>true),[corner[0],corner[4]],'May smooth only when swept callback approves');
assert.deepEqual(smoothRoadSamples(corner,(a,b)=>a.x===b.x||a.z===b.z),[corner[0],corner[2],corner[4]],'A blocked shortcut retains the safe corner');
const L=generateMiquangLevel(48271),a=buildMiquangAnchors(L),other=buildMiquangAnchors(generateMiquangLevel(7));assert.deepEqual(a,other,'Stable city, seeded gameplay stays separate');
assert(!L.night1);assert.equal(L.fuses.length,0);assert.equal(L.drops.length,0);assert(!L.props.some(p=>p.type.startsWith('night1-')||p.type==='quest-container'));
const dist=L.bfs(L.spawnCell),clearPoint=(p,r=.3)=>{const q={x:p.x,z:p.z};L.collide(q,r);assert(Math.hypot(q.x-p.x,q.z-p.z)<.001,`Collision ${JSON.stringify(p)}`);assert(!L.solidAt(p.x,p.z));assert(dist[L.openCellAt(p.x,p.z)]<1e9,`Unreachable ${JSON.stringify(p)}`);};
const all=[...a.shops,...a.cashSites,...a.tourists,...a.kitchenSites,...a.safeRespawns];assert.equal(new Set(all.map(p=>p.id)).size,all.length);assert.equal(new Set(a.cashSites.map(p=>`${p.x},${p.z}`)).size,a.cashSites.length);
for(const p of all){clearPoint(p);assert(!inCarriageway(p.x,p.z,.35));if(p.approach)clearPoint(p.approach);}
let partySamples=0,setupSamples=0,riderSamples=0;
for(const s of a.safeRespawns)for(let id=0;id<8;id++){const offset=partySpawnOffset(id);clearPoint({x:s.x+offset.x,z:s.z+offset.z});partySamples++;}
for(const s of [...a.kitchenSites,a.altar])for(let dx=-2;dx<=2;dx+=.5)for(let dz=-2;dz<=2;dz+=.5){clearPoint({x:s.x+dx,z:s.z+dz},.35);assert(!inCarriageway(s.x+dx,s.z+dz,.35));setupSamples++;}
clearPoint(a.altar.approach);assert(a.altar.x>470&&a.altar.x<530&&a.altar.z>610&&a.altar.z<680,'Apron before west Dragon Bridge, not an alley/traffic/river');
let vendorMetres=0,bridgeSamples=0,maxVendorGrade=0;
assert(a.vendorRoute.length<=512,'S05 point budget');
for(const route of [a.vendorRoute,...a.convoyRoutes])for(let i=1;i<route.length;i++){
 const p=route[i-1],q=route[i],len=Math.hypot(q.x-p.x,q.z-p.z),ux=(q.x-p.x)/len,uz=(q.z-p.z)/len;assert(len<=(route===a.vendorRoute?64.01:4.01),'Bounded edges; every interior sample still checked');
 if(route===a.vendorRoute)vendorMetres+=len;
 let previousHeight=L.heightAt(p.x,p.z);
 for(let t=0;t<=len;t+=.25){const x=p.x+ux*t,z=p.z+uz*t;clearPoint({x,z},.8);clearPoint({x:x+ux*.9,z:z+uz*.9},.35);clearPoint({x:x-ux*.9,z:z-uz*.9},.35);assert(inCarriageway(x,z,-.5));riderSamples++;
  if(route===a.vendorRoute){const h=L.heightAt(x,z),grade=Math.abs(h-previousHeight)/.25;maxVendorGrade=Math.max(maxVendorGrade,grade);assert(grade<=.5,'No vertical jump onto/off bridge');if(h>.35)bridgeSamples++;previousHeight=h;}
 }
}
assert(vendorMetres>700&&vendorMetres<850&&bridgeSamples>2000,'Selected compact vendor route crosses actual bridge');
const vendorBounds={x0:Math.min(...a.vendorRoute.map(p=>p.x)),x1:Math.max(...a.vendorRoute.map(p=>p.x)),z0:Math.min(...a.vendorRoute.map(p=>p.z)),z1:Math.max(...a.vendorRoute.map(p=>p.z))};
assert(vendorBounds.x0<500&&vendorBounds.x1>1200,'Selected route reaches both bridge approaches');
assert(a.shops.some(p=>p.x<500)&&a.shops.some(p=>p.x>1100));
const queries=createMiquangWorldQueries(L);
assert(queries.canMove(a.altar.approach,a.altar));assert(!queries.canMove({x:800,z:800},{x:801,z:801}));assert(!queries.canMove({x:NaN,z:0},a.altar));
let escapes=0;for(const route of a.convoyRoutes)for(let i=0;i<route.length;i+=12){const p=route[i],escape=queries.escapeFor(p,route);if(escape){assert(Math.hypot(escape.x-p.x,escape.z-p.z)<=8.001);assert(!inCarriageway(escape.x,escape.z,.35));assert(queries.canMove(p,escape));escapes++;}}
assert(escapes>0,'Convoys have actual nearby reachable sidewalk exits');
const report={pass:true,mapVersion:MAP_VERSION,mapFileSha256:hash(mapText),streetsFileSha256:hash(streetText),pairedSource:map.sourceSha256,layoutSha256,buildings:CITY.buildings.length,removedVertices,maxAreaChange,partySamples,setupSamples,riderSamples,vendorMetres,vendorBounds,bridgeSamples,maxVendorGrade,verifiedSidewalkEscapes:escapes,routePointCounts:[a.vendorRoute.length,...a.convoyRoutes.map(p=>p.length)],anchors:a,limits:'CPU collider/rider envelope verification, no moving gameplay/AI or selected-asset/device proof. Routes are open polylines; reverse/brake at endpoints, never connect last to first through buildings.'};
await writeFile(`${out}/cpu.json`,JSON.stringify(report,null,2));console.log(JSON.stringify({...report,anchors:undefined},null,2));
