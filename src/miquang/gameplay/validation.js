import {MIQUANG_VERSION,ITEM_IDS,INVENTORY_SLOTS} from '../contract.js';
const items=new Set(ITEM_IDS), rec=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const uint=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const time=v=>Number.isFinite(v)&&v>=0&&v<=604800000;
const num=v=>Number.isFinite(v)&&Math.abs(v)<=1000000;
const point=v=>rec(v)&&num(v.x)&&num(v.z);
const values=(v,max,check)=>rec(v)&&Object.keys(v).length<=max&&Object.entries(v).every(check);
const itemList=(a,max=ITEM_IDS.length)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(x=>items.has(x));
export function createSectionValidators({anchors,playerIds,streetVersion,fuelSites=[],networkValidators={}}){
 const ids=new Set(playerIds),shopIds=new Set(anchors.shops.map(s=>s.id)),cashIds=new Set(anchors.cashSites.map(s=>s.id)),touristIds=new Set(anchors.tourists.map(s=>s.id));
 const validFuel=s=>{
  if(s.fuelSites===undefined)return fuelSites.length===0;
  if(typeof networkValidators.validateWorldFuelSites!=='function'||!networkValidators.validateWorldFuelSites(s.fuelSites,s.cashSites)||Object.keys(s.fuelSites).length!==fuelSites.length)return false;
  return fuelSites.every(a=>{const b=s.fuelSites[a.id];return b&&b.id===a.id&&b.itemId===a.itemId&&b.x===a.x&&b.z===a.z&&(b.approach??b).x===(a.approach??a).x&&(b.approach??b).z===(a.approach??a).z;});
 };
 const validDrop=(s,key,v)=>v?.id===key&&(s.fuelSites!==undefined?typeof networkValidators.validateEconomyDrop==='function'&&networkValidators.validateEconomyDrop(v,{cashSites:s.cashSites,fuelSites:s.fuelSites,maxCashQty:80000000,maxItemQty:100000,maxFuelQty:20}):cashIds.has(v.siteId)&&(v.itemId===null||items.has(v.itemId))&&uint(v.qty,v.itemId===null?80000000:100000)&&v.qty>0);
 const header=(s,run)=>rec(s)&&s.version===MIQUANG_VERSION&&(s.roundId===null||s.roundId===run.roundId)&&uint(s.revision);
 return{
  players:p=>values(p,8,([key,v])=>ids.has(key)&&v.id===key&&point(v)&&num(v.yaw)&&num(v.pitch)&&typeof v.connected==='boolean'&&typeof v.flash==='boolean'&&typeof v.holding==='boolean'&&time(v.recoverUntil)&&time(v.protectedUntil)&&uint(v.poseSeq)&&num(v.speed)&&time(v.lastObservedAt)),
  economy:(s,run)=>header(s,run)&&time(s.now)&&s.fixtureAnchors===false&&
   values(s.wallets,8,([id,n])=>ids.has(id)&&uint(n,10000000))&&values(s.inventories,8,([id,inv])=>ids.has(id)&&values(inv,INVENTORY_SLOTS,([item,n])=>items.has(item)&&uint(n,20)&&n>0))&&
   values(s.shops,32,([id,v])=>shopIds.has(id)&&v.id===id&&['drinks','ingredients','kitchen','altar','vendor'].includes(v.kind)&&time(v.nextRestockAt)&&values(v.stock,21,([i,n])=>items.has(i)&&uint(n,20))&&values(v.capacity,21,([i,n])=>items.has(i)&&uint(n,20)))&&
   values(s.cashSites,8,([id,v])=>cashIds.has(id)&&v.id===id&&typeof v.available==='boolean'&&time(v.nextSpawnAt))&&
   validFuel(s)&&values(s.drops,256,([id,v])=>validDrop(s,id,v))&&
   values(s.tourists,32,([id,v])=>touristIds.has(id)&&v.id===id&&uint(v.window)&&time(v.availableAt)&&(v.offer===null||rec(v.offer)&&ids.has(v.offer.actorId)&&typeof v.offer.id==='string'&&uint(v.offer.price,1000000)&&uint(v.offer.counterPrice,1000000)&&time(v.offer.expiresAt)))&&
   Array.isArray(s.receipts)&&s.receipts.length<=8&&rec(s.items)&&ITEM_IDS.every(i=>rec(s.items[i])&&typeof s.items[i].label==='string'&&s.items[i].label.length<=100&&(s.items[i].price===null||uint(s.items[i].price,1000000)))&&rec(s.limits)&&s.limits.stack===20&&s.limits.price===1000000&&uint(s.limits.riskyAbove,1000000),
  ritual:(s,run)=>header(s,run)&&rec(s.anchors)&&Array.isArray(s.anchors.kitchenSites)&&s.anchors.kitchenSites.every(p=>anchors.kitchenSites.some(a=>a.id===p.id&&a.x===p.x&&a.z===p.z))&&s.anchors.altar?.x===anchors.altar.x&&s.anchors.altar?.z===anchors.altar.z&&
   rec(s.kitchen)&&['setup','cooking','assembly','finishing','ready','served'].includes(s.kitchen.stage)&&typeof s.kitchen.stove==='boolean'&&typeof s.kitchen.pot==='boolean'&&typeof s.kitchen.lit==='boolean'&&typeof s.kitchen.served==='boolean'&&itemList(s.kitchen.ingredients)&&[null,'firewood','charcoal'].includes(s.kitchen.fuel)&&(s.kitchen.readyAt===null||time(s.kitchen.readyAt))&&
   rec(s.altar)&&itemList(s.altar.items,5)&&s.altar.items.every(i=>['altar_table','incense','candles','flowers','offering_plate'].includes(i))&&itemList(s.altar.offerings,2)&&s.altar.offerings.every(i=>['mi_quang','banh_bao'].includes(i))&&rec(s.final)&&(s.final.actorId===null||ids.has(s.final.actorId))&&time(s.final.elapsed)&&typeof s.final.requested==='boolean'&&rec(s.recipe)&&['stockMs','assemblyMs','ritualMs'].every(k=>uint(s.recipe[k],600000)&&s.recipe[k]>=1000)&&itemList(s.recipe.stock)&&itemList(s.recipe.garnish),
  street:(s,run)=>rec(s)&&s.version===streetVersion&&s.roundId===run.roundId&&uint(s.revision)&&num(s.now)&&typeof s.active==='boolean'&&['explore','offering','won','lost'].includes(s.phase)&&
   point(s.vendor)&&shopIds.has(s.vendor.id)&&num(s.vendor.yaw)&&num(s.vendor.speed)&&['driving','braking','stopped','departing'].includes(s.vendor.state)&&num(s.vendor.stoppedUntil)&&typeof s.vendor.crossing==='boolean'&&
   Array.isArray(s.tourists)&&s.tourists.length<=12&&s.tourists.every(t=>touristIds.has(t.id)&&point(t)&&num(t.yaw)&&['wandering','noticing','waiting','thanking','refusing','leaving'].includes(t.state)&&uint(t.window)&&num(t.until))&&
   rec(s.convoy)&&uint(s.convoy.serial)&&['idle','approaching','passing','cleared'].includes(s.convoy.state)&&Array.isArray(s.convoy.riders)&&s.convoy.riders.length<=5&&s.convoy.riders.every(r=>rec(r)&&typeof r.id==='string'&&typeof r.active==='boolean'&&(!r.active||point(r)&&num(r.yaw)))&&Array.isArray(s.cues)&&s.cues.length<=12&&s.cues.every(e=>typeof e.eventId==='string'&&typeof e.kind==='string'&&num(e.at)&&num(e.expiresAt))
 };
}
