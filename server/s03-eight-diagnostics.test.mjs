import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createEightDiagnostics,createEightResourceCheck,createEightOwnershipTracking,eightCommandError} from '../tools/s03-eight-actual.mjs';
import {PLAN,releasedOwned} from '../tools/s03-eight-policy.mjs';

const secret='PRIVATE_TOKEN_DO_NOT_PERSIST',url='https://private.invalid/room?token='+secret;
const failure=()=>Object.assign(Error(url),{code:'ETIMEDOUT',signal:'SIGTERM',killed:true,stdout:Buffer.from(secret),stderr:url,cmd:url,spawnargs:[secret]});
function harness(){
 let clock=10000,stopped=false,fault,live=[{pid:10}],snapshotFailure,killFailure;
 const report={passed:false,actualGamesStarted:0,httpBytes:100,rtcBytes:20,maxRssBytes:0,minMemoryFreePercent:100,issues:[],cleanup:{}};
 const diagnostics=createEightDiagnostics(report,()=>clock-10000),calls=[];
 const owned={snapshot(){calls.push('snapshot');if(snapshotFailure){const e=snapshotFailure;snapshotFailure=undefined;throw e;}return live;},
  kill(){calls.push('kill');if(killFailure)throw killFailure;live=[];return[{pid:10}];}};
 const ownership=createEightOwnershipTracking({getOwned:()=>owned,report,diagnostics});
 let reject;const aborted=new Promise((_,r)=>reject=r);aborted.catch(()=>{});
 const phase=name=>{calls.push(name);if(fault===name)throw failure();};
 const command=async(name,args,options)=>{const label=name==='ps'?'ps-rss':'memory-pressure';phase(label);
  assert.deepEqual(options,{timeout:1000,maxBuffer:name==='ps'?2*1024**2:16384});assert.deepEqual(args,name==='ps'?['-axo','pid=,ppid=,rss=']:['-Q']);
  return{stdout:name==='ps'?(fault==='rss-parse'?'50 1 100':'10 1 100\n11 10 200'):(fault==='memory-parse'?secret:'System-wide memory free percentage: 40%')};};
 const killResource=code=>{report.resourceStop??={code,atMs:clock-10000};calls.push('stop:'+code);ownership.snapshot('pre-kill');ownership.kill('pre-kill');reject(Error(code));};
 const check=createEightResourceCheck({report,diagnostics,frozen:()=>phase('source'),verifyPin:async()=>phase('qa-pin'),command,browserServer:()=>({process:()=>({pid:10})}),
  ownershipSnapshot:ownership.snapshot,runnerRss:()=>fault==='numeric-policy'?NaN:1024,killResource,ended:()=>stopped,now:()=>clock});
 return{report,diagnostics,ownership,calls,check,aborted,setFault(value){fault=value;if(value==='ownership')snapshotFailure=failure();},
  advance(){clock+=6001;},stop(){stopped=true;},failSnapshot(){snapshotFailure=failure();},failKill(){killFailure=failure();},cleanupOwned(){live=[];killFailure=undefined;},
  release:()=>releasedOwned({attempted:true,tracked:true,ownershipError:ownership.error,survivors:ownership.snapshot('cleanup'),viteClosed:true})};
}

for(const injected of ['source','qa-pin','ps-rss','memory-pressure','ownership','rss-parse','numeric-policy','memory-parse']){
 test('resource failure injection: '+injected+' aborts without accepting Games or reusing a successful scalar',async()=>{
  const h=harness();await h.check();assert.equal(h.report.resourceStop,undefined);const previous=structuredClone(h.report.diagnostics.lastSuccessfulResource);
  assert.equal(previous.rssBytes,301*1024);assert.equal(previous.memoryFreePercent,40);
  h.advance();h.setFault(injected);const rejected=assert.rejects(h.aborted,/^Error: resource-observation-failed$/);await h.check();await rejected;
  assert.equal(h.report.diagnostics.firstResourceFailure.phase,injected==='memory-parse'?'memory-pressure':injected);
  assert.equal(h.report.diagnostics.firstResourceFailure.atMs,6001);assert.deepEqual(h.report.diagnostics.lastSuccessfulResource,previous);
  assert.equal(h.report.resourceStop.code,'resource-observation-failed');assert(h.calls.includes('kill'));
  assert.equal(h.report.passed,false);assert.equal(h.report.actualGamesStarted,0);assert.equal(h.report.after,undefined);
  assert.equal(h.release(),injected!=='ownership','Only sticky ownership failures block known-empty process release; run acceptance remains false for every abort.');
  const saved=JSON.stringify(h.report);assert(!saved.includes(secret));assert(!saved.includes('https://'));
  h.stop();const count=h.calls.length;await h.check();assert.equal(h.calls.length,count);
 });
}

