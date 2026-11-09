import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import {createStreetMotionTracker,validateGameRun,validateBootMetrics} from './miquang-game-metrics.mjs';
const streetModule=process.env.S04_STREET_MODULE?pathToFileURL(process.env.S04_STREET_MODULE):new URL('../../src/miquang/street/index.js',import.meta.url);

const snapshot=()=>({active:true,now:0,vendor:{id:'vendor',x:0,z:0},tourists:[{id:'visitor',x:5,z:1}],convoy:{riders:[]}});
test('raw progress/missing or unidentified coordinates fail before poisoning motion',()=>{
  const tracker=createStreetMotionTracker(),s=snapshot();tracker.sample(s);
  const raw={...s,vendor:{id:'vendor',s:4,dir:1}};
  assert.throws(()=>tracker.sample(raw),/finite x\/z/);assert.equal(tracker.snapshot().distance,0);
  assert.throws(()=>tracker.sample({...s,vendor:{x:1,z:0}}),/Unidentified/);
  assert.throws(()=>tracker.sample({...s,tourists:[{id:'visitor',x:NaN,z:0}]}),/finite x\/z/);
  tracker.sample({...s,vendor:{id:'vendor',x:2,z:0}});assert.equal(tracker.snapshot().distance,2);
});
test('typed stable keys ignore ordering, reject duplicates and avoid counting inactive gaps',()=>{
  const tracker=createStreetMotionTracker(),s=snapshot();tracker.sample(s);
  tracker.sample({...s,tourists:[{id:'visitor',x:6,z:1}]});assert.equal(tracker.snapshot().distance,1);
  assert.throws(()=>tracker.sample({...s,tourists:[s.tourists[0],s.tourists[0]]}),/Duplicate/);
  tracker.sample({...s,tourists:[]});tracker.sample({...s,tourists:[{id:'visitor',x:100,z:100}]});assert.equal(tracker.snapshot().distance,1);
  assert.deepEqual(tracker.snapshot().actorIds,['tourist:visitor','vendor:vendor']);
});

function runFixture(gpu=false){
  const config={quality:'low',torches:1,measuredTicks:2,dt:1/60};
  const rows=Array.from({length:2},(_,i)=>({step:i,updateMs:1,fixtureMs:0,cullMs:1,renderSubmitMs:1,syncMs:1,totalMs:4,calls:1,triangles:2,rafIntervalMs:i?16.7:null,elapsed:31+(i+1)/60,lives:3,aiState:'wander',torches:1,gpuMs:gpu?2:null}));
  return {config,run:{rows,roundLoadMs:1,fixtureCompileMs:1,wallMs:2,distance:2,compile:[1,1],ai:{updates:2,distance:1,activeDistance:1,measuredUpdates:2,measuredDistance:1,measuredActiveDistance:1},street:{distance:2,samples:2,revision:2,actorIds:['vendor:v'],coordinateSource:'modules.street.streetSnapshot(run.street)'},measuredStart:{elapsed:31,streetRevision:0},end:{elapsed:31+2/60,phase:'explore'},environment:{renderer:'CPU fixture identity',vendor:'CPU fixture',gpuTimerAvailable:gpu,disjointSamples:0,canvas:[750,525],dpr:.75,quality:'low',programs:1,passes:2,memory:{geometries:1,textures:1}},path:[[0,0,0],[1,0,0]],glError:0,errors:[]}};
}
test('old NaN/null street guard cannot accept a measured run',()=>{
  const {run,config}=runFixture();assert(validateGameRun(run,config));
  run.street.distance=NaN;assert.equal(run.street.distance<=0,false,'reproduces the original fail-open condition');assert.throws(()=>validateGameRun(run,config),/street.distance/);
  run.street.distance=null;assert.throws(()=>validateGameRun(run,config),/street.distance/);
});
test('all CPU/time/frame/native-GPU metrics require finite values and complete actual intervals',()=>{
  for(const key of ['updateMs','fixtureMs','cullMs','renderSubmitMs','syncMs','totalMs','calls','triangles','elapsed']){
    const {run,config}=runFixture();run.rows[0][key]=NaN;assert.throws(()=>validateGameRun(run,config),/Nonfinite/);
  }
  for(const key of ['roundLoadMs','fixtureCompileMs','wallMs']){const {run,config}=runFixture();run[key]=Infinity;assert.throws(()=>validateGameRun(run,config),/Nonfinite/);}
  const {run,config}=runFixture(true);assert(validateGameRun(run,config));run.rows[0].gpuMs=null;assert.throws(()=>validateGameRun(run,config),/nativeGpuMs/);
  run.rows[0].gpuMs=NaN;assert.throws(()=>validateGameRun(run,config),/gpuMs/);run.rows[0].gpuMs=2;run.environment.disjointSamples=1;assert.throws(()=>validateGameRun(run,config),/Disjoint/);
  const incomplete=runFixture();incomplete.run.end.elapsed=35;assert.throws(()=>validateGameRun(incomplete.run,incomplete.config),/interval/);
});
test('boot/resource timing rejects nonfinite values',()=>{
  assert(validateBootMetrics({bootMs:1,resources:[{duration:1,transferSize:0,decodedBodySize:50}]}));
  assert.throws(()=>validateBootMetrics({bootMs:NaN,resources:[]}),/bootMs/);
  assert.throws(()=>validateBootMetrics({bootMs:1,resources:[{duration:Infinity,transferSize:0,decodedBodySize:0}]}),/duration/);
});
test('actual S05 reducer sequence projects finite vendor coordinates and reproduces old raw-state NaN',{
  skip:existsSync(streetModule)?false:'S05 dependency is absent in this standalone owner branch; integrated checkout resolves it automatically',
},async()=>{
  const {createStreetSimulation,stepStreet,streetSnapshot}=await import(streetModule.href);
  const routes={vendor:[{x:0,z:0},{x:100,z:0,crossing:true},{x:200,z:0,crossing:true},{x:300,z:0,crossing:true},{x:400,z:0}],convoys:[[[0,20],[100,20],[200,20],[300,20]]]};
  let state=createStreetSimulation({seed:7,routes,anchors:{tourists:[{id:'visitor',x:150,z:5}]}}),lastRaw,oldDistance=0;
  const tracker=createStreetMotionTracker();
  for(let i=0;i<2340;i++){
    const result=stepStreet(state,1/60,{isHost:true,roundId:'s04-cpu-sequence',now:state.now+1/60,phase:'explore',teamLives:3,actors:[],world:{canMove:()=>true,lineOfSight:()=>true,escapeFor:a=>({x:a.x,z:25,reachable:true})}});
    assert(result.accepted,result.reason);state=result.state;
    if(lastRaw)oldDistance+=Math.hypot(state.vendor.x-lastRaw[0],state.vendor.z-lastRaw[1]);lastRaw=[state.vendor.x,state.vendor.z];
    assert(Number.isFinite(tracker.sample(streetSnapshot(state))));
  }
  assert(Number.isNaN(oldDistance));assert.equal(oldDistance<=0,false);
  assert.throws(()=>tracker.sample(state),/finite x\/z/);
  const proof=tracker.snapshot();assert(proof.distance>0);assert.equal(proof.samples,2340);assert(proof.actorIds.some(id=>id.startsWith('vendor:')));
  console.log(JSON.stringify({proof:'CPU actual S05 reducer; fixture straight roads/authority callbacks, no GPU/Game win',...proof,oldRawDistanceWasNaN:true,oldGuardFailedOpen:true}));
});
