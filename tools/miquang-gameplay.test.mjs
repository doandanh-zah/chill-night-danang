import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {GameAuthority,GAME_LIMITS} from '../src/miquang/gameplay/authority.js';
import {economyAnchors} from '../src/miquang/gameplay/adapters.js';
import {createSectionValidators} from '../src/miquang/gameplay/validation.js';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
import {MonsterAI} from '../src/monsterAI.js';
import {nearbyTargets,chooseNavigationTarget,chooseInteractionTarget} from '../src/quest.js';
import {parsePrice} from '../src/miquang/gameplay/ui.js';
// Read-only owner imports; this test never copies or edits their implementation.
const ownerRoot=process.env.MIQUANG_OWNER_ROOT;
const moduleAt=(owner,path)=>import(pathToFileURL(ownerRoot?resolve(ownerRoot,owner,'src/miquang',path):resolve(process.cwd(),'src/miquang',path)).href);
const [economy,ritual,street,network]=await Promise.all([moduleAt('s07','economy/index.js'),moduleAt('s08','ritual/state.js'),moduleAt('s05','street/index.js'),moduleAt('s03','network/index.js')]);
const rawAnchors={shops:['water','ingredients','cookware','fuel','altar'].map((kind,i)=>({id:'s'+i,kind,x:0,z:0,approach:{x:0,z:0}})),cashSites:[{id:'cash0',x:0,z:0}],tourists:[{id:'tourist0',x:0,z:0}],kitchenSites:[{id:'kitchen0',x:0,z:0}],altar:{x:0,z:0,approach:{x:0,z:0}},safeRespawns:[{id:'safe0',x:0,z:0}],vendorRoute:[{x:20,z:0},{x:40,z:0}],convoyRoutes:[[{x:0,z:15},{x:20,z:15}]]};
const anchors=economyAnchors(rawAnchors,street),world={canMove:()=>true,lineOfSight:()=>true,escapeFor:()=>null};
let serial=0;
function create(count=1,overrides={}){const g=new GameAuthority({seed:3,roundId:'round-0001',playerIds:Array.from({length:count},(_,i)=>'p'+i),anchors,world,modules:{economy,ritual,street,...overrides}});g.isHost=true;for(const p of Object.values(g.run.players))Object.assign(p,{yaw:0,pitch:0,flash:true,speed:0,poseSeq:0});g.tick(0);return g;}
function advance(g,ms){for(let left=ms;left>0;left-=Math.min(50,left))g.tick(Math.min(50,left)/1000);}
function action(g,kind,payload={},actor='p0'){return g.action(actor,{version:MIQUANG_VERSION,roundId:g.run.roundId,actionId:'a'+ ++serial,kind,...( ['cash_pickup','shop_buy','vendor_buy','offer_water','trade_reply','drop_item','take_item','transfer_cash'].includes(kind)?{expectedRevision:g.run.economy.revision}:{}),...payload});}
const hit=(g,id,reason='ghost_capture',actorId='p0')=>g.loseTeamLife({eventId:id,reason,actorId,at:g.now});
function give(g,actor,items){const r=economy.applyInventoryTransaction(g.run.economy,{take:[],give:Object.entries(items).map(([itemId,qty])=>({ownerId:actor,itemId,qty}))});assert.equal(r.accepted,true,r.reason);g.run.economy=r.state;}
test('exactly three shared lives for eight players; all reasons use one writer and terminal ordering',()=>{const g=create(8);assert.equal(g.run.teamLives,3);assert.equal(hit(g,'capture1').teamLives,2);assert.equal(hit(g,'capture1').reason,'event_replayed');assert.equal(hit(g,'convoy1','convoy_hit','p1').teamLives,1);assert.equal(hit(g,'price1','tourist_overprice','p2').teamLives,0);assert.equal(g.run.phase,'lost');assert.equal(g.finish('won'),false);assert.equal(g.endCount,1);assert.equal(Object.values(g.run.players).some(p=>'lives'in p),false);});
test('blocked contact IDs stay spent after recovery, anti-chain and new contacts recover',()=>{const g=create();assert.equal(hit(g,'one').accepted,true);assert.equal(hit(g,'blocked').reason,'damage_grace');advance(g,11000);assert.equal(hit(g,'blocked').reason,'event_replayed');assert.equal(hit(g,'new').accepted,true);assert.equal(g.run.teamLives,1);});
test('capture/disconnect preserve wallet and items at a reachable known recovery site',()=>{const g=create(2);assert.equal(action(g,'cash_pickup',{cashSiteId:'cash0'}).accepted,true);give(g,'p0',{banh_bao:1});hit(g,'capture');assert.equal(g.run.economy.wallets.p0,0);assert.deepEqual(g.run.economy.inventories.p0,{});assert.equal(Object.values(g.run.economy.drops).filter(d=>d.siteId==='cash0').reduce((s,d)=>s+(d.itemId===null?d.qty:0),0),5000);give(g,'p1',{pot:1});g.playerUnavailable('p1');assert.equal('p1'in g.run.economy.wallets,false);assert.ok(Object.values(g.run.economy.drops).some(d=>d.itemId==='pot'));});
test('actual cash → purchase → negotiated sale; stale revision and duplicate have no side effects',()=>{const g=create();assert.equal(action(g,'cash_pickup',{cashSiteId:'cash0'}).accepted,true);advance(g,300);const r=g.run.economy.revision;assert.equal(action(g,'shop_buy',{shopId:'s0',itemId:'bottled_water',qty:1,expectedRevision:r-1}).accepted,false);assert.equal(g.run.economy.wallets.p0,5000);assert.equal(action(g,'shop_buy',{shopId:'s0',itemId:'bottled_water',qty:1}).accepted,true);advance(g,300);const offered=action(g,'offer_water',{touristId:'tourist0',price:20000});assert.equal(offered.accepted,true,offered.reason);const offer=g.run.economy.tourists.tourist0.offer;assert.ok(offer);advance(g,300);assert.equal(action(g,'trade_reply',{touristId:'tourist0',offerId:offer.id,reply:'accept'}).accepted,true);assert.equal(g.run.economy.wallets.p0,offer.counterPrice);const snapshot=JSON.stringify(g.snapshot());const repeated={version:MIQUANG_VERSION,roundId:g.run.roundId,actionId:'once',kind:'cash_pickup',cashSiteId:'cash0',expectedRevision:g.run.economy.revision};g.action('p0',repeated);assert.equal(g.action('p0',repeated).reason,'action_replayed');assert.equal(JSON.stringify(g.snapshot()),snapshot);});
test('typed prices reject NaN, scientific notation, negative, decimal, bound overflow',()=>{for(const s of ['','-1','0','NaN','Infinity','1e3','1.5','1000001','<script>'])assert.equal(parsePrice(s,1000000),null,s);assert.equal(parsePrice('12000',1000000),12000);});
test('warning is required before outrageous price; duplicate overprice costs only one life',()=>{const g=create();give(g,'p0',{bottled_water:2});advance(g,500);assert.equal(action(g,'offer_water',{touristId:'tourist0',price:90000}).reason,'risk_confirmation_required');assert.equal(g.run.teamLives,3);const envelope={version:MIQUANG_VERSION,roundId:g.run.roundId,actionId:'risk',kind:'offer_water',touristId:'tourist0',price:90000,confirmRisk:true,expectedRevision:g.run.economy.revision};assert.equal(g.action('p0',envelope).accepted,true);assert.equal(g.run.teamLives,2);assert.equal(g.action('p0',envelope).accepted,false);assert.equal(g.run.teamLives,2);});
test('ritual commit is atomic when inventory transaction fails; no emitted win/consumption',()=>{const g=create(1,{economy:{...economy,applyInventoryTransaction:()=>({accepted:false,reason:'fault_injection'})}});give(g,'p0',{stove_frame:1});const before=JSON.stringify(g.run.ritual);const r=action(g,'place_stove',{siteId:'kitchen0'});assert.equal(r.reason,'fault_injection');assert.equal(JSON.stringify(g.run.ritual),before);assert.equal(g.run.economy.inventories.p0.stove_frame,1);assert.equal(g.run.phase,'explore');});
test('full public projection passes real S03 envelope with S02 section validation; cannot carry per-player lives',()=>{const g=create(8);advance(g,125);const validators=createSectionValidators({anchors,playerIds:Object.keys(g.run.players),streetVersion:street.STREET_VERSION});const snapshot=g.snapshot();const result=network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators});assert.equal(result.accepted,true,result.reason);assert.equal('processed'in snapshot.economy,false);assert.equal('seed'in snapshot.economy,false);snapshot.players.p0.lives=3;assert.equal(network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators}).accepted,false);});
test('offscreen patrol activates exactly after 30 seconds with no task progress',()=>{const level={spawnCell:0,center:()=>[0,0],openCellAt:()=>0,path:()=>[0],collide:()=>{},los:()=>true};const ai=new MonsterAI(level,()=>.5,{anchors:{shops:[{x:10,z:0}]}});ai.update(.05,[],{now:29999,phase:'explore'});assert.equal(ai.state,'grace');ai.update(.05,[],{now:30000,phase:'explore'});assert.equal(ai.active,true);assert.equal(ai.state,'wander');const p={id:'p0',x:ai.x+.1,z:ai.z,connected:true};ai.update(.05,[p],{now:30100,phase:'explore'});assert.equal(ai.state,'notice','the ghost pauses before it attacks');assert.equal(ai.takeEvents().length,0);ai.update(.05,[p],{now:31100,phase:'explore'});assert.equal(ai.takeEvents().filter(e=>e.type==='capture_requested').length,1);assert.equal(ai.state,'rest','the ghost vanishes after a capture');});
test('the ghost hunts in waves: a long hunt ends in rest, then it returns away from players',()=>{const level={spawnCell:0,center:()=>[0,0],openCellAt:()=>0,path:()=>[0],collide:()=>{},los:()=>false};const ai=new MonsterAI(level,()=>.5,{anchors:{shops:[{x:0,z:0},{x:80,z:0}]}});const p={id:'p0',x:0,z:0,connected:true,flash:false,speed:0};ai.update(.05,[p],{now:30000,phase:'explore'});const end=ai.phaseUntil*1000;ai.update(.05,[p],{now:end+1,phase:'explore'});assert.equal(ai.state,'rest');const back=ai.phaseUntil*1000;ai.update(.05,[p],{now:back-1,phase:'explore'});assert.equal(ai.state,'rest');ai.update(.05,[p],{now:back+1,phase:'explore'});assert.equal(ai.state,'wander');assert.equal(ai.x,80);});
test('the ghost only notices inside its view; torch off and standing still hides a player',()=>{const level={spawnCell:0,center:()=>[0,0],openCellAt:()=>0,path:()=>[0],collide:()=>{},los:()=>true};const ai=new MonsterAI(level,()=>.5,{anchors:{shops:[{x:0,z:0}]}});ai.x=0;ai.z=0;ai.yaw=0;const ahead=(z,extra)=>({id:'p',x:0,z,connected:true,flash:true,speed:3,...extra});assert.equal(ai.canNotice(ahead(-15)),true,'lit player ahead');assert.equal(ai.canNotice(ahead(15)),false,'behind the ghost');assert.equal(ai.canNotice(ahead(-15,{flash:false,speed:0})),false,'dark and still');assert.equal(ai.canNotice(ahead(-3,{flash:false,speed:0})),true,'too close to hide');});
test('stale/wrong-version/forged authority fields cannot spend stock or lives',()=>{const g=create(),base={version:MIQUANG_VERSION,roundId:g.run.roundId,actionId:'bad',kind:'cash_pickup',cashSiteId:'cash0',expectedRevision:0};for(const mutation of [{version:'gameplay-6-night1'},{roundId:'round-old1'},{x:0},{teamLives:99},{price:-5}]){const before=JSON.stringify(g.snapshot());assert.equal(g.action('p0',{...base,actionId:'bad'+ ++serial,...mutation}).accepted,false);assert.equal(JSON.stringify(g.snapshot()),before);}});
test('bounded full-round ledgers refuse saturation without evicting old decisions',()=>{const g=create();for(let i=0;i<GAME_LIMITS.actionCache;i++)g.actions.set('p0:old'+i,{});assert.equal(action(g,'cash_pickup',{cashSiteId:'cash0'}).reason,'action_ledger_full');for(let i=0;i<GAME_LIMITS.eventCache;i++)g.penalties.set('event'+i,{});assert.equal(hit(g,'fresh').reason,'event_ledger_full');assert.equal(g.run.teamLives,3);});
test('real parallel kitchen and altar progression, sustained hold, interrupted input and one win',()=>{const g=create();
 const put=(kind,payload={})=>{const r=action(g,kind,payload);assert.equal(r.accepted,true,kind+':'+r.reason);};
 give(g,'p0',{stove_frame:1,pot:1,firewood:1,lighter:1,bottled_water:1,pork:1});
 put('place_stove',{siteId:'kitchen0'});put('place_pot');put('add_fuel',{itemId:'firewood'});put('light_stove');put('add_ingredient',{itemId:'bottled_water'});put('add_ingredient',{itemId:'pork'});
 give(g,'p0',{shrimp:1,seasoning:1});for(const itemId of ['shrimp','seasoning'])put('add_ingredient',{itemId});put('cook_start');
 give(g,'p0',{altar_table:1,incense:1,candles:1});for(const itemId of ['altar_table','incense','candles'])put('place_altar',{itemId});give(g,'p0',{flowers:1,offering_plate:1});for(const itemId of ['flowers','offering_plate'])put('place_altar',{itemId});assert.equal(g.run.ritual.kitchen.stage,'cooking');advance(g,45100);
 give(g,'p0',{rice_noodles:1,herbs:1,peanuts:1,sesame_cracker:1});for(const itemId of ['rice_noodles','herbs','peanuts','sesame_cracker'])put('add_ingredient',{itemId});put('cook_start');advance(g,8100);give(g,'p0',{bowl_set:1});put('serve');give(g,'p0',{banh_bao:1});for(const itemId of ['mi_quang','banh_bao'])put('place_offering',{itemId});
 g.setPose('p0',{x:0,z:0,holding:true});put('ritual_start');advance(g,600);assert.equal(g.run.ritual.final.actorId,null);assert.notEqual(g.run.phase,'won');
 g.setPose('p0',{x:0,z:0,holding:true});put('ritual_start');for(let i=0;i<121;i++){g.setPose('p0',{x:0,z:0,holding:true});g.tick(.05);}assert.equal(g.run.phase,'won');assert.equal(g.endCount,1);assert.equal(hit(g,'after-win').accepted,false);
 const validators=createSectionValidators({anchors,playerIds:['p0'],streetVersion:street.STREET_VERSION});assert.equal(network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(g.snapshot()),{sectionValidators:validators}).accepted,true);
});
test('mobile-vendor sale validates both modules and commits no street state when cash rejected',()=>{const g=create();g.run.street.vendor.state='stopped';g.run.street.vendor.speed=0;g.run.street.vendor.stoppedUntil=14;g.setPose('p0',{x:20,z:0});const before=g.run.street.revision;
 assert.equal(action(g,'vendor_buy',{shopId:street.VENDOR_ID,itemId:'banh_bao',qty:1}).reason,'insufficient_cash');assert.equal(g.run.street.revision,before);g.run.economy.wallets.p0=10000;assert.equal(action(g,'vendor_buy',{shopId:street.VENDOR_ID,itemId:'banh_bao',qty:1}).accepted,true);assert.equal(g.run.economy.inventories.p0.banh_bao,1);assert.equal(g.run.street.revision,before+1);
});
test('shop respite expires and cannot be extended by camping or rapid re-entry',()=>{const g=create();const p=g.run.players.p0;assert.equal(p.interactionSafeUntil,4000);advance(g,5000);assert.equal(p.interactionSafeUntil,4000);g.setPose('p0',{x:10,z:0});g.tick(.05);g.setPose('p0',{x:0,z:0});g.tick(.05);assert.equal(p.interactionSafeUntil,4000);});
// Import the actual Game class without constructing a renderer or city scene.
// Only Input's module-level coarse-pointer probe needs these browser globals.
globalThis.matchMedia=()=>({matches:false});globalThis.window={};
const {Game}=await import('../src/game.js');
globalThis.document={hidden:false,getElementById:()=>({textContent:''})};
function wirePresentation(g,isHost=true){
 g.myId??='p0';g.audio??={};g.capture??={trigger:()=>false,cancel(){}};g.isHost=isHost;
 g.net??={id:'host',hostConn:{peer:'host'}};g.net.id??='host';g.modules={...g.modules,network};g.roster=Object.keys(g.run.players).map(id=>({id}));
 g.initializeLifePresentation();
}
test('actual Game terminal path publishes once before ending and real S03 receiver ends guest',()=>{
 for(const phase of ['won','lost']){
  const host=create(3);Object.setPrototypeOf(host,Game.prototype);host.myId='p0';host.finished=false;host.destroyed=false;wirePresentation(host);
  const guest=Object.create(Game.prototype);Object.assign(guest,{isHost:false,destroyed:false,finished:false,myId:'p0',run:structuredClone(host.snapshot()),modules:host.modules,players:new Map(Object.values(host.run.players).map(p=>[p.id,{...p,track:{push(){}}}])),lastRecovery:0,displayLives:3,me:{x:0,z:0,settle(){},applyCamera(){}},renderProjection:null});
  wirePresentation(guest,false);const order=[];host.ui={close(){order.push('host-close');}};guest.ui={close(){order.push('guest-close');}};host.onEnd=()=>order.push('host-end');guest.onEnd=()=>order.push('guest-end');
  const validators=createSectionValidators({anchors,playerIds:Object.keys(host.run.players),streetVersion:street.STREET_VERSION}),receiver=network.createSnapshotReceiver({hostPeerId:'host',roundId:host.run.roundId,sectionValidators:validators});
  let broadcasts=0;host.network={publishSnapshot(s){broadcasts++;order.push('publish');const received=receiver.receive('host',network.makeSnapshotEnvelope(s));assert.equal(received.accepted,true,received.reason);guest.receiveSnapshot(received.snapshot);return{accepted:true};}};
  host.netT=0; // Ending occurs before the next normal 15Hz publication.
  if(phase==='won')host.finish('won');else{hit(host,'end0','ghost_capture','p0');hit(host,'end1','convoy_hit','p1');hit(host,'end2','tourist_overprice','p2');}
  host.checkEnd();host.checkEnd();assert.equal(broadcasts,1);assert.equal(guest.run.phase,phase);assert.equal(guest.finished,true);assert.equal(host.finished,true);assert.ok(order.indexOf('publish')<order.indexOf('host-end'));assert.equal(order.filter(x=>x==='guest-end').length,1);
 }
});
test('actual Game update samples readonly voice once per active frame and stops when finished',()=>{
 let sampled=0;const g=Object.create(Game.prototype);Object.assign(g,{started:true,destroyed:false,finished:false,time:0,isHost:true,myId:'p0',audio:{},voice:{sample(){sampled++;return .4;},enableMic(){throw Error('Unexpected mic permission request');}},projection:()=>({players:{}})});
 g.update(.016);g.update(.016);assert.equal(sampled,2);g.finished=true;g.update(.016);assert.equal(sampled,2);
});