test('both parallel commands label their own rejection; a late sibling cannot replace the first failure',async()=>{
 for(const first of ['ps-rss','memory-pressure']){
  let rejectPs,rejectPressure;const ps=new Promise((_,reject)=>rejectPs=reject),pressure=new Promise((_,reject)=>rejectPressure=reject);
  const report={issues:[],maxRssBytes:0,minMemoryFreePercent:100},d=createEightDiagnostics(report,()=>7),stops=[];
  const check=createEightResourceCheck({report,diagnostics:d,frozen(){},verifyPin(){},command:name=>name==='ps'?ps:pressure,browserServer:()=>null,
   runnerRss:()=>1,killResource:code=>stops.push(code),ended:()=>false,now:()=>10000});
  const pending=check();await Promise.resolve();await Promise.resolve();
  (first==='ps-rss'?rejectPs:rejectPressure)(failure());await pending;
  (first==='ps-rss'?rejectPressure:rejectPs)(Object.assign(Error(secret),{code:secret}));await Promise.resolve();await Promise.resolve();
  assert.equal(report.diagnostics.firstResourceFailure.phase,first);assert.equal(report.diagnostics.firstResourceFailure.code,'ETIMEDOUT');
  assert.equal(report.diagnostics.firstResourceFailure.timeoutMs,1000);assert.deepEqual(stops,['resource-observation-failed']);
  assert(!JSON.stringify(report).includes(secret));
 }
});

test('ownership errors retain site/order and remain sticky after successful snapshots and empty survivors',()=>{
 const h=harness();h.failSnapshot();assert.equal(h.ownership.snapshot('resource'),null);
 h.ownership.snapshot('cleanup');assert.equal(h.ownership.error,'ownership-snapshot-failed');
 h.failKill();h.ownership.kill('pre-kill');assert.equal(h.ownership.error,'owned-kill-failed');
 h.ownership.fail('launch-ownership-unconfirmed','launch-settlement',Error(secret));
 assert.equal(h.report.diagnostics.firstResourceFailure.phase,'ownership');assert.equal(h.report.diagnostics.firstResourceFailure.code,'ETIMEDOUT');
 assert.deepEqual(h.report.diagnostics.ownershipErrors.map(e=>[e.site,e.reason]),[['resource','ownership-snapshot-failed'],['pre-kill','owned-kill-failed'],['launch-settlement','launch-ownership-unconfirmed']]);
 assert(h.report.diagnostics.ownershipErrors.every(e=>e.atMs===0));h.cleanupOwned();assert.deepEqual(h.ownership.snapshot('cleanup'),[]);assert.equal(h.release(),false);
 // The original release policy still refuses unknown snapshots as well.
 assert.equal(releasedOwned({attempted:true,tracked:true,ownershipError:null,survivors:null,viteClosed:true}),false);
});

test('pre-kill ownership failure never replaces an earlier command cause or permits empty-survivor release',async()=>{
 const h=harness();h.setFault('ps-rss');h.failSnapshot();const rejected=assert.rejects(h.aborted,/resource-observation-failed/);
 await h.check();await rejected;assert.equal(h.report.diagnostics.firstResourceFailure.phase,'ps-rss');
 assert.equal(h.report.diagnostics.ownershipErrors[0].site,'pre-kill');assert.deepEqual(h.ownership.snapshot('cleanup'),[]);assert.equal(h.release(),false);
});

test('malformed pressure output preserves ownership-before-numeric-policy failure ordering',async()=>{
 const h=harness();h.setFault('memory-parse');h.failSnapshot();const rejected=assert.rejects(h.aborted,/resource-observation-failed/);
 await h.check();await rejected;assert.equal(h.report.diagnostics.firstResourceFailure.phase,'ownership');assert.equal(h.release(),false);
});

