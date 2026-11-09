// Explicit cross-owner read-only boundary test. No other worktree is modified.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {createStreetSimulation,stepStreet,streetSnapshot,createStreetView,STREET_LIMITS} from './index.js';
const cityRoot=process.argv[2];if(!cityRoot)throw Error('Pass the S01 source root explicitly; this is not a synthetic fallback');
const moduleAt=p=>import(pathToFileURL(resolve(cityRoot,p)).href);
const[{generateMiquangLevel},{buildMiquangAnchors},{createMiquangWorldQueries}]=await Promise.all([moduleAt('src/level.js'),moduleAt('src/miquang/city/anchors.js'),moduleAt('src/miquang/city/queries.js')]);
const level=generateMiquangLevel(7),anchors=buildMiquangAnchors(level);
const world=process.argv[4]?(await import(pathToFileURL(resolve(process.argv[4],'src/miquang/gameplay/adapters.js')).href)).collisionAuthority(level,anchors):createMiquangWorldQueries(level);
const make=()=>createStreetSimulation({seed:7,routes:{vendor:anchors.vendorRoute,convoys:anchors.convoyRoutes},anchors});
let state=make(),maxSpeed=0,distance=0,last=streetSnapshot(state).vendor;
const dt=.05,targetDistance=state.routes.vendor.length*2.1;
// A longer valid route needs more than the old fixed 125s. Allow the target
// distance at slow-window speed plus stop/turn headroom, with a hard 600s cap.
const durationBudget=Math.min(600,targetDistance/STREET_LIMITS.crossing+2*STREET_LIMITS.stopSeconds+10);
const maxSteps=Math.ceil(durationBudget/dt),endpointVisits=[];
let minVendorY=Infinity,maxVendorY=-Infinity,placedVendorFrames=0,createdActors=0,disposedActors=0;
const view=createStreetView({scene:{add(){}},heightAt:(x,z)=>level.heightAt(x,z),
  createActor:({kind})=>{createdActors++;return {root:{removeFromParent(){}},
    update(pose){assert(Number.isFinite(pose.y),'finite heightAt placement');assert.equal(pose.y,level.heightAt(pose.x,pose.z),'view must use actual level heightAt');if(kind==='vendor_rider'){placedVendorFrames++;minVendorY=Math.min(minVendorY,pose.y);maxVendorY=Math.max(maxVendorY,pose.y);}},
    dispose(){disposedActors++;}};}});
const context=(now,actors=[])=>({isHost:true,roundId:'actual-city-cpu',now,phase:'explore',teamLives:3,actors,world});
let r=stepStreet(state,0,context(0));assert(r.accepted,r.reason);state=r.state;
try{
  for(let i=0;i<maxSteps;i++){
    const oldDirection=state.vendor.dir;
    r=stepStreet(state,dt,context(state.now+dt));assert(r.accepted,r.reason);state=r.state;
    const snapshot=streetSnapshot(state),p=snapshot.vendor;
    maxSpeed=Math.max(maxSpeed,p.speed);distance+=Math.hypot(p.x-last.x,p.z-last.z);
    assert(world.canMove(p,p,{radius:.7}),'vendor centre remains clear');
    assert(world.canMove(last,p,{radius:.7}),'each movement remains swept-collision clear');
    assert(view.update(snapshot,dt,{position:{x:p.x,z:p.z}}),'actual route snapshot accepted by view');
    if(state.vendor.dir!==oldDirection){
      const endpoint=oldDirection===1?anchors.vendorRoute.at(-1):anchors.vendorRoute[0];
      assert(Math.hypot(p.x-endpoint.x,p.z-endpoint.z)<.01,'direction changes only at an actual endpoint');
      assert.equal(p.speed,0,'endpoint reversal brakes to rest');
      endpointVisits.push({end:oldDirection===1?'far':'start',at:state.now});
    }
    last=p;
    if(distance>=targetDistance&&endpointVisits.some(v=>v.end==='far')&&endpointVisits.some(v=>v.end==='start'))break;
  }
  assert(maxSpeed>=10,'real sampled route must allow a fast straight');
  assert(distance>=targetDistance,'real route must cover 2.1 lengths within the bounded time budget');
  assert(endpointVisits.some(v=>v.end==='far')&&endpointVisits.some(v=>v.end==='start'),'vendor must reach both endpoints, not just accumulate distance');
  assert(placedVendorFrames>0,'view must place the moving vendor');
  assert(minVendorY<=.35&&maxVendorY>.35,'selected bridge route must include ground and elevated heightAt placement');
}finally{view.dispose();}
assert.equal(disposedActors,createdActors,'heightAt view fixture releases every actor');
const route=anchors.convoyRoutes[0],middle=route[Math.floor(route.length/2)],actor={id:'a',x:middle.x,z:middle.z,alive:true};let hazard=make();const ev=[];
for(let i=0;i<2900;i++){r=stepStreet(hazard,.05,context(hazard.now+.05,[actor]));assert(r.accepted,r.reason);hazard=r.state;ev.push(...r.events);}
const lifeRequests=ev.filter(e=>e.kind==='life_loss_requested');assert(lifeRequests.length<=1,'one central life request per actual route wave');
const cityCommit=execFileSync('git',['-C',cityRoot,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),cityTrackedChanges=execFileSync('git',['-C',cityRoot,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim();
const worldAdapter=resolve(process.argv[4]??cityRoot,process.argv[4]?'src/miquang/gameplay/adapters.js':'src/miquang/city/queries.js');
const report={pass:true,testSHA256:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),cityCommit,cityTrackedChanges,worldAdapterSHA256:createHash('sha256').update(readFileSync(worldAdapter)).digest('hex'),citySourceRoot:resolve(cityRoot),worldSource:process.argv[4]?resolve(process.argv[4]):'S01 createMiquangWorldQueries',fixture:'S01 generated city and actual collision/road/escape callbacks; CPU only; no visual/GLB/network/phone proof',vendorPoints:anchors.vendorRoute.length,vendorRouteMetres:state.routes.vendor.length,slowWindows:state.routes.vendor.crossings,maxSpeed,travelledMetres:distance,targetDistance,elapsedSeconds:state.now,durationBudgetSeconds:durationBudget,endpointVisits,heightPlacement:{minVendorY,maxVendorY,placedVendorFrames,createdActors,disposedActors,fixture:"actual level.heightAt through S05 view; fake actor, no model/GPU"},convoyWarnings:ev.filter(e=>e.kind==='convoy_approach').length,convoyNearWarnings:ev.filter(e=>e.kind==='convoy_near').length,convoyCancelled:ev.filter(e=>e.kind==='convoy_cancelled').length,convoyLifeRequests:lifeRequests.length,escape:world.escapeFor(actor,route)};
if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
