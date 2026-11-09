import {MIQUANG_VERSION,TEAM_LIVES,ACTION_KINDS,RUN_PHASES} from '../contract.js';
const ACTIONS=new Set(ACTION_KINDS),REASONS=new Set(['ghost_capture','tourist_overprice','convoy_hit']);
const ECONOMY=new Set(['cash_pickup','shop_buy','offer_water','trade_reply','drop_item','take_item','transfer_cash','vendor_buy']);
export const GAME_LIMITS=Object.freeze({graceSeconds:30,recoverSeconds:2.5,damageGraceSeconds:8,actionCache:16384,eventCache:4096,maxActionId:100,maxPrice:1000000});
const clone=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,95}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const primitive=(v,depth=0)=>depth<6&&(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=256||typeof v==='number'&&Number.isFinite(v)||Array.isArray(v)&&v.length<=32&&v.every(x=>primitive(x,depth+1))||v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length<=24&&Object.entries(v).every(([k,x])=>!['__proto__','prototype','constructor'].includes(k)&&primitive(x,depth+1)));

const eventIdValid=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
// The browser Game inherits this authority. This is the sole team-life writer;
// injected module reducers never receive a writable reference to run.teamLives.
export class GameAuthority {
 constructor({seed,roundId,playerIds,anchors,modules={},catalog,recipe,world={}}){
  if(!id(roundId)||!Array.isArray(playerIds)||playerIds.length<1||playerIds.length>8||new Set(playerIds).size!==playerIds.length||playerIds.some(p=>!id(p)))throw Error('Invalid round identity/party');
  this.seed=seed;this.modules=modules;this.worldAuthority=world;this.anchors=anchors||{};this.now=0;this.actions=new Map();this.penalties=new Map();this.notifications=[];this.endCount=0;this.hostTickId=0;
  this.run={version:MIQUANG_VERSION,roundId,revision:0,phase:'explore',teamLives:TEAM_LIVES,lifeEvents:[],
   economy:modules.economy?.createEconomy({seed,playerIds,catalog,anchors:this.anchors,roundId})??null,
   ritual:modules.ritual?.createRitual({seed,anchors:this.anchors,recipe})??null,
   street:modules.street?.createStreetSimulation({seed,routes:{vendor:this.anchors.vendorRoute,convoys:this.anchors.convoyRoutes},anchors:this.anchors})??null,
   players:Object.fromEntries(playerIds.map(actorId=>[actorId,{id:actorId,connected:true,x:0,z:0,recoverUntil:0,protectedUntil:0,holding:false,lastObservedAt:0}]))};
 }
 get terminal(){return this.run.phase==='won'||this.run.phase==='lost';}
 get missingModules(){return ['economy','ritual','street'].filter(k=>!this.modules[k]);}
 reject(reason){return{accepted:false,reason,revision:this.run.revision};}
 setPose(actorId,pose){const p=this.run.players[actorId];if(!p?.connected||!Number.isFinite(pose?.x)||!Number.isFinite(pose?.z))return false;p.x=pose.x;p.z=pose.z;p.holding=pose.holding===true;p.lastObservedAt=this.now;return true;}
 context(actorId,extra={}){
  const p=this.run.players[actorId]||{x:0,z:0},near=(list,r)=>list.filter(a=>{const t=a.approach??a;return Number.isFinite(t.x)&&Number.isFinite(t.z)&&Math.hypot(t.x-p.x,t.z-p.z)<=r;}).map(a=>a.id);
  const economy=this.run.economy&&this.modules.economy?.economySnapshot(this.run.economy);
  const street=this.run.street&&this.modules.street?.streetSnapshot(this.run.street);
  const vendor=street?.vendor, vendorId=this.modules.street?.VENDOR_ID;
  const visible=a=>this.worldAuthority.lineOfSight?.(p,a)===true;
  const shops=(this.anchors.shops||[]).filter(a=>a.id!==vendorId);
  if(vendor&&vendorId)shops.push({...vendor,id:vendorId});
  const sites=near(this.anchors.cashSites||[],2.5);
  const fuelIds=this.modules.worldFuel?.getNearbyWorldFuelTargets(economy,p,{canReach:(a,b)=>this.worldAuthority.lineOfSight?.(a,b)===true&&this.worldAuthority.canMove?.(a,b,{radius:.3})===true}).map(t=>t.dropId)||[];
  const dropIds=Object.values(economy?.drops||{}).filter(d=>sites.includes(d.siteId)).map(d=>d.id);
  return{...extra,now:this.now,phase:this.run.phase,roundId:this.run.roundId,getItemCount:(owner,item)=>economy?.inventories?.[owner]?.[item]??0,playerPos:{x:p.x,z:p.z},alivePlayers:Object.values(this.run.players).filter(p=>p.connected&&p.recoverUntil<=this.now).map(p=>p.id),
   nearShopIds:near(shops.filter(visible),2.8),nearTouristIds:near((street?.tourists||[]).filter(a=>a.state==='waiting'&&visible(a)),3),nearDropIds:[...sites,...dropIds,...fuelIds],dropSiteId:sites[0],stoppedVendorIds:vendor?.state==='stopped'&&vendor.stoppedUntil>this.now/1000&&vendor.speed<=.02&&visible(vendor)?[vendorId]:[],anchors:this.anchors,economy};
 }
 streetContext(now=this.now/1000){return{isHost:true,roundId:this.run.roundId,now,phase:this.run.phase,teamLives:this.run.teamLives,
  actors:Object.values(this.run.players).filter(p=>p.connected).map(p=>({id:p.id,x:p.x,z:p.z,alive:true,incapacitated:p.recoverUntil>this.now,invulnerableUntil:p.protectedUntil/1000})),world:this.worldAuthority};}
 action(actorId,envelope){
  const p=this.run.players[actorId];
  if(!p?.connected)return this.reject('unknown_actor');
  if(!primitive(envelope)||envelope.version!==MIQUANG_VERSION)return this.reject('incompatible_version');
  if(envelope.roundId!==this.run.roundId)return this.reject('stale_round');
  if(!id(envelope.actionId)||!ACTIONS.has(envelope.kind))return this.reject('invalid_action');
  const key=actorId+':'+envelope.actionId;
  if(this.actions.has(key))return this.reject('action_replayed');
  if(this.actions.size>=GAME_LIMITS.actionCache)return this.reject('action_ledger_full');
  this.actions.set(key,this.reject('action_reserved'));
  if(this.terminal)return this.reject('round_finished');
  if(p.recoverUntil>this.now)return this.reject('actor_recovering');
  const {version,roundId,actionId,...payload}=envelope;
  const action={...payload,version,roundId,actionId};
  // Authority context is built from the authenticated sender, never action x/z,
  // balance, now, life counts or client-supplied proximity lists.
  if(['x','z','now','teamLives','wallet','balance','actorId','nearShopIds','nearDropIds','nearTouristIds'].some(k=>Object.hasOwn(action,k)))return this.reject('client_authority_field');
  if(Object.hasOwn(action,'price')&&(!Number.isSafeInteger(action.price)||action.price<=0||action.price>GAME_LIMITS.maxPrice))return this.reject('invalid_price');
  let result,cacheable=true;
  try{
   if(action.kind==='vendor_stop'){
    const m=this.modules.street;if(!m)return this.reject('street_unavailable');result=m.reduceStreet(clone(this.run.street),actorId,action,this.streetContext());
    if(result.accepted)this.run.street=result.state;
   }else if(ECONOMY.has(action.kind)){
    const m=this.modules.economy;if(!m)return this.reject('economy_unavailable');let streetPlan=null;
    if(action.kind==='vendor_buy'){
     if(action.shopId!==this.modules.street?.VENDOR_ID||action.qty!==1)return this.reject('invalid_vendor_purchase');
     const {expectedRevision,shopId,...streetAction}=action;
     streetPlan=this.modules.street.reduceStreet(clone(this.run.street),actorId,streetAction,this.streetContext());
     if(!streetPlan.accepted)return this.reject(streetPlan.reason);
    }
    result=m.reduceEconomy(clone(this.run.economy),actorId,action,this.context(actorId));
    if(result.accepted&&streetPlan)this.run.street=streetPlan.state;
    if(result.accepted){if(!result.state||!Array.isArray(result.events))throw Error('invalid economy result');this.run.economy=result.state;}
   }else{
    const m=this.modules.ritual,e=this.modules.economy;if(!m||!e)return this.reject('ritual_unavailable');
    result=m.reduceRitual(clone(this.run.ritual),actorId,action,this.context(actorId));
    if(result.accepted){
     if(!result.state||!Array.isArray(result.events)||!Array.isArray(result.consume)||!Array.isArray(result.grant))throw Error('invalid ritual plan');
     const transaction=e.applyInventoryTransaction(clone(this.run.economy),{take:result.consume||[],give:result.grant||[]});
     if(!transaction.accepted){result={accepted:false,reason:transaction.reason||'inventory_transaction_failed'};cacheable=false;}
     else{this.run.economy=transaction.state;this.run.ritual=result.state;}
    }
   }
  }catch{return this.reject('module_error');}
  const response={accepted:!!result?.accepted,reason:result?.reason,revision:this.run.revision};
  if(result?.accepted){this.run.revision++;this.applyModuleEvents(result.events||[],{actorId,actionId,key});response.revision=this.run.revision;}
  // Accepted and rejected decisions are both idempotent for this actionId.
  if(cacheable)this.actions.set(key,response);else this.actions.delete(key);return response;
 }
 applyModuleEvents(events,{actorId,actionId,key,eventActors=false}){
  for(let i=0;i<events.length;i++){
   const e=events[i],kind=e.kind??e.type;
   if(kind==='life_loss_requested')this.loseTeamLife({eventId:e.eventId||`${key}:penalty:${i}`,reason:e.reason,actorId:eventActors?e.actorId:actorId,at:this.now});
   else if(kind==='win_requested'||kind==='won_requested')this.finish('won');
   else this.notifications.push({kind,actorId,actionId,...clone(e)});
  }
  this.notifications=this.notifications.slice(-64);
 }
 loseTeamLife({eventId,reason,actorId,at}){
  if(!eventIdValid(eventId)||!REASONS.has(reason)||!Number.isFinite(at)||at!==this.now)return this.reject('invalid_penalty');
  if(this.penalties.has(eventId))return this.reject('event_replayed');
  if(this.penalties.size>=GAME_LIMITS.eventCache)return this.reject('event_ledger_full');
  this.penalties.set(eventId,this.reject('event_reserved'));
  const p=this.run.players[actorId];if(!p?.connected||this.terminal)return this.reject('round_finished');
  if(p.protectedUntil>this.now||p.recoverUntil>this.now)return this.reject('damage_grace');
  this.run.teamLives=Math.max(0,this.run.teamLives-1);this.run.revision++;
  // Retain the accepted cause/victim before either recovery or terminal finish.
  // Rejected/replayed contacts never reach this bounded, round-long ledger.
  this.run.lifeEvents.push({eventId,actorId,reason,remaining:this.run.teamLives,at:this.now});
  const result={accepted:true,teamLives:this.run.teamLives,reason,actorId,revision:this.run.revision};this.penalties.set(eventId,result);
  this.notifications.push({kind:'team_life_lost',eventId,reason,actorId,remaining:this.run.teamLives});
  if(this.run.teamLives===0)this.finish('lost');
  else{
   p.holding=false;p.recoverUntil=this.now+GAME_LIMITS.recoverSeconds*1000;p.protectedUntil=p.recoverUntil+GAME_LIMITS.damageGraceSeconds*1000;
   const safe=(this.anchors.safeRespawns||[]).filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.z)).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
   if(safe){p.x=safe.x;p.z=safe.z;}
   this.recoverPlayer(actorId,'incapacitated');
  }
  return result;
 }
 recoverPlayer(actorId,reason){
  // S07 hook required for complete economy recovery. Do not invent a second
  // inventory engine or mutate opaque module state while its API is assembled.
  const recover=this.modules.economy?.recoverPlayerEconomy;
  if(recover){const r=recover(clone(this.run.economy),actorId,this.context(actorId,{reason}),{disconnect:reason==='disconnected'});if(r?.accepted){this.run.economy=r.state;return true;}}
  this.notifications.push({kind:'recovery_pending',actorId,reason});return false;
 }
 playerUnavailable(actorId){const p=this.run.players[actorId];if(!p?.connected)return false;p.holding=false;this.recoverPlayer(actorId,'disconnected');p.connected=false;this.run.revision++;return true;}
 tick(dt){
  if(!Number.isFinite(dt)||dt<0||dt>.25)return false;this.now+=dt*1000;if(this.terminal)return true;
  for(const p of Object.values(this.run.players))if(p.connected){
   const nearShop=(this.anchors.shops||[]).some(s=>s.kind!=='vendor'&&Math.hypot(p.x-(s.approach??s).x,p.z-(s.approach??s).z)<=2.8);
   if(nearShop&&!p.atShop&&this.now>=(p.nextShopGraceAt??0)){p.interactionSafeUntil=this.now+4000;p.nextShopGraceAt=this.now+60000;}
   p.atShop=nearShop;
  }
  const e=this.modules.economy;if(e?.advanceEconomy){const r=e.advanceEconomy(clone(this.run.economy),{now:this.now,roundId:this.run.roundId});if(r.accepted){if(r.state.revision!==this.run.economy.revision)this.run.revision++;this.run.economy=r.state;}}
  const m=this.modules.street;if(m){
   // S05 owns seconds and bounded 100ms steps; S07/S08 own milliseconds.
   let remaining=dt;do{const step=Math.min(.1,remaining),next=(this.run.street.now??0)+step;
    const r=m.stepStreet(clone(this.run.street),step,this.streetContext(next));
    if(!r.accepted){this.notifications.push({kind:'street_tick_rejected',reason:r.reason});break;}
    this.run.street=r.state;this.applyModuleEvents(r.events||[],{actionId:'host_tick',key:'street:'+ ++this.hostTickId,eventActors:true});remaining-=step;
   }while(remaining>1e-8&&!this.terminal);
  }
  const ritual=this.run.ritual;
  if(this.modules.ritual&&(ritual?.final?.actorId||ritual?.kitchen?.readyAt<=this.now&&ritual?.kitchen?.readyAt!==null)){
   const positions=Object.fromEntries(Object.values(this.run.players).filter(p=>p.connected).map(p=>[p.id,{x:p.x,z:p.z}]));
   const held=Object.values(this.run.players).filter(p=>p.connected&&p.recoverUntil<=this.now&&p.holding&&this.now-p.lastObservedAt<=500).map(p=>p.id);
   const action={kind:'tick',roundId:this.run.roundId,actionId:'tick:'+ ++this.hostTickId};
   const r=this.modules.ritual.reduceRitual(clone(ritual),null,action,this.context(null,{hostTick:true,playerPositions:positions,interactingActorIds:held}));
   if(r.accepted&&!(r.consume?.length||r.grant?.length)){this.run.ritual=r.state;this.run.revision++;this.applyModuleEvents(r.events||[],{actorId:null,actionId:action.actionId,key:action.actionId});}
  }
  if(!this.terminal&&this.modules.ritual?.getObjectives?.(this.run.ritual,this.run.economy)?.final?.ready&&this.run.phase!=='offering'){this.run.phase='offering';this.run.revision++;}
  return true;
 }
 finish(phase){if(this.terminal||!['won','lost'].includes(phase))return false;this.run.phase=phase;this.run.revision++;this.endCount++;return true;}
 snapshot(){return clone({...this.run,elapsed:this.now/1000,economy:this.modules.economy?.economySnapshot(this.run.economy)??null,ritual:this.modules.ritual?.ritualSnapshot(this.run.ritual)??null,street:this.modules.street?.streetSnapshot(this.run.street)??null});}
 restore(snapshot){if(this.isHost||!Number.isFinite(snapshot?.elapsed)||snapshot.elapsed<0||snapshot?.version!==MIQUANG_VERSION||snapshot.roundId!==this.run.roundId||!RUN_PHASES.includes(snapshot.phase)||!Number.isInteger(snapshot.teamLives)||snapshot.teamLives<0||snapshot.teamLives>TEAM_LIVES||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<this.run.revision)return false;this.run=clone(snapshot);this.now=snapshot.elapsed*1000;return true;}
}
