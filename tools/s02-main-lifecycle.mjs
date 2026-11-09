// Actual V2 main handlers in VM: renderer/DOM/transport spies, no GPU/mic.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {sanitizeFailureSummary} from '../src/miquang/gameplay/transport-diagnostics.js';
import {NETWORK_VERSION} from '../src/web-demo/network/protocol.js';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
const elements=new Map();
const classes=()=>{const set=new Set();return{contains:n=>set.has(n),toggle(n,on){if(on??!set.has(n))set.add(n);else set.delete(n);},add(...names){names.forEach(n=>set.add(n));},remove(...names){names.forEach(n=>set.delete(n));}};};
const element=id=>{assert(ids.has(id)||id.endsWith(':child'),'Unknown V2 DOM id: '+id);if(!elements.has(id))elements.set(id,{value:'',textContent:'',previousElementSibling:{textContent:''},style:{},classList:classes(),addEventListener(){},querySelector(){return element(id+':child');},querySelectorAll(){return[];},focus(){},append(){},replaceChildren(){}});return elements.get(id);};
const sessions=[],documentEvents=new Map(),windowEvents=new Map();
const listen=(map,type,fn)=>{if(!map.has(type))map.set(type,[]);map.get(type).push(fn);};
class Net{
 static solo(){const n=new Net();n.solo=true;n.isHost=true;n.id='solo';return n;}
 constructor(){this.handlers={};this.id='test';this.closed=false;this.sent=[];this.admissions=new Set();sessions.push(this);}
 on(k,fn){(this.handlers[k]||=[]).push(fn);return()=>{};}
 fire(k,...args){for(const fn of this.handlers[k]||[])fn(...args);}
 host(){this.isHost=true;return new Promise(resolve=>{this.resolve=resolve;});}
 join(){this.isHost=false;return new Promise(resolve=>{this.resolve=resolve;});}
 close(){this.closed=true;}send(msg){this.sent.push({msg});return true;}sendTo(peer,msg){this.sent.push({peer,msg});return true;}broadcast(msg){this.sent.push({broadcast:true,msg});}kick(){}
}
class Renderer{setPixelRatio(){}setSize(){}setRenderTarget(){}clear(){}render(){}compile(){}}
class Camera{constructor(fov){this.fov=fov;}updateProjectionMatrix(){}}
class Scene{add(){}}
class PostFX{constructor(renderer){this.renderer=renderer;this.renders=0;}setSize(){}setAnalog(){}resetAnalog(){}async compileSceneAsync(scene,camera){if(this.renderer.compileAsync)await this.renderer.compileAsync(scene,camera);else this.renderer.compile(scene,camera);return true;}dispose(){this.disposed=true;}render(){this.renders++;}}
class Input{constructor(){this.keys=new Set();this.edges=new Set();}resetTouchState(){}releaseLock(){}requestLock(){}takeActions(){return{};}}
class Audio{setVolume(){}setAmbientVolume(){}resume(){}stopAmbience(){}setTension(){}event(){}play(){}}
class RoundGame{constructor(opts){Object.assign(this,opts);this.me={camOverride:false};this.run={roundId:opts.roundId};this.started=false;this.finished=false;this.elapsed=0;this.updates=0;this.players=new Map();this.reconnections=0;this.publications=0;}async preparePresentation(){this.prepared=true;return true;}begin(){this.started=true;this.begins=(this.begins||0)+1;}update(dt){this.elapsed+=dt;this.updates++;}destroy(){this.destroyed=true;}publish(){this.publications++;}reconnect(){this.reconnections++;}playerLeft(){}onMessage(){} }
const ctx=vm.createContext({console,sanitizeFailureSummary,THREE:{WebGLRenderer:Renderer,Scene,Color:class{},FogExp2:class{},AmbientLight:class{},PerspectiveCamera:Camera},PostFX,Input,AudioEngine:Audio,Net,Game:RoundGame,isTouch:false,window:{devicePixelRatio:1},document:{hidden:false,body:{},getElementById:element,querySelectorAll(){return[];},addEventListener:(type,fn)=>listen(documentEvents,type,fn)},localStorage:{getItem(){return null;},setItem(){}},innerWidth:1000,innerHeight:700,addEventListener:(type,fn)=>listen(windowEvents,type,fn),matchMedia:()=>({matches:false,addEventListener(){}}),crypto:{randomUUID},i18nAPI:{enableMiquangCopy(){}},levelAPI:{generateMiquangLevel:()=>({})},MIQUANG_VERSION,NETWORK_VERSION,Worker:class{},URL:{createObjectURL(){return'fixture';}},Blob:class{},setTimeout,clearTimeout,setInterval,clearInterval,performance,requestAnimationFrame(){},boundedPixelRatio:(w,h,p)=>p,getLang:()=> 'vi',setLang(){},t:x=>x,escapeHtml:x=>x,MAP_VERSION:'fixture-map',MAX_PLAYERS:8});
const devMode=process.env.S02_TEST_DEV==='true';
let source=await readFile(new URL('../src/main.js',import.meta.url),'utf8');source=source.replace(/^import .*;\n/gm,'').replaceAll('import.meta.env.DEV',String(devMode));source=source.slice(0,source.lastIndexOf('\nboot()'));vm.runInContext(source,ctx);
const run=code=>vm.runInContext(code,ctx);
run("game={me:{camOverride:true},run:{roundId:'round-fixture'},quality:'high',fear:0};camera.fov=28;post=new PostFX();endingFrozen=true;resize();");assert.equal(run('camera.fov'),28,'Preserve an explicit camera override on endcard resize');
run('onRoundEnd({win:true,time:100});step(true);');assert.equal(run('post.renders'),1,'Endcard redraw after resize');run('step(true);');assert.equal(run('post.renders'),1,'Frozen endcard stays still');assert(element('hud').classList.contains('hidden'));
run("game.me.camOverride=false;resize();");assert.equal(run('camera.fov'),72);
run("document.getElementById('set-quality').onchange({target:{value:'low'}});");assert.equal(run('settings.quality'),'low');assert.equal(run('game.quality'),'high');assert.match(element('quality-note').textContent,/vòng sau/);run("document.getElementById('set-quality').onchange({target:{value:'bogus'}});");assert.equal(run('settings.quality'),'low');
run("game=null;current='title';attract={};document.getElementById('code').value='ABCDE';");const hostAttempt=run("document.getElementById('btn-host').onclick();"),oldHost=sessions.at(-1);const joinAttempt=run("document.getElementById('btn-join').onclick();"),join=sessions.at(-1);assert(oldHost.closed);oldHost.fire('status',{phase:'hosting'});assert.equal(element('title-msg').textContent,'connecting');oldHost.resolve();await hostAttempt;assert.equal(run('net'),join);
run("leaveAll('cancelled');");assert(join.closed);join.fire('hostlost');assert.equal(element('title-msg').textContent,'cancelled');join.resolve();await joinAttempt;assert.equal(run('net'),null);assert.equal(element('title-msg').textContent,'cancelled');
let destroyed=0;ctx.roundGame={destroy(){destroyed++;},mview:{dispose(){throw Error('Main duplicated Game disposal');}},players:new Map()};run('game=roundGame;disposeRound();disposeRound();');assert.equal(destroyed,1);
// A reconnect retries the SAME admitted round start, then go and full snapshot.
run("net=new Net();net.isHost=true;net.id='host';net.admissions.add('guest');wireNet();roster=[{id:'host'},{id:'guest'}];activeRoundSeed=7;activeRoundId='round-reconnect';localReady=true;game=new Game({roster,roundId:activeRoundId});game.started=true;");const reconnectHost=run('net');reconnectHost.fire('reconnected','guest');assert.equal(run('game.reconnections'),1);assert.deepEqual(reconnectHost.sent.map(s=>s.msg.t),['start','go']);assert.equal(reconnectHost.sent[0].msg.network,NETWORK_VERSION,'Direct reconnect start retains transport stamp');reconnectHost.fire('message',{t:'ready',seed:7,roundId:'round-reconnect'},'guest');assert.equal(run('game.publications'),1);assert.equal(reconnectHost.sent.at(-1).msg.t,'go');
// Actual async startRound keeps early go until shaders are ready, no second Game.
run("disposeRound();net=new Net();net.id='guest';net.hostConn={peer:'host'};net.isHost=false;wireNet();roster=[{id:'host'},{id:'guest'}];assets={actors:{},props:{},tex:{}};renderer.compileAsync=()=>new Promise(resolve=>window.finishCompile=resolve);");const guest=run('net'),loading=run("startRound(11,'round-early-go');");await pause(50);guest.fire('message',{t:'go',seed:11,roundId:'round-early-go'},'host');assert.equal(run('localReady'),false);assert.equal(run('game.started'),false);const rendersWhileLoading=run('post.renders');run('step(true);');assert.equal(run('post.renders'),rendersWhileLoading,'Loading does not concurrently draw the compiling HDR scene');const beforeDuplicate=run('game');guest.fire('message',{t:'start',seed:11,roundId:'round-early-go',mapVersion:'fixture-map',gameplay:MIQUANG_VERSION,roster:[{id:'host'},{id:'guest'}]},'host');assert.equal(run('game'),beforeDuplicate);run('window.finishCompile();');await loading;assert.equal(run('game.started'),true);assert.equal(run('game.begins'),1);assert.equal(run('current'),null);
// An obsolete compile success/rejection never resurrects loading or kills a new round.
run("renderer.compileAsync=()=>new Promise((resolve,reject)=>{window.finishCompile=resolve;window.failCompile=reject;});");const obsolete=run("startRound(12,'round-old-compile');");await pause(50);run("leaveAll('cancelled shader');window.failCompile(new Error('obsolete compile')); ");await obsolete;assert.equal(run('game'),null);assert.equal(run('current'),'title');assert.equal(element('title-msg').textContent,'cancelled shader');
run("renderer.compileAsync=undefined;game=null;net=null;current='title';");
console.log(JSON.stringify({kind:'V2 main lifecycle VM, no GPU/mic',endcardRedrawOnce:true,qualityScopeFeedback:true,staleHostJoinAndStatus:true,cancelAndHostlost:true,mainDelegatesDisposal:true,reconnectStartGoSnapshot:true,earlyGoRetained:true,duplicateStartKeepsGame:true,staleCompileCannotReviveOrOverwrite:true},null,2));
export {ctx,run,element,documentEvents,windowEvents};

