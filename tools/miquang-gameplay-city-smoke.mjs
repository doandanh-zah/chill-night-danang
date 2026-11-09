// Read-only CPU integration with actual city/module sources. No WebGL context.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {GameAuthority} from '../src/miquang/gameplay/authority.js';
import {economyAnchors} from '../src/miquang/gameplay/adapters.js';
import {createSectionValidators} from '../src/miquang/gameplay/validation.js';
import {MonsterAI} from '../src/monsterAI.js';
import {mulberry32} from '../src/rng.js';
const ownerRoot=process.env.MIQUANG_OWNER_ROOT;
const at=(owner,file)=>import(pathToFileURL(ownerRoot?resolve(ownerRoot,owner,file):resolve(process.cwd(),file)).href);
const [city,anchorAPI,queryAPI,economy,ritual,street,network]=await Promise.all([at('s01','src/level.js'),at('s01','src/miquang/city/anchors.js'),at('s01','src/miquang/city/queries.js'),at('s07','src/miquang/economy/index.js'),at('s08','src/miquang/ritual/state.js'),at('s05','src/miquang/street/index.js'),at('s03','src/miquang/network/index.js')]);
const seed=31415,level=city.generateMiquangLevel(seed),anchors=economyAnchors(anchorAPI.buildMiquangAnchors(level),street),world=queryAPI.createMiquangWorldQueries(level),playerIds=Array.from({length:8},(_,i)=>'p'+i);
const g=new GameAuthority({seed,roundId:'round-city-cpu',playerIds,anchors,modules:{economy,ritual,street},world});g.isHost=true;
const spawn=level.spawn??{x:level.center(level.spawnCell)[0],z:level.center(level.spawnCell)[1]};
for(const p of Object.values(g.run.players))Object.assign(p,{...spawn,yaw:0,pitch:0,flash:true,speed:0,poseSeq:0});
g.tick(0);const ai=new MonsterAI(level,mulberry32(seed),{anchors});
for(let i=0;i<1810;i++){g.tick(1/60);ai.update(1/60,Object.values(g.run.players),{now:g.now,phase:g.run.phase});}
assert.equal(ai.active,true);const snapshot=g.snapshot(),validators=createSectionValidators({anchors,playerIds,streetVersion:street.STREET_VERSION});
const checked=network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators});assert.equal(checked.accepted,true,checked.reason);
assert.equal(g.notifications.some(e=>e.kind==='street_tick_rejected'),false);
let convoyAttempts=0,convoySpawns=0,passingSnapshots=0,firstConvoy=null;
for(const route of anchors.convoyRoutes)for(let i=0;i<route.length;i+=4){
 const p=route[i];if(Math.hypot(p.x-route[0].x,p.z-route[0].z)<72||Math.hypot(p.x-route.at(-1).x,p.z-route.at(-1).z)<60)continue;
 let state=street.createStreetSimulation({seed,anchors,routes:{vendor:anchors.vendorRoute,convoys:anchors.convoyRoutes}});state.convoy.nextAt=0;
 const context=now=>({isHost:true,roundId:g.run.roundId,now,phase:'explore',teamLives:3,actors:[{id:'p0',x:p.x,z:p.z,alive:true}],world});
 const r=street.stepStreet(state,0,context(0));convoyAttempts++;
 if(r.events.some(e=>e.kind==='convoy_approach')){convoySpawns++;firstConvoy??={x:p.x,z:p.z,escape:world.escapeFor(p,route)};
  if(passingSnapshots===0){state=r.state;for(let j=1;j<=125;j++){const next=street.stepStreet(state,.05,context(j*.05));assert.equal(next.accepted,true,next.reason);state=next.state;
   if(state.convoy.state==='passing'){const publicRun={...snapshot,street:street.streetSnapshot(state)},checked=network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(publicRun),{sectionValidators:validators});assert.equal(checked.accepted,true,checked.reason);passingSnapshots++;}
  }}
 }
}
assert.ok(convoySpawns>0,'A verified sidewalk permits a real convoy');assert.ok(passingSnapshots>0,'Passing convoy projections including inactive riders validate');
console.log(JSON.stringify({pass:true,convoyAttempts,convoySpawns,passingSnapshots,firstConvoy,boundary:'actual source CPU only; no rendering or browser gameplay',seed,elapsed:g.now/1000,phase:g.run.phase,sharedLives:g.run.teamLives,ghost:ai.state,shops:anchors.shops.length,cash:anchors.cashSites.length,tourists:anchors.tourists.length,vendorRoute:anchors.vendorRoute.length,vendor:snapshot.street.vendor.state,snapshotBytes:Buffer.byteLength(JSON.stringify(snapshot)),legacyCityQuest:!!level.quest,legacyFuses:level.fuses.length},null,2));
