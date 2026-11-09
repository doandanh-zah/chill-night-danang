// V2 presentation only. Economy/ritual owners retain every rule and inventory.
import {label} from './miquang/gameplay/text.js';
export function nearbyTargets(snapshot,anchors,position,modules,lang='vi'){
 const targets=[],point=a=>a.approach??a;
 const add=(a,type,title,extra={})=>{const p=point(a);targets.push({...p,id:a.id,type,title,...extra,distance:Math.hypot(position.x-p.x,position.z-p.z)});};
 for(const a of anchors.cashSites){const s=snapshot.economy?.cashSites[a.id];if(s?.available)add(a,'cash',lang==='vi'?'Nhặt tiền':'Collect cash',{action:{kind:'cash_pickup',cashSiteId:a.id}});}
 for(const d of Object.values(snapshot.economy?.drops||{})){const a=modules.worldFuel?.getWorldDropPosition(d,snapshot.economy,anchors.cashSites)??anchors.cashSites.find(s=>s.id===d.siteId);if(a)add({x:a.x,z:a.z,id:d.id},'drop',d.itemId?label(d.itemId,lang):lang==='vi'?'Tiền để lại':'Dropped cash',{action:d.itemId?{kind:'take_item',dropId:d.id,qty:1}:{kind:'cash_pickup',dropId:d.id}});}
 for(const a of anchors.shops.filter(s=>s.kind!=='vendor'))add(a,'shop',lang==='vi'?'Mở quầy hàng':'Browse shop');
 for(const a of snapshot.street?.tourists||[])if(a.state==='waiting')add(a,'tourist',lang==='vi'?'Chào bán nước':'Offer water');
 const v=snapshot.street?.vendor;if(v)add(v,'vendor',v.state==='stopped'?(lang==='vi'?'Mua bánh bao':'Buy a steamed bun'):(lang==='vi'?'Đón xe tại chỗ giao đường':'Intercept at crossing'));
 const objectives=snapshot.ritual&&modules.ritual?.getObjectives(snapshot.ritual,snapshot.economy);
 const kitchen=snapshot.ritual?.kitchen;
 for(const a of anchors.kitchenSites)if(!kitchen?.siteId||kitchen.siteId===a.id)add(a,'kitchen',lang==='vi'?'Nấu mì Quảng':'Cook mì Quảng',{steps:objectives?.kitchen.steps||[]});
 add({...anchors.altar,id:'altar'},'altar',lang==='vi'?'Bàn thờ trước Cầu Rồng':'Dragon Bridge altar',{steps:objectives?.altar.steps||[],finalReady:objectives?.final.ready});
 return targets.sort((a,b)=>a.distance-b.distance);
}
