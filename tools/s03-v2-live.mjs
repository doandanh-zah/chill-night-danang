// Explicitly bounded public V2 protocol/media regression; never a Game renderer.
import {execFileSync} from 'node:child_process';
import {createServer as createVite} from 'vite';import {chromium} from 'playwright';
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';import {resolve,join} from 'node:path';
import {sourcePlan,freezeSource} from './s03-v2-source.mjs';
const target='https://chillnight-network-test-20261109.onrender.com',origin='http://127.0.0.1:5193';
const plan=sourcePlan(process.env.S03_SOURCE_ROOT,process.env.S03_EXPECTED_SOURCE_SHA,process.env.S03_NET_TRACE_SHA);
if(process.argv.includes('--prepare')){console.log(JSON.stringify({prepared:true,...plan,liveRun:false}));process.exit(0);}
if(process.env.S03_CPU_RELEASED!=='yes')throw Error('root-cpu-release-required');
const harnessCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
try{execFileSync('git',['diff','--exit-code','HEAD','--','tools/s03-v2-live.mjs','tools/s03-v2-source.mjs','tools/s03-v2-network.html'],{stdio:'pipe'});}catch{throw Error('harness-source-dirty');}
const faultOnly=process.argv.includes('--fault-only'),mediaOnly=process.argv.includes('--media-only');
const report={harnessCommit,mode:mediaOnly?'two-media-only':faultOnly?'controlled-delivery-only':'eight-data-plus-two-media',invokesGameClass:false,at:new Date().toISOString(),source:plan,target,scope:mediaOnly?'Two forced-TURN fake microphones and retry/privacy checks only; no Game scene or physical-device claim':faultOnly?'Two-peer controlled application-delivery backlog only; no Game scene or microphones':'Eight admitted peers / real domain projection and synthetic host poses-clock, then two forced-TURN fake mics; no Game rendering, physical devices, listening or complete cooking-loop claim',
 limits:{seconds:210,sampledCandidateBytes:24*1024*1024},checks:{},phases:[],errors:[],cleanup:[],providerEnvironmentRead:false,environmentBoundary:'Connector has no env-read capability. Verify effective readiness/CORS/auth/ICE; no secret retrieval or mutation.'};
