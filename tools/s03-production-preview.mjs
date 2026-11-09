// Production UI smoke. --prepare never imports Playwright, opens a page, or sends HTTP.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const site='https://chillnight-miquang-preview-20261110.onrender.com';
const backend='https://chillnight-network-test-20261109.onrender.com';
const source='8dfeb0476515f70495fa73d6bd892683ee763293';
const limits={wallMs:120000,scenarioMs:103000,candidateBytes:24*1024*1024,stopCandidateBytes:22*1024*1024,httpBytes:64*1024*1024,stopHttpBytes:60*1024*1024};
const plan={site,backend,declaredDeployedSource:source,limits,contexts:2,fakeMicrophones:2,
 forceRelay:'Browser RTCPeerConnection configuration override only; app bundles and packets unchanged',
 evidence:'Production DOM/HUD + native RTC/media observations; no private Game handle, teleports, clock/AI changes or completion claim'};
if(execFileSync('git',['rev-parse',source+'^{commit}'],{encoding:'utf8'}).trim()!==source)throw Error('source-commit-unavailable');
if(process.argv.includes('--prepare')){console.log(JSON.stringify({...plan,prepared:true,liveRun:false},null,2));process.exit(0);}
if(process.env.S03_GPU_RELEASED!=='yes')throw Error('root-gpu-release-required');

// This is injected before app scripts, but never imports app modules or touches Game state.
function observeBrowser(){
 const state={pcs:[],tracks:[],raf:0};
 const Native=window.RTCPeerConnection;
 const bindChannel=(record,channel)=>{
  if(record.channels.has(channel))return;record.channels.add(channel);
  channel.addEventListener('message',()=>record.messagesReceived++);
  const send=channel.send.bind(channel);channel.send=function(value){const result=send(value);record.messagesSent++;return result;};
 };
 window.RTCPeerConnection=class extends Native{
  constructor(configuration,...rest){super({...configuration,iceTransportPolicy:'relay'},...rest);
   const record={pc:this,pairs:new Map(),channels:new Set(),messagesSent:0,messagesReceived:0};state.pcs.push(record);
   this.addEventListener('datachannel',event=>bindChannel(record,event.channel));
  }
  createDataChannel(...args){const channel=super.createDataChannel(...args);bindChannel(state.pcs.find(r=>r.pc===this),channel);return channel;}
 };
 const media=navigator.mediaDevices;
 if(media?.getUserMedia){const get=media.getUserMedia.bind(media);media.getUserMedia=async constraints=>{
  const stream=await get(constraints);state.tracks.push(...stream.getTracks());return stream;
 };}
 const raf=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=callback=>raf(time=>{state.raf++;callback(time);});
 localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,analog:'light',vol:.3,ambVol:.2}));
 window.__s03Observer={async sample(){
  const pcs=[];let total=0;
  for(const [index,record]of state.pcs.entries()){
   const pc=record.pc;let sent=0,received=0,selected=null;
   try{const stats=await pc.getStats();let selectedId;
    for(const s of stats.values())if(s.type==='transport'&&s.selectedCandidatePairId)selectedId=s.selectedCandidatePairId;
    for(const s of stats.values()){
     if(s.type==='candidate-pair'){
      const old=record.pairs.get(s.id)||{sent:0,received:0};
      record.pairs.set(s.id,{sent:Math.max(old.sent,s.bytesSent||0),received:Math.max(old.received,s.bytesReceived||0)});
      if(s.id===selectedId||(!selectedId&&s.nominated&&s.state==='succeeded')){
       const a=stats.get(s.localCandidateId),b=stats.get(s.remoteCandidateId);
       selected={localType:a?.candidateType||null,remoteType:b?.candidateType||null,relayProtocol:a?.relayProtocol||null};
      }
     }
     if(s.type==='outbound-rtp'&&(s.kind||s.mediaType)==='audio')sent+=s.bytesSent||0;
     if(s.type==='inbound-rtp'&&(s.kind||s.mediaType)==='audio')received+=s.bytesReceived||0;
    }
   }catch{/* Closed connections retain their last candidate counters. */}
   for(const pair of record.pairs.values())total+=pair.sent+pair.received;
   pcs.push({index,kind:pc.getSenders().some(s=>s.track?.kind==='audio')||pc.getReceivers().some(s=>s.track?.kind==='audio')?'audio':'data',
    connection:pc.connectionState,ice:pc.iceConnectionState,policy:pc.getConfiguration().iceTransportPolicy,selected,
    rtpSent:sent,rtpReceived:received,messagesSent:record.messagesSent,messagesReceived:record.messagesReceived});
  }
  const visible=id=>!!document.getElementById(id)?.classList.contains('show');
  const clock=document.getElementById('clock')?.textContent||'';
  return{pcs,candidateBytes:total,tracks:state.tracks.map(t=>({kind:t.kind,ready:t.readyState,enabled:t.enabled})),raf:state.raf,
   ui:{screen:['boot','title','lobby','loading','pause','end'].find(visible)||'play',ingame:document.body.classList.contains('ingame'),
    hud:!!document.getElementById('hud')&&!document.getElementById('hud').classList.contains('hidden'),clock:/^\d{2}:\d{2}$/.test(clock)?clock:null,
    lives:(document.getElementById('mq-lives')?.textContent.match(/♥/g)||[]).length,roster:document.querySelectorAll('#lobby-players li').length,
    privateDevHookPresent:typeof window.__cnd!=='undefined'}};
 }};
}

