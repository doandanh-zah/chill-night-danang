import test from 'node:test';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {PLAN,requireEightGrant,parseProcessTree,resourceStop,meshReady,assessEight,releasedOwned} from '../tools/s03-eight-policy.mjs';
function evidence(){
 const ids=Array.from({length:8},(_,i)=>'peer-hash-'+i),path=peer=>({peer,state:'connected',policy:'relay',local:'relay',remote:'relay',sent:20,received:30});
 const before=ids.map((id,i)=>({id,round:'round-hash',roster:ids,sameGame:true,sameRound:true,sameIdentity:true,destroyed:false,closed:false,finished:false,visible:true,micLive:true,playbackBlocked:false,
  ingame:true,hudVisible:true,hudClock:'00:04',renderSettings:{quality:'low',fps:30,width:480,height:300},
  data:(i?[ids[0]]:ids.slice(1)).map(path),audio:ids.filter(x=>x!==id).map(path),revision:10,seconds:4,frames:120,ledger:[],trace:[],faultCount:0,validStarts:0,readyPeers:[],resumedPeers:[],link:i?1:0,admitted:true,
  captureCount:0,faceStarts:0,faceActive:false,audioReady:true}));
 const after=structuredClone(before);for(const r of after){r.revision=30;r.seconds=10;r.frames=300;r.hudClock='00:10';for(const a of r.audio){a.sent+=10;a.received+=10;}}
 Object.assign(after[1],{faultCount:1,validStarts:1,link:2,trace:[{reason:'data-recovery-started'},{reason:'data-admitted',resumed:true}]});after[0].readyPeers=[ids[1]];after[0].resumedPeers=[ids[1]];
 return{before,after,fault:{index:1,count:1},scope:'resume',relayMode:'required-relay'};
}
test('eight actual rows, all seven unique audio peers and data topology are required; no2+6 substitution',()=>{
 const e=evidence();assert(meshReady(e.before));assert(assessEight(e).passed);
 for(const mutate of[e=>e.after.splice(2),e=>{e.after[7].sameGame=false;},e=>{e.after[4].audio[0].peer='unadmitted';},e=>{e.after[3].data[0].peer='other-host';},e=>{e.after[6].micLive=false;},e=>{e.after[5].audio.pop();},e=>{e.after[2].playbackBlocked=true;}]){const r=evidence();mutate(r);assert(!assessEight(r).passed,mutate.toString());}
});
test('selected direct paths pass only observe mode; all56 endpoint deltas and rendered clocks required',()=>{
 const e=evidence();for(const r of[...e.before,...e.after])for(const p of[...r.audio,...r.data]){p.policy='all';p.local=p.remote='host';}
 assert(!assessEight(e).passed);e.relayMode='observe';assert(assessEight(e).passed);
 for(const mutate of[e=>{e.after[7].audio[0].sent=e.before[7].audio[0].sent;},e=>{e.after[3].frames=e.before[3].frames;},e=>{e.after[4].revision=10;},e=>{e.after[1].seconds=5;},e=>{e.after[2].hudClock='00:04';},e=>{e.after[4].renderSettings.quality='high';}]){const r=evidence();mutate(r);assert(!assessEight(r).passed);}
});
test('rejects missing admission/start/ready, double fault, rewritten ledger and version reject',()=>{
 for(const mutate of[e=>{e.after[1].validStarts=0;},e=>{e.after[0].readyPeers=[];},e=>{e.after[1].admitted=false;},e=>{e.after[1].trace=[];},e=>{e.fault.count=2;},e=>{e.after[2].faultCount=1;},e=>{e.after[2].ledger=[{event:'invented'}];},e=>{e.after[1].rejects=1;},e=>{e.after[7].trace.push({reason:'remote-bye'});}]){const r=evidence();mutate(r);assert(!assessEight(r).passed,mutate.toString());}
 assert.equal(assessEight(evidence()).history,'not-exercised');
});
test('process RSS sums owned browser descendants only; resource observations fail closed',()=>{
 assert.equal(parseProcessTree('10 1 100\n11 10 200\n12 11 300\n50 1 9999',10),600*1024);assert.throws(()=>parseProcessTree('50 1 100',10));
 assert.equal(parseProcessTree('10 1 100\n11 10 200\n20 1 300\n50 1 9999',10,[20]),600*1024);
 const ok={httpBytes:1,rtcBytes:1,rssBytes:1,memoryFreePercent:60};assert.equal(resourceStop(ok),null);
 for(const[key,value,code]of[['httpBytes',PLAN.httpStop,'http-stop'],['rtcBytes',PLAN.rtcStop,'rtc-stop'],['rssBytes',PLAN.rssStop,'rss-stop'],['memoryFreePercent',19,'memory-pressure']])assert.equal(resourceStop({...ok,[key]:value}),code);
 assert.throws(()=>resourceStop({...ok,memoryFreePercent:NaN}));
});
test('parent exit alone never releases GPU ownership; children or unknown snapshots require cleanup',()=>{
 const ok={attempted:true,tracked:true,ownershipError:null,survivors:[],viteClosed:true};assert(releasedOwned(ok));
 for(const change of[{survivors:[{pid:123,ppid:1}]},{survivors:null},{tracked:false},{ownershipError:'ps-timeout'},{viteClosed:false}])assert(!releasedOwned({...ok,...change}));
});
test('exact-source scope/SSD gates and prepare refuse native work without reviewed grant',()=>{
 const base='/Volumes/ChillNightDev/test',ref='a'.repeat(40),env={S03_EIGHT_SOURCE_REF:ref,S03_EIGHT_GPU_GRANT:ref,S03_EIGHT_SCOPE:'resume',S03_EIGHT_RELAY_MODE:'observe',
  S03_EIGHT_SOURCE_ROOT:base,S03_EIGHT_FIXTURE_PLAN:base+'/fixture.json',S03_EIGHT_FIXTURE_SHA256:'b'.repeat(64),S03_EIGHT_QA_BUILD:base+'/qa-build.json',S03_EIGHT_QA_SHA256:'d'.repeat(64),S03_EIGHT_OUT:base+'/output',TMPDIR:base+'/tmp'};
 assert.equal(requireEightGrant(env),ref);assert.throws(()=>requireEightGrant({}));assert.throws(()=>requireEightGrant({...env,S03_EIGHT_GPU_GRANT:'c'.repeat(40)}));
 assert.throws(()=>requireEightGrant({...env,S03_EIGHT_SCOPE:'resume-history'}));assert.throws(()=>requireEightGrant({...env,TMPDIR:'/tmp'}));
 assert.throws(()=>requireEightGrant({...env,S03_EIGHT_QA_BUILD:undefined}));
 const tool=new URL('../tools/s03-eight-actual.mjs',import.meta.url).pathname;
 const r=spawnSync(process.execPath,[tool,'--prepare'],{env:{PATH:process.env.PATH},encoding:'utf8',timeout:5000});assert.equal(r.status,0,r.stderr);
 const p=JSON.parse(r.stdout);assert(p.prepared);assert.equal(p.gpuLaunched,false);assert.equal(p.httpSent,false);assert.equal(p.serversStarted,false);assert.equal(p.plan.actualGames,8);assert.equal(p.plan.protocolOnlyParticipants,0);
 const noGrant=spawnSync(process.execPath,[tool,'--run'],{env:{PATH:process.env.PATH},encoding:'utf8',timeout:5000});assert.equal(noGrant.status,1);assert.match(noGrant.stderr,/Fresh exact-source/);
});
