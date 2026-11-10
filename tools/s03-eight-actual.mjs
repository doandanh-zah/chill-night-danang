// --prepare/default is CPU-only; no browser/Vite import, HTTP or listener.
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {PLAN,requireEightGrant,parseProcessTree,resourceStop,meshReady,assessEight,releasedOwned} from './s03-eight-policy.mjs';
import {installEightTransport,installEightGameObserver} from './s03-eight-observer.mjs';
import {bounded,validateFixturePlan,sha256} from './s04-render/capture-game-policy.mjs';
import {createProbeSupervisor,publicStaticAssetPath} from './s03-production-recorder.mjs';
import {loadQaBuild,verifyQaPin,verifyQaFiles,safeTransferLabel,addTransfer} from './s03-eight-qa-build.mjs';
import {NETWORK_VERSION} from '../src/web-demo/network/protocol.js';
const exec=promisify(execFile);
// ps -o lstart,command exceeded 1s while eight Games loaded (attempts 2 and 3), and one
// timeout fails the release gate for good. A real ownership failure still fails it.
const OWNERSHIP_TIMEOUT_MS=3000;
const resourcePhases=new Set(['source','qa-pin','ps-rss','memory-pressure','ownership','rss-parse','numeric-policy']);
const commandCodes=new Set(['ETIMEDOUT','ENOENT','EACCES','EPERM','EIO','ENOMEM','EAGAIN','ESRCH','ENOBUFS','ERR_CHILD_PROCESS_STDIO_MAXBUFFER']);
const commandSignals=new Set(['SIGTERM','SIGKILL','SIGINT','SIGABRT','SIGSEGV','SIGHUP']);
const ownershipSites=new Set(['launch','launch-late','resource','pre-kill','hard-wall','cleanup-guard','launch-settlement','cleanup','browser-close']);
const ownershipReasons=new Set(['ownership-snapshot-failed','owned-kill-failed','browser-namespace-missing','initial-ownership-missing','launch-ownership-unconfirmed']);
const requestCodes=new Set(['ERR_ABORTED','ERR_FAILED','ERR_CONNECTION_REFUSED','ERR_CONNECTION_RESET','ERR_CONNECTION_CLOSED','ERR_CONNECTION_TIMED_OUT','ERR_TIMED_OUT',
 'ERR_NETWORK_CHANGED','ERR_INTERNET_DISCONNECTED','ERR_NAME_NOT_RESOLVED','ERR_HTTP2_PROTOCOL_ERROR','ERR_QUIC_PROTOCOL_ERROR','ERR_CONTENT_LENGTH_MISMATCH',
 'ERR_INCOMPLETE_CHUNKED_ENCODING','ERR_CACHE_MISS','ERR_BLOCKED_BY_CLIENT','ERR_SSL_PROTOCOL_ERROR'].map(c=>'net::'+c));
