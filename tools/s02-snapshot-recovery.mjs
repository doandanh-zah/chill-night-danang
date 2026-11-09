// CPU-only recovery fixture: real host request/event/snapshot and client Game +
// LocalPlayer methods. Deliberately lose hide/unhide events during data recovery.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
globalThis.window={};globalThis.matchMedia=()=>({matches:false});
const elements=new Map();const element=id=>{if(!elements.has(id))elements.set(id,{className:'hidden',classList:{add(){},remove(){}},style:{},querySelector(){return null;}});return elements.get(id);};
const {Game}=await import('../src/game.js');const {generateLevel}=await import('../src/level.js');const {QuestState}=await import('../src/quest.js');const {LocalPlayer}=await import('../src/player.js');const {PoseTrack}=await import('../src/interp.js');
globalThis.document={getElementById:element,querySelector(){return null;}};
const level=generateLevel(48271),ids=['host','local','other'];assert(level.hides.length>1);
const player=id=>({id,name:id,x:470,z:562,tx:470,tz:562,yaw:0,tyaw:0,pitch:0,flags:0,hidden:null,alive:true,escaped:false,ts:0,track:new PoseTrack()});
const audioCalls=[];const audio={play(name){audioCalls.push(name);}};
const base=id=>Object.assign(Object.create(Game.prototype),{seed:48271,isHost:id==='host',myId:id,started:true,over:false,players:new Map(ids.map(id=>[id,player(id)])),level,quest:new QuestState(level,3,'casual',48271),occupied:new Map(),collectedDrops:new Set(),mapUntil:0,elapsed:100,snapN:0,sentQSeq:-1,eventSerial:0,journalSeen:0,audio,world:{drops:new Map(),setBlackout(){}},showFeed(){},net:{broadcast(){},send(){}},ai:{active:false,hear(){}},riding:null,voice:{drop(){}},me:null});
const host=base('host'),client=base('local');client.me=new LocalPlayer(level,{},audio,{});
const report={kind:'CPU actual-Game authoritative snapshot recovery',browser:false,gpu:false,deliberatelyDroppedEvents:['hide','unhide'],checks:{}};
let timestamp=100;const snapshot=()=>({...host.makeSnap(true),ts:timestamp+=100});
const deliver=s=>client.onMessage(s,'host');
const stand=(id,spot)=>{const p=host.players.get(id);p.x=p.tx=spot.x;p.z=p.tz=spot.z;};
stand('local',level.hides[0]);Object.assign(client.me,{x:level.hides[0].x,z:level.hides[0].z});
// Host receives and accepts a real hide request; event delivery is deliberately lost.
host.handleRequest('local',{k:'hide',spot:0});assert.equal(host.players.get('local').hidden,0);
const hiddenSnap=snapshot();deliver(hiddenSnap);
assert.equal(client.local.hidden,0,'Forced snapshot must repair the local authority hiding flag');
assert.equal(client.me.hidden,level.hides[0],'Forced snapshot must enter the actual LocalPlayer hiding state');
assert.equal(element('hide-overlay').className,level.hides[0].type);assert.equal(client.occupied.get(0),'local');assert.equal(client.findInteractTarget().kind,'unhide');report.checks.missedHideRepairsControllerOverlayAndPrompt=true;
const audioAfterHide=audioCalls.length;deliver(hiddenSnap);assert.equal(audioCalls.length,audioAfterHide,'Repeated snapshot must not repeat entry sound/actions');report.checks.repeatedSnapshotIsIdempotent=true;
// Host accepts unhide, but this event is lost too. Client must not stay trapped.
host.handleRequest('local',{k:'unhide'});const unhiddenSnap=snapshot();deliver(unhiddenSnap);
assert.equal(client.local.hidden,null);assert.equal(client.me.hidden,null);assert.equal(element('hide-overlay').className,'hidden');assert.equal(client.occupied.has(0),false);assert.notEqual(client.findInteractTarget()?.kind,'unhide');
assert(Math.hypot(client.me.x-level.hides[0].exitX,client.me.z-level.hides[0].exitZ)<1.5,'Actual LocalPlayer exit collision keeps a valid exit position');report.checks.missedUnhideReleasesControllerAndSlot=true;
const elapsed=client.elapsed,audioAfterExit=audioCalls.length;deliver(hiddenSnap);assert.equal(client.me.hidden,null,'Old snapshot must not put the client back in a hiding spot');assert.equal(client.elapsed,elapsed);assert.equal(audioCalls.length,audioAfterExit);report.checks.olderSnapshotDoesNotRewindAuthority=true;
// A second accepted host state may share a millisecond stamp with the previous snapshot.
stand('other',level.hides[1]);host.handleRequest('other',{k:'hide',spot:1});const occupiedSnap={...snapshot(),ts:unhiddenSnap.ts};deliver(occupiedSnap);
assert.equal(client.players.get('other').hidden,1);assert.equal(client.occupied.get(1),'other');report.checks.sameTimestampAndRemoteOccupiedRepair=true;
host.handleRequest('other',{k:'unhide'});deliver(snapshot());assert.equal(client.occupied.has(1),false);report.checks.remoteUnhideClearsOccupiedSlot=true;
// Correct host quest snapshots continue to recover carrier ownership after departure.
host.quest.stage='call';host.quest.items.lantern.holder='other';host.quest.items.lantern.lit=true;host.quest.seq++;deliver(snapshot());assert.equal(client.quest.holderOf('lantern'),'other');
host.playerLeft('other');const departed=snapshot();deliver(departed);assert.equal(client.quest.holderOf('lantern'),null);assert(client.quest.items.lantern.ground);assert.equal(client.players.get('other').alive,false);report.checks.departedCarrierDropsAndSnapshotRepairsOwnership=true;
const dropped=host.quest.items.lantern;stand('local',dropped);host.handleRequest('local',{k:'take',item:'lantern'});stand('host',dropped);host.handleRequest('host',{k:'take',item:'lantern'});deliver(snapshot());assert.equal(host.quest.holderOf('lantern'),'local');assert.equal(client.quest.holderOf('lantern'),'local');report.checks.droppedLanternHasOneNewCarrier=true;
const before=JSON.stringify({q:client.quest.snapshot(),occupied:[...client.occupied],elapsed:client.elapsed});client.onMessage({...departed,round:48270,ts:999999},'host');assert.equal(JSON.stringify({q:client.quest.snapshot(),occupied:[...client.occupied],elapsed:client.elapsed}),before);report.checks.previousRoundCannotRewindState=true;
// Snapshots repair host-owned flags, not the client's ordinary local walking pose.
Object.assign(client.me,{x:470,z:562});deliver(snapshot());assert.deepEqual([client.me.x,client.me.z],[470,562]);report.checks.localWalkingPoseRemainsLocallyControlled=true;
if(process.env.S02_RECOVERY_REPORT)await writeFile(process.env.S02_RECOVERY_REPORT,JSON.stringify(report,null,2)+'\n');if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(report,null,2));
export {report as snapshotRecoveryReport};
