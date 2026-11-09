import { isRecord, validId, positiveInt, isItemId } from './validation.js';
const point = (p) => isRecord(p) && [p.x,p.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1_000_000);
const approach = (p) => point(p)&&Object.keys(p).every(k=>['x','z'].includes(k));
const FUEL_IDS = ['firewood','charcoal'];

// Public projection checks only. S01 approves reachability; S07 seeds once on
// the host. No client action can create/refill sites or provide proximity.
export function validateWorldFuelSites(sites, cashSites) {
  if(sites===undefined)return true;
  return isRecord(sites)&&isRecord(cashSites)&&Object.keys(sites).length<=16&&Object.entries(sites).every(([id,s])=>
    validId(id)&&!Object.hasOwn(cashSites,id)&&isRecord(s)&&s.id===id&&FUEL_IDS.includes(s.itemId)&&point(s)&&
    (s.approach===undefined||approach(s.approach))&&Object.keys(s).every(k=>['id','itemId','x','z','approach'].includes(k)));
}

// A cash recovery pile may exceed one wallet/stack. World fuel remains a finite
// matching fuel pool of at most20; recovered fuel at a cash site is an item pool.
export function validateEconomyDrop(drop,{cashSites,fuelSites={},maxCashQty=80_000_000,maxItemQty=100_000,maxFuelQty=20}={}) {
  if(!positiveInt(maxCashQty)||!positiveInt(maxItemQty,1e9)||!positiveInt(maxFuelQty,20)||!isRecord(drop)||!validId(drop.id)||!validId(drop.siteId)||!positiveInt(drop.qty)||
    !Object.keys(drop).every(k=>['id','siteId','itemId','qty'].includes(k))||!isRecord(cashSites)||!isRecord(fuelSites))return false;
  if(Object.hasOwn(cashSites,drop.siteId))return (drop.itemId===null||isItemId(drop.itemId))&&drop.qty<=(drop.itemId===null?maxCashQty:maxItemQty);
  const site=Object.hasOwn(fuelSites,drop.siteId)&&fuelSites[drop.siteId];
  return isRecord(site)&&site.id===drop.siteId&&FUEL_IDS.includes(site.itemId)&&point(site)&&(site.approach===undefined||approach(site.approach))&&drop.itemId===site.itemId&&drop.qty<=maxFuelQty;
}
