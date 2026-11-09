// Optional read-only cross-owner test: pass an explicit S05 source checkout.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {generateMiquangLevel} from '../src/level.js';
import {buildMiquangAnchors,buildMiquangVendorRouteOption} from '../src/miquang/city/anchors.js';
import {createMiquangWorldQueries} from '../src/miquang/city/queries.js';
import {inCarriageway} from '../src/street-space.js';
const streetRoot=process.argv[2];
if(!streetRoot)throw Error('Pass the S05 source root; no synthetic simulation fallback.');
const files=['src/miquang/city/anchors.js','src/miquang/city/routes.js','src/miquang/city/queries.js'];
const streetFiles=['src/miquang/street/index.js','src/miquang/street/routes.js','src/miquang/street/simulation.js'];
const hashes=async(root,paths)=>Object.fromEntries(await Promise.all(paths.map(async p=>[p,createHash('sha256').update(await readFile(resolve(root,p))).digest('hex')])));
const sources={city:await hashes('.',files),street:await hashes(streetRoot,streetFiles),streetCommit:execFileSync('git',['-C',streetRoot,'rev-parse','HEAD'],{encoding:'utf8'}).trim()};
const {createStreetSimulation,stepStreet,streetSnapshot}=await import(pathToFileURL(resolve(streetRoot,'src/miquang/street/index.js')).href);
const mode=process.argv[3]??'default';
const level=generateMiquangLevel(48271),anchors=buildMiquangAnchors(level),world=createMiquangWorldQueries(level);
if(mode!=='default')anchors.vendorRoute=buildMiquangVendorRouteOption(level,mode);
let staticSweptSamples=0,bridgeSamples=0,maxGrade=0;
for(let i=1;i<anchors.vendorRoute.length;i++){
 const a=anchors.vendorRoute[i-1],b=anchors.vendorRoute[i],len=Math.hypot(b.x-a.x,b.z-a.z),ux=(b.x-a.x)/len,uz=(b.z-a.z)/len,n=Math.ceil(len/.25);
 let previousHeight=level.heightAt(a.x,a.z);
 for(let j=0;j<=n;j++){
  const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n,p={x,z},front={x:x+ux*.9,z:z+uz*.9},rear={x:x-ux*.9,z:z-uz*.9};
  assert(world.canMove(p,p,{radius:.8})&&world.canMove(front,front,{radius:.35})&&world.canMove(rear,rear,{radius:.35}));assert(inCarriageway(x,z,-.5));
  const height=level.heightAt(x,z),grade=Math.abs(height-previousHeight)/(len/n);maxGrade=Math.max(maxGrade,grade);assert(grade<=.5);if(height>.35)bridgeSamples++;previousHeight=height;staticSweptSamples++;
 }
}
let state=createStreetSimulation({seed:7,routes:{vendor:anchors.vendorRoute,convoys:[]},anchors:{tourists:[]}}),maxSpeed=0,travelled=0,stalled=0,last=streetSnapshot(state).vendor,forwardEndAt=null,complete=false,fast=0;
const context=now=>({isHost:true,roundId:'citywide-vendor-cpu',now,phase:'explore',teamLives:3,actors:[],world});
state=stepStreet(state,0,context(0)).state;
for(let i=0;i<70000;i++){
 const r=stepStreet(state,.1,context(state.now+.1));assert(r.accepted,r.reason);state=r.state;
 const p=streetSnapshot(state).vendor,d=Math.hypot(p.x-last.x,p.z-last.z);travelled+=d;maxSpeed=Math.max(maxSpeed,p.speed);if(p.speed>=10)fast++;
 stalled=d<.0001?stalled+.1:0;
 assert(stalled<=5,`Blocked vendor at ${JSON.stringify({now:state.now,s:state.vendor.s,point:p})}`);
 if(state.vendor.dir<0&&forwardEndAt===null)forwardEndAt=state.now;
 if(forwardEndAt!==null&&state.vendor.dir>0){complete=true;break;}
 last=p;
}
assert(complete,'Complete both directions within bounded CPU run');assert(maxSpeed>=10);assert(travelled>state.routes.vendor.length*1.99);
assert.deepEqual(await hashes('.',files),sources.city,'No city source changed during run');assert.deepEqual(await hashes(streetRoot,streetFiles),sources.street,'No street source changed during run');
const report={pass:true,mode,sources,length:state.routes.vendor.length,points:anchors.vendorRoute.length,staticSweptSamples,bridgeSamples,maxGrade,slowWindows:state.routes.vendor.crossings,roundTripSimSeconds:state.now,forwardEndAt,maxSpeed,travelled,fastSeconds:fast*.1,limits:'CPU actual S05 simulation and S01 city colliders, no actors/convoys, no GPU. Not player interception, final station prop collision or physical-device proof. S05 owns crossing semantics/speed policy; these are derived slow windows, not surveyed OSM junction markers.'};
await writeFile(`docs/miquang-v2/S01-evidence/vendor-route-${mode}.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