const started=Date.now(),report={...plan,harnessCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),harnessSha256:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),startedAt:new Date().toISOString(),passed:false,checks:{},issues:[],http:{encodedBytes:0,bytesByKind:{},statuses:{},cache:{servedFromCacheEvents:0,diskResponses:0,serviceWorkerResponses:0,prefetchResponses:0}},cleanup:{}};
const resultDir=resolve('raw/verification/s03-production-preview-'+started);await mkdir(resultDir,{recursive:true});
console.log(JSON.stringify({started:true,artifact:resolve(resultDir,'result.json'),declaredDeployedSource:source,limits}));
const pages=[],contexts=[],pendingResponses=new Set(),hostTokens=new Set();
let browser,server,meter,timer,stage='launch',meterBusy=false,fatal;
const failure=new Promise((_,reject)=>{fatal=code=>reject(Error(code));});
// Keep the abort rejection handled even if launch fails before Promise.race begins.
failure.catch(()=>{});
const bound=(promise,ms,code)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(code)),ms);})]).finally(()=>clearTimeout(timer));};
const check=(value,code)=>{if(!value)throw Error(code);};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const remaining=()=>Math.max(1,limits.scenarioMs-(Date.now()-started));
const timeout=ms=>Math.min(ms,remaining());
const routeKind=url=>{try{const u=new URL(url);if(u.origin===backend)return u.pathname==='/api/rooms'?'room-create':u.pathname.endsWith('/join')?'room-join':u.pathname.startsWith('/peerjs')?'signaling':u.pathname.startsWith('/api/')?'session-api':'backend-other';return u.origin===site?'static':'third-party';}catch{return'unknown';}};
function issue(kind,text){if(report.issues.length>=100)return;report.issues.push({stage,kind,
 category:/webgl|gl_error|context lost/i.test(text)?'webgl':/shader/i.test(text)?'shader':/cors|origin.denied/i.test(text)?'origin':/ice|turn|peer|signal/i.test(text)?'rtc':'browser',
 fingerprint:createHash('sha256').update(String(text)).digest('hex').slice(0,16)});}
