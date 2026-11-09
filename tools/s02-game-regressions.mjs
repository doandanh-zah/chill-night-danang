// Actual Game methods with lightweight render/DOM spies: no WebGL, network or mic.
import assert from 'node:assert/strict';
globalThis.window={};globalThis.matchMedia=()=>({matches:false});
const {Game}=await import('../src/game.js');
const report={posePackets:0,invalidRequests:0,frames:0,replayRounds:0};
const makePlayer=id=>({id,x:10,z:20,tx:10,tz:20,yaw:0,tyaw:0,pitch:0,flags:2,hidden:null,alive:true,escaped:false,ts:0,track:{push(){},sample(){return false;},reset(){}}});
const guest=makePlayer('guest'),host=makePlayer('host');
let validated=0,heard=0,broadcast=0;
const q={bikes:[],seq:0,mode:'casual',stage:'seek',dreamAt:0,wakes:{},clues:[{}],patrols:[{}],options:[0,1,2],sites:{machines:[{}],stations:[{}]},bikeOf(){return null;},validate(){validated++;return null;},snapshot(){return{stage:this.stage};}};
const g=Object.assign(Object.create(Game.prototype),{seed:42,isHost:true,myId:'host',players:new Map([['host',host],['guest',guest]]),quest:q,level:{size:{x:1600,z:1200},drops:[],hides:[],dynamic:[],bridge:{x0:500,x1:1000}},elapsed:0,time:0,started:true,over:false,netT:0,snapN:0,sentQSeq:-1,collectedDrops:new Set(),mapUntil:0,ai:{active:false,update(){},takeEvents(){return[];},snapshot(){return{x:0,z:0,yaw:0,s:'dormant',a:'idle',v:0,t:null};},hear(){heard++;}},net:{solo:false,broadcast(){broadcast++;}},input:{enabled:false,takeLook(){return[0,0];}},me:{flash:false,hidden:null},mon:{s:'dormant'},props:{update(){}},world:{update(){}},camera:{position:{x:10,z:20}},flashlight:{},audio:{setRiver(){}},voiceNoiseT:0});
for(const method of ['updateNight','updateMonsterView','updateJumpscare','updateRemoteViews','updateAudio','updateHud'])g[method]=()=>{};
const pose={t:'st',x:11,z:21,yaw:1,pitch:.1,ts:100,f:2,v:0};
const signature=()=>JSON.stringify({...guest,track:null});
const invalid=[{t:'st',x:1,z:2},...[...Object.keys(pose)].filter(k=>k!=='t').map(key=>{const p={...pose};delete p[key];return p;}),{...pose,x:NaN},{...pose,z:Infinity},{...pose,yaw:'1'},{...pose,pitch:2},{...pose,ts:-1},{...pose,ts:Number.MAX_SAFE_INTEGER},{...pose,f:2**32+2},{...pose,v:'yes'},{...pose,x:2000},{...pose,b:{},by:0},{...pose,b:0,by:NaN},{...pose,round:41}];
for(const packet of invalid){const before=signature();g.onMessage(packet,'guest');assert.equal(signature(),before,'Malformed/stale pose must be atomic and inert');assert.doesNotThrow(()=>g.makeSnap());assert.doesNotThrow(()=>g.update(.05,{}));report.posePackets++;report.frames++;}
for(const packet of [pose,{...pose,round:42,v:true}]){g.onMessage(packet,'guest');assert.equal(guest.tx,11);assert.equal(guest.pitch,.1);assert.doesNotThrow(()=>g.makeSnap());}
const bike={id:0,rider:'guest',x:10,z:20,yaw:0,locked:false};q.bikes=[bike];q.bikeOf=id=>id==='guest'?bike:null;g.onMessage({...pose,b:0,by:.4,f:34},'guest');assert.equal(bike.x,11);assert.equal(bike.yaw,.4);
for(const packet of [{t:'noise',x:1,z:2},{t:'noise',x:11,z:21,r:Infinity},{t:'noise',x:11,z:21,r:7,spot:{}},{t:'noise',x:1500,z:1100,r:7}]){g.onMessage(packet,'guest');assert.equal(heard,0);}
g.onMessage({t:'noise',x:11,z:21,r:7},'guest');assert.equal(heard,1,'Complete legacy noise without spot still works');
for(const packet of [{k:'clue',id:{}},{k:'clue'},{k:'mount',bike:{}},{k:'take',item:{}},{k:'park',x:NaN,z:1,yaw:0},{k:'drop',id:{}},{k:'hide',spot:{}},{k:'name',pick:'0'},{k:'stare',id:-1},{k:'machine',id:'0'},{k:'rent',station:{}},{k:'unknown'}]){g.onMessage({t:'req',...packet},'guest');assert.equal(validated,0);report.invalidRequests++;}
g.onMessage({t:'req',k:'clue',id:0,round:42},'guest');assert.equal(validated,1);assert(broadcast>0,'Host continues broadcasting after rejected traffic');
// Game owns exactly its round resources. Main must not be required to clean views.
const elements=new Map();globalThis.document={getElementById(id){if(!elements.has(id))elements.set(id,{classList:{add(){}},style:{}});return elements.get(id);}};
const shared={disposed:0},counts={world:0,street:0,views:0,monster:0,breath:0};
for(let round=0;round<3;round++){
 const game=Object.assign(Object.create(Game.prototype),{hideNaming(){},street:{dispose(){counts.street++;}},world:{dispose(){counts.world++;}},level:{dynamic:[1]},players:new Map(Array.from({length:7},(_,i)=>[i,{view:{root:{shared},dispose(){counts.views++;}}}])),remoteLights:[],scene:{remove(){}},mview:{root:{shared},dispose(){counts.monster++;}},camera:{remove(){}},flashlight:{target:{}},mbreath:{stop(){counts.breath++;}},audio:{stopAmbience(){},setTension(){}}});
 document.body={classList:{remove(){}}};game.destroy();game.destroy();report.replayRounds++;
}
assert.deepEqual(counts,{world:3,street:3,views:21,monster:3,breath:3});assert.equal(shared.disposed,0,'Shared FBX/textures remain outside Game disposal');
// Keep reconnect snapshot recovery in the existing CPU CI entry point.
const {snapshotRecoveryReport}=await import('./s02-snapshot-recovery.mjs');
console.log(JSON.stringify({...report,cleanup:counts,snapshotRecovery:snapshotRecoveryReport.checks},null,2));