test('actual recovery projection accepts cash above item cap and pooled team cash through S02 validator',()=>{
 const g=create(8),validators=createSectionValidators({anchors,playerIds:Object.keys(g.run.players),streetVersion:street.STREET_VERSION});
 g.run.economy.wallets.p0=105000;hit(g,'rich-capture');let snapshot=g.snapshot();assert.ok(Object.values(snapshot.economy.drops).some(d=>d.itemId===null&&d.qty===105000));
 assert.equal(network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators}).accepted,true);
 // Recovery merges cash at one site; the maximum is team totalCash, not one wallet.
 g.run.economy.drops={};for(const id of Object.keys(g.run.players)){g.run.economy.wallets[id]=10000000;g.playerUnavailable(id);}
 snapshot=g.snapshot();const cash=Object.values(snapshot.economy.drops).find(d=>d.itemId===null);assert.equal(cash.qty,80000000);assert.equal(network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators}).accepted,true);
 cash.qty=80000001;assert.equal(network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators}).accepted,false);
});
test('actual Game update bounds full snapshots to 5Hz, keeps motion cadence and immediately publishes damage',()=>{
 const priorDocument=globalThis.document,nodes=new Map();globalThis.document={visibilityState:'visible',getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',style:{},firstElementChild:{style:{}},classList:{toggle(){}}});return nodes.get(id);}};
 try{
  const g=create(2);Object.setPrototypeOf(g,Game.prototype);const snapshots=[],motions=[],beams=[];
  Object.assign(g,{started:true,destroyed:false,finished:false,time:0,netT:0,snapshotT:0,motionSerial:0,myId:'p0',poseSerial:0,displayLives:3,lastRecovery:0,fear:0,hit:0,lastThreat:false,preparedProps:new WeakSet(),input:{enabled:false,takeLook:()=>[0,0]},me:{x:0,z:0,yaw:0,pitch:0,speed:0,flash:true,stamina:1,applyCamera(){},settle(){}},camera:{},level:{heightAt:()=>0,visualHeightAt:()=>.14},audio:{updateListener(){},setTension(){},heartbeat(){}},ui:{openNow:false,update(){}},navigation:{update(){}},props:{update(){},view:{root:{children:[]}}},streetView:{update(){},lightSources:()=>Array.from({length:10},(_,i)=>({id:'vehicle'+i,on:true,lightOrigin:{x:i,y:1,z:0},lightDir:{x:0,y:0,z:1}}))},flashPool:{update:b=>beams.push(b)},world:{update(){}},mview:{update(){}},ai:{update(){},takeEvents:()=>[],snapshot:()=>({x:100,z:100,yaw:0,s:'wander',a:'walk',v:1})},net:{broadcast:m=>motions.push(m)},network:{publishSnapshot:s=>{snapshots.push({at:g.now,state:s});return{accepted:true};}}});
  wirePresentation(g);g.players=new Map(Object.values(g.run.players).map(p=>[p.id,{...p,view:{update(){},lightOrigin:[0,1,0],lightDir:[0,0,1]}}]));
  for(let i=0;i<120;i++)g.update(1/60);
  assert.ok(snapshots.length>=8&&snapshots.length<=10);assert.ok(motions.length>=25);assert.equal(beams.at(-1).remotes.length,7);assert.equal(beams.at(-1).remotes[0].id,'p1','Teammate beams take priority over street headlights within the same eight-light pool');assert.ok(motions.every((m,i)=>Number.isSafeInteger(m.seq)&&(i===0||m.seq>motions[i-1].seq)));for(let i=1;i<snapshots.length;i++)assert.ok(snapshots[i].at-snapshots[i-1].at>=199.999);
  g.publish();const before=snapshots.length;hit(g,'cadence-damage');g.update(1/60);assert.equal(snapshots.length,before+1);assert.equal(snapshots.at(-1).state.teamLives,2);
 }finally{globalThis.document=priorDocument;}
});
test('approved finite fuel snapshot passes S02/S03 validation and recovered fuel returns to cash apron',()=>{
 const g=create(),fuelSites=[{id:'fuel:wood:west',itemId:'firewood',qty:2,x:1,z:0,approach:{x:0,z:0}}];
 const seeded=economy.seedWorldFuelDrops(g.run.economy,fuelSites,{roundId:g.run.roundId,now:g.now,approvedFuelSiteIds:fuelSites.map(s=>s.id)});assert.equal(seeded.accepted,true,seeded.reason);g.run.economy=seeded.state;
 const validators=createSectionValidators({anchors,playerIds:['p0'],streetVersion:street.STREET_VERSION,fuelSites,networkValidators:network}),check=s=>network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(s),{sectionValidators:validators});
 let snapshot=g.snapshot();assert.equal(check(snapshot).accepted,true);const drop=Object.values(g.run.economy.drops)[0];
 const taken=economy.reduceEconomy(g.run.economy,'p0',{kind:'take_item',roundId:g.run.roundId,actionId:'fuel-take',expectedRevision:g.run.economy.revision,dropId:drop.id,qty:1},{roundId:g.run.roundId,now:300,playerPos:{x:1,z:0},alivePlayers:['p0'],nearDropIds:[drop.id]});assert.equal(taken.accepted,true,taken.reason);g.run.economy=taken.state;g.now=300;g.recoverPlayer('p0','incapacitated');snapshot=g.snapshot();assert.equal(check(snapshot).accepted,true);assert.ok(Object.values(snapshot.economy.drops).some(d=>d.itemId==='firewood'&&d.siteId==='cash0'));
 snapshot.economy.fuelSites[fuelSites[0].id].x=100;assert.equal(check(snapshot).accepted,false,'Wire-valid coordinates still must match S01 approved sites');
 snapshot=g.snapshot();Object.values(snapshot.economy.drops)[0].siteId='unapproved-fuel';assert.equal(check(snapshot).accepted,false);
});

