// Pure selector tests. Every state comes from the real S02/S07/S08 reducers via
// GameAuthority; the only direct edits are noted on the line that makes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectGuidance} from '../../src/miquang/gameplay/text.js';
import {ITEM_IDS} from '../../src/miquang/contract.js';
import {createRound,advance,act,give,setWallet,view,STAGES} from './harness.mjs';

const guide=(game,actorId='p0',extra={})=>selectGuidance({...view(game),actorId,lang:'vi',...extra});
const first=(game,...rest)=>guide(game,...rest).tasks[0];
const kinds=g=>g.tasks.map(t=>t.kind);

test('round start: short of cash, names the wallet gap and the item',()=>{
 const t=first(createRound(1));
 assert.equal(t.kind,'collect_cash');assert.equal(t.missing,20000);assert.equal(t.itemId,'stove_frame');
 assert.match(t.detail,/Ví của bạn thiếu 20\.000 ₫ để mua bếp/);
});
test('enough for water but not the stove: buy water to resell, states the exact gap',()=>{
 const g=createRound(1);act(g,'cash_pickup',{cashSiteId:'cash0'});const t=first(g);
 assert.equal(t.kind,'buy_water');assert.equal(t.missing,15000);assert.match(t.detail,/15\.000 ₫/);
});
test('holding water and short: sell it, warns about the shared life',()=>{
 const t=first(STAGES.holdingWater());
 assert.equal(t.kind,'sell_water');assert.equal(t.missing,20000);assert.match(t.detail,/cả đội mất 1 mạng chung/);assert.match(t.detail,/60\.000/);
});
test('every tourist resting: tells the player to wait instead of the price warning',()=>{
 const g=STAGES.holdingWater();
 for(const tourist of Object.values(g.run.economy.tourists))tourist.availableAt=g.now+60000; // direct: S07 sets this after a sale
 assert.match(first(g).detail,/Khách đang nghỉ/);
});
test('counteroffer from the real offer reducer outranks everything else',()=>{
 const g=STAGES.holdingWater();act(g,'offer_water',{touristId:'tourist0',price:50000});
 const t=first(g);assert.equal(t.kind,'reply_offer');assert.match(t.title,/trả giá/);
 assert.ok(/\d[\d.]* ₫/.test(t.detail));
});
test('can afford: buy supplies, with the stall and price',()=>{
 const t=first(STAGES.rich());assert.equal(t.kind,'buy_supplies');assert.equal(t.itemId,'stove_frame');assert.match(t.detail,/quầy đồ bếp/);assert.match(t.detail,/20\.000 ₫/);
});
test('kitchen and altar each offer one task, so at most two show',()=>{
 const g=guide(STAGES.rich());assert.equal(g.tasks.length,2);assert.deepEqual(g.tasks.map(t=>t.itemId),['stove_frame','altar_table']);
});
test('bought stove: build it',()=>{
 const g=STAGES.rich();act(g,'shop_buy',{shopId:'s2',itemId:'stove_frame',qty:1});
 const t=first(g);assert.equal(t.kind,'build_stove');assert.match(t.title,/Dựng bếp/);assert.match(t.detail,/điểm nấu/);
});
test('stove steps in order: pot, fuel, then light; missing pot is bought',()=>{
 const g=STAGES.stoveBuilt();assert.equal(first(g).itemId,'pot');assert.equal(first(g).kind,'buy_supplies');
 give(g,'p0',{pot:1,firewood:1,lighter:1});assert.match(first(g).title,/Đặt nồi/);
 act(g,'place_pot');assert.match(first(g).title,/củi hoặc than/);
 act(g,'add_fuel',{itemId:'firewood'});assert.match(first(g).title,/Châm bếp/);assert.equal(first(g).kind,'setup_stove');
});
test('fuel accepts either wood or charcoal',()=>{
 const g=STAGES.stoveBuilt();give(g,'p0',{pot:1,charcoal:1});act(g,'place_pot');assert.match(first(g).title,/củi hoặc than/);
});
test('free world fuel is picked up rather than bought',()=>{
 const g=STAGES.stoveBuilt();give(g,'p0',{pot:1});act(g,'place_pot');
 const r=g.modules.economy.seedWorldFuelDrops(g.run.economy,[{id:'fuel0',itemId:'firewood',qty:2,x:0,z:0}],{roundId:g.run.roundId,now:g.now,approvedFuelSiteIds:['fuel0']});assert.equal(r.accepted,true);g.run.economy=r.state;
 const t=first(g);assert.equal(t.kind,'pickup_item');assert.match(t.detail,/miễn phí/);
});
test('missing ingredient is bought; carried ingredient goes in the pot',()=>{
 const g=STAGES.lit();assert.equal(first(g).kind,'buy_water');assert.equal(first(g).itemId,'bottled_water');
 give(g,'p0',{bottled_water:1});const t=first(g);assert.equal(t.kind,'cook');assert.match(t.title,/Cho nước đóng chai vào nồi/);
});
test('all stock in: start cooking; stage two says finish the bowl',()=>{
 assert.match(first(STAGES.stocked()).title,/Nấu nước dùng/);
 assert.match(first(STAGES.garnished()).title,/Hoàn thiện tô mì/);
});
test('while simmering, garnish is suggested ahead and the wait is reported when nothing else remains',()=>{
 const cooking=STAGES.cooking();assert.equal(first(cooking).itemId,'rice_noodles');
 const g=STAGES.cooking();give(g,'p0',{rice_noodles:1,herbs:1,peanuts:1,sesame_cracker:1,bowl_set:1});
 const wait=guide(g).tasks.find(t=>t.kind==='wait_cook');assert.ok(wait,'wait task');assert.match(wait.detail,/Còn \d+ giây/);
});
test('ready bowl: serve; without a bowl, buy one',()=>{
 const g=STAGES.ready();assert.equal(first(g).itemId,'bowl_set');assert.equal(first(g).kind,'buy_supplies');
 give(g,'p0',{bowl_set:1});assert.equal(first(g).kind,'serve');
});
test('altar: table first, then the rest',()=>{
 const g=STAGES.rich();give(g,'p0',{altar_table:1});let t=first(g);assert.equal(t.kind,'setup_altar');assert.match(t.title,/Dựng bàn thờ trước Cầu Rồng/);
 act(g,'place_altar',{itemId:'altar_table'});give(g,'p0',{incense:1});t=guide(g).tasks.find(x=>x.kind==='setup_altar');assert.match(t.title,/Đặt nhang/);
});
test('altar plate placed: the vendor step adapts to the live cart state',()=>{
 const g=STAGES.altarDone();const v=view(g);
 const bun=snapshot=>selectGuidance({...v,snapshot,actorId:'p0',lang:'vi'}).tasks.find(t=>t.kind==='buy_banh_bao');
 const at=vendor=>({...v.snapshot,street:{...v.snapshot.street,vendor:{...v.snapshot.street.vendor,...vendor}}});
 assert.match(bun(at({state:'driving',speed:9,crossing:false})).detail,/đón đầu/);
 assert.match(bun(at({state:'driving',speed:3,crossing:true})).detail,/ra hiệu/);
 assert.match(bun(at({state:'stopped',speed:0,crossing:true})).detail,/đến sát xe/);
});
test('short for the bun: reports the gap',()=>{
 const g=STAGES.altarDone(STAGES.tabled(STAGES.served()));act(g,'place_offering',{itemId:'mi_quang'});setWallet(g,'p0',3000);
 const t=guide(g).tasks.find(x=>x.missing===7000);assert.ok(t,JSON.stringify(guide(g).tasks));assert.match(t.detail,/7\.000 ₫ để mua bánh bao/);
});
test('offer step, then the six-second ritual',()=>{
 const g=STAGES.readyToOffer();assert.equal(first(g).kind,'offer');assert.match(first(g).title,/Dâng mì Quảng/);
 act(g,'place_offering',{itemId:'mi_quang'});assert.match(first(g).title,/Dâng bánh bao/);
 act(g,'place_offering',{itemId:'banh_bao'});const t=first(g);assert.equal(t.kind,'ritual_hold');assert.match(t.detail,/giữ phím E liên tục 6 giây/);
});
test('ritual holder and watcher see different lines; touch says the button',()=>{
 const g=STAGES.readyForRitual(),v=view(g);
 const held=id=>({...v,objectives:{...v.objectives,final:{...v.objectives.final,holdingActorId:id}}});
 assert.equal(selectGuidance({...held('p0'),actorId:'p0',lang:'vi'}).tasks[0].kind,'ritual_hold');
 assert.equal(selectGuidance({...held('p9'),actorId:'p0',lang:'vi'}).tasks[0].kind,'ritual_watch');
 assert.match(first(g,'p0',{touch:true}).detail,/giữ nút E/);
});
test('keyboard and touch prompts differ only where they should',()=>{
 const g=STAGES.stocked();assert.match(first(g).detail,/bấm E/);assert.match(first(g,'p0',{touch:true}).detail,/chạm nút E/);
});
test('full bag and sold-out stalls are explained, not silently stuck',()=>{
 const g=STAGES.rich();give(g,'p0',{incense:1,candles:1,flowers:1,offering_plate:1,pork:1,shrimp:1});
 const bag=guide(g);assert.equal(bag.tasks[0].kind,'inventory_full');assert.equal(bag.tasks.length,1);assert.match(bag.tasks[0].detail,/điểm tiền/);
 const s=STAGES.rich();for(const shop of Object.values(s.run.economy.shops))if('stove_frame'in shop.stock)shop.stock.stove_frame=0; // direct: the S07 stock counter, normally drained by purchases
 const sold=guide(s).tasks.find(t=>t.kind==='out_of_stock');assert.ok(sold);assert.match(sold.title,/tạm hết bếp/);
});
test('no cash anywhere: says so rather than pointing at empty sites',()=>{
 const g=createRound(1);
 act(g,'cash_pickup',{cashSiteId:'cash0'});act(g,'cash_pickup',{cashSiteId:'cash1'});setWallet(g,'p0',0);
 assert.equal(first(g).kind,'wait_cash');
});
test('capture recovery drops: yields during recovery, then points at the recovered cash and items',()=>{
 const g=createRound(1);setWallet(g,'p0',4000);give(g,'p0',{banh_bao:1});
 g.loseTeamLife({eventId:'c1',reason:'ghost_capture',actorId:'p0',at:g.now});
 assert.deepEqual([guide(g).visible,guide(g).reason],[false,'recovering']);
 advance(g,3000);const after=guide(g);assert.equal(after.visible,true);assert.ok(['pickup_cash','collect_cash','pickup_item'].includes(after.tasks[0].kind));
 assert.ok(after.tasks.some(t=>t.kind==='pickup_cash'),kinds(after).join());
});
test('jumpscare and round end: guidance is not shown at all',()=>{
 const g=STAGES.rich();assert.equal(guide(g,'p0',{captureActive:true}).visible,false);
 const v=view(STAGES.rich());
 for(const phase of ['won','lost'])assert.equal(selectGuidance({...v,snapshot:{...v.snapshot,phase},actorId:'p0'}).visible,false);
});

