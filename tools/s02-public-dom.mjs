// Production-build DOM E2E. No dev Game handle, source routes, ICE overrides or
// mock services. Passive native RTC/capture/audio observation only. Access URL
// arrives on stdin, remains memory-only and is stripped from all diagnostics.
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
const input=createInterface({input:process.stdin});const [line]=await once(input,'line');input.close();
const cfg=JSON.parse(line),origin=new URL(cfg.accessUrl).origin;
assert.equal(cfg.verifiedSha,cfg.expectedSha,'Deployment metadata must match before DOM testing');
const out=process.env.S02_PUBLIC_OUT||'raw/verification/S02-public-dom';await mkdir(out,{recursive:true});
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
let roomCode='';
const clean=value=>{let s=String(value).replaceAll(cfg.accessUrl,origin+'/[protected]');s=s.replace(/([?&](?:_vercel_share|token|credential|key)=)[^\s"'&#)]+/gi,'$1[redacted]');if(roomCode)s=s.replaceAll(roomCode,'[room]');return s;};
const report={kind:'two-context-public-production-DOM',sha:cfg.expectedSha,deploymentId:cfg.deploymentId,origin,backend:'https://chillnight-network-test-20261109.onrender.com',fakeMicrophones:true,devHandle:false,networkOverrides:false,browserMode:'Chromium new headless (full browser)',checks:{},visibility:[],pageErrors:[],consoleErrorCount:0,backendRequests:[]};
const browser=await chromium.launch({headless:true,channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
let deadline=setTimeout(()=>browser.close(),Math.min(300000,Math.max(1000,cfg.deadlineMs||300000))),host,guest;
async function tab(name){
 const touch=name==='ReleaseGuest';const c=await browser.newContext({viewport:touch?{width:844,height:390}:{width:960,height:600},hasTouch:touch,isMobile:touch,permissions:['microphone']});const p=await c.newPage();
 p.on('pageerror',e=>report.pageErrors.push(clean(e.message)));p.on('console',m=>{if(m.type()==='error')report.consoleErrorCount++;});
 p.on('request',r=>{const u=new URL(r.url());if(u.origin===report.backend)report.backendRequests.push({method:r.method(),path:u.pathname.replace(/\/rooms\/[^/]+/,'/rooms/[room]').replace(/\/member\/[^/]+/,'/member/[member]')});});
 await p.addInitScript(()=>{
  localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,mode:'casual'}));
  const pcs=[],streams=[],audio=[],NativePC=window.RTCPeerConnection,NativeAudio=window.Audio;
  window.RTCPeerConnection=class extends NativePC{constructor(...args){super(...args);pcs.push(this);}};
  function ObservedAudio(...args){const el=new NativeAudio(...args);audio.push(el);return el;}ObservedAudio.prototype=NativeAudio.prototype;Object.setPrototypeOf(ObservedAudio,NativeAudio);window.Audio=ObservedAudio;
  const acquire=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async(...args)=>{const s=await acquire(...args);streams.push(s);return s;};
  window.__qaNativeRTC={pcs,streams,audio,mouseEvents:0};document.addEventListener('mousemove',e=>{if(e.movementX||e.movementY)__qaNativeRTC.mouseEvents++;});
 });
 await p.goto(cfg.accessUrl,{waitUntil:'domcontentloaded'});await p.waitForSelector('#title.show',{timeout:120000});
 assert.equal(await p.evaluate(()=>typeof window.__cnd),'undefined','Production must not expose the development Game handle');
 await p.fill('#name',name);return p;
}
async function screenshot(p,name){await p.screenshot({path:out+'/'+name+'.png',mask:[p.locator('#lobby-code:visible'),p.locator('#code:visible')],maskColor:'#151515'});}
async function sample(p){return p.evaluate(async()=>{
 const qa=window.__qaNativeRTC,rows=[];
 for(let i=0;i<qa.pcs.length;i++){
  const pc=qa.pcs[i];let stats;try{stats=await pc.getStats();}catch{continue;}
  let sent=0,received=0,energy=0,pair,hasAudio=pc.getSenders().some(s=>s.track?.kind==='audio');
  for(const s of stats.values()){if(s.type==='outbound-rtp'&&s.kind==='audio')sent+=s.bytesSent||0;if(s.type==='inbound-rtp'&&s.kind==='audio'){received+=s.bytesReceived||0;energy+=s.totalAudioEnergy||0;}if(s.type==='transport'&&s.selectedCandidatePairId)pair=stats.get(s.selectedCandidatePairId);}
  if(!pair)pair=[...stats.values()].find(s=>s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded');
  const a=stats.get(pair?.localCandidateId),b=stats.get(pair?.remoteCandidateId);
  rows.push({index:i,kind:hasAudio?'audio':'data',state:pc.connectionState,policy:pc.getConfiguration().iceTransportPolicy,localType:a?.candidateType,remoteType:b?.candidateType,protocol:pair?.protocol||a?.protocol,sent,received,energy,transportSent:pair?.bytesSent||0,transportReceived:pair?.bytesReceived||0});
 }
 return{hidden:document.hidden,visibility:document.visibilityState,focus:document.hasFocus(),captures:qa.streams.flatMap(s=>s.getAudioTracks().map(t=>({enabled:t.enabled,state:t.readyState}))),audioElements:qa.audio.filter(a=>a.srcObject).map(a=>({paused:a.paused,muted:a.muted,ready:a.readyState,volume:a.volume})),rows};
});}
async function liveVoice(p){
 const until=Date.now()+45000;
 while(Date.now()<until){
  const s=await sample(p);
  if(s.captures.some(t=>t.state==='live'&&t.enabled)&&s.rows.some(r=>r.kind==='audio'&&r.state==='connected'&&r.sent>0&&r.received>0))return;
  await p.waitForTimeout(300);
 }
 throw Error('Timed out waiting for actual enabled capture and bidirectional audio RTP');
}
async function pauseGame(p){
 if(await p.locator('#pause.show').count())return;
 if(await p.evaluate(()=>matchMedia('(pointer:coarse)').matches))await p.locator('#touch [data-act="menu"]').tap();
 else{if(!await p.evaluate(()=>!!document.pointerLockElement)){await p.click('#game');await p.waitForFunction(()=>!!document.pointerLockElement,null,{timeout:10000});}await p.evaluate(()=>document.exitPointerLock());}
 await p.waitForSelector('#pause.show',{timeout:10000});
}
try{
 host=await tab('ReleaseHost');guest=await tab('ReleaseGuest');
 report.assets=await host.locator('script[src]').evaluateAll(s=>s.map(e=>new URL(e.src).pathname));report.styles=await host.locator('link[rel=stylesheet]').evaluateAll(s=>s.map(e=>new URL(e.href).pathname));assert(await host.locator('#btn-network-cancel').count(),'Current warmup UI node must be deployed');
 await host.click('#btn-host');await host.waitForSelector('#lobby.show',{timeout:110000});roomCode=(await host.locator('#lobby-code').textContent()).trim();assert.equal(roomCode.length,5);
 await guest.fill('#code',roomCode);await guest.click('#btn-join');await guest.waitForSelector('#lobby.show',{timeout:110000});
 await Promise.all([host,guest].map(p=>p.waitForFunction(()=>document.querySelectorAll('#lobby-players li').length===2,null,{timeout:30000})));
 report.checks.publicHostJoinRoster2=true;report.visibility=await Promise.all([host,guest].map(p=>p.evaluate(()=>({hidden:document.hidden,state:document.visibilityState,focus:document.hasFocus()}))));console.log('Public roster2; visibility',JSON.stringify(report.visibility));
 await host.click('#btn-mic');await guest.click('#btn-mic');await Promise.all([host,guest].map(liveVoice));
 report.voiceBefore=await Promise.all([host,guest].map(sample));
 for(const s of report.voiceBefore){assert(s.audioElements.some(a=>!a.paused&&!a.muted&&a.volume>0),'Remote voice playback must be running');assert(s.rows.some(r=>r.kind==='audio'&&r.state==='connected'&&r.received>0&&r.sent>0));}
 if(cfg.voiceSampleMs){
  await host.waitForTimeout(Math.min(10000,Math.max(0,cfg.voiceSampleMs)));const after=await Promise.all([host,guest].map(sample));
  const total=s=>s.rows.filter(r=>r.kind==='audio').reduce((n,r)=>({sent:n.sent+r.sent,received:n.received+r.received}),{sent:0,received:0});
  report.voiceProgress=after.map((s,i)=>{const a=total(s),b=total(report.voiceBefore[i]);return{sentDelta:a.sent-b.sent,receivedDelta:a.received-b.received};});
  assert(report.voiceProgress.every(d=>d.sentDelta>0&&d.receivedDelta>0));report.voiceProgressSampleMs=cfg.voiceSampleMs;
 }
 report.checks.twoWayFakeMicRtpAndPlayback=true;await screenshot(host,'lobby-host');await screenshot(guest,'lobby-guest');console.log('Public bidirectional fake mic RTP/playback');
 // Exercise the supported native foreground events without changing mute preference.
 const label=await host.locator('#btn-mic').textContent();await host.evaluate(()=>dispatchEvent(new Event('chillnight:background')));await host.waitForFunction(()=>__qaNativeRTC.streams.every(s=>s.getAudioTracks().every(t=>!t.enabled)));
 assert.equal(await host.locator('#btn-mic').textContent(),label);await host.evaluate(()=>dispatchEvent(new Event('chillnight:foreground')));await host.waitForFunction(()=>__qaNativeRTC.streams.some(s=>s.getAudioTracks().some(t=>t.enabled)));
 await host.click('#btn-mic');const mutedLabel=await host.locator('#btn-mic').textContent();await host.evaluate(()=>{dispatchEvent(new Event('chillnight:background'));dispatchEvent(new Event('chillnight:foreground'));});
 assert.equal(await host.locator('#btn-mic').textContent(),mutedLabel);assert((await sample(host)).captures.every(t=>!t.enabled));await host.click('#btn-mic');await liveVoice(host);report.checks.foregroundPreservesMuteAndCaptureGate=true;
 await host.click('#btn-start');await Promise.all([host,guest].map(p=>p.waitForSelector('#hud:not(.hidden)',{timeout:120000})));await Promise.all([host,guest].map(p=>p.waitForSelector('#loading.show',{state:'hidden',timeout:120000})));
 await guest.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});report.checks.bothBootedGame=true;report.pauseMethods={host:'native browser exitPointerLock event + DOM Resume',guest:'actual touch menu/Resume/Quit controls'};
 const navBefore=await host.locator('#nav-detail').textContent();await host.click('#game');await host.waitForFunction(()=>!!document.pointerLockElement,null,{timeout:10000});await host.keyboard.down('KeyW');await host.waitForTimeout(2000);await host.keyboard.up('KeyW');await host.waitForTimeout(250);const navAfter=await host.locator('#nav-detail').textContent();
 assert.notEqual(navAfter,navBefore,'Movement should update actual objective navigation distance');report.movement={before:navBefore,after:navAfter};report.checks.actualKeyboardMovement=true;await screenshot(host,'game-before-look');
 await host.mouse.move(480,300);await host.mouse.move(760,330,{steps:12});await host.waitForTimeout(250);assert(await host.evaluate(()=>__qaNativeRTC.mouseEvents>0));await screenshot(host,'game-after-look');report.checks.pointerLockedLookEvents=true;
 await pauseGame(host);await screenshot(host,'game-pause');await host.click('#btn-resume');await host.waitForSelector('#pause.show',{state:'hidden'});report.checks.pauseResume=true;
 await Promise.all([host,guest].map(liveVoice));report.voiceInGame=await Promise.all([host,guest].map(sample));
 await pauseGame(host); // Release host pointer lock before switching the active player.
 await pauseGame(guest);await screenshot(guest,'guest-touch-pause');await guest.click('#btn-resume');await guest.waitForSelector('#pause.show',{state:'hidden'});report.checks.actualTouchPauseResume=true;await pauseGame(guest);await guest.click('#btn-quit');await guest.waitForSelector('#title.show');await host.waitForFunction(()=>document.getElementById('feed').textContent.includes('ReleaseGuest'),null,{timeout:15000});
 const left=await sample(guest);assert(left.captures.every(t=>t.state==='ended'),'Quit must stop fake capture tracks');report.checks.guestQuitStopsCaptureAndHostSeesLeave=true;
 await pauseGame(host);await host.click('#btn-quit');await host.waitForSelector('#title.show');const done=await sample(host);assert(done.captures.every(t=>t.state==='ended'));report.checks.hostQuitReturnsTitleAndStopsCapture=true;await screenshot(host,'host-left-title');
 report.sampledTransportBytes=[...report.voiceBefore,...report.voiceInGame].reduce((sum,s)=>sum+s.rows.reduce((n,r)=>n+r.transportSent+r.transportReceived,0),0);assert(report.sampledTransportBytes<32*1024*1024);
 assert(report.backendRequests.some(r=>r.method==='POST'&&r.path==='/api/rooms'));assert(report.backendRequests.some(r=>r.method==='POST'&&r.path==='/api/rooms/[room]/join'));assert.deepEqual(report.pageErrors,[]);
}catch(e){report.failure=clean(e.stack||e.message);console.error(report.failure);for(const [name,p] of [['host',host],['guest',guest]])if(p&&!p.isClosed()){report[name+'FailureState']=await p.evaluate(()=>({title:document.getElementById('title-msg')?.textContent,lobby:document.getElementById('lobby-msg')?.textContent,voice:document.getElementById('voice-status')?.textContent,hidden:document.hidden,screen:[...document.querySelectorAll('.screen.show')].map(e=>e.id)})).then(x=>JSON.parse(clean(JSON.stringify(x)))).catch(()=>null);await screenshot(p,name+'-failure').catch(()=>{});}}
finally{clearTimeout(deadline);for(const p of [guest,host])if(p&&!p.isClosed())await p.evaluate(()=>{if(document.querySelector('#lobby.show'))document.getElementById('btn-leave')?.click();else if(document.querySelector('#hud:not(.hidden)'))document.getElementById('btn-quit')?.click();}).catch(()=>{});await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify({sha:report.sha,checks:report.checks,pageErrors:report.pageErrors,failure:report.failure,sampledTransportBytes:report.sampledTransportBytes},null,2));if(report.failure)process.exitCode=1;
