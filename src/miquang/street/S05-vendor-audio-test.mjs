import assert from 'node:assert/strict';
import {createStreetSimulation,stepStreet,streetSnapshot,STREET_LIMITS} from './index.js';
// Only cue timing changed here; these fake roads do not establish city physics.
let s=createStreetSimulation({seed:7,routes:{vendor:[[0,0],[200,0],[400,0]],convoys:[[[0,20],[200,20]]]},anchors:{}});
const world={canMove:()=>true,lineOfSight:()=>true,escapeFor:()=>null},calls=[];
function tick(dt){const p=streetSnapshot(s).vendor;const r=stepStreet(s,dt,{isHost:true,roundId:'approved-A-cadence',now:s.now+dt,phase:'explore',teamLives:3,actors:[{id:'listener',x:p.x,z:p.z+5,alive:true}],world});assert(r.accepted,r.reason);s=r.state;calls.push(...r.events.filter(e=>e.kind==='vendor_call'));}
tick(0);for(let i=0;i<900;i++)tick(.05);
assert.equal(STREET_LIMITS.vendorCallSeconds,10);assert.equal(calls.length,3);
for(const e of calls)assert(Math.abs(e.expiresAt-e.at-10)<1e-8,'voice/caption TTL is full10s');
for(let i=1;i<calls.length;i++){assert(calls[i].at-calls[i-1].at>=20-1e-8,'host call cadence');assert(calls[i].at-calls[i-1].expiresAt>=10-1e-8,'quiet host interval');}
const count=calls.length;s={...s,vendor:{...s.vendor,state:'stopped',speed:0,stoppedUntil:s.now+30,callDue:s.now}};
for(let i=0;i<400;i++)tick(.05);assert.equal(calls.length,count,'stopped vendor emits no call');
console.log(JSON.stringify({pass:true,callTimes:calls.map(e=>e.at),cueSeconds:10,hostMinimumQuietSeconds:10,stoppedCalls:0,scope:'CPU cue cadence with fake roads/listener; native playback/view checks are separate'},null,2));
