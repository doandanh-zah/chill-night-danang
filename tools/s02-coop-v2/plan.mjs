// Browser-safe policy for the next owned two-context test. No reducers or grants.
export const LIMITS=Object.freeze({maxWallMs:25*60_000,maxSimSeconds:1500,bootMs:60_000,progressMs:180_000,scanEveryMs:4000,maxSegmentStalls:3,maxReplans:1500});
export const SETUP=['stove_frame','pot','lighter'];
export const STOCK=['bottled_water','pork','shrimp','seasoning'];
export const GARNISH=['rice_noodles','herbs','peanuts','sesame_cracker'];
export const ALTAR=['altar_table','incense','candles','flowers','offering_plate'];
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inventory=(s,id)=>s.economy.inventories[id]||{};
const held=(s,item)=>Object.values(s.economy.inventories).reduce((sum,inv)=>sum+(inv[item]||0),0);
export function chefDemand(s,id){
 const k=s.ritual.kitchen,inv=inventory(s,id);if(k.served)return[];
 const need=[];if(!k.stove)need.push('stove_frame');if(!k.pot)need.push('pot');if(!k.lit)need.push('lighter');
 const ingredients=k.stage==='setup'?STOCK:['cooking','assembly'].includes(k.stage)?GARNISH:[];
 need.push(...ingredients.filter(i=>!k.ingredients.includes(i)));
 if(['cooking','assembly','finishing','ready'].includes(k.stage))need.push('bowl_set');
 // First trip has cookware and free fuel. Buy ingredients only after setup was
 // delivered, preventing an eight-item queue from exceeding six distinct slots.
 const batch=!k.stove?SETUP:need;
 return [...new Set(batch)].filter(i=>!inv[i]);
}
export function remainingShopping(s){
 const k=s.ritual.kitchen,a=s.ritual.altar,need=[];
 if(!k.served){
  if(!k.stove)need.push('stove_frame');if(!k.pot)need.push('pot');if(!k.lit)need.push('lighter');need.push('bowl_set');
  if(['setup'].includes(k.stage))need.push(...STOCK.filter(i=>!k.ingredients.includes(i)),...GARNISH);
  else if(['cooking','assembly'].includes(k.stage))need.push(...GARNISH.filter(i=>!k.ingredients.includes(i)));
 }
 need.push(...ALTAR.filter(i=>!a.items.includes(i)));
 if(!a.offerings.includes('banh_bao'))need.push('banh_bao');
 return [...new Set(need)].filter(i=>!held(s,i));
}
export const remainingCost=s=>remainingShopping(s).reduce((sum,i)=>sum+(s.economy.items[i]?.price||0),0);
export function selectIntent({s,id,chefId,role,targets,memory={},vendorPlan}){
 const e=s.economy,inv=inventory(s,id),wallet=e.wallets[id]||0,k=s.ritual.kitchen,a=s.ritual.altar;
 const point=type=>targets.find(t=>t.type===type),hasSlot=item=>!!inv[item]||Object.keys(inv).length<6;
 const targetFor=item=>targets.filter(t=>t.type==='shop'&&e.shops[t.id]?.stock[item]>0).sort((a,b)=>a.distance-b.distance)[0];
 const pickup=items=>targets.find(t=>t.type==='drop'&&items.includes(t.itemId)&&!inv[t.itemId]&&hasSlot(t.itemId));
 const buy=(items,{batch=false}={})=>{
  const missing=items.filter(i=>!inv[i]),choices=missing.map(item=>({item,target:targetFor(item)})).filter(c=>c.target&&hasSlot(c.item));
  const target=(batch?choices[0]:choices.find(c=>e.items[c.item].price<=wallet))?.target;if(!target)return null;
  const offered=missing.filter(i=>e.shops[target.id]?.stock[i]>0),cost=offered.reduce((n,i)=>n+(e.items[i]?.price||0),0);
  if(batch&&wallet<cost)return{kind:'wait-funds',target,needed:cost-wallet};
  const item=offered.find(i=>hasSlot(i)&&e.items[i].price<=wallet);return item?{kind:'buy',target,action:{kind:'shop_buy',shopId:target.id,itemId:item,qty:1}}:null;
 };
 if(['won','lost'].includes(s.phase))return{kind:'terminal'};
 const finalReady=k.served&&ALTAR.every(i=>a.items.includes(i))&&['mi_quang','banh_bao'].every(i=>a.offerings.includes(i));
 if(finalReady)return role==='chef'?{kind:'hold',target:point('altar')}:{kind:'lookout',target:point('altar')};
 if(inv.mi_quang&&a.items.includes('offering_plate'))return{kind:'ritual',target:point('altar'),action:{kind:'place_offering',itemId:'mi_quang'}};
 if(inv.banh_bao&&a.items.includes('offering_plate'))return{kind:'ritual',target:point('altar'),action:{kind:'place_offering',itemId:'banh_bao'}};
 const desired=role==='chef'?chefDemand(s,id):ALTAR.filter(i=>!a.items.includes(i));
 const recovered=pickup([...desired,...(!k.fuel&&role==='chef'&&!inv.firewood&&!inv.charcoal?['firewood','charcoal']:[]),role==='chef'?'mi_quang':'banh_bao']);
 if(recovered&&role!=='chef')return{kind:'pickup',target:recovered,action:recovered.action};
 if(role==='chef'){
  // Go south for wood during the opening grace, not north into the first patrol.
  if(!k.fuel&&!inv.firewood&&!inv.charcoal){const fuel=pickup(['firewood','charcoal']);if(fuel)return{kind:'pickup',target:fuel,action:fuel.action};}
  const ops=[];
  if(!k.stove&&inv.stove_frame)ops.push({kind:'place_stove',siteId:point('kitchen')?.id});
  if(k.stove&&!k.pot&&inv.pot)ops.push({kind:'place_pot'});
  if(k.stove&&!k.fuel&&(inv.firewood||inv.charcoal))ops.push({kind:'add_fuel',itemId:inv.firewood?'firewood':'charcoal'});
  if(k.pot&&k.fuel&&!k.lit&&inv.lighter)ops.push({kind:'light_stove'});
  const setupOp=ops[0];
  if(k.pot)for(const itemId of (k.stage==='setup'?STOCK:k.stage==='assembly'?GARNISH:[]))if(inv[itemId]&&!k.ingredients.includes(itemId))ops.push({kind:'add_ingredient',itemId});
  if(k.lit&&['setup','assembly'].includes(k.stage)&&(k.stage==='setup'?STOCK:GARNISH).every(i=>k.ingredients.includes(i)))ops.push({kind:'cook_start'});
  if(k.stage==='ready'&&inv.bowl_set)ops.push({kind:'serve'});
  // Keep the whole initial cookware batch together rather than shuttle each
 // affordable piece separately. Once setup is complete, deliver partial loads.
  const completeSetup=SETUP.every(i=>inv[i]);
  if(setupOp&&(k.stove||completeSetup))return{kind:'ritual',target:point('kitchen'),action:setupOp};
  if(recovered)return{kind:'pickup',target:recovered,action:recovered.action};
  // Fill the current stock/garnish load with affordable supplies before the
  // return trip. Every purchase still goes through the ordinary one-item UI.
  // If funds/slots/stock run out, deliver held items instead of waiting on them.
  const purchase=buy(desired,{batch:!k.stove});if(purchase?.kind==='buy')return purchase;
  if(ops.length&&(k.stove||completeSetup))return{kind:'ritual',target:point('kitchen'),action:ops[0]};
  if(purchase)return purchase;
  return{kind:'wait-cooking-or-funds',target:point('kitchen')};
 }
 const chefNeeds=chefDemand(s,chefId),chefGap=Math.max(0,chefNeeds.reduce((n,i)=>n+(e.items[i]?.price||0),0)-(e.wallets[chefId]||0));
 if(chefGap>0&&wallet>4000&&e.wallets[chefId]!==undefined&&(s.elapsed-(memory.lastTransfer??-10))>=5)return{kind:'transfer',recipientId:chefId,amount:Math.min(chefGap,wallet-4000)};
 if(!memory.tradeCompleted||Object.values(e.wallets).reduce((n,v)=>n+v,0)<remainingCost(s)+4000){
  if(inv.bottled_water){
   const tourist=targets.filter(t=>t.type==='tourist'&&(e.tourists[t.id]?.availableAt??0)<=s.elapsed*1000&&(!e.tourists[t.id]?.offer||e.tourists[t.id].offer.actorId===id)).sort((a,b)=>a.distance-b.distance)[0];
   if(tourist)return{kind:'trade',target:tourist};
  }
  const cash=targets.find(t=>t.type==='drop'&&t.itemId===null)??targets.find(t=>t.type==='cash');
  if(!memory.tradeCompleted&&wallet>=e.items.bottled_water.price&&!inv.bottled_water){const water=buy(['bottled_water']);if(water)return water;}
  if(cash)return{kind:'pickup',target:cash,action:cash.action};
  if(!inv.bottled_water){const water=buy(['bottled_water']);if(water)return water;}
  return{kind:'wait-cash',target:targets.filter(t=>t.type==='shop'&&e.shops[t.id]?.stock.bottled_water>0)[0]};
 }
 const altarOp=ALTAR.find(i=>!a.items.includes(i)&&inv[i]&&(i==='altar_table'||a.items.includes('altar_table')));
 const altarBuy=buy(ALTAR.filter(i=>!a.items.includes(i)),{batch:true});if(altarBuy?.kind==='buy')return altarBuy;
 if(altarOp)return{kind:'ritual',target:point('altar'),action:{kind:'place_altar',itemId:altarOp}};
 if(altarBuy)return altarBuy;
 if(!a.offerings.includes('banh_bao')&&!inv.banh_bao){
  const v=s.street.vendor,target={...v,type:'vendor',id:v.id,title:'Bánh bao',distance:dist(memory.me??v,v)};
  if(v.state==='stopped')return{kind:'vendor-buy',target,action:{kind:'vendor_buy',shopId:v.id,itemId:'banh_bao',qty:1}};
  if(v.state==='driving'&&v.crossing&&v.speed<=4.5){const dx=(memory.me?.x??0)-v.x,dz=(memory.me?.z??0)-v.z,front=dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw),side=Math.abs(dx*Math.cos(v.yaw)-dz*Math.sin(v.yaw));if(front>=Math.max(2.1,v.speed*v.speed/12+2.1)&&front<=8.5&&side<=1.1)return{kind:'vendor-signal',target:{...target,range:9},action:{kind:'vendor_stop'}};}
  return{kind:'vendor-stage',target:vendorPlan?.(v)??point('altar')};
 }
 return{kind:'lookout',target:point('altar')};
}
export function requireGrant({sourceRef,grant}){if(!/^[a-f0-9]{40}$/.test(sourceRef||'')||grant!==sourceRef)throw Error('No GPU launch: require root-issued S02_COOP_GPU_GRANT equal to exact frozen S02_COOP_SOURCE_REF');}

// A missing final stack is zero. Bind sale proof to a recent actual trade click,
// cash/water delta and the same tourist's completed window, never recovery alone.
export function canonicalSaleObserved({baseline,s,id}){
 if(!baseline||s.elapsed-baseline.at<0||s.elapsed-baseline.at>10)return false;
 const player=s.players[id],inv=s.economy.inventories[id]||{},tourist=s.economy.tourists[baseline.touristId];
 if(!player?.connected||(player.recoverUntil??0)>s.elapsed*1000)return false;
 return (inv.bottled_water??0)<baseline.bottles&&(s.economy.wallets[id]??0)>baseline.wallet&&tourist?.window>baseline.window&&!tourist.offer;
}
