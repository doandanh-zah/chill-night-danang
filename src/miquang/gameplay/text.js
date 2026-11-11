export const ITEM_LABELS={bottled_water:['Nước đóng chai','Bottled water'],rice_noodles:['Sợi mì Quảng','Rice noodles'],pork:['Thịt heo','Pork'],shrimp:['Tôm','Shrimp'],seasoning:['Gia vị','Seasoning'],herbs:['Rau sống','Herbs'],peanuts:['Đậu phộng','Peanuts'],sesame_cracker:['Bánh tráng mè','Sesame cracker'],pot:['Nồi','Pot'],bowl_set:['Bộ tô','Bowls'],firewood:['Củi','Firewood'],charcoal:['Than','Charcoal'],stove_frame:['Bếp','Stove'],lighter:['Bật lửa','Lighter'],altar_table:['Bàn thờ nhỏ','Altar table'],incense:['Nhang','Incense'],candles:['Nến','Candles'],flowers:['Hoa','Flowers'],offering_plate:['Đĩa cúng','Offering plate'],banh_bao:['Bánh bao','Steamed bun'],mi_quang:['Mì Quảng tôm thịt','Pork & shrimp mì Quảng']};
export const label=(id,lang='vi')=>ITEM_LABELS[id]?.[lang==='en'?1:0]??id;
export const money=n=>new Intl.NumberFormat('vi-VN').format(n||0)+' ₫';
const reasons={'unsafe-intercept':['Đứng phía trước xe ở đoạn cua khi xe đã giảm tốc, rồi ra hiệu dừng.','Stand ahead at a slow bend, then signal to stop.'],'vendor-not-stopped-nearby':['Đợi xe dừng hẳn và đến gần để mua.','Wait for the vendor to stop, then move closer.'],stale_revision:['Giao dịch đã đổi. Kiểm tra lại rồi thử lại.','Stock or wallet changed. Review and try again.'],revision_mismatch:['Giao dịch đã đổi. Kiểm tra lại rồi thử lại.','Stock or wallet changed. Review and try again.'],insufficient_cash:['Không đủ tiền.','Not enough cash.'],inventory_full:['Túi đã đủ 6 loại đồ. Đặt bớt tại điểm tiền.','All six slots are full. Leave items at a cash point.'],missing_item:['Bạn chưa mang đủ vật phẩm.','You are missing an item.'],actor_cooldown:['Chờ một chút trước thao tác tiếp theo.','Wait briefly before the next action.'],not_near_shop:['Đến gần quầy hơn.','Move closer to the shop.'],risk_confirmation_required:['Xác nhận cảnh báo giá trước khi chào.','Confirm the price warning first.'],out_of_range:['Đến gần điểm thao tác hơn.','Move closer to the interaction.'],vendor_not_stopped:['Xe bánh bao chưa dừng.','The vendor has not stopped.'],actor_recovering:['Đang hồi phục.','Recovering.']};
export const errorText=(reason,lang='vi')=>reasons[reason]?.[lang==='en'?1:0]??(lang==='en'?'Action refused. Check distance, stock and required items.':'Chưa thực hiện được. Kiểm tra khoảng cách, hàng và vật phẩm cần mang.');