// Multi-player
test('teammate holding the item: not told to buy a duplicate',()=>{
 const g=createRound(2);setWallet(g,'p0',500000);give(g,'p1',{stove_frame:1});
 const here=guide(g);assert.ok(!here.tasks.some(t=>t.kind==='buy_supplies'&&t.itemId==='stove_frame'));
 assert.ok(here.tasks.some(t=>t.kind==='buy_supplies'&&t.itemId==='altar_table'));
 assert.equal(first(g,'p1').kind,'build_stove');
});
test('nothing else to do: teammate-held item is reported without assigning anyone',()=>{
 const g=createRound(2);setWallet(g,'p0',500000);give(g,'p1',{stove_frame:1,altar_table:1});
 const here=guide(g);assert.equal(here.tasks[0].kind,'teammate_has');assert.match(here.tasks[0].detail,/Hẹn nhau/);
 assert.ok(!/p1|p0/.test(JSON.stringify([here.tasks.map(t=>[t.title,t.detail]),here.tag,here.nextLabel])));
});
test('wallets are personal: rich teammate does not unlock my purchase, but transfer is mentioned',()=>{
 const g=createRound(2);setWallet(g,'p1',100000);
 const t=first(g);assert.equal(t.kind,'collect_cash');assert.match(t.detail,/chuyển tiền/);
 const solo=first(createRound(1));assert.doesNotMatch(solo.detail,/chuyển tiền/);
});
test('team vs solo wording; suggestions never lock anyone out',()=>{
 const team=guide(STAGES.rich(createRound(4)));assert.match(team.tag,/đội tự chia việc/);assert.equal(team.nextLabel,'Cũng cần làm');
 const solo=guide(STAGES.rich());assert.equal(solo.nextLabel,'Sau đó');
 const g=createRound(3);setWallet(g,'p0',500000);setWallet(g,'p1',500000);
 assert.deepEqual(guide(g,'p0').tasks.map(t=>t.key),guide(g,'p1').tasks.map(t=>t.key));
});
test('eight players, shared state: stable, at most two tasks each',()=>{
 const g=createRound(8);for(let i=0;i<8;i++){setWallet(g,'p'+i,i*6000);const out=guide(g,'p'+i);assert.ok(out.tasks.length>=1&&out.tasks.length<=2);}
 assert.equal(view(g).snapshot.teamLives,3);
});

