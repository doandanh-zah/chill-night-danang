// Explicit cross-owner read-only boundary test. No other worktree is modified.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {createStreetSimulation,stepStreet,streetSnapshot} from './index.js';
const cityRoot=process.argv[2];if(!cityRoot)throw Error('Pass the S01 source root explicitly; this is not a synthetic fallback');
const moduleAt=p=>import(pathToFileURL(resolve(cityRoot,p)).href);
const[{generateMiquangLevel},{buildMiquangAnchors},{createMiquangWorldQueries}]=await Promise.all([moduleAt('src/level.js'),moduleAt('src/miquang/city/anchors.js'),moduleAt('src/miquang/city/queries.js')]);
const level=generateMiquangLevel(7),anchors=buildMiquangAnchors(level);
const world=process.argv[4]?(await import(pathToFileURL(resolve(process.argv[4],'src/miquang/gameplay/adapters.js')).href)).collisionAuthority(level,anchors):createMiquangWorldQueries(level);
const make=()=>createStreetSimulation({seed:7,routes:{vendor:anchors.vendorRoute,convoys:anchors.convoyRoutes},anchors});
let state=make(),maxSpeed=0,distance=0,last=streetSnapshot(state).vendor;
const context=(now,actors=[])=>({isHost:true,roundId:'actual-city-cpu',now,phase:'explore',teamLives:3,actors,world});
let r=stepStreet(state,0,context(0));assert(r.accepted,r.reason);state=r.state;
for(let i=0;i<2500;i++){r=stepStreet(state,.05,context(state.now+.05));assert(r.accepted,r.reason);state=r.state;const p=streetSnapshot(state).vendor;maxSpeed=Math.max(maxSpeed,p.speed);distance+=Math.hypot(p.x-last.x,p.z-last.z);assert(world.canMove(p,p,{radius:.7}));last=p;}
assert(maxSpeed>=10,'real sampled route must allow a fast straight');assert(distance>state.routes.vendor.length*2,'real route must complete both directions without wall deadlock');
const route=anchors.convoyRoutes[0],middle=route[Math.floor(route.length/2)],actor={id:'a',x:middle.x,z:middle.z,alive:true};let hazard=make();const ev=[];
for(let i=0;i<2900;i++){r=stepStreet(hazard,.05,context(hazard.now+.05,[actor]));assert(r.accepted,r.reason);hazard=r.state;ev.push(...r.events);}
const lifeRequests=ev.filter(e=>e.kind==='life_loss_requested');assert(lifeRequests.length<=1,'one central life request per actual route wave');
const cityCommit=execFileSync('git',['-C',cityRoot,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),cityTrackedChanges=execFileSync('git',['-C',cityRoot,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim();
const worldAdapter=resolve(process.argv[4]??cityRoot,process.argv[4]?'src/miquang/gameplay/adapters.js':'src/miquang/city/queries.js');
const report={pass:true,cityCommit,cityTrackedChanges,worldAdapterSHA256:createHash('sha256').update(readFileSync(worldAdapter)).digest('hex'),citySourceRoot:resolve(cityRoot),worldSource:process.argv[4]?resolve(process.argv[4]):'S01 createMiquangWorldQueries',fixture:'S01 generated city and actual collision/road/escape callbacks; CPU only; no visual/GLB/network/phone proof',vendorPoints:anchors.vendorRoute.length,vendorRouteMetres:state.routes.vendor.length,slowWindows:state.routes.vendor.crossings,maxSpeed,travelledMetres:distance,convoyWarnings:ev.filter(e=>e.kind==='convoy_approach').length,convoyNearWarnings:ev.filter(e=>e.kind==='convoy_near').length,convoyCancelled:ev.filter(e=>e.kind==='convoy_cancelled').length,convoyLifeRequests:lifeRequests.length,escape:world.escapeFor(actor,route)};
if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
