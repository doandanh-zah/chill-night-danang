import test from 'node:test';
import assert from 'node:assert/strict';
import {MIQUANG_VERSION,ITEM_IDS} from '../src/miquang/contract.js';
import {validateWorldFuelSites,validateEconomyDrop,createSectionValidators,validateSnapshotEnvelope} from '../src/miquang/network/index.js';
const cashSites={cash:{id:'cash',available:true,nextSpawnAt:0}};
const fuelSites={wood:{id:'wood',itemId:'firewood',x:10,z:20,approach:{x:10,z:19}},coal:{id:'coal',itemId:'charcoal',x:30,z:40}};
const drop=(siteId='wood',itemId='firewood',qty=20)=>({id:'drop',siteId,itemId,qty});

test('optional world fuel public schema is bounded, finite, canonical and separate from cash IDs',()=>{
 assert(validateWorldFuelSites(undefined,cashSites));assert(validateWorldFuelSites({},cashSites));assert(validateWorldFuelSites(fuelSites,cashSites));
 for(const bad of [null,[],{cash:{...fuelSites.wood,id:'cash'}},Object.fromEntries(Array.from({length:17},(_,i)=>['site'+i,{...fuelSites.wood,id:'site'+i}])),
  {wood:{...fuelSites.wood,id:'other'}},{wood:{...fuelSites.wood,itemId:'pork'}},{wood:{...fuelSites.wood,x:Infinity}},
  {wood:{...fuelSites.wood,z:1_000_001}},{wood:{...fuelSites.wood,approach:{x:10,z:NaN}}},{wood:{...fuelSites.wood,qty:20}},
  {wood:{...fuelSites.wood,approach:{x:10,z:20,grants:99}}}])assert.equal(validateWorldFuelSites(bad,cashSites),false);
});

test('world fuel pools match item/site and at most20; recovery pools preserve prior bounds',()=>{
 const ctx={cashSites,fuelSites};assert(validateEconomyDrop(drop(),ctx));assert(validateEconomyDrop(drop('coal','charcoal',1),ctx));
 assert(validateEconomyDrop(drop('cash',null,105000),ctx));assert(validateEconomyDrop(drop('cash',null,80_000_000),ctx));
 assert(validateEconomyDrop(drop('cash','firewood',100000),ctx));
 for(const bad of [drop('wood','charcoal'),drop('wood',null),drop('wood','firewood',21),drop('wood','firewood',0),drop('wood','firewood',1.5),
  drop('missing'),drop('cash',null,80_000_001),drop('cash','firewood',100001),{...drop(),actorId:'spoof'}])assert.equal(validateEconomyDrop(bad,ctx),false);
});

// Artificial public shape, not an economy reducer or a replacement catalog.
function projection(){
 const players={p0:{id:'p0',connected:true,x:0,z:0},p1:{id:'p1',connected:false,x:0,z:0}};
 const economy={version:MIQUANG_VERSION,roundId:'opaque-fuel-round',revision:1,now:0,fixtureAnchors:false,
  wallets:{p0:0},inventories:{p0:{}},shops:{shop:{id:'shop',kind:'drinks',nextRestockAt:0,stock:{bottled_water:20},capacity:{bottled_water:20}}},cashSites,
  drops:{drop:drop()},fuelSites,tourists:{tourist:{id:'tourist',window:0,availableAt:0,offer:null}},receipts:[],
  items:Object.fromEntries(ITEM_IDS.map(id=>[id,{label:'Fixture '+id,price:id==='mi_quang'?null:1,shopKind:id==='mi_quang'?null:'drinks',stock:id==='mi_quang'?0:20}])),limits:{stack:20,price:1_000_000,riskyAbove:60_000}};
 return{t:'mq_snapshot',version:MIQUANG_VERSION,roundId:'opaque-fuel-round',revision:1,phase:'explore',teamLives:3,elapsed:0,lifeEvents:[],players,economy,ritual:{},street:{}};
}
test('complete snapshot accepts finite fuel and removed disconnected slots; active/ghost/mismatched slots reject',()=>{
 const validators={...createSectionValidators(),ritual:()=>true,street:()=>true};
 const good=projection();assert(validateSnapshotEnvelope(good,{sectionValidators:validators}).accepted);
 for(const mutate of [s=>delete s.economy.wallets.p0,s=>delete s.economy.inventories.p0,s=>s.economy.wallets.p1=0,
  s=>{s.economy.wallets.ghost=1;s.economy.inventories.ghost={};},s=>s.economy.fuelSites.wood.itemId='pork',s=>s.economy.drops.drop.qty=21,
  s=>s.economy.shops.shop.capacity.bottled_water=-1]){
  const s=structuredClone(good);mutate(s);assert.equal(validateSnapshotEnvelope(s,{sectionValidators:validators}).accepted,false);
 }
 const cash=projection();cash.economy.drops.drop=drop('cash',null,105000);assert(validateSnapshotEnvelope(cash,{sectionValidators:validators}).accepted);
});

test('derived host event IDs fit legal96-character round IDs without widening client action IDs',async()=>{
 const {createRoundEventGate,createOneShotGate,validId,validEventId}=await import('../src/miquang/network/index.js');
 const roundId='r'.repeat(96),eventId='economy:'+roundId+':9007199254740991';let losses=0;
 assert.equal(validId(eventId),false);assert(validEventId(eventId));
 const gate=createRoundEventGate({roundId});assert(gate.once({roundId,eventId},()=>{losses++;}).accepted);
 assert.equal(gate.once({roundId,eventId},()=>{losses++;}).accepted,false);assert.equal(losses,1);
 const cue=createOneShotGate({roundId,hostPeerId:'host',cueIds:['vendor_call']});
 assert(cue.accept('host',{roundId,eventId:roundId+':street:1234567890',cueId:'vendor_call'}).accepted);
 assert.equal(cue.accept('host',{roundId,eventId:'x'.repeat(129),cueId:'vendor_call'}).accepted,false);
 gate.close();cue.close();
});

test('public street projection accepts the committed tourist response states',()=>{
 const run={roundId:'opaque-fuel-round',players:{host:{id:'host',connected:true}}};
 const street={version:MIQUANG_VERSION+'/street1',roundId:run.roundId,revision:1,now:1,active:true,phase:'explore',
  vendor:{id:'vendor',x:0,z:0,yaw:0,speed:0,state:'stopped',crossing:false,stoppedUntil:10},
  tourists:[{id:'tourist',x:0,z:0,yaw:0,state:'thanking',window:1,until:10}],convoy:{serial:0,state:'idle',riders:[]},cues:[]};
 const valid=createSectionValidators().street;
 assert(valid(street,run));street.tourists[0].state='refusing';assert(valid(street,run));street.tourists[0].state='teleported';assert.equal(valid(street,run),false);
});