// A current host-loss event retains only safe local diagnostics before close.
run('net=new Net();wireNet();');const failureNet=run('net');
const secret='DO_NOT_RETAIN_token_peer_room_SDP';failureNet.fire('hostlost',{reason:'host-recovery-exhausted',priorFailure:'stale-link-timeout',token:secret,peerId:secret,counters:{received:12,sent:15,rejected:1,backpressure:0,stateThrottled:2,room:secret},trace:Array.from({length:20},()=>({at:123,reason:'data-channel-error',role:'guest',connection:'failed',ice:'failed',admitted:true,failure:true,peerId:secret,error:secret}))});
assert.equal(failureNet.closed,true);assert.equal(run('net'),null);const retained=run('lastTransportFailure');assert.equal(retained.reason,'host-recovery-exhausted');assert.equal(retained.trace.length,16);assert.equal(retained.counters.received,12);assert.equal(JSON.stringify(retained).includes(secret),false);assert.equal(element('title-msg').textContent,'hostLost');
failureNet.fire('hostlost',{reason:'session-expired'});assert.equal(run('lastTransportFailure'),retained,'Obsolete session cannot replace current diagnostics');
assert(Object.isFrozen(retained)&&Object.isFrozen(retained.trace)&&Object.isFrozen(retained.trace[0]));
const unknown=sanitizeFailureSummary({reason:secret,trace:[{reason:secret,connection:secret,ice:secret,role:secret,at:Infinity}],counters:{received:Infinity}});assert.equal(JSON.stringify(unknown).includes(secret),false);assert.equal(unknown.counters.received,0);assert.equal(unknown.trace[0].connection,'unknown');
console.log(JSON.stringify({kind:'host loss local diagnostic retention',retainedBeforeClose:true,bounded16Events:true,noRawIdentityOrCredentialFields:true,staleSessionIgnored:true}));
if(devMode){
 const bench=ctx.window.__cnd.benchmarkV1;assert.equal(bench.version,1);
 for(const seed of [-1,1.2,0x100000000,NaN,Infinity,'12'])await assert.rejects(()=>bench.startSolo({seed}),/uint32/);
 assert.throws(()=>bench.setManualFrames('true'),/boolean/);
 run('net=new Net();net.solo=false;');const room=run('net');
 assert.throws(()=>bench.setManualFrames(true),/solo/);await assert.rejects(()=>bench.startSolo({seed:1}),/solo/);assert.equal(room.closed,false,'Rejected benchmark operation preserves a real room');
 run('net=null;assets={actors:{},props:{},tex:{}};renderer.compileAsync=undefined;');bench.setManualFrames(true);
 await bench.startSolo({seed:0xffffffff});const first=run('game');assert.equal(first.seed,0xffffffff);assert.equal(first.started,true);assert.equal(first.elapsed,0);
 const rendered=run('post.renders'),scale=run('dyn.scale');run('frame(performance.now()+1000);document.hidden=true;lastRaf=performance.now()-1000;ticker.onmessage();');
 assert.equal(first.updates,0,'Manual rAF and background timer never duplicate harness updates');assert.equal(run('post.renders'),rendered);assert.equal(run('dyn.scale'),scale);
 // Only the explicit driver advances actual update hooks in manual mode.
 run('game.update(1/60,{});');assert.equal(first.updates,1);
 await bench.startSolo({seed:7});assert.equal(first.destroyed,true);assert.equal(run('game.started'),true);assert.equal(run('game.elapsed'),0);assert.equal(run('benchmarkManualFrames'),true);
 run('document.hidden=false;');bench.setManualFrames(false);assert.equal(run('lastFrame'),0);assert.equal(run('nextFrame'),0);assert.equal(run('dyn.n'),0);assert(run('performance.now()-last')<100);
 // Background behavior resumes normally, with a fresh clock after the pause.
 run('document.hidden=true;lastRaf=performance.now()-1000;ticker.onmessage();');assert.equal(run('game.updates'),1);assert(run('game.elapsed')<.1);
 run('document.hidden=false;leaveAll();');console.log(JSON.stringify({kind:'DEV benchmark hook CPU lifecycle',seededRealStartPath:true,networkRoomRefused:true,manualFramesSurviveRestart:true,noDuplicateRafOrWorkerUpdate:true,resumeClockReset:true,gpuLaunched:false}));
}else assert.equal(ctx.window.__cnd,undefined,'Production main exposes no DEV handle or benchmark hooks');

run('net=new Net();net.isHost=false;net.hostConn={peer:"host"};wireNet();');const rejectedGuest=run('net');rejectedGuest.failureSummary=()=>({reason:'admission-rejected',trace:[{reason:'data-admitted',at:123,connection:'connected',ice:'connected'}]});rejectedGuest.fire('message',{t:'reject',reason:'version-mismatch'},'host');assert.equal(rejectedGuest.closed,true);assert.equal(run('lastTransportFailure.applicationReject'),'version-mismatch');assert.match(element('title-msg').textContent,/Phiên bản/);assert.notEqual(element('title-msg').textContent,'errStarted');
console.log(JSON.stringify({kind:'reconnect direct-start stamp and application reject retention',transportStamp:true,rejectRetainedBeforeDispose:true,versionMismatchHasAccurateCopy:true}));
export {reconnectHost};