async function sample(){
 const rows=await Promise.all(pages.map(p=>bound(p.evaluate(()=>window.__s03Observer.sample()),1800,'metrics-timeout')));
 const rtc=rows.reduce((n,r)=>n+r.candidateBytes,0);
 report.sampledCandidateBytes=Math.max(report.sampledCandidateBytes||0,rtc);
 report.last=rows;
 if(report.sampledCandidateBytes>=limits.stopCandidateBytes)fatal('rtc-volume-stop-threshold');
 return rows;
}
async function waitFor(predicate,ms,code){const until=Date.now()+timeout(ms);while(Date.now()<until){const rows=await sample();if(predicate(rows))return rows;await sleep(350);}throw Error(code);}
const dataReady=row=>row.pcs.some(p=>p.kind==='data'&&p.connection==='connected'&&p.policy==='relay'&&p.selected?.localType==='relay'&&p.selected?.remoteType==='relay'&&p.messagesReceived>0);
const mediaReady=row=>row.tracks.some(t=>t.kind==='audio'&&t.ready==='live'&&t.enabled)&&row.pcs.some(p=>p.kind==='audio'&&p.connection==='connected'&&p.selected?.localType==='relay'&&p.selected?.remoteType==='relay'&&p.rtpSent>0&&p.rtpReceived>0);
async function tab(label){
 const context=await browser.newContext({viewport:{width:640,height:400},permissions:['microphone'],serviceWorkers:'block'});contexts.push(context);
 await context.addInitScript(observeBrowser);const page=await context.newPage();pages.push(page);
 page.setDefaultTimeout(8000);
 page.on('pageerror',error=>issue('pageerror',error.message));
 page.on('console',message=>{if(['error','warning'].includes(message.type()))issue('console-'+message.type(),message.text());});
 page.on('requestfailed',request=>issue('requestfailed',routeKind(request.url())));
 page.on('response',response=>{
  const category=routeKind(response.url()),key=category+':'+response.status();report.http.statuses[key]=(report.http.statuses[key]||0)+1;
  if(category==='room-create'&&response.request().method()==='POST'&&response.status()===201){
   const pending=response.json().then(body=>{if(/^[A-Za-z0-9_-]{43}$/.test(body.token||''))hostTokens.add(body.token);}).catch(()=>{});
   pendingResponses.add(pending);pending.finally(()=>pendingResponses.delete(pending));
  }
 });
 const cdp=await context.newCDPSession(page),requests=new Map(),kinds=new Map();await cdp.send('Network.enable');
 cdp.on('Network.requestWillBeSent',event=>kinds.set(event.requestId,routeKind(event.request.url)));
 cdp.on('Network.requestServedFromCache',()=>report.http.cache.servedFromCacheEvents++);
 cdp.on('Network.responseReceived',event=>{for(const [key,flag]of [['diskResponses','fromDiskCache'],['serviceWorkerResponses','fromServiceWorker'],['prefetchResponses','fromPrefetchCache']])if(event.response[flag])report.http.cache[key]++;});
 const record=(id,value,finished=false)=>{const old=requests.get(id)||0,next=finished?Math.max(old,value):old+value;requests.set(id,next);report.http.encodedBytes+=next-old;
  const kind=kinds.get(id)||'unknown';report.http.bytesByKind[kind]=(report.http.bytesByKind[kind]||0)+next-old;
  if(report.http.encodedBytes>=limits.stopHttpBytes)fatal('http-volume-stop-threshold');};
 cdp.on('Network.dataReceived',event=>record(event.requestId,Math.max(0,event.encodedDataLength||0)));
 cdp.on('Network.loadingFinished',event=>record(event.requestId,Math.max(0,event.encodedDataLength||0),true));
 await page.goto(site,{waitUntil:'domcontentloaded',timeout:timeout(30000)});
 await page.locator('#title.show').waitFor({timeout:timeout(35000)});await page.locator('#name').fill(label);
 return page;
}
try{
 const {chromium}=await import('playwright');
 timer=setTimeout(()=>fatal('scenario-deadline'),remaining());
 await Promise.race([(async()=>{
  server=await chromium.launchServer({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal',
   '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required',
   '--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  browser=await chromium.connect(server.wsEndpoint());
  stage='production-boot';const [host,guest]=await Promise.all([tab('S03 Host'),tab('S03 Guest')]);
  check((await sample()).every(r=>!r.ui.privateDevHookPresent),'production-dev-hook-exposed');report.checks.productionWithoutPrivateHandle=true;
  meter=setInterval(async()=>{if(meterBusy)return;meterBusy=true;try{await sample();}catch{fatal('metrics-unavailable');}finally{meterBusy=false;}},800);
  stage='host-ui';await host.locator('#btn-host').click();await host.locator('#lobby.show').waitFor({timeout:timeout(30000)});
  const code=(await host.locator('#lobby-code').textContent()).trim();check(/^[A-Z2-9]{5}$/.test(code),'invalid-ui-room-code');
  stage='join-ui';await guest.locator('#code').fill(code);await guest.locator('#btn-join').click();
  await waitFor(rows=>rows.every(r=>r.ui.screen==='lobby'&&r.ui.roster===2)&&rows.every(dataReady),20000,'lobby-or-relay-timeout');report.checks.uiCreateJoinAndTwoPlayerRoster=true;
  stage='mic-ui';await Promise.all([host,guest].map(p=>p.locator('#btn-mic').click()));
  await waitFor(rows=>rows.every(mediaReady),15000,'fake-mic-or-relay-rtp-timeout');report.checks.twoFakeMicsRelayRtpInLobby=true;
  stage='start-two-games';await host.locator('#btn-start').click();
  const before=await waitFor(rows=>rows.every(r=>r.ui.ingame&&r.ui.hud&&r.ui.clock&&r.ui.screen!=='loading'),40000,'two-game-start-timeout');
  report.checks.twoProductionGamesStarted=true;report.before=before;
  stage='game-and-voice-observation';await sleep(Math.min(5000,remaining()));const after=await sample();report.after=after;
  check(after.every((r,i)=>r.ui.ingame&&r.ui.hud&&r.ui.screen!=='end'&&r.ui.clock!==before[i].ui.clock&&r.raf>before[i].raf),'game-clock-or-render-not-advancing');
  check(after.every(dataReady),'game-data-not-relayed');
  check(after.every((r,i)=>mediaReady(r)&&r.pcs.some(p=>p.kind==='audio'&&p.rtpSent>(before[i].pcs.find(q=>q.index===p.index)?.rtpSent||0)&&p.rtpReceived>(before[i].pcs.find(q=>q.index===p.index)?.rtpReceived||0))),'game-voice-rtp-not-advancing');
  check(!report.issues.some(e=>e.kind==='pageerror'||e.kind==='console-error'),'browser-error-observed');
  report.checks.gameClocksFramesAndRelayedDataAdvance=true;report.checks.bidirectionalFakeMicRtpAdvancesInGame=true;
  report.passed=true;
 })(),failure]);
}catch(error){report.failure={stage,code:/^[a-z0-9-]{1,70}$/.test(error?.message||'')?error.message:'stage-failed'};process.exitCode=1;}
finally{
 clearTimeout(timer);clearInterval(meter);fatal=()=>{};
 // UI handlers dispose Game/Voice/Net. Never access private application objects.
 report.cleanup.ui=await Promise.all(pages.map(p=>bound(p.evaluate(()=>{
  const id=document.getElementById('lobby')?.classList.contains('show')?'btn-leave':'btn-quit';
  document.getElementById(id)?.click();return {handler:id};
 }),1500,'cleanup-ui-timeout').catch(()=>({handlerUnavailable:true}))));
 await bound(Promise.allSettled([...pendingResponses]),500,'lease-capture-timeout').catch(()=>{});
 report.cleanup.leases=await Promise.all([...hostTokens].map(async token=>{
  let deleted=null,revoked=false;
  try{deleted=(await fetch(backend+'/api/session',{method:'DELETE',headers:{Origin:site,Authorization:'Bearer '+token},signal:AbortSignal.timeout(2500)})).status;
   revoked=(await fetch(backend+'/api/ice',{headers:{Origin:site,Authorization:'Bearer '+token},signal:AbortSignal.timeout(2500)})).status===401;
  }catch{}return {deleteStatus:deleted,oldHostLeaseRevoked:revoked};
 }));hostTokens.clear();
 report.cleanup.media=await Promise.all(pages.map(p=>bound(p.evaluate(()=>window.__s03Observer.sample()),800,'cleanup-sample-timeout').then(r=>({allCapturedTracksEnded:r.tracks.every(t=>t.ready==='ended'),allPcsClosed:r.pcs.every(p=>p.connection==='closed')})).catch(()=>({unavailable:true}))));
 report.cleanup.contextsClosed=await bound(Promise.all(contexts.map(c=>c.close())),1500,'contexts-close-timeout').then(()=>true).catch(()=>false);
 if(server){try{await bound(server.close(),1500,'browser-close-timeout');report.cleanup.browserClosed=true;}catch{await bound(server.kill(),1000,'browser-kill-timeout').catch(()=>server.process()?.kill('SIGKILL'));report.cleanup.browserKilled=true;}}
 report.completedAt=new Date().toISOString();report.elapsedMs=Date.now()-started;
 report.byteBoundary='Separate counters: HTTP CDP encoded bytes (all requests from two contexts, classified by origin role, with cache flags); RTC candidate-pair sent+received on both endpoints with closed-pair maxima. Not provider invoice or unique egress. Stop early at60MiB HTTP/22MiB RTC against64/24MiB caps. In-flight bytes between samples may exceed a threshold. No full-dist download, reload or automatic scenario retry.';
 report.cleanup.noLocalServerStarted=true;report.cleanup.contextsRequestedClosed=contexts.length;
 if(report.elapsedMs>limits.wallMs||report.http.encodedBytes>limits.httpBytes||(report.sampledCandidateBytes||0)>limits.candidateBytes){report.passed=false;report.budgetExceeded=true;process.exitCode=1;}
 if(!report.cleanup.leases.length||report.cleanup.leases.some(l=>!l.oldHostLeaseRevoked)){report.passed=false;report.cleanup.hostLeaseReleaseUnconfirmed=true;process.exitCode=1;}
 if(!report.cleanup.contextsClosed||report.cleanup.media.some(r=>!r.allCapturedTracksEnded||!r.allPcsClosed)||!(report.cleanup.browserClosed||report.cleanup.browserKilled)){report.passed=false;report.cleanup.browserOrMediaReleaseUnconfirmed=true;process.exitCode=1;}
 await writeFile(resolve(resultDir,'result.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