test('derived penalty IDs fit a valid 96-character round without widening action IDs',()=>{
 const roundId='r'+'a'.repeat(95),g=new GameAuthority({seed:3,roundId,playerIds:['p0'],anchors,world,modules:{economy,ritual,street}}),eventId='economy:'+roundId+':1234567890';
 assert.ok(eventId.length>96&&eventId.length<=128);assert.equal(g.loseTeamLife({eventId,actorId:'p0',reason:'tourist_overprice',at:0}).accepted,true);assert.equal(g.loseTeamLife({eventId,actorId:'p0',reason:'tourist_overprice',at:0}).reason,'event_replayed');assert.equal(g.loseTeamLife({eventId:'e'.repeat(129),actorId:'p0',reason:'ghost_capture',at:0}).reason,'invalid_penalty');
 assert.equal(g.action('p0',{version:MIQUANG_VERSION,roundId,actionId:'a'.repeat(97),kind:'cash_pickup',cashSiteId:'cash0',expectedRevision:0}).reason,'invalid_action');
});

test('default navigation starts at cash, then water and live tourists, and uses carried supplies first',()=>{
 const g=create(),s=g.snapshot(),targets=()=>nearbyTargets(s,anchors,{x:0,z:0},g.modules);
 assert.equal(chooseNavigationTarget(targets(),s,'p0',g.modules).action.kind,'cash_pickup');
 s.economy.wallets.p0=5000;assert.equal(chooseNavigationTarget(targets(),s,'p0',g.modules).id,'s0');
 s.economy.wallets.p0=0;s.economy.inventories.p0={bottled_water:1};s.street.tourists[0].state='wandering';assert.equal(chooseNavigationTarget(targets(),s,'p0',g.modules).type,'tourist');
 s.economy.inventories.p0.stove_frame=1;assert.equal(chooseNavigationTarget(targets(),s,'p0',g.modules).type,'kitchen');
});

