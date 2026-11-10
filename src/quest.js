// V2 presentation only. Economy/ritual owners retain every rule and inventory.
import {label} from './miquang/gameplay/text.js';
export function nearbyTargets(snapshot,anchors,position,modules,lang='vi'){
 const targets=[],point=a=>a.approach??a;
 const add=(a,type,title,extra={})=>{const p=point(a);targets.push({...p,id:a.id,type,title,...extra,distance:Math.hypot(position.x-p.x,position.z-p.z)});};
 for(const a of anchors.cashSites){const s=snapshot.economy?.cashSites[a.id];if(s?.available)add(a,'cash',lang==='vi'?'Nhặt tiền':'Collect cash',{action:{kind:'cash_pickup',cashSiteId:a.id}});}
 for(const d of Object.values(snapshot.economy?.drops||{})){const a=modules.worldFuel?.getWorldDropPosition(d,snapshot.economy,anchors.cashSites)??anchors.cashSites.find(s=>s.id===d.siteId);if(a)add({x:a.x,z:a.z,id:d.id},'drop',d.itemId?label(d.itemId,lang):lang==='vi'?'Tiền để lại':'Dropped cash',{itemId:d.itemId,action:d.itemId?{kind:'take_item',dropId:d.id,qty:1}:{kind:'cash_pickup',dropId:d.id}});}
 for(const a of anchors.shops.filter(s=>s.kind!=='vendor'))add(a,'shop',lang==='vi'?'Mở quầy hàng':'Browse shop');
 for(const a of snapshot.street?.tourists||[])add(a,'tourist',lang==='vi'?'Chào bán nước':'Offer water');
 const v=snapshot.street?.vendor;if(v){const canSignal=v.state==='driving'&&v.speed<=4.5&&v.crossing;
  add(v,'vendor',v.state==='stopped'?(lang==='vi'?'Mua bánh bao':'Buy a steamed bun'):canSignal?(lang==='vi'?'Ra hiệu dừng xe':'Signal to stop'):(lang==='vi'?'Đón xe ở đoạn cua':'Intercept at a slow bend'),{range:v.state==='stopped'?2.8:canSignal?9:0,...(canSignal?{action:{kind:'vendor_stop'}}:{})});
 }
 const objectives=snapshot.ritual&&modules.ritual?.getObjectives(snapshot.ritual,snapshot.economy);
 const kitchen=snapshot.ritual?.kitchen;
 for(const a of anchors.kitchenSites)if(!kitchen?.siteId||kitchen.siteId===a.id)add(a,'kitchen',lang==='vi'?'Chỗ nhóm bếp cũ':'An old cooking spot',{steps:objectives?.kitchen.steps||[]});
 add({...anchors.altar,id:'altar'},'altar',lang==='vi'?'Khoảng trống trước đầu rồng':'A clearing before the dragon',{steps:objectives?.altar.steps||[],finalReady:objectives?.final.ready});
 return targets.sort((a,b)=>a.distance-b.distance);
}

// A useful default route follows what this player can do next. Manual map
// selection remains in NavigationHud; this does not grant/consume anything.
export function chooseNavigationTarget(targets,snapshot,actorId,modules){
 const e=snapshot.economy;if(!e)return targets[0];const inv=e.inventories[actorId]||{},wallet=e.wallets[actorId]||0;
 const objective=snapshot.ritual&&modules.ritual?.getObjectives(snapshot.ritual,e);
 const branchTarget=(branch)=>targets.find(t=>t.type===branch),required=(step)=>step.itemId??step.alternatives?.find(item=>inv[item]>0)??step.alternatives?.[0];
 if(objective?.final.ready)return branchTarget('altar');
 const steps=[...(objective?.kitchen.steps||[]).map(step=>({step,branch:'kitchen'})),...(objective?.altar.steps||[]).map(step=>({step,branch:'altar'}))].filter(({step})=>step.kind!=='wait');
 const ready=steps.find(({step})=>{const item=required(step);return item?inv[item]>0:step.kind!=='place_offering';});
 if(ready)return branchTarget(ready.branch);
 const recovered=targets.find(t=>t.type==='drop'&&t.itemId&&steps.some(({step})=>step.itemId===t.itemId||step.alternatives?.includes(t.itemId)));
 if(recovered)return recovered;
 const need=steps.find(({step})=>required(step)&&required(step)!=='mi_quang'),item=need&&required(need.step);
 if(need?.step.alternatives){const free=targets.find(t=>t.type==='drop'&&need.step.alternatives.includes(t.itemId));if(free)return free;}
 if(item&&e.items[item]?.price<=wallet){if(item==='banh_bao')return targets.find(t=>t.type==='vendor');const shop=targets.find(t=>t.type==='shop'&&e.shops[t.id]?.stock[item]>0);if(shop)return shop;}
 if(inv.bottled_water>0)return targets.find(t=>t.type==='tourist')??targets[0];
 const waterDrop=targets.find(t=>t.type==='drop'&&t.itemId==='bottled_water');if(waterDrop)return waterDrop;
 const waterPrice=e.items.bottled_water?.price;
 if(wallet>=waterPrice){const water=targets.find(t=>t.type==='shop'&&e.shops[t.id]?.stock.bottled_water>0);if(water)return water;}
 return targets.find(t=>t.action?.kind==='cash_pickup')??targets[0];
}

// Co-located recovery drops must remain selectable when an unrelated stack is full.
export function chooseInteractionTarget(targets,snapshot,actorId,modules,{selectedId,lineOfSight=()=>true}={}){
 const reachable=targets.filter(t=>t.distance<=(t.range??(t.type==='drop'?2.5:2.8))&&lineOfSight(t));
 return reachable.find(t=>t.id===selectedId)??reachable.find(t=>t.id===chooseNavigationTarget(targets,snapshot,actorId,modules)?.id)??reachable[0];
}