let browser,vite,hard,meter,reading=false,stage='source-freeze',stopped=false;const allPages=[],active=[],leases=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const check=(yes,code)=>{if(!yes)throw Error(code);};
const wait=(p,fn,arg,timeout=30000)=>p.waitForFunction(fn,arg,{polling:100,timeout});
const local=resolve('raw/verification/s03-v2-'+Date.now());await mkdir(local,{recursive:true});
const redactError=e=>e?.name==='TimeoutError'?'stage-timeout':/^[a-z][a-z0-9-]{0,63}$/.test(e?.message||'')?e.message:'stage-failed';
async function meterBytes(){
 const sums=await Promise.all(active.map(p=>p.evaluate(async()=>{
  let total=0;for(const r of window.__pcs||[]){try{for(const s of (await r.pc.getStats()).values())if(s.type==='candidate-pair'){
   const v=r.pairs.get(s.id)||{sent:0,received:0};r.pairs.set(s.id,{sent:Math.max(v.sent,s.bytesSent||0),received:Math.max(v.received,s.bytesReceived||0)});
  }}catch{}for(const v of r.pairs.values())total+=v.sent+v.received;}return total;
 }).catch(()=>0)));
 const amount=sums.reduce((a,b)=>a+b,0)+(report.finishedPhaseCandidateBytes||0);report.sampledCandidateBytes=Math.max(report.sampledCandidateBytes||0,amount);
 if(report.sampledCandidateBytes>=report.limits.sampledCandidateBytes){report.volumeLimitReached=true;stopped=true;await browser?.close();throw Error('candidate-byte-limit');}
}
async function tab(){
 const c=await browser.newContext({permissions:['microphone']});
 await c.addInitScript(config=>{window.__s03Config=config;window.__pcs=[];const Original=RTCPeerConnection;
  window.RTCPeerConnection=class extends Original{constructor(...args){super(...args);window.__pcs.push({pc:this,pairs:new Map()});}};
 },{serviceUrl:target,gameplayVersion:plan.gameplayVersion,mapVersion:plan.mapVersion});
 const p=await c.newPage();allPages.push(p);active.push(p);p.on('pageerror',()=>report.errors.push({stage,code:'browser-page-error'}));
 await p.goto(origin+'/tools/s03-v2-network.html');await wait(p,()=>!!window.s03v2);return p;
}
async function open(p,code,media){const member=await p.evaluate(({code,media})=>s03v2.open(code,media),{code,media});leases.push({token:member.token,host:!code});return member.code;}
async function cleanPhase(){
 await meterBytes().catch(()=>{});report.finishedPhaseCandidateBytes=report.sampledCandidateBytes||0;
 for(const p of active){try{report.cleanup.push(await p.evaluate(()=>s03v2.close()));}catch{report.cleanup.push({fixtureUnavailable:true});}}
 const own=leases.splice(0);for(const lease of own.filter(x=>x.host)){
  let status=null,revoked=false;
  try{const r=await fetch(target+'/api/session',{method:'DELETE',headers:{Origin:origin,Authorization:'Bearer '+lease.token},signal:AbortSignal.timeout(5000)});status=r.status;
   const ice=await fetch(target+'/api/ice',{headers:{Origin:origin,Authorization:'Bearer '+lease.token},signal:AbortSignal.timeout(5000)});revoked=ice.status===401;
  }catch{}report.cleanup.push({ownHostLeaseDeleteStatus:status,oldLeaseRevoked:revoked});
 }
 for(const p of active.splice(0))await p.context().close().catch(()=>{});
}
async function transport(p){return p.evaluate(async()=>{const n=await s03v2.net.diagnostics();return{phase:n.phase,relayReady:n.relayReady,relayOnly:n.relayOnly,counters:n.counters,
 traces:n.transportTrace||[],lastFailure:n.lastTransportFailure||null,links:n.links.map(({localType,remoteType,relayProtocol,state,ice,bytesSent,bytesReceived})=>({localType,remoteType,relayProtocol,state,ice,bytesSent,bytesReceived}))};});}