test('actual Game request preserves a UI quote revision and only fills fresh non-dialog intents',async()=>{
 const g=Object.create(Game.prototype),sent=[];Object.assign(g,{started:true,finished:false,actionSerial:0,run:{roundId:'round-quoted-ui'},projection:()=>({economy:{revision:11}}),network:{sendAction:async action=>{sent.push(action);return{accepted:true};}}});
 await g.request({kind:'offer_water',touristId:'t0',price:90000,confirmRisk:true,expectedRevision:7});await g.request({kind:'cash_pickup',cashSiteId:'cash0'});assert.equal(sent[0].expectedRevision,7);assert.equal(sent[1].expectedRevision,11);assert.notEqual(sent[0].actionId,sent[1].actionId);
});

test('vendor signal UI covers the actual safe braking range and dispatches the real S05 action',()=>{
 const g=create();g.run.street.vendor.speed=3.2;g.run.street.vendor.state='driving';g.setPose('p0',{x:24,z:0});const snapshot=g.snapshot(),target=nearbyTargets(snapshot,anchors,{x:24,z:0},g.modules).find(t=>t.type==='vendor');
 assert.equal(target.action.kind,'vendor_stop');assert.equal(target.range,9);assert.ok(target.distance>2.8&&target.distance<=target.range);assert.equal(action(g,target.action.kind).accepted,true);assert.equal(g.run.street.vendor.state,'braking');assert.equal(g.run.teamLives,3);
 g.run.street.vendor.state='stopped';const stopped=nearbyTargets(g.snapshot(),anchors,{x:24,z:0},g.modules).find(t=>t.type==='vendor');assert.equal(stopped.range,2.8);assert.equal(stopped.action,undefined);
});