// Global rules
const every=()=>Object.entries(STAGES).flatMap(([name,make])=>[[name,'solo',make()],...(name==='start'?[]:[])]);
test('no state exceeds two tasks; no internal ids reach the player',()=>{
 const banned=new RegExp([...ITEM_IDS.filter(x=>x.includes('_')),'place_stove','place_pot','add_fuel','light_stove','add_ingredient','cook_start','place_altar','place_offering','ritual_hold','undefined','NaN','null'].map(x=>'\\b'+x+'\\b').join('|'));
 for(const [name,,g] of every())for(const touch of [false,true])for(const lang of ['vi','en']){
  const out=guide(g,'p0',{lang,touch});assert.ok(out.tasks.length<=2,name);
  const text=[out.tag,out.nextLabel,...out.tasks.flatMap(t=>[t.title,t.detail])].join(' | ');assert.doesNotMatch(text,banned,`${name}: ${text}`);
 }
});
test('ghost state and player positions cannot change the guidance',()=>{
 for(const [name,,g] of every()){
  const v=view(g),base=JSON.stringify(selectGuidance({...v,actorId:'p0',lang:'vi'}).tasks);
  const moved=structuredClone(v.snapshot);moved.mon={x:1,z:1,a:'chase',seen:true};moved.ghost={x:0,z:0,distance:0.5};
  for(const p of Object.values(moved.players))Object.assign(p,{x:999,z:-999,yaw:1});
  assert.equal(JSON.stringify(selectGuidance({...v,snapshot:moved,actorId:'p0',lang:'vi'}).tasks),base,name);
 }
});
test('player-facing text never places, ranks or warns about the ghost',()=>{
 for(const [name,,g] of every()){
  const text=guide(g).tasks.map(t=>t.title+' '+t.detail).join(' ');
  assert.doesNotMatch(text,/\bma\b|ghost|đuổi|phía sau|gần bạn/i,name);
 }
});
test('unknown state falls back to the safe generic line and is marked pending',()=>{
 const v=view(STAGES.rich());
 const out=selectGuidance({...v,snapshot:{...v.snapshot,ritual:null},objectives:{kitchen:{steps:[]},altar:{steps:[]},final:{ready:false}},actorId:'p0',lang:'vi'});
 assert.equal(out.tasks[0].kind,'generic');assert.deepEqual(out.pending,['ritual_or_economy_state']);
});
test('selector never mutates its input',()=>{
 const v=view(STAGES.cooking()),before=JSON.stringify(v);selectGuidance({...v,actorId:'p0',lang:'vi'});assert.equal(JSON.stringify(v),before);
});
