import { MIQUANG_VERSION, ITEM_IDS, INVENTORY_SLOTS } from '../contract.js';
import { validateWorldFuelSites, validateEconomyDrop } from './fuel.js';
import { validId, isRecord, nonnegativeInt, positiveInt, isItemId } from './validation.js';
const time = (v) => Number.isFinite(v) && v >= 0 && v <= 1e12;
const point = (v) => isRecord(v) && [v.x,v.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6);
const bool = (v) => typeof v === 'boolean';
const list = (v, max, valid) => Array.isArray(v) && v.length<=max && v.every(valid);
const unique = (v) => new Set(v).size === v.length;
const dict = (v, max, valid, min=0) => isRecord(v) && Object.keys(v).length>=min && Object.keys(v).length<=max && Object.entries(v).every(([id,x])=>validId(id)&&valid(x,id));
const memberIds = (run) => (Array.isArray(run.players)?run.players:Object.values(run.players)).map(p=>p.id);
const header = (s, run, version=MIQUANG_VERSION) => isRecord(s) && s.version===version && nonnegativeInt(s.revision) &&
  (s.roundId===run.roundId || (s.roundId===null && s.revision===0));
const itemList = (v, choices=ITEM_IDS) => list(v,choices.length,x=>choices.includes(x))&&unique(v);
const finiteOptional = (p, keys) => keys.every(k=>p[k]===undefined||time(p[k]));