test('recovered meal remains reachable behind a full water stack; selected drops retain priority',()=>{
 const g=create();g.run.economy.inventories.p0={bottled_water:20};
 const modules={...g.modules,ritual:{getObjectives:()=>({kitchen:{steps:[]},altar:{steps:[{kind:'place_offering',itemId:'mi_quang'}]},final:{ready:false}})}};
 const targets=[{id:'water',type:'drop',itemId:'bottled_water',distance:0},{id:'meal',type:'drop',itemId:'mi_quang',distance:0},{id:'altar',type:'altar',distance:50}];
 assert.equal(chooseNavigationTarget(targets,g.run,'p0',modules).id,'meal');
 assert.equal(chooseInteractionTarget(targets,g.run,'p0',modules).id,'meal');
 assert.equal(chooseInteractionTarget(targets,g.run,'p0',modules,{selectedId:'water'}).id,'water');
 assert.equal(chooseInteractionTarget(targets,g.run,'p0',modules,{lineOfSight:t=>t.id!=='meal'}).id,'water');
});

test('recorded8df empty-water/fuel HUD states guide to shops automatically; stale destinations were manual pins',async()=>{
 const host=JSON.parse(await readFile(new URL('../docs/miquang-v2/s02-evidence/full-round-8dfeb04/actor-0.json',import.meta.url))),guest=JSON.parse(await readFile(new URL('../docs/miquang-v2/s02-evidence/full-round-8dfeb04/actor-1.json',import.meta.url)));
 const chefId=Object.entries(host.final.economy.inventories).find(([,inv])=>inv.firewood)?.[0],provisionerId=Object.keys(guest.final.economy.wallets).find(id=>id!==chefId);
 const targets=[{id:'drop_1',type:'drop',itemId:'firewood',distance:144},{id:'cookware-west',type:'shop',distance:2},{id:'water-bach-dang',type:'shop',distance:50},{id:'tourist-1',type:'tourist',distance:0},{id:'kitchen-0',type:'kitchen',distance:190},{id:'altar',type:'altar',distance:190}];
 assert.equal(host.final.economy.inventories[chefId].firewood,1);assert.equal(guest.final.economy.inventories[provisionerId].bottled_water,undefined);
 assert.equal(chooseNavigationTarget(targets,host.final,chefId,{ritual}).id,'cookware-west');
 assert.equal(chooseNavigationTarget(targets,guest.final,provisionerId,{ritual}).id,'water-bach-dang');
});
