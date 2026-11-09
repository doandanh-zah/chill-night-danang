// Execute actual main.js handlers in a VM with DOM/render/transport spies.
// No browser, GPU, microphone or external service. This isolates lifecycle races.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
const elements=new Map();
const element=id=>{assert(ids.has(id)||id.endsWith(':child'),'Unknown runtime DOM id: '+id);if(!elements.has(id))elements.set(id,{value:'',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}},addEventListener(){},querySelector(){return element(id+':child');},querySelectorAll(){return[];},focus(){},append(){},replaceChildren(){}});return elements.get(id);};
const sessions=[];
class Net {
 constructor(){this.handlers={};this.id='test';this.closed=false;sessions.push(this);}
 on(k,fn){(this.handlers[k]||=[]).push(fn);}
 fire(k,...args){for(const fn of this.handlers[k]||[])fn(...args);}
 host(){return new Promise(resolve=>{this.resolve=resolve;});}
 join(){return this.host();}
 close(){this.closed=true;}
}
class Renderer{setPixelRatio(){}setSize(){}setRenderTarget(){}clear(){}render(){}}
class Camera{constructor(fov){this.fov=fov;}updateProjectionMatrix(){}}
class Scene{add(){}}
class PostFX{constructor(){this.renders=0;}setSize(){}dispose(){this.disposed=true;}render(){this.renders++;}}
class Input{constructor(){this.keys=new Set();this.edges=new Set();}resetTouchState(){}releaseLock(){}requestLock(){}takeActions(){return{};}}
class Audio{setVolume(){}setAmbientVolume(){}resume(){}stopAmbience(){}setTension(){}event(){}}
const ctx=vm.createContext({console,THREE:{WebGLRenderer:Renderer,Scene,Color:class{},FogExp2:class{},AmbientLight:class{},PerspectiveCamera:Camera},PostFX,Input,AudioEngine:Audio,Net,isTouch:false,window:{devicePixelRatio:1},document:{getElementById:element,querySelectorAll(){return[];},addEventListener(){}},localStorage:{getItem(){return null;},setItem(){}},innerWidth:1000,innerHeight:700,addEventListener(){},Worker:class{},URL:{createObjectURL(){return'fixture';}},Blob:class{},setTimeout,clearTimeout,performance,requestAnimationFrame(){},boundedPixelRatio:(w,h,p)=>p,getLang:()=> 'vi',t:x=>x,nt:x=>x,escapeHtml:x=>x,MAP_VERSION:"fixture-map",MAX_PLAYERS:8});
let source=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
source=source.replace(/^import .*;\n/gm,'').replaceAll('import.meta.env.DEV','false');source=source.slice(0,source.lastIndexOf('\nboot()'));
vm.runInContext(source,ctx);
const run=code=>vm.runInContext(code,ctx);
run("game={me:{camOverride:true},quality:'high',fear:0};camera.fov=28;post=new PostFX();endingFrozen=true;resize();");
assert.equal(run('camera.fov'),28,'Resize keeps a cutscene/endcard lens');
run("document.getElementById('night-rim').style.opacity=.8;onRoundEnd({win:true,time:100});");assert.equal(element('night-rim').style.opacity,0,'Endcard clears the gaze overlay');
run('step(true);');assert.equal(run('post.renders'),1,'Endcard redraws after resize');run('step(true);');assert.equal(run('post.renders'),1,'Frozen endcard does not redraw every frame');
run("game.me.camOverride=false;resize();");assert.equal(run('camera.fov'),72);
run("document.getElementById('set-quality').onchange({target:{value:'low'}});");assert.equal(run('settings.quality'),'low');assert.equal(run('game.quality'),'high');assert.match(element('quality-note').textContent,/vòng sau/,'Geometry change is explicitly deferred, render setting immediate');
run("document.getElementById('set-quality').onchange({target:{value:'bogus'}});");assert.equal(run('settings.quality'),'low');
run("game=null;current='title';attract={};document.getElementById('code').value='ABCDE';");
const hostAttempt=run("document.getElementById('btn-host').onclick();");const oldHost=sessions.at(-1);
const joinAttempt=run("document.getElementById('btn-join').onclick();");const join=sessions.at(-1);assert(oldHost.closed);
oldHost.fire('status',{phase:'hosting'});assert.equal(element('title-msg').textContent,'connecting');
oldHost.resolve();await hostAttempt;assert.equal(run('net'),join,'Late host completion cannot overwrite join');
run("leaveAll('cancelled');");assert(join.closed);join.fire('hostlost');assert.equal(element('title-msg').textContent,'cancelled','Stale hostlost cannot rewrite new title state');
join.resolve();await joinAttempt;assert.equal(run('net'),null,'Late join cannot revive closed lobby');assert.equal(element('title-msg').textContent,'cancelled');
let destroyed=0;ctx.roundGame={destroy(){destroyed++;},mview:{dispose(){throw Error('Main duplicated Game disposal');}},players:new Map()};run('game=roundGame;disposeRound();disposeRound();');assert.equal(destroyed,1);
console.log(JSON.stringify({cutsceneResize:true,endcardRedrawOnce:true,qualityScopeFeedback:true,staleHostJoinAndStatus:true,cancelAndHostlost:true,mainDelegatesDisposal:true},null,2));