test('numeric resource thresholds retain their exact stop codes; diagnostics do not create a fallback',async()=>{
 for(const[key,value,code]of[['httpBytes',PLAN.httpStop,'http-stop'],['rtcBytes',PLAN.rtcStop,'rtc-stop'],['rss',PLAN.rssStop,'rss-stop'],['free',19,'memory-pressure']]){
  const report={httpBytes:1,rtcBytes:1,maxRssBytes:0,minMemoryFreePercent:100,issues:[]};if(['httpBytes','rtcBytes'].includes(key))report[key]=value;
  const stops=[],d=createEightDiagnostics(report,()=>2);
  const check=createEightResourceCheck({report,diagnostics:d,frozen(){},verifyPin(){},command:async name=>({stdout:name==='ps'?'':'memory free percentage: '+(key==='free'?value:40)+'%'}),
   browserServer:()=>null,runnerRss:()=>key==='rss'?value:1,killResource:code=>stops.push(code),ended:()=>false,now:()=>10000});
  await check();assert.deepEqual(stops,[code]);assert.equal(report.diagnostics.firstResourceFailure,null);assert.equal(report.diagnostics.lastSuccessfulResource.stop,code);
 }
});

test('sanitization uses exact allowlists and bounded metadata, ownership events and failed-request rows',()=>{
 const report={issues:[]},d=createEightDiagnostics(report,()=>Number.POSITIVE_INFINITY);
 const huge=Buffer.alloc(8*1024**2+10,65),error=Object.assign(failure(),{code:url,signal:secret,killed:secret,stdout:huge,stderr:url});
 assert.deepEqual(eightCommandError(error,999999),{code:'unrecognized',signal:null,killed:null,timeoutMs:null,stdoutBytes:8*1024**2,stderrBytes:Buffer.byteLength(url),outputBytesCapped:true});
 assert.equal(eightCommandError({code:2,stdout:'é'},1000).code,2);assert.equal(eightCommandError({stdout:'é'}).stdoutBytes,2);
 for(let i=0;i<1000;i++)d.ownershipFailure('cleanup','ownership-snapshot-failed',error);
 assert.equal(report.diagnostics.ownershipErrors.length,16);assert.equal(report.diagnostics.ownershipErrorsDropped,984);
 d.resourceFailure('source',error);d.resourceFailure('ownership',failure());assert.equal(report.diagnostics.firstResourceFailure.phase,'source');
 d.requestFailure(0,'title-ready-4','/assets/miquang/claude/street.glb','net::ERR_ABORTED');report.resourceStop={code:'http-stop',atMs:5};
 d.requestFailure(1,'observe-actual-game',url,'net::ERR_ABORTED '+secret);
 for(let i=0;i<1000;i++)d.requestFailure(1,'observe-actual-game','/assets/'+secret.repeat(100),url);
 assert.equal(report.issues.length,100);assert.equal(report.issues[0].guardAlreadyRecorded,false);assert.equal(report.issues[1].guardAlreadyRecorded,true);
 assert.equal(report.issues[0].errorCode,'net::ERR_ABORTED');assert.equal(report.issues[1].errorCode,'unrecognized');
 assert.equal(report.issues[1].assetPath,undefined);assert.equal(report.issues[2].assetPath,undefined);
 assert.equal(report.issues[0].atMs,Number.MAX_SAFE_INTEGER);const saved=JSON.stringify(report);
 assert(saved.length<25000);assert(!saved.includes(secret));assert(!saved.includes(url));assert(!saved.includes('AAAAAAAA'));
});

test('actual task expression leaves application phase intact for telemetry, including failed probes',async()=>{
 const source=readFileSync(new URL('../tools/s03-eight-actual.mjs',import.meta.url),'utf8');
 const task=source.slice(source.indexOf(' const task='),source.indexOf('\n const probe='));assert(task.startsWith(' const task='));
 const result=await vm.runInNewContext(`(async()=>{let stage='observe-actual-game';${task}
  await task(()=>1,1000,'observation',true);const afterSample=stage;
  try{await task(()=>{throw Error('probe')},1000,'observation',true);}catch{}
  const afterFailure=stage;await task(()=>1,1000,'post-resume');return[afterSample,afterFailure,stage];})()`,
  {bounded:p=>p,remaining:()=>1000,failure:new Promise(()=>{})});
 assert.deepEqual(Array.from(result),['observe-actual-game','observe-actual-game','post-resume']);
});