// Only scalar allowlisted metadata crosses into the report. Never copy messages,
// command/args, stdout/stderr contents, arbitrary codes or request URLs.
export function eightCommandError(error,timeoutMs=null){
 const bytes=value=>typeof value==='string'?Buffer.byteLength(value):Buffer.isBuffer(value)?value.length:null;
 const size=value=>{const n=bytes(value);return n===null?null:Math.min(n,8*1024**2);};
 return{code:Number.isInteger(error?.code)&&error.code>=0&&error.code<=255?error.code:commandCodes.has(error?.code)?error.code:error?.code==null?null:'unrecognized',
  signal:commandSignals.has(error?.signal)?error.signal:null,killed:typeof error?.killed==='boolean'?error.killed:null,timeoutMs:timeoutMs===1000||timeoutMs===OWNERSHIP_TIMEOUT_MS?timeoutMs:null,
  stdoutBytes:size(error?.stdout),stderrBytes:size(error?.stderr),outputBytesCapped:[error?.stdout,error?.stderr].some(v=>(bytes(v)??0)>8*1024**2)};
}
export function createEightDiagnostics(report,elapsed){
 const data=report.diagnostics={firstResourceFailure:null,lastSuccessfulResource:null,ownershipErrors:[],ownershipErrorsDropped:0};
 const at=()=>Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.trunc(elapsed())||0));
 return{
  resourceFailure(phase,error){if(!data.firstResourceFailure)data.firstResourceFailure={atMs:at(),phase:resourcePhases.has(phase)?phase:'unknown',
   ...eightCommandError(error,phase==='ownership'?OWNERSHIP_TIMEOUT_MS:['ps-rss','memory-pressure'].includes(phase)?1000:null)};},
  resourceSuccess(sample){data.lastSuccessfulResource={atMs:at(),...sample};},
  ownershipFailure(site,reason,error){if(data.ownershipErrors.length<16)data.ownershipErrors.push({atMs:at(),site:ownershipSites.has(site)?site:'unknown',
   reason:ownershipReasons.has(reason)?reason:'unknown',...eightCommandError(error,['ownership-snapshot-failed','owned-kill-failed'].includes(reason)?OWNERSHIP_TIMEOUT_MS:null)});
   else data.ownershipErrorsDropped=Math.min(Number.MAX_SAFE_INTEGER,data.ownershipErrorsDropped+1);},
  requestFailure(actor,stage,assetPath,errorText){if(report.issues.length>=100)return;
   report.issues.push({actor:Number.isInteger(actor)&&actor>=0&&actor<8?actor:null,stage:/^[a-z0-9-]{1,80}$/.test(stage)?stage:'unknown',kind:'requestfailed',
    assetPath:typeof assetPath==='string'&&assetPath.length<=256&&/^\/assets\/[a-zA-Z0-9_./-]+$/.test(assetPath)?assetPath:undefined,
    atMs:at(),errorCode:requestCodes.has(errorText)?errorText:'unrecognized',guardAlreadyRecorded:!!report.resourceStop});},
 };
}
export function createEightOwnershipTracking({getOwned,report,diagnostics}){
 let ownershipError;
 const fail=(reason,site,error)=>{ownershipError=reason;diagnostics.ownershipFailure(site,reason,error);};
 return{
  get error(){return ownershipError;},fail,
  snapshot(site){const owned=getOwned();if(!owned)return null;try{return owned.snapshot();}catch(error){fail('ownership-snapshot-failed',site,error);
   if(site==='resource')diagnostics.resourceFailure('ownership',error);return null;}},
  kill(site){try{const owned=getOwned();if(owned)report.cleanup.killedOwned=owned.kill();}catch(error){fail('owned-kill-failed',site,error);}},
 };
}
// Scoped dependency injection exercises the actual resource guard on CPU. The
// source freeze, commands/timeouts, ownership helper and policy remain unchanged.
export function createEightResourceCheck({report,diagnostics,frozen,verifyPin,command,browserServer,ownershipSnapshot,runnerRss,killResource,ended,now=Date.now}){
 let busy=false,lastFrozenCheck=0;
 const phase=(name,fn)=>{try{const result=fn();return result?.then?result.catch(error=>{diagnostics.resourceFailure(name,error);throw error;}):result;}
  catch(error){diagnostics.resourceFailure(name,error);throw error;}};
 return async()=>{
  if(busy||ended())return;busy=true;
  try{
   if(now()-lastFrozenCheck>5000){phase('source',frozen);await phase('qa-pin',verifyPin);lastFrozenCheck=now();report.sourceGuardChecks=(report.sourceGuardChecks||0)+1;}
   const result=await Promise.all([
    phase('ps-rss',()=>command('ps',['-axo','pid=,ppid=,rss='],{timeout:1000,maxBuffer:2*1024**2})),
    phase('memory-pressure',()=>command('memory_pressure',['-Q'],{timeout:1000,maxBuffer:16384})),
   ]);
   const free=phase('memory-pressure',()=>Number(/memory free percentage:\s*(\d+)%/.exec(result[1].stdout)?.[1]));
   const server=browserServer(),liveOwned=server?phase('ownership',()=>{const rows=ownershipSnapshot('resource');if(rows===null)throw Error('ownership-unavailable');return rows;}):[];
   const rss=phase('rss-parse',()=>(server?parseProcessTree(result[0].stdout,server.process().pid,liveOwned.map(r=>r.pid)):0)+runnerRss());
   report.maxRssBytes=Math.max(report.maxRssBytes,rss);report.minMemoryFreePercent=Math.min(report.minMemoryFreePercent,free);
   const sample={httpBytes:report.httpBytes,rtcBytes:report.rtcBytes,rssBytes:rss,memoryFreePercent:free};
   // Keep the original ownership/RSS/policy order. A missing percentage is
   // diagnosed here, then the unchanged numeric policy performs the rejection.
   if(!Number.isFinite(free))diagnostics.resourceFailure('memory-pressure',result[1]);
   const stop=phase('numeric-policy',()=>resourceStop(sample));diagnostics.resourceSuccess({...sample,stop});if(stop)killResource(stop);
  }catch(error){diagnostics.resourceFailure('unknown',error);if(!ended())killResource('resource-observation-failed');}finally{busy=false;}
 };
}
export async function runEight(env=process.env){
 const ref=requireEightGrant(env),root=resolve(env.S03_EIGHT_SOURCE_ROOT),scope=env.S03_EIGHT_SCOPE,relayMode=env.S03_EIGHT_RELAY_MODE;
 if(process.platform!=='darwin')throw Error('Reviewed RAM/native-Metal policy requires macOS');
 const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8'});
 const frozen=()=>{if(git('rev-parse','HEAD').trim()!==ref)throw Error('Frozen HEAD changed');git('diff','--exit-code','HEAD','--');
  if(git('ls-files','--others','--exclude-standard','--','src','public','tools','index.html').trim())throw Error('Untracked served source');};
 frozen();if(fileURLToPath(import.meta.url)!==resolve(root,'tools/s03-eight-actual.mjs'))throw Error('Execute runner from source freeze');
 const bytes=await readFile(env.S03_EIGHT_FIXTURE_PLAN);if(sha256(bytes)!==env.S03_EIGHT_FIXTURE_SHA256)throw Error('Fixture hash mismatch');
 const fixture=JSON.parse(bytes),network=validateFixturePlan(fixture);
 if(fixture.rotationResume||network.origin!=='http://127.0.0.1:60440'||network.serviceUrl!=='http://127.0.0.1:60441')throw Error('Reviewed local fixture only; no TTL adapter');
 if(Number(execFileSync('sysctl',['-n','hw.memsize'],{encoding:'utf8'}))<PLAN.minHostBytes)throw Error('At least16GiB host RAM required');
 const out=resolve(env.S03_EIGHT_OUT);if(out===root||out.startsWith(root+'/'))throw Error('Output outside source required');
 await mkdir(out,{recursive:false});await writeFile(resolve(out,'ATTEMPT-STARTED'),ref+'\n',{flag:'wx'});
 const report={plan:PLAN,sourceRef:ref,scope,relayMode,fixtureSha256:sha256(bytes),harnessHashes:{},startedAt:new Date().toISOString(),
  passed:false,gpuLaunched:false,contextsCreated:0,actualGamesStarted:0,httpBytes:0,rtcBytes:0,maxRssBytes:0,minMemoryFreePercent:100,
  pageErrors:0,issues:[],stills:[],cleanup:{},samples:[],sourceHashes:{}};
 for(const file of['tools/s03-eight-actual.mjs','tools/s03-eight-observer.mjs','tools/s03-eight-policy.mjs','tools/s03-eight-qa-build.mjs','tools/s03-production-recorder.mjs','tools/s04-render/capture-game-policy.mjs',PLAN.ownershipHelper])report.harnessHashes[file]=sha256(await readFile(resolve(root,file)));
 const{createOwnedProcesses}=await import(pathToFileURL(resolve(root,PLAN.ownershipHelper)).href);
 const {createReadStream}=await import('node:fs');const{createHash}=await import('node:crypto');
 for(const file of git('ls-files','-z','src','public','index.html','package.json','package-lock.json').split('\0').filter(Boolean)){
  const h=createHash('sha256');for await(const part of createReadStream(resolve(root,file)))h.update(part);report.sourceHashes[file]=h.digest('hex');
 }
 const qa=await loadQaBuild({metadataPath:env.S03_EIGHT_QA_BUILD,metadataSha256:env.S03_EIGHT_QA_SHA256,sourceRef:ref,serviceUrl:network.serviceUrl});
 if(sha256(JSON.stringify(report.sourceHashes))!==qa.meta.sourceManifestSha256||report.harnessHashes['tools/s03-eight-qa-build.mjs']!==qa.meta.builderSha256)throw Error('Source/build content provenance mismatch');
 report.qaBuild={kind:qa.meta.kind,label:qa.meta.label,path:qa.path,sha256:qa.metadataSha256,sourceRef:qa.meta.sourceRef,entry:qa.meta.entry,totals:qa.meta.totals};
 report.http={bytesByClass:{},bytesByAsset:{},statuses:{},encodings:{},cache:{servedFromCache:0,disk:0,serviceWorker:0,prefetch:0}};report.entryProof=[];
 let vite,server,browser,owned,pendingLaunch,ended=false,stage='preflight',hostToken,tokenRead,monitor,deadlineTimer,wallTimer,active=true,abort;
 const contexts=[],pages=[],observedPages=[],started=Date.now(),deadline=started+PLAN.scenarioMs;let telemetryBusy=false;
 const diagnostics=createEightDiagnostics(report,()=>Date.now()-started);
 const failure=new Promise((_,reject)=>{abort=code=>{if(active)reject(Error(code));};});failure.catch(()=>{});
 const ownership=createEightOwnershipTracking({getOwned:()=>owned,report,diagnostics}),ownershipFailure=ownership.fail,ownershipSnapshot=ownership.snapshot,killOwned=ownership.kill;
 const killResource=code=>{report.resourceStop??={code,atMs:Date.now()-started};ownershipSnapshot('pre-kill');killOwned('pre-kill');abort(code);};
 const remaining=(ms=10000)=>{if(ended||Date.now()>=deadline)throw Error('scenario-deadline');return Math.min(ms,deadline-Date.now());};
 const task=(fn,ms=10000,label=stage,telemetry=false)=>Promise.race([bounded(Promise.resolve().then(()=>{remaining();if(!telemetry)stage=label;return fn();}),remaining(ms),label+'-timeout'),failure]);
 const probe=createProbeSupervisor({maxGapMs:PLAN.probeGapMs,run:async()=>{
  const rows=[];for(let i=0;i<observedPages.length;i+=2)rows.push(...await Promise.all(observedPages.slice(i,i+2).map(p=>p.evaluate(()=>window.__s03EightGame?.read()??window.__s03EightTransport.read()))));return rows;
 }});
 const sample=async()=>{
  const read=await task(()=>probe.take(500),1000,'observation',true);
  if(read.status==='error'||read.status==='gap')throw Error('native-observation-unavailable');
  if(!read.last)return null;
  const rows=read.last.value;report.rtcBytes=Math.max(report.rtcBytes,rows.reduce((n,r)=>n+(r.bytes||0),0));
  if(report.rtcBytes>=PLAN.rtcStop)killResource('rtc-stop');return rows;
 };
 const wait=async(predicate,ms,label)=>{
  stage=label;
  const until=Math.min(deadline,Date.now()+ms);while(Date.now()<until){const rows=await sample();if(rows&&predicate(rows))return rows;
   await task(()=>new Promise(r=>setTimeout(r,250)),500,label);}
  throw Error(label+'-timeout');
 };
 const resourceCheck=createEightResourceCheck({report,diagnostics,frozen,verifyPin:()=>verifyQaPin(qa),command:exec,browserServer:()=>server,
  ownershipSnapshot,runnerRss:()=>process.memoryUsage().rss,killResource,ended:()=>ended});
 const signal=()=>abort('operator-stop');process.once('SIGTERM',signal);process.once('SIGINT',signal);
 wallTimer=setTimeout(()=>{ended=true;active=false;clearInterval(monitor);killOwned('hard-wall');try{vite?.httpServer?.closeAllConnections();}catch{}
  report.passed=false;report.cleanup.hardWall=true;report.cleanup.ownedSurvivors=ownershipSnapshot('hard-wall');report.cleanup.gpuReleased=false;
  void Promise.all([writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2)),writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:'cleanup-required',sourceRef:ref,...report.cleanup}))]).finally(()=>process.exit(1));setTimeout(()=>process.exit(1),1000).unref();
 },PLAN.scenarioMs+PLAN.cleanupMs);
 try{
  deadlineTimer=setTimeout(()=>abort('scenario-deadline'),PLAN.scenarioMs);
  await resourceCheck();if(report.resourceStop)throw Error(report.resourceStop.code);
  const ready=await task(()=>fetch(network.serviceUrl+'/readyz',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()),3500,'fixture-readiness');
  if(!ready.ready||!ready.relayReady)throw Error('fixture-not-relay-ready');
  const{preview}=await task(()=>import('vite'));
  vite=await task(()=>preview({root,configFile:false,envFile:false,base:'/',appType:'mpa',logLevel:'error',build:{outDir:qa.dist},
   preview:{host:'127.0.0.1',port:network.port,strictPort:true,headers:{'Cache-Control':'no-store'}}}),10000,'qa-preview');
  const{chromium}=await task(()=>import('playwright'));
  report.gpuLaunchAttempted=true;
  pendingLaunch=chromium.launchServer({headless:true,timeout:remaining(15000),args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal',
   '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required',
   '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']}).then(s=>{
    server=s;report.gpuLaunched=true;const ns=s.process().spawnargs.find(a=>a.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
    report.browserNamespace=ns??null;owned=createOwnedProcesses(s.process().pid,ns??'',{timeoutMs:OWNERSHIP_TIMEOUT_MS});
    if(!ns)ownershipFailure('browser-namespace-missing','launch');if(!ownershipSnapshot('launch')?.some(r=>r.pid===s.process().pid))ownershipFailure('initial-ownership-missing','launch');
    if(ended)killOwned('launch-late');return s;
   });
  await task(()=>pendingLaunch,16000,'native-launch');if(ownership.error)throw Error(ownership.error);
  report.gpuLaunched=true;browser=await task(()=>chromium.connect(server.wsEndpoint(),{timeout:remaining()}));
  monitor=setInterval(()=>{if(ended||telemetryBusy)return;telemetryBusy=true;
   (async()=>{await resourceCheck();if(observedPages.length&&!ended)await sample();})().catch(()=>{if(!ended)abort('telemetry-unavailable');}).finally(()=>{telemetryBusy=false;});},1000);
  // Sequential title boot/admission bounds simultaneous asset downloads and GPU compile.
  for(let i=0;i<8;i++){
   const c=await task(()=>browser.newContext({viewport:PLAN.viewport,deviceScaleFactor:1,permissions:['microphone'],serviceWorkers:'block'}));contexts.push(c);report.contextsCreated=contexts.length;
   await task(()=>c.addInitScript(installEightTransport,{forceRelay:relayMode==='required-relay'}));
   const p=await task(()=>c.newPage());pages.push(p);p.on('pageerror',()=>{report.pageErrors++;abort('page-error');});
   p.on('requestfailed',r=>{const path=publicStaticAssetPath(r.url(),network.origin);
    diagnostics.requestFailure(i,stage,path&&Object.hasOwn(qa.meta.files,path)?path:undefined,r.failure()?.errorText);});
   const proof={context:i,path:qa.meta.entry.path,verified:false};report.entryProof.push(proof);const entryTasks=[];
   p.on('response',r=>{
    const label=safeTransferLabel(r.url(),network.origin,network.serviceUrl,qa.meta.files),key=label.kind+':'+r.status();report.http.statuses[key]=(report.http.statuses[key]||0)+1;
    if(label.asset){const encoding=r.headers()['content-encoding']??'identity';report.http.encodings[encoding]=(report.http.encodings[encoding]||0)+1;}
    if(r.url()===network.origin+qa.meta.entry.path&&r.request().resourceType()==='script')entryTasks.push(r.body().then(b=>{
     proof.bytes=b.length;proof.sha256=sha256(b);proof.status=r.status();proof.verified=proof.status===200&&proof.bytes===qa.meta.entry.bytes&&proof.sha256===qa.meta.entry.sha256;if(!proof.verified)abort('qa-entry-bytes-mismatch');
    }).catch(()=>abort('qa-entry-body-unavailable')));
    if(i===0&&r.url()===network.serviceUrl+'/api/rooms'&&r.request().method()==='POST'&&r.status()===201)tokenRead=r.json().then(b=>{hostToken=b.token;}).catch(()=>{});
   });
   const cdp=await task(()=>c.newCDPSession(p)),sizes=new Map(),labels=new Map();await task(()=>cdp.send('Network.enable'));
   await task(()=>cdp.send('Network.setCacheDisabled',{cacheDisabled:true}));
   cdp.on('Network.requestWillBeSent',e=>labels.set(e.requestId,safeTransferLabel(e.request.url,network.origin,network.serviceUrl,qa.meta.files)));
   cdp.on('Network.requestServedFromCache',()=>report.http.cache.servedFromCache++);
   cdp.on('Network.responseReceived',e=>{for(const[k,flag]of[['disk','fromDiskCache'],['serviceWorker','fromServiceWorker'],['prefetch','fromPrefetchCache']])if(e.response[flag])report.http.cache[k]++;});
   const meter=(id,n,final)=>{const old=sizes.get(id)||0,next=final?Math.max(old,n):old+n;sizes.set(id,next);report.httpBytes+=next-old;addTransfer(report.http,labels.get(id)??{kind:'unknown'},next-old);if(report.httpBytes>=PLAN.httpStop)killResource('http-stop');};
   cdp.on('Network.dataReceived',e=>meter(e.requestId,Math.max(0,e.encodedDataLength||0),false));cdp.on('Network.loadingFinished',e=>meter(e.requestId,Math.max(0,e.encodedDataLength||0),true));
   await task(()=>p.goto(network.origin,{waitUntil:'domcontentloaded',timeout:remaining(25000)}),25000,'title-'+i);
   await task(()=>p.locator('#title.show').waitFor({timeout:remaining(25000)}),25000,'title-ready-'+i);
   const entries=await task(()=>p.locator('script[type="module"][src]').evaluateAll(nodes=>nodes.map(n=>n.src)));
   proof.domMatches=entries.length===1&&entries[0]===network.origin+qa.meta.entry.path;
   if(!entryTasks.length)throw Error('qa-entry-not-observed');await task(()=>Promise.all(entryTasks),3000,'qa-entry-check');
   if(!proof.verified||!proof.domMatches)throw Error('qa-entry-reference-mismatch');
   observedPages.push(p);
   await task(()=>p.locator('#name').fill('S03 '+i,{timeout:remaining()}));
   if(i===0){await task(()=>p.locator('#btn-host').click({timeout:remaining()}));await task(()=>p.locator('#lobby.show').waitFor({timeout:remaining(20000)}),20000,'host-lobby');}
   else{const code=(await task(()=>pages[0].locator('#lobby-code').textContent())).trim();await task(()=>p.locator('#code').fill(code));await task(()=>p.locator('#btn-join').click());}
   await task(()=>p.waitForFunction(count=>document.querySelectorAll('#lobby-players li').length===count,i+1,{timeout:remaining(15000)}),15000,'admission-'+i);
   await resourceCheck();if(report.resourceStop)throw Error(report.resourceStop.code);
  }
  report.nativeRenderers=[];
  for(const p of pages){const renderer=await task(()=>p.evaluate(()=>{const gl=window.__cnd.post.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');return{renderer:gl.getParameter(d?d.UNMASKED_RENDERER_WEBGL:gl.RENDERER),lost:gl.isContextLost()};}));
   report.nativeRenderers.push(renderer);if(renderer.lost||!/Metal/.test(renderer.renderer)||/SwiftShader|llvmpipe|software/i.test(renderer.renderer))throw Error('native-Metal-required');}
  for(const p of pages)await task(()=>p.locator('#btn-mic').click({timeout:remaining()}),5000,'enable-fake-mic');
  report.lobbyMesh=await wait(rows=>rows.length===8&&rows.every(r=>r.micLiveCount>=1&&r.pcs.filter(p=>p.kind==='audio'&&p.state==='connected'&&p.sent>0&&p.received>0&&
   (relayMode!=='required-relay'||p.local==='relay'&&p.remote==='relay')).length===7),20000,'lobby-audio-mesh');
  await task(()=>pages[0].locator('#btn-start').click(),5000,'start-eight-games');
  for(const p of pages){await task(()=>p.waitForFunction(()=>window.__cnd?.game?.started,null,{timeout:remaining(30000)}),30000,'actual-game-start');
   await task(()=>p.evaluate(installEightGameObserver,{NETWORK_VERSION}),3000,'observe-actual-game');report.actualGamesStarted++;}
  const relayRequired=relayMode==='required-relay';
  await wait(rows=>meshReady(rows,relayRequired),20000,'full-mesh');
  let index=1;
  // Require a fresh single-flight sample before fault, not cached lobby/mesh data.
  const now=Date.now();report.before=await wait(rows=>meshReady(rows,relayRequired)&&rows.every(r=>r.at>=now&&!r.faceActive&&r.seconds>=2&&r.revision>1&&r.frames>0),10000,'pre-fault');
  report.fault={index,...await task(()=>pages[index].evaluate(()=>window.__s03EightGame.closeGuestLink()),2000,'one-guest-close')};
  let admittedAt;
  report.after=await wait(rows=>{
   if(rows.length!==8||rows.some(r=>!r.sameGame||r.destroyed||r.closed||r.rejects||r.hostLost||r.finished))throw Error('actual-game-or-resume-failed');
   if(!admittedAt&&rows[index].validStarts===1&&rows[0].readyPeers.includes(rows[index].id))admittedAt=Date.now();
   if(!admittedAt||Date.now()-admittedAt<PLAN.settleMs)return false;
   report.assessment=assessEight({...report,after:rows});return report.assessment.passed;
  },20000,'post-resume');
  for(const i of[0,index,index===7?6:7]){const name='actual-game-'+i+'.png';await task(()=>pages[i].screenshot({path:resolve(out,name),timeout:remaining(1500)}),1500,'still');report.stills.push(name);}
  report.passed=report.assessment.passed&&report.pageErrors===0;
 }catch(error){report.failure={stage,code:/^[a-z0-9-]{1,80}$/.test(error.message)?error.message:'stage-failed'};}
 finally{
  ended=true;active=false;clearTimeout(deadlineTimer);clearInterval(monitor);probe.stop();process.off('SIGTERM',signal);process.off('SIGINT',signal);
  report.scenarioMs=Date.now()-started;const clean=Date.now();
  const cleanupGuard=setTimeout(()=>{report.cleanup.forcedDeadline=true;killOwned('cleanup-guard');try{vite?.httpServer?.closeAllConnections();}catch{}},PLAN.cleanupMs-1000);cleanupGuard.unref();
  if(pendingLaunch&&!server)await bounded(pendingLaunch,2000,'launch-settlement').catch(error=>ownershipFailure('launch-ownership-unconfirmed','launch-settlement',error));ownershipSnapshot('cleanup');
  await Promise.all(pages.map(p=>bounded(p.evaluate(()=>window.__s03EightGame?.stop()),500,'observer-stop').catch(()=>{})));
  report.cleanup.ui=await Promise.all(pages.map(p=>bounded(p.evaluate(()=>{const id=document.getElementById('lobby')?.classList.contains('show')?'btn-leave':'btn-quit';document.getElementById(id)?.click();return id;}),1000,'ui-quit').catch(()=>null)));
  if(tokenRead)await bounded(tokenRead,500,'host-token').catch(()=>{});
  if(hostToken)report.cleanup.hostLeaseRevoked=await fetch(network.serviceUrl+'/api/session',{method:'DELETE',headers:{Authorization:'Bearer '+hostToken},signal:AbortSignal.timeout(3000)}).then(r=>[204,401].includes(r.status),()=>false);hostToken=undefined;
  report.cleanup.media=await Promise.all(pages.map(p=>bounded(p.evaluate(()=>window.__s03EightTransport.read()),1000,'media-cleanup').then(r=>({allTracksEnded:r.allTracksEnded,allPcsClosed:r.allPcsClosed})).catch(()=>({unavailable:true}))));
  report.cleanup.contexts=await Promise.all(contexts.map(c=>bounded(c.close(),5000,'context-close').then(()=>true,()=>false)));
  if(server){await bounded(server.close(),3000,'browser-close').catch(()=>killOwned('browser-close'));const p=server.process();report.cleanup.browserExited=p.exitCode!==null||p.signalCode!==null;}
  if(ownershipSnapshot('cleanup')?.length)killOwned('cleanup');await new Promise(r=>setTimeout(r,250));
  report.cleanup.ownedSurvivors=ownershipSnapshot('cleanup');report.cleanup.ownedHistory=owned?.history()??[];report.cleanup.ownershipError=ownership.error??null;
  if(vite)report.cleanup.viteClosed=await bounded(vite.close(),3000,'vite-close').then(()=>true,()=>false);
  try{frozen();report.sourceStillFrozen=true;await verifyQaPin(qa);await verifyQaFiles(qa.meta,dirname(qa.path));report.qaBuildStillVerified=true;}catch{report.sourceStillFrozen=false;report.qaBuildStillVerified=false;}
  report.cleanup.ms=Date.now()-clean;clearTimeout(cleanupGuard);
  report.cleanup.gpuReleased=releasedOwned({attempted:report.gpuLaunchAttempted,tracked:!!owned,ownershipError:ownership.error,survivors:owned?report.cleanup.ownedSurvivors:report.gpuLaunchAttempted?null:[],viteClosed:!vite||report.cleanup.viteClosed===true});
  report.eightActualGames=report.actualGamesStarted===8&&report.after?.length===8&&report.after.every(r=>r.sameGame&&!r.destroyed);
  report.passed&&=report.scenarioMs<=PLAN.scenarioMs&&report.cleanup.ms<=PLAN.cleanupMs&&!report.cleanup.forcedDeadline&&report.sourceStillFrozen&&report.qaBuildStillVerified&&report.entryProof.length===8&&report.entryProof.every(p=>p.verified&&p.domMatches)&&
   contexts.length===8&&report.actualGamesStarted===8&&report.cleanup.contexts.every(Boolean)&&report.cleanup.gpuReleased===true&&report.cleanup.viteClosed===true&&report.cleanup.hostLeaseRevoked===true&&
   !report.resourceStop&&report.minMemoryFreePercent>=PLAN.minMemoryFreePercent&&report.cleanup.media.every(m=>m.allTracksEnded&&m.allPcsClosed)&&report.httpBytes<=PLAN.httpBytes&&report.rtcBytes<=PLAN.rtcBytes&&report.maxRssBytes<=PLAN.rssBytes;
  await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  await writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:report.cleanup.gpuReleased?'released':'cleanup-required',sourceRef:ref,...report.cleanup},null,2)+'\n');clearTimeout(wallTimer);
  console.log(JSON.stringify({passed:report.passed,artifact:resolve(out,'report.json'),gpuReleased:report.cleanup.gpuReleased}));
 }
 return report.passed;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(!process.argv.includes('--run')){
  const qa=process.env.S03_EIGHT_QA_BUILD?await loadQaBuild({metadataPath:process.env.S03_EIGHT_QA_BUILD,metadataSha256:process.env.S03_EIGHT_QA_SHA256,sourceRef:process.env.S03_EIGHT_SOURCE_REF,serviceUrl:'http://127.0.0.1:60441'}):null;
  console.log(JSON.stringify({prepared:true,gpuLaunched:false,httpSent:false,serversStarted:false,plan:PLAN,qaEstimate:qa?{kind:qa.meta.kind,sourceRef:qa.meta.sourceRef,entry:qa.meta.entry,totals:qa.meta.totals,boundary:qa.meta.transferEstimateBoundary}:null},null,2));
 }
 else runEight().then(ok=>{process.exitCode=ok?0:1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
}
