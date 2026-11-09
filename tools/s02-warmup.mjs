// Actual main handlers + actual NetworkSession readiness HTTP requests.
// DOM/renderer/Peer initialization are spies; this is no-GPU lifecycle evidence.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {writeFile} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {ctx,run,element,documentEvents,windowEvents} from './s02-main-lifecycle.mjs';
const moduleURL=process.env.S02_SESSION_MODULE?pathToFileURL(process.env.S02_SESSION_MODULE):new URL('../src/web-demo/network/session.js',import.meta.url);
const {NetworkSession}=await import(moduleURL.href);
let mode='hang',requests=[],aborted=0,lang='vi';
const server=createServer((req,res)=>{
 requests.push({method:req.method,path:req.url});res.on('close',()=>{if(!res.writableEnded)aborted++;});
 if(req.method==='GET'&&req.url==='/readyz'){
  if(mode==='hang')return;
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ready:false,relayReady:false}));return;
 }
 res.statusCode=500;res.end('{}');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const all=[];
class SessionNet {
 static timeout=90000;
 constructor(){this.handlers={};this.closed=false;this.id='pending';all.push(this);this.session=new NetworkSession({serviceUrl:`http://127.0.0.1:${server.address().port}`,gameplay:'fixture',mapVersion:'fixture',requireRelay:false,warmupTimeoutMs:SessionNet.timeout,warmupPollMs:5,onStatus:s=>this.fire('status',s)});}
 on(k,fn){(this.handlers[k]||=[]).push(fn);}
 fire(k,...args){for(const fn of this.handlers[k]||[])fn(...args);}
 host(){this.isHost=true;this.fire('status',{phase:'connecting-service'});return this.session.open();}
 join(code){this.isHost=false;this.fire('status',{phase:'connecting-service'});return this.session.open(code);}
 close(){this.closed=true;this.session.close();}
 static solo(){return{solo:true,isHost:true,id:'solo',close(){this.closed=true;}};}
}
ctx.randomSeed=()=>48271;ctx.Net=SessionNet;ctx.getLang=()=>lang;ctx.setLang=v=>{lang=v;};ctx.console={...console,warn(){}};
run("game=null;current='title';attract={};window.soloStarts=0;startRound=async()=>{window.soloStarts++;current='loading';};document.getElementById('code').value='ABCDE';");
async function until(fn){const end=Date.now()+2000;while(!fn()){if(Date.now()>end)throw Error('Timed out waiting for readiness fixture');await pause(5);}}
function start(button='btn-host'){return run(`document.getElementById('${button}').onclick();`);}
const report={kind:'main-plus-NetworkSession-readiness-HTTP',renderAndPeer:'spies; no GPU/mic/public service',checks:{}};
try{
 const first=start();await until(()=>requests.length>0);const old=all.at(-1);
 assert.match(element('title-msg').textContent,/máy chủ miễn phí/);assert(!element('btn-network-cancel').classList.contains('hidden'));
 old.fire('status',{phase:'warming-service',elapsedMs:32000,timeoutMs:90000});assert.match(element('title-msg').textContent,/32\/90 s/);
 run("document.getElementById('btn-lang').onclick();");assert.match(element('title-msg').textContent,/free server/);assert.equal(element('btn-network-cancel').textContent,'Cancel connection');
 run("document.getElementById('btn-network-cancel').onclick();");await first;await until(()=>aborted>=1);assert(old.closed&&old.session.closed);assert.equal(run('net'),null);assert(element('btn-network-cancel').classList.contains('hidden'));
 old.fire('status',{phase:'hosting'});assert.equal(element('title-msg').textContent,'');report.checks.cancelAbortsReadinessGet=true;report.checks.elapsedAndLiveLanguage=true;report.checks.staleStatusIgnored=true;
 const second=start('btn-join');await until(()=>requests.length>=2);const pending=all.at(-1);
 run("document.getElementById('btn-solo').onclick();");await second;assert(pending.session.closed);assert.equal(run('window.soloStarts'),1);assert(run('net.solo'));assert.equal(run('current'),'loading');report.checks.soloSupersedesJoinWarmup=true;
 run("current='title';net=null;");const third=start();await until(()=>requests.length>=3);
 run("document.getElementById('btn-howto').onclick();");await third;assert(all.at(-1).session.closed);assert.equal(run('current'),'howto');report.checks.navigationCancelsWarmup=true;
 run("current='title';");mode='not-ready';SessionNet.timeout=80;const fourth=start();await fourth;
 assert.match(element('title-msg').textContent,/Retry or play solo/);assert.equal(run('pendingConnection'),null);assert.equal(run('net'),null);assert(element('btn-network-cancel').classList.contains('hidden'));assert(!element('title-msg').classList.contains('pending'));
 assert(!element('btn-solo').disabled&&!element('btn-host').disabled&&!element('btn-join').disabled);report.checks.timeoutOffersRetryAndSolo=true;
 lang='vi';assert.match(run("networkError(new Error('network-service-startup-timeout'))"),/thử lại hoặc chơi một mình/);assert.match(run("networkError(new Error('relay-provider-unavailable'))"),/chuyển tiếp/);
 assert(requests.every(r=>r.method==='GET'&&r.path==='/readyz'),'Cancel/timeout must not allocate or join a room');report.checks.noRoomPostDuringCancelledOrTimedOutWarmup=true;
 // Dispatch actual registered foreground listeners. Keep a pre-existing mute choice.
 run("window.foregroundCalls=[];window.audioSuspends=0;window.audioResumes=0;voice={muted:true,setForeground:v=>window.foregroundCalls.push(v)};audio.ctx={suspend(){window.audioSuspends++;return Promise.resolve();}};audio.resume=()=>window.audioResumes++;input.keys.add('KeyW');document.hidden=true;");
 for(const fn of documentEvents.get('visibilitychange'))fn();
 assert.equal(run('window.foregroundCalls.at(-1)'),false);assert.equal(run('window.audioSuspends'),1);assert.equal(run('input.keys.size'),0);
 run('document.hidden=false;');for(const fn of documentEvents.get('visibilitychange'))fn();
 assert.equal(run('window.foregroundCalls.at(-1)'),true);assert.equal(run('window.audioResumes'),1);assert(run('voice.muted'));
 for(const fn of windowEvents.get('chillnight:background'))fn();assert.equal(run('window.foregroundCalls.at(-1)'),false);
 for(const fn of windowEvents.get('chillnight:foreground'))fn();assert.equal(run('window.foregroundCalls.at(-1)'),true);assert(run('voice.muted'));
 report.checks.visibilityAndNativeAudioHooksPreserveMute=true;
 ctx.Voice=class{constructor(){this.muted=true;}setVolume(){}connectAll(){}setForeground(v){ctx.createdVoiceForeground=v;}};
 run("document.hidden=true;appInForeground=false;voice=null;net={code:'ABCDE',id:'fixture',isHost:true};roster=[];enterLobby();");
 assert.equal(ctx.createdVoiceForeground,false);report.checks.hiddenVoiceCreationStartsInBackground=true;
 report.requests=requests;report.abortedGets=aborted;if(process.env.S02_WARMUP_REPORT)await writeFile(process.env.S02_WARMUP_REPORT,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{for(const n of all)n.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