try{
 const tree=await freezeSource(plan,local,await realpath('node_modules'));report.frozenSourceTree=true;
 const html=await readFile(new URL('./s03-v2-network.html',import.meta.url),'utf8');await mkdir(join(tree,'tools'),{recursive:true});await writeFile(join(tree,'tools/s03-v2-network.html'),html);
 vite=await createVite({configFile:false,root:tree,cacheDir:join(local,'vite-cache'),server:{host:'127.0.0.1',port:5193,strictPort:true,hmr:false},optimizeDeps:{include:['peerjs']},logLevel:'silent'});
 await vite.listen();
 browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-webgl','--disable-software-rasterizer','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling']});
 hard=setTimeout(()=>{report.timeLimitReached=true;stopped=true;browser.close();},report.limits.seconds*1000);
 meter=setInterval(async()=>{if(reading||stopped)return;reading=true;try{await meterBytes();}catch{}finally{reading=false;}},1000);
 if(process.argv.includes('--bootstrap-only')){stage='fixture-bootstrap';await tab();report.fixtureBootstrapped=true;report.passed=true;}else{
 stage='readiness';let preflightStatus=null;try{const r=await fetch(target+'/readyz',{headers:{Origin:origin},signal:AbortSignal.timeout(10000)});preflightStatus=r.status;let ready={};try{ready=await r.json();}catch{}
 report.preflight={status:r.status,exactCors:r.headers.get('access-control-allow-origin')===origin,ready:ready.ready===true,relayReady:ready.relayReady===true,mode:ready.mode||null};
 }catch{report.preflight={status:'pending-warmup-or-unavailable',clientWarmupWillDecide:true};}
 // A cold host may need the actual client's90s idempotent warmup below; fail
 // immediately only on explicit policy errors, never retry an allocating POST.
 check(![401,403,404,429].includes(preflightStatus),'readiness-policy-failed');
 if(!faultOnly&&!mediaOnly){
 stage='eight-admission';const host=await tab(),code=await open(host,null,false);
 report.ice=await host.evaluate(()=>s03v2.iceMetadata());check(report.ice.relayReady&&report.ice.relayPolicy==='relay','relay-not-configured');
 for(const body of [{network:'cnd-internet-1',gameplay:'gameplay-6-night1',mapVersion:plan.mapVersion},{network:'cnd-internet-1',gameplay:plan.gameplayVersion,mapVersion:'incompatible-map-fixture'}]){
  const response=await fetch(target+'/api/rooms/'+code+'/join',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(response.status===201){const m=await response.json();leases.push({token:m.token,host:false});}check(response.status===409,'old-version-admitted');
 }
 report.checks.oldGameplayAndMapRefused=true;
 const guests=[];for(let i=0;i<7;i++){const p=await tab();await open(p,code,false);guests.push(p);}
 await Promise.all(active.map(p=>wait(p,()=>s03v2.roster.length===8)));
 const ninth=await fetch(target+'/api/rooms/'+code+'/join',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({network:'cnd-internet-1',gameplay:plan.gameplayVersion,mapVersion:plan.mapVersion}),signal:AbortSignal.timeout(10000)});
 if(ninth.status===201){const m=await ninth.json();leases.push({token:m.token,host:false});}check(ninth.status===409,'ninth-admitted');report.checks.eightPeersAndNinthRefused=true;
 stage='v2-semantic-projection';const binding=await host.evaluate(()=>s03v2.setupRound());
 await Promise.all(guests.map(p=>p.evaluate(d=>s03v2.bindGuest(d),binding)));await host.evaluate(()=>s03v2.publish());stage='initial-projection';
 await Promise.all(guests.map(p=>wait(p,()=>s03v2.projection&&Object.keys(s03v2.projection.players).length===8)));
 stage='concurrent-cash-intents';const actors=[host,...guests],intent={roundId:binding.roundId,actionId:'concurrent-pickup',kind:'cash_pickup',cashSiteId:binding.cashSiteId,expectedRevision:binding.expectedRevision};
 await Promise.all(actors.map(p=>p.evaluate(a=>s03v2.sendAction(a),intent)));await Promise.all(actors.map(p=>wait(p,()=>s03v2.results.some(r=>r.actionId==='concurrent-pickup'))));
 const results=await Promise.all(actors.map(p=>p.evaluate(()=>s03v2.results.find(r=>r.actionId==='concurrent-pickup'))));
 const winner=results.findIndex(x=>x.accepted);check(winner>=0&&results.filter(x=>x.accepted).length===1,'cash-double-spend');
 const before=await host.evaluate(()=>s03v2.audit());check(before.walletTotal===5000&&before.teamLives===3,'invalid-authority-totals');
 stage='duplicate-cash-intent';await actors[winner].evaluate(a=>s03v2.sendAction(a),intent);await wait(actors[winner],()=>s03v2.results.filter(r=>r.actionId==='concurrent-pickup').length===2);
 check((await host.evaluate(()=>s03v2.audit())).walletTotal===5000,'replay-created-cash');
 stage='purchase-intent';const purchase=await host.evaluate(i=>s03v2.purchasePlan(i),winner);await actors[winner].evaluate(a=>s03v2.sendAction(a),purchase);
 await wait(actors[winner],()=>s03v2.results.some(r=>r.actionId==='one-real-purchase'));
 check(await actors[winner].evaluate(()=>s03v2.results.find(r=>r.actionId==='one-real-purchase').accepted),'real-purchase-refused');
 const bought=await host.evaluate(()=>s03v2.audit());check(bought.itemTotal===1&&bought.walletTotal>=0,'purchase-item-total');
 stage='purchase-projection';await Promise.all(guests.map(p=>wait(p,()=>Object.values(s03v2.projection.economy.inventories).flatMap(Object.values).reduce((a,b)=>a+b,0)===1)));
 stage='bad-action-rejections';const rejectsBefore=await host.evaluate(()=>s03v2.rejections.length);
 await guests[0].evaluate(a=>{s03v2.sendRaw({...a,actionId:'forged-actor',actorId:'spoof'});s03v2.sendRaw({...a,actionId:'old-round',roundId:'obsolete-fixture-round'});s03v2.sendRaw({...a,actionId:'bad-price',kind:'offer_water',touristId:'tourist-0',price:1.5});},intent);
 await wait(host,n=>s03v2.rejections.length>=n,rejectsBefore+3);
 check(JSON.stringify(await host.evaluate(()=>s03v2.audit()))===JSON.stringify(bought),'bad-packet-mutated-state');
 report.checks.newActionsSingleSpendInventoryAndBadPackets=true;
 stage='resume-and-stale-snapshots';const prior=await guests[0].evaluate(()=>s03v2.projection.revision);await guests[0].evaluate(()=>s03v2.net.hostConn.close());
 await wait(guests[0],n=>s03v2.statuses.some(s=>s.phase==='joined'&&s.resumed)&&s03v2.projection.revision>n,prior,20000);
 const rejectsGuest=await guests[0].evaluate(()=>s03v2.rejections.length);await host.evaluate(()=>s03v2.staleSnapshots(1));await wait(guests[0],n=>s03v2.rejections.length>=n,rejectsGuest+3);
 const data=await transport(host);check(data.links.length===7&&data.links.every(p=>p.localType==='relay'&&p.remoteType==='relay'),'data-not-forced-relay');
 report.checks.completeResumeAndStaleSnapshotRefusal=true;report.phases.push({phase:'eight-peer-data',peers:8,mediaPairs:0,purchaseItem:purchase.itemId,authority:await host.evaluate(()=>s03v2.audit()),hostTransport:data,guestTransport:await transport(guests[0])});
 await cleanPhase();
 }
 if(!mediaOnly){
 stage='two-peer-controlled-freeze-trace';
 const faultHost=await tab(),faultCode=await open(faultHost,null,false),faultGuest=await tab();await open(faultGuest,faultCode,false);
 await wait(faultHost,()=>s03v2.roster.length===2);const faultBinding=await faultHost.evaluate(()=>s03v2.setupRound());await faultGuest.evaluate(d=>s03v2.bindGuest(d),faultBinding);await faultHost.evaluate(()=>s03v2.publish());await wait(faultGuest,()=>!!s03v2.projection);
 let deliveryHold=null;await faultHost.evaluate(()=>s03v2.startSoak());await faultGuest.evaluate(()=>s03v2.holdIncoming());await sleep(9000);deliveryHold=await faultGuest.evaluate(()=>s03v2.releaseIncoming());
 await sleep(3500);const soakMessages=await faultHost.evaluate(()=>s03v2.stopSoak());await sleep(10000);
 const faultTrace=await transport(faultGuest).catch(()=>null);
 if(!faultOnly){check(faultTrace?.phase==='joined'&&faultTrace.counters.stateThrottled>0&&!faultTrace.traces.some(e=>e.reason==='packet-rate-limit'),'queued-state-disconnected');await faultHost.evaluate(()=>s03v2.terminalFixture());await wait(faultGuest,()=>s03v2.projection.phase==='lost'&&s03v2.projection.teamLives===0);report.checks.queuedStateThrottleAndFinalSnapshot=true;}
 report.phases.push({phase:'controlled-reliable-backlog',peers:2,microphones:0,injectedIncomingDeliveryHoldSeconds:9,deliveryHold,soakMessages,
  observedGuestRateRejection:!!faultTrace?.traces.some(e=>e.reason==='packet-rate-limit'),guestTransport:faultTrace,hostTransport:await transport(faultHost),
  boundary:'Deliberate owned-fixture application delivery hold under15Hz full snapshots +15Hz motion. A reproduced mechanism is not proof of the earlier S02 incident, whose guest trace was absent.'});
 await cleanPhase();
 }
 if(!faultOnly){
 stage='two-peer-fake-mic';const a=await tab(),voiceCode=await open(a,null,true),b=await tab();await open(b,voiceCode,true);
 await Promise.all([a,b].map(p=>wait(p,()=>s03v2.voice.remotes.size===1&&[...s03v2.voice.remotes.values()].every(r=>r.call.peerConnection?.connectionState==='connected'),null,45000)));
 for(const p of [a,b])await p.locator('#mic').click();
 await Promise.all([a,b].map(p=>wait(p,async()=>{const d=await s03v2.mediaDiagnostics();return d.length===1&&d[0].sent>0&&d[0].received>0;},null,25000)));
 const beforeMedia=await Promise.all([a,b].map(p=>p.evaluate(()=>s03v2.mediaDiagnostics())));await sleep(4000);
 const after=await Promise.all([a,b].map(p=>p.evaluate(()=>s03v2.mediaDiagnostics())));
 const media=after.map((rows,i)=>({pairs:rows.length,sentDelta:rows[0].sent-beforeMedia[i][0].sent,receivedDelta:rows[0].received-beforeMedia[i][0].received,localType:rows[0].localType,remoteType:rows[0].remoteType,relayProtocol:rows[0].relayProtocol}));
 check(media.every(r=>r.sentDelta>0&&r.receivedDelta>0&&r.localType==='relay'&&r.remoteType==='relay'),'voice-not-forced-relay');
 check(Object.values(await a.evaluate(()=>s03v2.privacyCheck())).every(Boolean),'voice-privacy-failed');check(await b.evaluate(()=>s03v2.deafenCheck()),'deafen-failed');check(await a.evaluate(()=>s03v2.replaceInput()),'input-replace-failed');
 await a.evaluate(()=>s03v2.retryVoice());await Promise.all([a,b].map(p=>wait(p,()=>s03v2.voice.remotes.size===1&&[...s03v2.voice.remotes.values()].every(r=>r.call.peerConnection?.connectionState==='connected'),null,25000)));
 await Promise.all([a,b].map(p=>wait(p,async()=>{const rows=await s03v2.mediaDiagnostics();return rows.length===1&&rows[0].sent>0&&rows[0].received>0&&rows[0].localType==='relay'&&rows[0].remoteType==='relay';},null,20000)));
 const postRetryMedia=await Promise.all([a,b].map(p=>p.evaluate(async()=>{const [r]=await s03v2.mediaDiagnostics();return{sent:r.sent,received:r.received,localType:r.localType,remoteType:r.remoteType,relayProtocol:r.relayProtocol};})));
 report.checks.twoPeerTurnMicMuteDeafenBackgroundReplaceRetry=true;report.checks.rtpAfterMediaRetry=true;report.phases.push({phase:'two-peer-fake-microphone',peers:2,voicePairs:1,media,postRetryMedia,transports:await Promise.all([a,b].map(transport))});
 }await meterBytes();check(report.errors.length===0,'browser-errors');report.passed=true;}
}catch(error){report.failure={stage,code:redactError(error)};report.failureDiagnostics=await Promise.all(active.map(p=>Promise.race([p.evaluate(()=>s03v2.summary()).catch(()=>({fixtureUnavailable:true})),sleep(5000).then(()=>({diagnosticTimeout:true}))])));report.failureTransports=await Promise.all(active.map(p=>Promise.race([transport(p).catch(()=>null),sleep(5000).then(()=>null)])));process.exitCode=1;}
finally{
 clearTimeout(hard);clearInterval(meter);await cleanPhase().catch(()=>{report.cleanupException=true;});await browser?.close();await vite?.close();
 report.rtcByteBoundary='Sampled aggregate RTCPeerConnection candidate-pair sent+received counters, both endpoints and retained closed pairs. Excludes HTTPS, may double count paths; not TURN invoice bytes or JSON serialization estimates.';
 report.completedAt=new Date().toISOString();await writeFile(join(local,'result.json'),JSON.stringify(report,null,2)+'\n');await mkdir('raw/verification',{recursive:true});await writeFile('raw/verification/s03-v2-live-latest.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
