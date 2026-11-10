import * as THREE from 'three';
import {NET_HZ,PLAYER,partySpawnOffset} from './config.js';
import {MIQUANG_VERSION} from './miquang/contract.js';
import {GameAuthority} from './miquang/gameplay/authority.js';
import {economyAnchors,selectCatalogTrial} from './miquang/gameplay/adapters.js';
import {createSectionValidators} from './miquang/gameplay/validation.js';
import {localGhostThreat} from './miquang/gameplay/presentation.js';
import {GameplayUI,escapeHtml} from './miquang/gameplay/ui.js';
import {errorText} from './miquang/gameplay/text.js';
import {World} from './world.js';
import {LocalPlayer} from './player.js';
import {MonsterAI} from './monsterAI.js';
import {NavigationHud} from './navigation.js';
import {QuestProps} from './quest-props.js';
import {nearbyTargets,chooseInteractionTarget} from './quest.js';
import {mulberry32} from './rng.js';
import {getLang} from './i18n.js';
import {isTouch} from './input.js';
import {PoseTrack} from './interp.js';
import {assignPlayerSpawns,assignClues,CLUE_HOLD_SECONDS} from './miquang/story/index.js';
import {createClueView} from './miquang/story/view.js';
export {escapeHtml};
const $=id=>document.getElementById(id);
const finite=n=>Number.isFinite(n)&&Math.abs(n)<1000000;
const ECONOMIC=new Set(['cash_pickup','shop_buy','vendor_buy','offer_water','trade_reply','drop_item','take_item','transfer_cash']);
export class Game extends GameAuthority{
 constructor(opts){
  const {modules,level,roster,roundId,net}=opts,rawAnchors=modules.city.buildMiquangAnchors(level),anchors=economyAnchors(rawAnchors,modules.street),world=modules.cityQueries.createMiquangWorldQueries(level);
  const fuelSites=modules.cityFuel&&modules.worldFuel?modules.cityFuel.buildMiquangFuelAnchors(level,rawAnchors):[];
  const trial=selectCatalogTrial(modules.catalog);
  super({catalog:trial.catalog,recipe:trial.recipe,seed:opts.seed,roundId,playerIds:roster.map(p=>p.id),anchors,modules:net.isHost?modules:{},world});
  Object.assign(this,opts);this.modules=modules;this.anchors=anchors;this.worldAuthority=world;this.isHost=net.isHost;this.fuelSites=fuelSites;this.balanceProfile=modules.catalog?'c1-candidate':'default';this.balanceSummary=trial.summary??null;
  if(this.isHost&&fuelSites.length){const seeded=modules.worldFuel.seedWorldFuelOnce(this.run.economy,{sites:fuelSites,context:{roundId,now:this.now,approvedFuelSiteIds:fuelSites.map(s=>s.id)},seedWorldFuelDrops:modules.economy.seedWorldFuelDrops});if(!seeded.accepted)throw Error('World fuel setup refused: '+seeded.reason);this.run.economy=seeded.state;if(seeded.seeded)this.run.revision++;}
  this.started=false;this.finished=false;this.destroyed=false;this.time=0;this.fear=0;this.hit=0;this.deadFx=0;this.netT=0;this.snapshotT=0;this.actionSerial=0;this.poseSerial=0;this.motionSeq=-1;this.motionSerial=0;this.renderProjection=null;this.preparedProps=new WeakSet();this.displayLives=3;this.lastThreat=false;this.lastRecovery=0;
  this.players=new Map();this.world=new World(this.scene,level,this.tex,this.quality);
  this.me=new LocalPlayer(level,this.camera,this.audio,{noise:(x,z,r)=>this.ai?.hear(x,z,r,{now:this.now})});this.me.spawnOffset(roster.findIndex(p=>p.id===this.myId));this.me.applyCamera(0);
  const spawn=level.spawn??{x:level.center(level.spawnCell)[0],z:level.center(level.spawnCell)[1]},setupRng=mulberry32(opts.seed^0x5bd1e995),starts=assignPlayerSpawns({points:anchors.playerSpawns,count:roster.length,rng:setupRng}),clues=assignClues({count:roster.length,rng:setupRng}),siteFor=start=>anchors.clueSites?.find(c=>c.spawnId===start?.id)??null;
  for(const [i,r] of roster.entries()){
   const o=partySpawnOffset(r.index??i),start=starts[i],site=siteFor(start),pose={...this.run.players[r.id],x:start?start.x:spawn.x+o.x,z:start?start.z:spawn.z+o.z,yaw:site&&start?Math.atan2(-(site.x-start.x),-(site.z-start.z)):0,pitch:0,flash:true,speed:0,poseSeq:0};level.collide(pose,PLAYER.radius);this.run.players[r.id]=pose;
   const p={...pose,name:r.name,index:r.index??i,alive:true,escaped:false,track:new PoseTrack(),view:null};
   if(r.id!==this.myId){p.view=modules.actors.createMiquangActor({kind:'player',id:r.id,appearance:{index:p.index},assets:this.actorAssets,quality:this.quality});this.scene.add(p.view.root);}this.players.set(r.id,p);
  }
  const myIndex=roster.findIndex(p=>p.id===this.myId);this.story={site:siteFor(starts[myIndex]),hand:clues[myIndex],read:false,hold:0,progress:0,notes:[],view:null};
  Object.assign(this.me,{x:this.run.players[this.myId].x,z:this.run.players[this.myId].z,yaw:this.run.players[this.myId].yaw});this.me.settle(0);
  this.ai=this.isHost?new MonsterAI(level,mulberry32(this.seed^0x51ed),{anchors,avoid:Object.values(this.run.players)}):null;this.lastGhostState='grace';this.spottedSerial=0;this.omenSerial=0;
  this.mon={x:0,z:0,yaw:0,s:'grace',a:'idle',v:0,t:null};this.monTrack=new PoseTrack();
  this.mview=modules.actors.createMiquangActor({kind:'pursuer',id:'pursuer',assets:this.actorAssets,quality:this.quality});this.scene.add(this.mview.root);
  this.flashPool=modules.render.createFlashlightPool({scene:this.scene,camera:this.camera,maxPlayers:8,quality:this.quality});
  this.fuelView=fuelSites.length&&modules.props&&this.propAssets?modules.worldFuel.createWorldFuelView({scene:this.scene,sites:fuelSites,createItemVisual:modules.props.createItemVisual,assets:this.propAssets,quality:this.quality,heightAt:(x,z)=>level.visualHeightAt(x,z),prepareRoot:root=>this.flashPool.prepare?.(root)}):null;
  this.economyView=modules.cityEconomy&&modules.props&&this.propAssets?modules.cityEconomy.createEconomyView({scene:this.scene,anchors:rawAnchors,assets:this.propAssets,createItemVisual:modules.props.createItemVisual,quality:this.quality,heightAt:(x,z)=>level.visualHeightAt(x,z),prepare:root=>this.flashPool.prepare?.(root),onAssetGap:gap=>console.info('[miquang] economy art gap',gap)}):null;
  // The approved counter footprint is solid; keep every approach clear. No
  // fuelAnchors go into economyView: fuelView is the sole world-pile renderer.
  const shopRadius=modules.cityEconomy?.ECONOMY_VIEW_LIMITS?.shopRadius;
  this.shopColliders=this.economyView&&Number.isFinite(shopRadius)?rawAnchors.shops.map(s=>({x:s.x,z:s.z,r:shopRadius})):[];
  level.dynamic.push(...this.shopColliders);
  if(this.story.site&&modules.props&&this.propAssets)this.story.view=createClueView({scene:this.scene,site:this.story.site,itemId:this.story.hand.rite.prop,createItemVisual:modules.props.createItemVisual,assets:this.propAssets,quality:this.quality,heightAt:(x,z)=>level.visualHeightAt(x,z),prepare:root=>this.flashPool.prepare?.(root)});
  this.props=new QuestProps({scene:this.scene,modules,heightAt:(x,z)=>level.visualHeightAt(x,z),assets:this.propAssets||{},quality:this.quality,onAssetGap:gap=>console.info('[miquang] prop gap',gap)});
  this.streetView=modules.street.createStreetView({scene:this.scene,assets:{...this.actorAssets,heightAt:(x,z)=>level.visualHeightAt(x,z),createActor:options=>{const actor=modules.actors.createMiquangActor({...options,assets:this.actorAssets,quality:this.quality});this.flashPool.prepare?.(actor.root);return actor;}},audio:this.audio.atmosphere??this.audio,quality:this.quality,interpolationSeconds:this.isHost?0:.1,canInterpolate:(a,b,o)=>world.canMove(a,b,o),localActorId:()=>this.myId,language:getLang,onCaption:c=>{$('mq-street-caption').textContent=c?.text||'';},isSuppressed:()=>document.hidden||this.finished});
  this.ui=new GameplayUI(this);this.navigation=new NavigationHud(level,anchors);
  const n=modules.network,sectionValidators=createSectionValidators({anchors,playerIds:roster.map(p=>p.id),streetVersion:modules.street.STREET_VERSION,fuelSites,networkValidators:modules.network});this.sectionValidators=sectionValidators;
  const payloadValidators=n.createPayloadValidators();
  this.hostGate=this.isHost?n.createHostActionGate({roundId,getRun:()=>this.run,actorForPeer:peer=>this.run.players[peer]?.connected&&(peer===net.id||net.admissions?.has(peer))?peer:null,buildContext:actor=>this.context(actor),applyAction:(actor,action)=>{const result=this.action(actor,{version:MIQUANG_VERSION,...action});if(result.accepted)this.publish();return result;},payloadValidators}):null;
  this.snapshotReceiver=this.isHost?null:n.createSnapshotReceiver({hostPeerId:net.hostConn?.peer||net.session?.member.hostId,roundId,sectionValidators});
  this.network=n.attachMiquangNetwork(net,{hostGate:this.hostGate,snapshotReceiver:this.snapshotReceiver,payloadValidators,sectionValidators,onSnapshot:s=>this.receiveSnapshot(s),onResult:r=>this.ui.feedback(r),onRejected:r=>{if(import.meta.env.DEV)console.debug('[miquang] network rejection',r.reason);}});
  this.capture=modules.render.createCapturePresentation({renderer:this.renderer,assets:this.actorAssets,roundId,localActorId:this.myId,quality:this.quality,reducedMotion:opts.reducedMotion===true});
  if(this.isHost)this.tick(0);
  this.initializeLifePresentation();
 }
 initializeLifePresentation(){
  this.lifeHostPeerId=this.isHost?this.net.id:this.net.hostConn?.peer||this.net.session?.member.hostId;
  this.lifeEventReader=this.modules.network.createLifeEventReader({hostPeerId:this.lifeHostPeerId,roundId:this.run.roundId,localActorId:this.myId,playerIds:this.roster.map(p=>p.id)});
  this.lifePresentationNeedsPrime=!this.isHost;this.finalCapturePresented=false;this.worldCaptureUntil=0;
  this.presentationInForeground??=!document.hidden;
  if(this.isHost)this.lifeEventReader.prime(this.lifeHostPeerId,this.snapshot());
 }
 preparePresentation(){return this.capture.prepare();}
 get local(){return this.players.get(this.myId);}
 get elapsed(){return this.now/1000;}
 get dialogOpen(){return this.ui?.openNow===true;}
 begin(){if(this.started||this.finished)return;this.started=true;if(this.presentationInForeground&&!document.hidden){if(this.audio.atmosphere)this.audio.atmosphere.start({roundId:this.run.roundId});else this.audio.startAmbience();}document.body.classList.add('ingame');$('hud').classList.remove('hidden');if(isTouch)$('touch').classList.remove('hidden');if(this.isHost)this.publish();if(this.story.site)this.caption(getLang()==='vi'?'Có ánh lửa le lói ngay gần đây.':'A small flame flickers close by.');}
 projection(){return this.isHost?this.snapshot():this.renderProjection??this.run;}
 async request(action){
  if(!this.started||this.finished)return{accepted:false,reason:'round_finished'};
  const snapshot=this.projection(),envelope={roundId:this.run.roundId,actionId:`a:${++this.actionSerial}`,...action};
  if(ECONOMIC.has(action.kind)&&!Object.hasOwn(action,'expectedRevision'))envelope.expectedRevision=snapshot.economy.revision;
  return this.network.sendAction(envelope);
 }
 receiveSnapshot(s){
  if(this.isHost||this.destroyed||!this.restore(s))return;this.renderProjection=s;
  for(const pose of Object.values(s.players)){const p=this.players.get(pose.id);if(!p)continue;Object.assign(p,pose);p.track.push(s.elapsed*1000,pose.x,pose.z,pose.yaw);}
  const mine=s.players[this.myId];if(mine&&(mine.recoverUntil!==this.lastRecovery||Math.hypot(mine.x-this.me.x,mine.z-this.me.z)>4))this.correctLocal(mine);
  this.consumeLifePresentation(s);this.displayLives=s.teamLives;this.checkEnd();
 }
 correctLocal(p){this.lastRecovery=p.recoverUntil;this.me.x=p.x;this.me.z=p.z;this.me.vx=this.me.vz=0;this.me.settle(0);this.me.applyCamera(this.time);if(this.dialogOpen)this.ui.close();this.cancelHold();}
 publish(peer){if(!this.isHost||this.destroyed)return;this.run.revision++;const result=this.network.publishSnapshot(this.snapshot(),peer);if(!result.accepted&&import.meta.env.DEV)console.warn('[miquang] snapshot refused',result.reason);if(result.accepted&&peer==null){this.snapshotT=0;if(this.terminal)this.finalSnapshotPublished=true;}return result;}
 makeSnap(){return this.modules.network.makeSnapshotEnvelope(this.snapshot());}
 reconnect(id){if(!this.isHost)return;const p=this.run.players[id];if(!p)return;if(!p.connected){const r=this.modules.economy.registerEconomyPlayer(this.run.economy,id,this.context(id));if(!r.accepted)return;this.run.economy=r.state;p.connected=true;p.holding=false;}this.publish(id);}
 playerLeft(id){if(this.isHost){this.playerUnavailable(id);this.publish();}const p=this.players.get(id);if(p){p.connected=false;p.view&&(p.view.root.visible=false);}}
 onMessage(input,from){
  if(!this.started||this.destroyed)return;let msg;try{msg=this.modules.network.cloneWire(input);}catch{return;}
  if(msg.version!==MIQUANG_VERSION||msg.roundId!==this.run.roundId)return;
  if(this.isHost&&msg.t==='mq_pose'){
   const p=this.run.players[from],pose=msg.pose;
   if(!p?.connected||!this.net.admissions?.has(from)||p.recoverUntil>this.now||!pose||Object.keys(msg).some(k=>!['t','version','roundId','pose'].includes(k))||Object.keys(pose).some(k=>!['x','z','yaw','pitch','speed','flash','holding','poseSeq'].includes(k)))return;
   if(![pose.x,pose.z,pose.yaw,pose.pitch,pose.speed].every(finite)||Math.abs(pose.pitch)>1.45||Math.abs(pose.yaw)>100000||pose.speed<0||pose.speed>7||typeof pose.flash!=='boolean'||typeof pose.holding!=='boolean'||!Number.isSafeInteger(pose.poseSeq)||pose.poseSeq<=p.poseSeq)return;
   // Token-bucket distance uses only host elapsed, so packet spam cannot buy travel.
   const delta=Math.min(1,Math.max(0,(this.now-(p.moveAt??this.now))/1000));p.moveBudget=Math.min(3,(p.moveBudget??.6)+delta*6.5);p.moveAt=this.now;
   const distance=Math.hypot(pose.x-p.x,pose.z-p.z);if(distance>p.moveBudget||!this.worldAuthority.canMove(p,pose,{radius:PLAYER.radius}))return;
   p.moveBudget-=distance;Object.assign(p,pose);p.lastObservedAt=this.now;return;
  }
  if(!this.isHost&&msg.t==='mq_motion'&&from===(this.net.hostConn?.peer||this.net.session?.member.hostId)){
   const m=msg.mon;if(!Number.isSafeInteger(msg.seq)||msg.seq<=this.motionSeq||!m||Object.keys(msg).some(k=>!['t','version','roundId','seq','at','mon'].includes(k))||![m.x,m.z,m.yaw,m.v,msg.at].every(finite)||!['grace','idle','wander','chase','investigate','rest','notice'].includes(m.s)||!['idle','walk','run','scream'].includes(m.a))return;
   this.motionSeq=msg.seq;this.mon={...m};this.monTrack.push(msg.at,m.x,m.z,m.yaw);
  }
 }
 cancelHold(){const p=this.run.players[this.myId];if(p)p.holding=false;}
 resetLifePresentationBaseline(){
  this.capture?.cancel();this.worldCaptureUntil=0;this.lifePresentationNeedsPrime=true;
  if(this.isHost){const result=this.lifeEventReader.prime(this.lifeHostPeerId,this.snapshot());if(result.accepted||result.reason==='snapshot-replayed')this.lifePresentationNeedsPrime=false;}
 }
 setPresentationForeground(active){this.presentationInForeground=active===true;this.resetLifePresentationBaseline();}
 consumeLifePresentation(snapshot){
  const silent=this.lifePresentationNeedsPrime||document.hidden||this.presentationInForeground===false;
  const result=this.lifeEventReader[silent?'prime':'receive'](this.lifeHostPeerId,snapshot);
  if(!result.accepted)return result;
  this.lifePresentationNeedsPrime=false;
  for(const event of result.events)this.onLifePresentation(event);
  return result;
 }
 onLifePresentation(event){
  const localVictim=event.actorId===this.myId,localCapture=localVictim&&event.reason==='ghost_capture';
  if(!document.hidden&&this.presentationInForeground!==false){
   if(event.reason==='ghost_capture')this.worldCaptureUntil=this.time+1;
   if(localVictim)this.hit=1;
   if(localCapture){this.post?.triggerAnalog?.('capture');const shown=this.capture.trigger({...event,accepted:true,roundId:this.run.roundId});if(event.remaining===0&&shown)this.finalCapturePresented=true;}
   this.audio.event?.(localCapture?'capture':'failure',{id:`${this.run.roundId}:life:${event.remaining}`});
  }
  this.caption(getLang()==='vi'?`Cả đội mất một mạng. Còn ${event.remaining} mạng chung.`:`One shared life lost. ${event.remaining} shared lives remain.`);
 }
 caption(text){$('feed').textContent=text;this.captionUntil=this.time+6;}
 updateWorldGhostView(ghost,elapsed,dt){
  const animation=!document.hidden&&this.presentationInForeground!==false&&this.time<this.worldCaptureUntil?'capture':ghost.a;
  this.mview.update({x:ghost.x,y:this.level.visualHeightAt(ghost.x,ghost.z),z:ghost.z,yaw:ghost.yaw+Math.PI,speed:ghost.v,animation,state:ghost.s,visible:elapsed>=30&&ghost.s!=='rest',cameraDistance:Math.hypot(this.me.x-ghost.x,this.me.z-ghost.z)},dt);
 }
 clueAvailable(canAct){const s=this.story;return !!s.site&&!s.read&&canAct&&!this.dialogOpen&&Math.hypot(this.me.x-s.site.x,this.me.z-s.site.z)<=2.8&&this.worldAuthority.lineOfSight(this.me,s.site)===true;}
 updateClue(dt,ready){
  const s=this.story;s.view?.update(this.time,s.read);
  s.hold=ready&&this.input.interactHeld?s.hold+dt:0;s.progress=Math.min(1,s.hold/CLUE_HOLD_SECONDS);
  if(s.progress<1)return;
  const vi=getLang()==='vi';s.read=true;s.hold=s.progress=0;s.notes=s.hand.fragments;this.audio.play?.('bell',{vol:.2,duration:1.4});
  this.ui.open({type:'journal',title:vi?'Sổ tay':'Notebook',intro:s.hand.rite.done[vi?0:1]});
 }
 // Sound follows the ghost's own state, the same on every client.
 presentGhostBeats(ghost){
  const previous=this.lastGhostState;if(ghost.s===previous)return;this.lastGhostState=ghost.s;
  if(document.hidden||this.presentationInForeground===false)return;
  if(ghost.s==='notice'){const local=ghost.t===this.myId;this.audio.event?.('spotted',{id:`${this.run.roundId}:spotted:${++this.spottedSerial}`,local});if(local)this.post?.triggerAnalog?.('threat');}
  if(previous==='rest')this.audio.event?.('omen',{id:`${this.run.roundId}:omen:${++this.omenSerial}`,pos:[ghost.x,1.5,ghost.z]});
 }
 checkEnd(){if(this.finished||!this.terminal)return;if(this.isHost&&!this.finalSnapshotPublished){const sent=this.publish();if(!sent?.accepted)return;}if(this.isHost)this.consumeLifePresentation(this.snapshot());this.finished=true;this.ui.close(false);this.onEnd?.({win:this.run.phase==='won',time:Math.floor(this.elapsed),teamLives:this.run.teamLives,localFinalCapture:this.finalCapturePresented===true});}
 update(dt,actions={}){
  if(!this.started||this.destroyed||this.finished)return;this.time+=dt;const voiceLevel=this.voice?.sample?.()??0;if(this.presentationInForeground!==false&&!document.hidden&&this.audio.atmosphere&&this.audio.ctx.state==='running'&&!this.audio.atmosphere.diagnostics().running)this.audio.atmosphere.start({roundId:this.run.roundId});if(!this.isHost)this.now+=dt*1000;
  const snapshot=this.projection(),mine=snapshot.players[this.myId];if(!mine)return;
  const controls=this.input.enabled&&!this.dialogOpen&&document.visibilityState!=='hidden',recovering=mine.recoverUntil>this.now;
  if(controls&&!recovering){const [dx,dy]=this.input.takeLook();this.me.look(dx,dy);if(actions.crouch)this.me.toggleCrouch();if(actions.flash)this.me.toggleFlash();this.me.update(dt,this.input,this.time,this.fear>.4);}else{this.input.takeLook();this.me.vx=this.me.vz=0;this.me.applyCamera(this.time);}
  if(actions.mute&&this.voice)this.voice.setMuted(!this.voice.muted);
  if(actions.journal&&controls)this.ui.open({type:'inventory',title:getLang()==='vi'?'Túi đồ & đồng đội':'Inventory & team'});
  if(actions.map&&controls)this.navigation.open=!this.navigation.open;
  const pose={x:this.me.x,z:this.me.z,yaw:this.me.yaw,pitch:this.me.pitch,speed:this.me.speed,flash:this.me.flash,holding:controls&&!recovering&&this.input.interactHeld,poseSeq:++this.poseSerial};
  if(this.isHost){if(!recovering){this.setPose(this.myId,pose);Object.assign(this.run.players[this.myId],pose);}this.tick(dt);
   this.ai.update(dt,Object.values(this.run.players),{now:this.now,phase:this.run.phase});this.mon=this.ai.snapshot();
   for(const event of this.ai.takeEvents())if(event.type==='capture_requested')this.loseTeamLife({eventId:`ghost:${this.run.roundId}:${event.serial}`,reason:'ghost_capture',actorId:event.actorId,at:this.now});
   const current=this.run.players[this.myId];if(current.recoverUntil!==this.lastRecovery)this.correctLocal(current);
   if(this.run.teamLives<this.displayLives)this.publish();this.consumeLifePresentation(this.snapshot());this.displayLives=this.run.teamLives;
  }
  const state=this.projection();if(!state.economy||!state.ritual||!state.street)return;
  const objectives=this.modules.ritual.getObjectives(state.ritual,state.economy),targets=nearbyTargets(state,this.anchors,this.me,this.modules,getLang()),clueReady=this.clueAvailable(controls&&!recovering),near=clueReady?null:chooseInteractionTarget(targets,state,this.myId,this.modules,{selectedId:this.navigation.selected,lineOfSight:t=>this.worldAuthority.lineOfSight(this.me,t)});
  this.updateClue(dt,clueReady);
  $('prompt').textContent=clueReady?this.story.hand.rite[getLang()==='vi'?'vi':'en']:near&&!this.dialogOpen?`E · ${near.title}`:'';
  if(actions.interact&&controls&&!recovering&&near){
   if(near.type==='altar'&&objectives.final.ready&&!objectives.final.holdingActorId)this.request({kind:'ritual_start'});
   else if(near.action)this.request(near.action).then(r=>{if(!r.accepted)this.caption(errorText(r.reason,getLang()));});else this.ui.open(near);
  }
  // The main ghost is replicated separately as motion, never as a life event.
  this.netT+=dt;this.snapshotT=(this.snapshotT??0)+dt;if(this.netT>=1/NET_HZ){this.netT=0;if(this.isHost){if(this.snapshotT+1e-6>=.2)this.publish();this.net.broadcast({t:'mq_motion',version:MIQUANG_VERSION,roundId:this.run.roundId,seq:++this.motionSerial,at:this.now,mon:this.mon});}
   else this.net.send({t:'mq_pose',version:MIQUANG_VERSION,roundId:this.run.roundId,pose});}
  for(const p of this.players.values()){
   const actual=state.players[p.id];if(!actual)continue;if(this.isHost)Object.assign(p,actual);if(p.id===this.myId)continue;
   const shown={x:actual.x,z:actual.z,yaw:actual.yaw};if(!this.isHost)p.track.sample(shown,performance.now(),dt);
   p.view?.update({x:shown.x,y:this.level.visualHeightAt(shown.x,shown.z),z:shown.z,yaw:shown.yaw+Math.PI,pitch:actual.pitch,speed:actual.speed,torchOn:actual.flash,visible:actual.connected,cameraDistance:Math.hypot(this.me.x-shown.x,this.me.z-shown.z)},dt);
  }
  const ghost={...this.mon};if(!this.isHost)this.monTrack.sample(ghost,performance.now(),dt);
  this.updateWorldGhostView(ghost,state.elapsed,dt);this.presentGhostBeats(ghost);
  this.economyView?.update(state.economy,dt,this.camera);this.fuelView?.update(state.economy);this.props.update(state,dt);for(const root of this.props.view?.root.children||[])if(!this.preparedProps.has(root)){this.flashPool.prepare?.(root);this.preparedProps.add(root);}this.streetView.update(state.street,dt,this.camera);
  const playerBeams=[...this.players.values()].filter(p=>p.id!==this.myId&&p.connected).map(p=>({id:p.id,on:p.flash===true,origin:p.view.lightOrigin,direction:p.view.lightDir}));
  const streetBeams=(this.streetView.lightSources?.()||[]).sort((a,b)=>Math.hypot(a.lightOrigin.x-this.me.x,a.lightOrigin.z-this.me.z)-Math.hypot(b.lightOrigin.x-this.me.x,b.lightOrigin.z-this.me.z)).map(a=>({id:a.id,on:a.on===true,origin:a.lightOrigin,direction:a.lightDir}));
  this.flashPool.update({local:{on:this.me.flash},remotes:[...playerBeams,...streetBeams].slice(0,7)});this.navigation.update(this,state,getLang());this.ui.update(state,objectives);
  const ghostHere=state.elapsed>=30&&ghost.s!=='rest';this.world.monsterPos=ghostHere?ghost:null;this.world.update(this.time,this.camera.position);
  const localThreat=localGhostThreat({ghost,player:{...state.players[this.myId],x:this.me.x,z:this.me.z},actorId:this.myId,elapsed:state.elapsed,now:this.now,hidden:document.hidden||this.presentationInForeground===false}),threat=localThreat==='chase',distance=Math.hypot(this.me.x-ghost.x,this.me.z-ghost.z);this.fear+=((localThreat==='calm'?0:Math.max(threat?.65:0,Math.max(0,1-distance/20)*.6))-this.fear)*Math.min(1,dt*3);this.hit=Math.max(0,this.hit-dt*2);this.deadFx=recovering?.35:0;
  if(threat&&!this.lastThreat)this.post?.triggerAnalog?.('threat');this.lastThreat=threat;this.audio.updateListener(this.camera);this.audio.setTension(this.fear,threat);this.audio.heartbeat?.(dt,this.fear);
  const k=state.ritual.kitchen,site=this.anchors.kitchenSites.find(s=>s.id===k.siteId);
  this.audio.atmosphere?.update({speaking:voiceLevel>.1,interaction:this.dialogOpen,ghostPosition:ghostHere?ghost:null,pursuit:threat,threat:localThreat,kitchen:{position:site,burning:k.lit&&!k.served,simmering:['cooking','finishing'].includes(k.stage)}});
  $('stamina').firstElementChild.style.width=`${this.me.stamina*100}%`;$('mic-ind').classList.toggle('hidden',!this.voice?.stream);$('mic-ind').classList.toggle('muted',!!this.voice?.muted);if(this.time>this.captionUntil)$('feed').textContent='';this.checkEnd();
 }
 destroy(){if(this.destroyed)return;this.destroyed=true;this.story?.view?.dispose();this.capture?.dispose();this.lifeEventReader?.close();this.network?.close();this.ui?.dispose();this.flashPool?.dispose();this.streetView?.dispose();this.fuelView?.dispose();this.economyView?.dispose();this.props?.dispose();if(this.shopColliders?.length)this.level.dynamic=this.level.dynamic.filter(o=>!this.shopColliders.includes(o));$('mq-street-caption').textContent='';this.navigation?.dispose();for(const p of this.players.values())p.view?.dispose();this.mview?.dispose();this.world?.dispose();this.audio.stopAmbience();this.audio.setTension(0,false);$('hud').classList.add('hidden');$('touch').classList.add('hidden');document.body.classList.remove('ingame');}
}
