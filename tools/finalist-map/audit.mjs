// Preparation only: read current V2 data; never move anchors or modify runtime.
import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {generateMiquangLevel} from '../../src/level.js';
import {CITY, MAP_VERSION, DRAGON_AXIS, bounds} from '../../src/geography.js';
import {buildingHeight} from '../../src/building-massing.js';
import {buildMiquangAnchors} from '../../src/miquang/city/anchors.js';
import {buildMiquangFuelAnchors} from '../../src/miquang/city/fuel.js';
import {createMiquangWorldQueries} from '../../src/miquang/city/queries.js';
import {createNavigator} from '../s02-coop-v2/tactics.mjs';

export const SEED=48271;
const out='docs/miquang-v2/finalist-map/evidence';
await mkdir(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const L=generateMiquangLevel(SEED), anchors=buildMiquangAnchors(L), fuel=buildMiquangFuelAnchors(L,anchors);
const world=createMiquangWorldQueries(L), nav=createNavigator(L,world);
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert(!L.night1,'Only Mì Quảng V2');
const files=['public/assets/data/danang-map.json','public/assets/data/danang-streets.json','src/level.js','src/city.js','src/world.js','src/geography.js','src/building-massing.js','src/miquang/city/anchors.js','src/miquang/city/queries.js'];
const sourceHashes=Object.fromEntries(await Promise.all(files.map(async p=>[p,hash(await readFile(p))])));
const peerDigest=level=>hash(JSON.stringify({kind:Array.from(level.kind),polyCell:Array.from(level.polyCell),colliders:level.colliders,solids:level.solids,anchors:buildMiquangAnchors(level)}));
const peerHashes=[peerDigest(L),peerDigest(generateMiquangLevel(SEED)),peerDigest(generateMiquangLevel(7))];
assert(peerHashes.every(h=>h===peerHashes[0]),'Static city/anchors must agree across peers and gameplay seeds');
const records=[];
function record(key,p,radius,role){
  const approach=p.approach??{x:p.x,z:p.z};
  assert(world.canMove(approach,p,{radius:.3}),`Approach blocked: ${key}`);
  const path=nav.path(L.spawn,approach);assert(path,`Disconnected: ${key}`);
  records.push({key,role,original:p,groundY:L.heightAt(p.x,p.z),surfaceY:L.visualHeightAt(p.x,p.z),
    clearanceBounds:{x0:p.x-radius,x1:p.x+radius,z0:p.z-radius,z1:p.z+radius},
    boundsMeaning:'Existing anchor clearance reservation, not measured prop mesh bounds; no vertical clearance promise.',
    approach,approachSurfaceY:L.visualHeightAt(approach.x,approach.z),pathFromSpawn:path.points});
}
for(const [name,list,r] of [['shops',anchors.shops,.65],['cashSites',anchors.cashSites,.35],['tourists',anchors.tourists,.5],['kitchenSites',anchors.kitchenSites,2],['safeRespawns',anchors.safeRespawns,1.3],['fuelSites',fuel,.5]])for(const p of list)record(p.id,p,r,name);
record('altar',anchors.altar,2,'altar');
const nearestBridge=target=>anchors.vendorRoute.reduce((a,b)=>Math.hypot(b.x-target,b.z-600)<Math.hypot(a.x-target,a.z-600)?b:a);
const specs=[
  ['spawn',L.spawn,[410,3,540]],
  ['mission-street',anchors.shops.find(p=>p.id==='ingredients-tran-phu').approach,[350,4,360]],
  ['west-bank',anchors.shops.find(p=>p.id==='water-bach-dang').approach,[800,5,480]],
  ['east-bank',anchors.shops.find(p=>p.id==='water-east').approach,[800,5,430]],
  ['bridge-west',nearestBridge(490),[800,12,600]],
  ['bridge-east',nearestBridge(1210),[800,12,600]],
  ['kitchen-west',anchors.kitchenSites[0],[430,4,660]],
  ['kitchen-east',anchors.kitchenSites[1],[1200,4,420]],
  ['altar',anchors.altar.approach,[800,12,600]],
];
const stations=specs.map(([id,p,lookAt])=>{
  let moveTo=null;
  for(let i=0;i<16;i++){
    const q={x:p.x+Math.cos(i*Math.PI/8)*4,z:p.z+Math.sin(i*Math.PI/8)*4};
    if(world.canMove(p,q,{radius:.3})){moveTo=q;break;}
  }
  assert(moveTo,`No four-metre movement sweep at ${id}`);
  return{id,x:p.x,z:p.z,from:[p.x,L.visualHeightAt(p.x,p.z)+1.62,p.z],lookAt,moveTo};
});
// A small set of detailed zones; every other playable street remains connected.
const zones=[
  {id:'Z1',name:'Xuất phát + quầy nước Bạch Đằng',bounds:{x0:420,x1:500,z0:440,z1:580},anchors:['water-bach-dang','cash-0-0','cash-0-1','cash-0-2']},
  {id:'Z2',name:'Phố nguyên liệu Trần Phú',bounds:{x0:330,x1:430,z0:310,z1:410},anchors:['ingredients-tran-phu']},
  {id:'Z3',name:'Quầy dụng cụ bờ tây',bounds:{x0:280,x1:360,z0:720,z1:810},anchors:['cookware-west']},
  {id:'Z4',name:'Chân cầu tây + bếp + bàn cúng',bounds:{x0:450,x1:530,z0:590,z1:700},anchors:['kitchen-0','altar']},
  {id:'Z5',name:'Chân cầu đông + quầy nước + bếp',bounds:{x0:1070,x1:1250,z0:380,z1:640},anchors:['water-east','kitchen-1']},
  {id:'Z6',name:'Quầy nguyên liệu bờ đông',bounds:{x0:1210,x1:1290,z0:760,z1:840},anchors:['ingredients-east']},
].map(z=>({...z,proposal:true,buildings:CITY.buildings.filter(b=>{const p=bounds(b.points);return p.x1>=z.bounds.x0&&p.x0<=z.bounds.x1&&p.z1>=z.bounds.z0&&p.z0<=z.bounds.z1;}).map(b=>({id:b.id,bounds:bounds(b.points),height:buildingHeight(b),heightBasis:b.id.startsWith('infill/')?'procedural baked estimate':b.height?'baked data height; not independently surveyed':'procedural estimate',procedural:b.id.startsWith('infill/')}))}));
const report={source,finalistBaseSha:null,ownershipTransfer:'pending group 3 confirmation',seed:SEED,mapVersion:MAP_VERSION,sourceHashes,
  playableBounds:{x0:0,z0:0,x1:L.size.x,z1:L.size.z},coordinateSystem:'metres; x east, z south, y up; use level.visualHeightAt for props, level.heightAt for authoritative bridge profile',
  cameraConvention:'All diagnostic cameras have pitch=0; lookAt supplies only the horizontal yaw target. No claim to actual player camera or production night lighting.',
  originalAnchors:anchors,fuel,records,zones,stations,bridge:{axis:DRAGON_AXIS,profile:'Existing source model + OSM fit; no geographic edit'},
  peerHashes,colliders:L.colliders.length,solidPolygons:L.solids.length,
  limits:'CPU paths use static Level before Game adds shop/station props. Reservation bounds are not prop AABBs. Not a full peer network test, full visual closure, actual Game traversal, or phone performance acceptance.'};
await writeFile(`${out}/survey.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({source,mapVersion:MAP_VERSION,anchors:records.length,stations:stations.length,peerHashes,colliders:L.colliders.length,solidPolygons:L.solids.length}));