// Validation of PUBLIC projection shapes, not reducers or balance decisions.
// Limits align with the initial owner adapters and can be bound to a reviewed catalog.
export function createSectionValidators({ maxWallet=10_000_000, maxStack=20, maxPrice=1_000_000, maxDropQty=100_000 }={}) {
  if (![maxWallet,maxStack,maxPrice,maxDropQty].every(n=>positiveInt(n,1e9))) throw Error('invalid-section-limits');
  return Object.freeze({
    players(s) {
      const ps=Array.isArray(s)?s:isRecord(s)?Object.values(s):[];
      return ps.length>0&&ps.length<=8&&ps.every(p=>point(p)&&validId(p.id)&&bool(p.connected)&&
        (p.alive===undefined||bool(p.alive))&&finiteOptional(p,['recoverUntil','protectedUntil'])&&
        ['yaw','pitch','y'].every(k=>p[k]===undefined||(Number.isFinite(p[k])&&Math.abs(p[k])<=1e6)));
    },
    economy(s,run) {
      if(!header(s,run)||!time(s.now)||!bool(s.fixtureAnchors))return false;
      const roster=memberIds(run);
      const active=(Array.isArray(run.players)?run.players:Object.values(run.players)).filter(p=>p.connected!==false).map(p=>p.id);
      if(!dict(s.wallets,8,(n,id)=>roster.includes(id)&&nonnegativeInt(n)&&n<=maxWallet,active.length)||
        !dict(s.inventories,8,(items,id)=>roster.includes(id)&&dict(items,INVENTORY_SLOTS,(n,item)=>isItemId(item)&&positiveInt(n,maxStack)),active.length)||
        active.some(id=>!Object.hasOwn(s.wallets,id)||!Object.hasOwn(s.inventories,id))||
        Object.keys(s.wallets).some(id=>!Object.hasOwn(s.inventories,id))||Object.keys(s.inventories).some(id=>!Object.hasOwn(s.wallets,id)))return false;
      if(!dict(s.shops,32,(shop,id)=>isRecord(shop)&&shop.id===id&&['drinks','ingredients','kitchen','altar','vendor'].includes(shop.kind)&&time(shop.nextRestockAt)&&
        dict(shop.stock,ITEM_IDS.length,(n,item)=>isItemId(item)&&nonnegativeInt(n)&&n<=maxStack)&&
        (shop.capacity===undefined||dict(shop.capacity,ITEM_IDS.length,(n,item)=>isItemId(item)&&nonnegativeInt(n)&&n<=maxStack)),1))return false;
      if(!dict(s.cashSites,8,(site,id)=>isRecord(site)&&site.id===id&&bool(site.available)&&time(site.nextSpawnAt),1))return false;
      if(!validateWorldFuelSites(s.fuelSites,s.cashSites)||!dict(s.drops,256,(d,id)=>d?.id===id&&
        validateEconomyDrop(d,{cashSites:s.cashSites,fuelSites:s.fuelSites,maxCashQty:maxWallet*8,maxItemQty:maxDropQty,maxFuelQty:20})))return false;
      if(!dict(s.tourists,32,(t,id)=>isRecord(t)&&t.id===id&&nonnegativeInt(t.window)&&time(t.availableAt)&&
        (t.offer===null||(isRecord(t.offer)&&validId(t.offer.id)&&roster.includes(t.offer.actorId)&&positiveInt(t.offer.price,maxPrice)&&positiveInt(t.offer.counterPrice,maxPrice)&&time(t.offer.expiresAt))),1))return false;
      if(!list(s.receipts,128,r=>isRecord(r)&&validId(r.id)&&roster.includes(r.actorId)&&validId(r.actionId)&&time(r.at)&&
        ['amount','price'].every(k=>r[k]===undefined||positiveInt(r[k],Math.max(maxWallet,maxPrice)))&&
        (r.qty===undefined||positiveInt(r.qty,maxDropQty))&&(r.itemId===undefined||isItemId(r.itemId))))return false;
      return dict(s.items,ITEM_IDS.length,(item,id)=>isItemId(id)&&isRecord(item)&&typeof item.label==='string'&&item.label.length>0&&item.label.length<=256&&
        (id==='mi_quang'?(item.price===null&&item.shopKind===null&&item.stock===0):positiveInt(item.price,maxPrice)&&['drinks','ingredients','kitchen','altar','vendor'].includes(item.shopKind)&&positiveInt(item.stock,maxStack)),ITEM_IDS.length)&&
        isRecord(s.limits)&&s.limits.stack===maxStack&&s.limits.price===maxPrice&&positiveInt(s.limits.riskyAbove,maxPrice);
    },
    ritual(s,run) {
      if(!header(s,run)||!(s.lastNow===null||time(s.lastNow))||!isRecord(s.anchors)||!list(s.anchors.kitchenSites,32,a=>point(a)&&validId(a.id)&&point(a.approach??a))||s.anchors.kitchenSites.length===0||!point(s.anchors.altar)||!point(s.anchors.altar.approach??s.anchors.altar))return false;
      const k=s.kitchen,a=s.altar,f=s.final,r=s.recipe;
      if(!isRecord(k)||!isRecord(a)||!isRecord(f)||!isRecord(r))return false;
      const cooking=['cooking','finishing'].includes(k.stage);
      return (k.siteId===null||s.anchors.kitchenSites.some(a=>a.id===k.siteId))&&['stove','pot','lit','served'].every(key=>bool(k[key]))&&
        (k.fuel===null||['firewood','charcoal'].includes(k.fuel))&&itemList(k.ingredients,['bottled_water','pork','shrimp','seasoning','rice_noodles','herbs','peanuts','sesame_cracker'])&&
        ['setup','cooking','assembly','finishing','ready','served'].includes(k.stage)&&(cooking?time(k.readyAt):k.readyAt===null)&&
        (k.served===(k.stage==='served'))&&(!k.pot||k.stove)&&(!k.lit||(k.pot&&k.fuel!==null))&&
        itemList(a.items,['altar_table','incense','candles','flowers','offering_plate'])&&itemList(a.offerings,['mi_quang','banh_bao'])&&
        (f.actorId===null||memberIds(run).includes(f.actorId))&&time(f.elapsed)&&(f.lastPulse===null||time(f.lastPulse))&&bool(f.requested)&&
        ['stockMs','assemblyMs','ritualMs'].every(key=>Number.isSafeInteger(r[key])&&r[key]>=1000&&r[key]<=600000)&&
        itemList(r.stock)&&itemList(r.garnish);
    },
    street(s,run) {
      if(!header(s,run,MIQUANG_VERSION+'/street1')||!time(s.now)||!bool(s.active)||!['explore','offering','won','lost'].includes(s.phase))return false;
      const v=s.vendor,c=s.convoy;
      if(!point(v)||!validId(v.id)||!Number.isFinite(v.yaw)||!Number.isFinite(v.speed)||v.speed<0||v.speed>100||
        !['driving','braking','stopped','departing'].includes(v.state)||!bool(v.crossing)||!time(v.stoppedUntil)||!isRecord(c)||!nonnegativeInt(c.serial)||
        !['idle','approaching','passing','cleared'].includes(c.state))return false;
      return list(s.tourists,32,t=>point(t)&&validId(t.id)&&Number.isFinite(t.yaw)&&['wandering','noticing','waiting','thanking','refusing','leaving'].includes(t.state)&&nonnegativeInt(t.window)&&time(t.until))&&
        list(c.riders,8,r=>isRecord(r)&&validId(r.id)&&bool(r.active)&&(!r.active||(point(r)&&Number.isFinite(r.yaw)&&Number.isFinite(r.speed)&&r.speed>=0&&r.speed<=100)))&&
        list(s.cues,12,e=>isRecord(e)&&validId(e.eventId)&&typeof e.kind==='string'&&/^[a-z][a-z_]{0,63}$/.test(e.kind)&&time(e.at)&&time(e.expiresAt)&&e.expiresAt>=e.at&&(e.position===undefined||point(e.position)));
    },
  });
}
