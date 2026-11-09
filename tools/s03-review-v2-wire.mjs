// Read-only CPU reproductions against a pinned S02 Git object. No browser/provider.
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {MIQUANG_VERSION,ITEM_IDS,INVENTORY_SLOTS} from '../src/miquang/contract.js';
import {createSectionValidators,validRoundId} from '../src/miquang/network/index.js';
const ref=process.env.S03_REVIEW_SHA||'af5c1a8';
const sha=execFileSync('git',['rev-parse',ref+'^{commit}'],{encoding:'utf8'}).trim();
const read=path=>execFileSync('git',['show',sha+':'+path],{encoding:'utf8'});
const gameSource=read('src/game.js'),mainSource=read('src/main.js'),validationSource=read('src/miquang/gameplay/validation.js');
const strip=s=>s.replace(/^import .*;\r?\n/gm,'').replace(/^export\s*\{.*\};\r?\n/gm,'').replaceAll('export class ','class ').replaceAll('export function ','function ').replaceAll('import.meta.env.DEV','false');
const node={textContent:'',classList:{toggle(){}},firstElementChild:{style:{}}};
const document={visibilityState:'visible',getElementById:()=>node};
class Parent {get terminal(){return ['won','lost'].includes(this.run.phase);}}
const Game=Function('GameAuthority','NET_HZ','PLAYER','MIQUANG_VERSION','document','nearbyTargets','getLang',strip(gameSource)+'\nreturn Game;')(Parent,15,{radius:.3},MIQUANG_VERSION,document,()=>[],()=> 'vi');
const noop=()=>{};
function terminalUpdate(phase,dt){
 const sent=[],ended=[],g=Object.create(Game.prototype);
 const run={version:MIQUANG_VERSION,roundId:'review-opaque-round',phase:'explore',teamLives:1,revision:1,elapsed:1,players:{host:{id:'host',connected:true,recoverUntil:0}},economy:{},ritual:{kitchen:{siteId:null,lit:false,served:false,stage:'setup'}},street:{}};
 Object.assign(g,{started:true,destroyed:false,finished:false,time:0,now:1000,captionUntil:0,isHost:true,myId:'host',run,me:{x:0,z:0,yaw:0,pitch:0,speed:0,flash:true,stamina:1,applyCamera:noop},input:{enabled:false,takeLook:()=>[0,0],interactHeld:false},
  audio:{updateListener:noop,setTension:noop,heartbeat:noop},ui:{openNow:false,close:noop,update:noop},projection:()=>run,snapshot:()=>run,setPose:noop,
  tick:()=>{run.phase=phase;run.teamLives=phase==='lost'?0:1;},ai:{update:noop,snapshot:()=>({x:10,z:10,yaw:0,v:0,s:'idle',a:'idle'}),takeEvents:()=>[]},
  lastRecovery:0,displayLives:1,onLifePresentation:noop,onEnd:e=>ended.push(e),modules:{ritual:{getObjectives:()=>({final:{ready:false}})}},anchors:{kitchenSites:[]},worldAuthority:{lineOfSight:()=>true},
  netT:0,publish(){sent.push('mq_snapshot');this.finalSnapshotPublished=true;return{accepted:true};},net:{broadcast:m=>sent.push(m.t)},players:new Map(),mview:{update:noop},level:{heightAt:()=>0},flashPool:{update:noop},props:{update:noop,view:{root:{children:[]}}},preparedProps:new WeakSet(),streetView:{update:noop},navigation:{update:noop},world:{update:noop},camera:{position:{}},fear:0,hit:0,lastThreat:false});
 Game.prototype.update.call(g,dt,{});Game.prototype.update.call(g,dt,{});
 return{phase,dt,localFinished:g.finished,endCount:ended.length,sent};
}
function mainWire({host,started}){
 const a=mainSource.indexOf('function wireNet() {'),b=mainSource.indexOf('// ---------- round ----------',a);
 const source=mainSource.slice(a,b);
 return Function('MIQUANG_VERSION','validRoundId','actualReconnect',`
 const sent=[],handlers={},counters={starts:0,begins:0,messages:0};
 let net={isHost:${host},id:${JSON.stringify(host?'host':'guest')},locked:true,admissions:new Set(['guest']),hostConn:{peer:'host'},on:(k,fn)=>handlers[k]=fn,send:m=>sent.push(m),broadcast:m=>sent.push(m),sendTo:(id,m)=>sent.push({...m,to:id})};
 let session=net,roster=[{id:'host'},{id:'guest'}],activeRoundSeed=1,activeRoundId='review-opaque-round',readySet=new Set(['host']),localReady=true,pendingGoRoundId=null,current='loading',voice=null;
 const MAP_VERSION='review-map',MAX_PLAYERS=8,audio={play:()=>{}},t=x=>x;
 let game={isHost:${host},started:${started},run:{players:{guest:{id:'guest',connected:true}}},publish:id=>sent.push({t:'mq_snapshot',to:id}),onMessage:()=>counters.messages++,reconnect:actualReconnect};
 function startRound(seed,round){counters.starts++;game.started=false;activeRoundSeed=seed;activeRoundId=round;}
 function beginRound(){counters.begins++;game.started=true;}
 function maybeGo(){if(!net.isHost||!game||game.started||!localReady)return;if(roster.every(r=>readySet.has(r.id))){net.broadcast({t:'go',seed:activeRoundSeed,roundId:activeRoundId});beginRound();}}
 const leaveAll=()=>{},backToLobby=()=>{},broadcastLobby=()=>{},renderLobby=()=>{};
 ${source}
 wireNet();
 return {emit:(type,...args)=>handlers[type]?.(...args),sent,counters,state:()=>({gameStarted:game.started,localReady,readyCount:readySet.size})};
 `)(MIQUANG_VERSION,validRoundId,Game.prototype.reconnect);
}
const loading=mainWire({host:true,started:false});loading.emit('reconnected','guest');
const running=mainWire({host:true,started:true});running.emit('reconnected','guest');
const duplicate=mainWire({host:false,started:true});const start={t:'start',mapVersion:'review-map',gameplay:MIQUANG_VERSION,roundId:'review-opaque-round',seed:1,roster:[{id:'host'},{id:'guest'}]};
duplicate.emit('message',start,'host');duplicate.emit('message',start,'host');
const readyGuest=mainWire({host:false,started:false});
for(const msg of loading.sent)readyGuest.emit('message',msg,'host');
for(const msg of readyGuest.sent)if(msg.t==='ready')loading.emit('message',msg,'guest');
for(const msg of loading.sent)if(msg.t==='go')readyGuest.emit('message',msg,'host');
const goGuest=mainWire({host:false,started:false});for(const msg of running.sent)goGuest.emit('message',msg,'host');
const motion=Object.create(Game.prototype);Object.assign(motion,{started:true,destroyed:false,isHost:true,run:{roundId:'review-opaque-round',players:{guest:{connected:true,x:0,z:0,poseSeq:0,recoverUntil:0}}},now:1000,modules:{network:await import('../src/miquang/network/index.js')},net:{admissions:new Set(['guest'])},worldAuthority:{canMove:()=>true}});
const pose={t:'mq_pose',version:MIQUANG_VERSION,roundId:'review-opaque-round',pose:{x:.1,z:0,yaw:0,pitch:0,speed:1,flash:true,holding:false,poseSeq:1}};
Game.prototype.onMessage.call(motion,pose,'intruder');const forgedIgnored=motion.run.players.guest.x===0;
Game.prototype.onMessage.call(motion,pose,'guest');const validPoseAccepted=motion.run.players.guest.x===.1;
Game.prototype.onMessage.call(motion,{...pose,pose:{...pose.pose,x:.2}},'guest');const stalePoseIgnored=motion.run.players.guest.x===.1;
const waiting=Object.create(Game.prototype);Object.assign(waiting,{started:false,isHost:false,destroyed:false,run:{phase:'explore'},myId:'guest',players:new Map(),ui:{},lastRecovery:0,me:{x:0,z:0},displayLives:3,restore(s){this.run=s;return true;}});
Game.prototype.receiveSnapshot.call(waiting,{phase:'explore',teamLives:3,elapsed:1,players:{guest:{id:'guest',x:0,z:0,recoverUntil:0}}});
const proof={at:new Date().toISOString(),reviewedSource:sha,scope:'Actual S02 methods with explicit fake DOM/render/authority fixtures; CPU only. Main source handlers extracted from pinned Git object; no edits to S02.',
 terminalUpdates:[terminalUpdate('lost',.016),terminalUpdate('won',.016),terminalUpdate('lost',.08)],
 reconnect:{duringReady:{sent:loading.sent,...loading.state(),guestRecoveredStarted:readyGuest.state().gameStarted},afterGoLost:{sent:running.sent,snapshotRestoredWhileLoading:!!waiting.renderProjection,snapshotAloneDoesNotBegin:!waiting.started,guestRecoveredStarted:goGuest.state().gameStarted}},
 duplicateStart:{sameRoundDeliveryCount:2,startRoundCalls:duplicate.counters.starts,...duplicate.state()},
 poseGuards:{forgedIgnored,validPoseAccepted,stalePoseIgnored},
 cadence:{fullSnapshotCallInsideEveryNetHzTick:/this\.netT>=1\/NET_HZ\)\{[^\n]*this\.publish\(\)/.test(gameSource),netHz:15},
 voiceLevel:{sampleCallInGame:/voice(?:\?\.|\.)sample(?:\?\.)?\(/.test(gameSource),sampleCallInMain:/voice(?:\?\.|\.)sample(?:\?\.)?\(/.test(mainSource),readsVoiceLevel:gameSource.includes('this.voice?.level')||gameSource.includes('voiceLevel')},
};
// Optional current committed S07 API comparison. No durable hard dependency.
if(process.env.S03_S07_DIR){
 const e=await import(process.env.S03_S07_DIR+'/src/miquang/economy/index.js');
 const validators=Function('MIQUANG_VERSION','ITEM_IDS','INVENTORY_SLOTS',strip(validationSource)+'\nreturn createSectionValidators;')(MIQUANG_VERSION,ITEM_IDS,INVENTORY_SLOTS);
 const anchors=structuredClone(e.FIXTURE_ANCHORS),ids=['host','guest'],roundId='review-opaque-round';
 const own=createSectionValidators();const theirs=validators({anchors,playerIds:ids,streetVersion:MIQUANG_VERSION+'/street1'});
 let state=e.createEconomy({seed:1,playerIds:ids,anchors,roundId});const cashSiteId=Object.keys(state.cashSites)[0];
 for(let i=0;i<21;i++){
  const now=i*45000+1;const advanced=e.advanceEconomy(state,{roundId,now});if(advanced.accepted)state=advanced.state;
  const r=e.reduceEconomy(state,'host',{roundId,actionId:'earn-'+i,kind:'cash_pickup',expectedRevision:state.revision,cashSiteId},{roundId,now,alivePlayers:ids,playerPos:{x:0,z:0},nearDropIds:[cashSiteId]});
  if(!r.accepted)throw Error('cash fixture rejected '+r.reason);state=r.state;
 }
 const run={roundId,players:{host:{id:'host',connected:true},guest:{id:'guest',connected:true}}};
 const before=e.economySnapshot(state),r=e.recoverPlayerEconomy(state,'host',{roundId,now:state.now});if(!r.accepted)throw Error('recovery fixture rejected');
 const after=e.economySnapshot(r.state);
 const fresh=e.createEconomy({seed:1,playerIds:ids,anchors,roundId});const seeded=e.seedWorldFuelDrops(fresh,[{id:'fuel-review',itemId:'firewood',qty:20,x:10,z:20}],{roundId,now:1,approvedFuelSiteIds:['fuel-review']});
 if(!seeded.accepted)throw Error('fuel fixture rejected');const fuel=e.economySnapshot(seeded.state);
 proof.s07={ownerHead:execFileSync('git',['-C',process.env.S03_S07_DIR,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),cash:{earnedBeforeRecovery:before.wallets.host,baselineS02Accepted:theirs.economy(before,run),recoveryCashQty:Object.values(after.drops).find(d=>d.itemId===null)?.qty,s02AfterRecoveryAccepted:theirs.economy(after,run),s03AfterRecoveryAccepted:own.economy(after,run)},fuel:{s02Accepted:theirs.economy(fuel,run),s03Accepted:own.economy(fuel,run)}};
}
await fs.writeFile(process.env.S03_REVIEW_PROOF||'docs/miquang-v2/S03-evidence/s02-wire-review.json',JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof,null,2));