// Player guidance. Pure: reads the published snapshot and objectives only, never
// ghost state or positions, and only ever suggests. Ids stay out of player text.
const SHOP_NAMES={drinks:['quầy nước','the drinks stall'],ingredients:['quầy nguyên liệu','the ingredients stall'],kitchen:['quầy đồ bếp','the cookware stall'],altar:['quầy đồ cúng','the altar goods stall'],vendor:['xe bánh bao','the bun vendor']};
const TIER={ritual:0,reply:1,offer:2,use:3,pickup:4,buy:5,earn:6,info:7};
const lower=s=>s.charAt(0).toLocaleLowerCase('vi')+s.slice(1);
export function selectGuidance({snapshot,objectives,actorId,now,lang='vi',touch=false,captureActive=false}={}){
 const say=(vi,en)=>lang==='en'?en:vi,item=id=>lower(label(id,lang));
 const press=touch?say('chạm nút E','tap E'):say('bấm E','press E'),hold=touch?say('giữ nút E','hold the E button'):say('giữ phím E','hold E');
 const hidden=reason=>({visible:false,reason,tasks:[],pending:[]});
 const me=snapshot?.players?.[actorId];
 // Yield first: nothing may sit over the capture scene or a finished round.
 if(captureActive)return hidden('capture');
 if(!snapshot||!me)return hidden('no_state');
 if(!['explore','offering'].includes(snapshot.phase))return hidden('terminal');
 const time=Number.isFinite(now)?now:0;
 if(me.recoverUntil>time)return hidden('recovering');
 const team=Object.values(snapshot.players).filter(p=>p.id!==actorId&&p.connected);
 const tag=team.length?say('Gợi ý · đội tự chia việc','Suggestion · your team decides'):say('Gợi ý việc tiếp theo','Suggested next step');
 const nextLabel=team.length?say('Cũng cần làm','Also needed'):say('Sau đó','Then');
 const result=(tasks,pending=[])=>({visible:true,reason:null,tag,nextLabel,tasks,pending});
 const generic=gap=>result([{kind:'generic',title:say('Kiếm tiền và chia nhau chuẩn bị lễ.','Earn cash and prepare the offering together.'),detail:''}],[gap]);
 const final=objectives?.final;
 if(final?.ready){
  if(final.holdingActorId===actorId)return result([{kind:'ritual_hold',title:say('Đang làm lễ, giữ nguyên','Offering in progress, keep holding'),detail:say('Đừng buông tay và đừng rời bàn thờ.','Do not let go or leave the altar.')}]);
  if(final.holdingActorId)return result([{kind:'ritual_watch',title:say('Đồng đội đang làm lễ','A teammate is making the offering'),detail:say('Chỉ cần giữ đủ 6 giây là xong.','Six seconds of holding finishes it.')}]);
  return result([{kind:'ritual_hold',title:say('Đủ lễ rồi, làm lễ thôi','Offerings ready, start the ritual'),detail:say(`Đến bàn thờ trước Cầu Rồng, ${hold} liên tục 6 giây.`,`Go to the Dragon Bridge altar and ${hold} for 6 seconds.`)}]);
 }
 const e=snapshot.economy,r=snapshot.ritual,k=r?.kitchen,recipe=r?.recipe;
 if(!e?.items||!e.wallets||!e.inventories||!e.shops||!k||!r.altar||!recipe||!objectives?.kitchen?.steps||!objectives?.altar?.steps)return generic('ritual_or_economy_state');
 if(!Object.hasOwn(e.wallets,actorId))return generic('local_wallet');
 const wallet=e.wallets[actorId],inv=e.inventories[actorId]||{},drops=Object.values(e.drops||{});
 const others=Object.entries(e.inventories).filter(([id])=>id!==actorId).map(([,held])=>held);
 const teamHolds=id=>others.some(held=>held[id]>0);
 const dropOf=id=>drops.find(d=>d.itemId===id&&d.qty>0);
 const priceOf=id=>e.items[id].price;
 const inStock=id=>Object.values(e.shops).some(s=>s.kind===e.items[id].shopKind&&s.stock[id]>0);
 const riskyAbove=e.limits?.riskyAbove;
 const task=(tier,kind,title,detail,extra={})=>({tier,kind,title,detail,key:extra.key??`${kind}:${extra.itemId??''}`,...extra});
 const transferHint=short=>team.some(p=>(e.wallets[p.id]||0)>=short)?say(' Đồng đội cũng có thể chuyển tiền qua Túi đồ.',' A teammate can also transfer cash via Inventory.'):'';
 const earn=(id,short)=>{
  const why=say(`Ví của bạn thiếu ${money(short)} để mua ${item(id)}.`,`Your wallet is ${money(short)} short for ${item(id)}.`),ask=why+transferHint(short);
  const missing={missing:short,itemId:id,key:'earn'};
  const lost=drops.find(d=>d.itemId===null&&d.qty>0);
  if(lost)return task(TIER.earn,'pickup_cash',say('Nhặt lại tiền đang rơi','Pick up the dropped cash'),say(`Có ${money(lost.qty)} ở điểm tiền. `,`${money(lost.qty)} is waiting at a cash point. `)+ask,missing);
  if(inv.bottled_water>0){
   const free=Object.values(e.tourists||{}).some(t=>!t.offer&&(t.availableAt??0)<=time);
   const warn=Number.isFinite(riskyAbove)?say(` Chào trên ${money(riskyAbove)} là cả đội mất 1 mạng chung.`,` Asking over ${money(riskyAbove)} costs the whole team 1 shared life.`):'';
   return task(TIER.earn,'sell_water',say('Bán nước cho khách','Sell water to a tourist'),why+(free?warn:say(' Khách đang nghỉ, chờ một lát rồi chào giá.',' Tourists are resting, try again shortly.')),missing);
  }
  if(wallet>=priceOf('bottled_water')&&inStock('bottled_water'))return task(TIER.earn,'buy_water',say('Mua nước để bán lại','Buy water to resell'),ask+say(` Nước ${money(priceOf('bottled_water'))} một chai, bán lại cho khách lời hơn.`,` Water is ${money(priceOf('bottled_water'))} a bottle and resells higher.`),missing);
  if(Object.values(e.cashSites||{}).some(s=>s.available))return task(TIER.earn,'collect_cash',say('Nhặt tiền rơi trên phố','Collect dropped cash'),ask,missing);
  return task(TIER.earn,'wait_cash',say('Đợi điểm tiền có lại','Wait for cash to reappear'),ask+say(' Tiền mới sẽ sớm xuất hiện.',' New cash appears soon.'),missing);
 };
 const acquire=id=>{
  const price=priceOf(id);
  if(wallet<price)return earn(id,price-wallet);
  if(!inv[id]&&Object.keys(inv).length>=6)return task(TIER.info,'inventory_full',say('Túi đã đủ 6 loại đồ','All 6 inventory slots are full'),say(`Dùng bớt hoặc đặt đồ xuống điểm tiền để có chỗ cho ${item(id)}.`,`Use or drop something to make room for ${item(id)}.`),{itemId:id,key:'inventory_full'});
  if(id==='banh_bao'){
   const v=snapshot.street?.vendor,slow=v?.state==='driving'&&v.speed<=4.5&&v.crossing;
   const how=v?.state==='stopped'?say(`Xe đang dừng: đến sát xe rồi ${press}.`,`The cart has stopped: get close and ${press}.`):slow?say(`Xe đang chậm: đứng trước đầu xe rồi ${press} để ra hiệu.`,`The cart is slow: stand ahead of it and ${press} to signal.`):say('Xe chạy nhanh: đón đầu ở đoạn cua, đợi xe chậm lại rồi ra hiệu.','The cart is fast: wait ahead at a bend, then signal when it slows.');
   return task(TIER.buy,'buy_banh_bao',say('Chặn xe mua bánh bao','Stop the cart for a steamed bun'),`${how} ${money(price)}.`,{itemId:id});
  }
  if(!inStock(id))return task(TIER.info,'out_of_stock',say(`Quầy tạm hết ${item(id)}`,`${label(id,lang)} is out of stock`),say('Hàng sẽ sớm về. Trong lúc chờ, cứ làm việc khác.','It restocks soon. Do something else meanwhile.'),{itemId:id});
  const shop=SHOP_NAMES[e.items[id].shopKind]?.[lang==='en'?1:0];
  return task(TIER.buy,id==='bottled_water'?'buy_water':'buy_supplies',say(`Mua ${item(id)}`,`Buy ${item(id)}`),say(`Ở ${shop}, giá ${money(price)}. Ví của bạn đủ tiền.`,`At ${shop} for ${money(price)}. Your wallet covers it.`),{itemId:id});
 };
 const pickup=(id,drop)=>task(TIER.pickup,'pickup_item',e.fuelSites?.[drop.siteId]?say(`Nhặt ${item(id)}`,`Pick up ${item(id)}`):say(`Nhặt lại ${item(id)}`,`Pick up the dropped ${item(id)}`),e.fuelSites?.[drop.siteId]?say('Của miễn phí trên phố, khỏi cần mua.','Free on the street, no need to buy.'):say('Đồ bị rơi nằm ở điểm tiền.','Dropped items wait at a cash point.'),{itemId:id});
 const owned=step=>step.itemId?inv[step.itemId]>0:!!step.alternatives?.some(id=>inv[id]>0);
 const usable=step=>step.kind==='cook_start'||(step.kind==='add_ingredient'?k.pot&&owned(step):step.kind!=='wait'&&step.kind!=='ahead'&&owned(step));
 const use=step=>{
  const id=step.itemId??step.alternatives?.find(i=>inv[i]>0),carry=id?say(`Bạn đang mang ${item(id)}. `,`You have ${item(id)}. `):'',atStove=say(`Đến bếp rồi ${press}.`,`Go to the stove and ${press}.`),atAltar=say(`Đến bàn thờ trước Cầu Rồng rồi ${press}.`,`Go to the Dragon Bridge altar and ${press}.`);
  switch(step.kind){
   case 'place_stove':return task(TIER.use,'build_stove',say('Dựng bếp ở điểm nấu','Set up the stove at a cooking spot'),carry+say(`Đến điểm nấu rồi ${press}.`,`Go to a cooking spot and ${press}.`),{itemId:id});
   case 'place_pot':return task(TIER.use,'setup_stove',say('Đặt nồi lên bếp','Put the pot on the stove'),carry+atStove,{itemId:id});
   case 'add_fuel':return task(TIER.use,'setup_stove',say('Cho củi hoặc than vào bếp','Add wood or charcoal to the stove'),carry+atStove,{itemId:id});
   case 'light_stove':return task(TIER.use,'setup_stove',say('Châm bếp','Light the stove'),say('Bật lửa dùng lại được. ','The lighter is reusable. ')+atStove,{itemId:id});
   case 'add_ingredient':return task(TIER.use,'cook',say(`Cho ${item(id)} vào nồi`,`Add ${item(id)} to the pot`),atStove,{itemId:id});
   case 'cook_start':return task(TIER.use,'cook',k.stage==='setup'?say('Nấu nước dùng tôm thịt','Cook the pork and shrimp broth'):say('Hoàn thiện tô mì','Finish the noodles'),say(`Đã đủ đồ. ${atStove}`,`Everything is in. ${atStove}`));
   case 'serve':return task(TIER.use,'serve',say('Múc mì ra tô','Serve the noodles'),carry+atStove,{itemId:id});
   case 'place_altar':return task(TIER.use,'setup_altar',id==='altar_table'?say('Dựng bàn thờ trước Cầu Rồng','Set up the altar at Dragon Bridge'):say(`Đặt ${item(id)} lên bàn thờ`,`Place ${item(id)} on the altar`),carry+atAltar,{itemId:id});
   case 'place_offering':return task(TIER.offer,'offer',say(`Dâng ${item(id)}`,`Offer ${item(id)}`),carry+atAltar,{itemId:id});
   default:return null;
  }
 };
 const stepItem=step=>step.itemId??step.alternatives?.find(id=>inStock(id))??step.alternatives?.[0];
 const branch=(steps,where)=>{
  const ready=steps.find(usable);if(ready)return use(ready);
  const open=steps.filter(s=>s.kind!=='wait');
  for(const step of open){
   const ids=step.itemId?[step.itemId]:step.alternatives||[];
   if(ids.some(id=>inv[id]>0))continue;
   const fallen=ids.map(id=>[id,dropOf(id)]).find(([,d])=>d);if(fallen)return pickup(fallen[0],fallen[1]);
   if(ids.some(id=>teamHolds(id)))continue;
   const id=stepItem(step);if(id==='mi_quang'||!id||!e.items[id])continue;
   return acquire(id);
  }
  const shared=open.flatMap(s=>s.itemId?[s.itemId]:s.alternatives||[]).find(id=>teamHolds(id)&&!inv[id]);
  if(shared)return task(TIER.info,'teammate_has',say(`Đồng đội đang giữ ${item(shared)}`,`A teammate has ${item(shared)}`),where==='altar'?say('Hẹn nhau ở bàn thờ, hoặc đi làm việc khác.','Meet at the altar or do something else.'):say('Hẹn nhau ở bếp, hoặc đi làm việc khác.','Meet at the stove or do something else.'),{itemId:shared});
  const wait=steps.find(s=>s.kind==='wait');
  if(wait)return task(TIER.info,'wait_cook',say('Nồi đang nấu','The pot is cooking'),say(`Còn ${Math.max(0,Math.ceil((wait.readyAt-time)/1000))} giây. Tranh thủ làm việc khác.`,`${Math.max(0,Math.ceil((wait.readyAt-time)/1000))}s left. Do something else meanwhile.`));
  return null;
 };
 // Items a later stage will need, so a long simmer is not dead time.
 const ahead=[...(['cooking'].includes(k.stage)?recipe.garnish.filter(id=>!k.ingredients.includes(id)):[]),...(['cooking','assembly','finishing'].includes(k.stage)?['bowl_set']:[])].map(itemId=>({kind:'ahead',itemId}));
 const kitchenSteps=objectives.kitchen.steps.filter(s=>s.kind!=='wait').concat(ahead,objectives.kitchen.steps.filter(s=>s.kind==='wait'));
 const candidates=[];
 for(const tourist of Object.values(e.tourists||{}))if(tourist.offer?.actorId===actorId)candidates.push(task(TIER.reply,'reply_offer',say('Khách vừa trả giá','A tourist made a counteroffer'),say(`Khách trả ${money(tourist.offer.counterPrice)}. Quay lại đồng ý hoặc từ chối trước khi hết giờ.`,`They offered ${money(tourist.offer.counterPrice)}. Go back and answer before it expires.`)));
 for(const candidate of [branch(kitchenSteps,'kitchen'),branch(objectives.altar.steps,'altar')])if(candidate)candidates.push(candidate);
 const seen=new Set(),tasks=[];
 for(const c of candidates.sort((a,b)=>a.tier-b.tier)){if(seen.has(c.key))continue;seen.add(c.key);tasks.push(c);if(tasks.length===2)break;}
 return tasks.length?result(tasks):generic('no_candidate');
}
