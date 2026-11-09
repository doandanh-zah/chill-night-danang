import {getLang} from '../../i18n.js';
import {label,money,errorText} from './text.js';
export const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function parsePrice(value,max){if(typeof value!=='string'||!/^\d{1,7}$/.test(value.trim()))return null;const n=Number(value);return Number.isSafeInteger(n)&&n>0&&n<=max?n:null;}
export class GameplayUI{
 constructor(game){this.game=game;this.dialog=document.getElementById('mq-dialog');this.form=document.getElementById('mq-form');this.target=null;this.pending=false;
  this.closeHandler=()=>this.close();document.getElementById('mq-close').onclick=this.closeHandler;
  this.cancelHandler=e=>{e.preventDefault();this.close();};this.dialog.addEventListener('cancel',this.cancelHandler);
  document.getElementById('btn-inventory').onclick=()=>this.open({type:'inventory',title:this.vi?'Túi đồ & đồng đội':'Inventory & team'});
 }
 get vi(){return getLang()==='vi';}
 get openNow(){return this.dialog.open;}
 update(snapshot,objectives){
  const $=id=>document.getElementById(id),id=this.game.myId,inv=snapshot.economy?.inventories?.[id]||{};
  $('mq-lives').textContent=`${'♥'.repeat(snapshot.teamLives)}${'♡'.repeat(3-snapshot.teamLives)} · ${this.vi?'Mạng chung':'Shared lives'}`;
  $('mq-wallet').textContent=money(snapshot.economy?.wallets?.[id]);$('inv').textContent=`${Object.keys(inv).length}/6 · ${Object.entries(inv).map(([item,n])=>`${label(item,getLang())} ×${n}`).join(' · ')}`;
  $('mq-kitchen').textContent=objectives?.kitchen.complete?(this.vi?'Bếp · Đã phục vụ':'Kitchen · Served'):this.vi?'Bếp · '+(objectives?.kitchen.steps[0]?.label||'Chuẩn bị'):'Kitchen · '+(objectives?.kitchen.stage||'setup');
  $('mq-altar').textContent=this.vi?'Bàn thờ · '+(objectives?.altar.complete?'Đã dựng':`${snapshot.ritual?.altar.items.length||0}/5`):`Altar · ${snapshot.ritual?.altar.items.length||0}/5`;
  $('objective').textContent=objectives?.final.ready?(this.vi?'Dâng đủ lễ. Giữ E tại bàn thờ trong 6 giây.':'Offerings ready. Hold E at the altar for 6 seconds.'):(this.vi?'Kiếm tiền, mua đồ, nấu mì và dựng bàn thờ cùng lúc.':'Earn cash, buy supplies, cook and build the altar in parallel.');
  $('night-hint').textContent=snapshot.elapsed<30?(this.vi?`Ma bắt đầu đi săn sau ${Math.ceil(30-snapshot.elapsed)} giây.`:`Pursuit starts in ${Math.ceil(30-snapshot.elapsed)} seconds.`):(this.vi?'Ma đang tuần tra. Chạy và lắng nghe đường phố.':'The pursuer is active. Keep moving and listen.');
  const t=snapshot.elapsed||0;$('clock').textContent=`${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;
  const hold=$('hold'),progress=objectives?.final.progress||0;hold.classList.toggle('hidden',!objectives?.final.holdingActorId);hold.firstElementChild.style.width=`${progress*100}%`;
 }
 open(target){this.target=target;this.game.cancelHold();this.game.input.enabled=false;this.game.input.keys.clear();this.game.input.resetTouchState();this.render();if(!this.dialog.open)this.dialog.showModal();this.game.input.releaseLock();this.form.querySelector('input,button,select')?.focus();}
 close(resume=true){this.dialog.close();this.target=null;this.game.cancelHold();this.game.input.keys.clear();this.game.input.resetTouchState();if(resume&&!this.game.finished){this.game.input.enabled=true;this.game.input.requestLock();}}
 feedback(result){this.pending=false;const el=document.getElementById('mq-error');if(!result.accepted){if(el)el.textContent=errorText(result.reason,getLang());this.form.querySelectorAll('button').forEach(b=>b.disabled=false);}else if(this.target){this.needsRefresh=true;this.render();}}
 async send(action){if(this.pending)return;this.pending=true;this.form.querySelectorAll('button').forEach(b=>b.disabled=true);const result=await this.game.request(action);if(!result.accepted||this.game.isHost)this.feedback(result);}
 render(){
  const snapshot=this.game.projection(),target=this.target;if(!target)return;const e=snapshot.economy,id=this.game.myId,inv=e.inventories[id]||{},L=s=>escapeHtml(s),lang=getLang();
  document.getElementById('mq-heading').textContent=target.title;this.form.replaceChildren();
  const p=document.createElement('p');p.textContent=money(e.wallets[id])+' · '+Object.keys(inv).length+'/6';this.form.append(p);
  const button=(text,action)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.onclick=()=>this.send(action);this.form.append(b);return b;};
  if(target.type==='shop'||target.type==='vendor'){
   const shop=e.shops[target.id];if(shop)for(const [item,n] of Object.entries(shop.stock)){const cost=e.items[item]?.price;const b=button(`${label(item,lang)} · ${money(cost)} · ${this.vi?'Còn':'Stock'} ${n}`,{kind:target.type==='vendor'?'vendor_buy':'shop_buy',shopId:target.id,itemId:item,qty:1});b.disabled=n<1||e.wallets[id]<cost;}
   if(target.type==='vendor'&&snapshot.street.vendor.state!=='stopped'){this.form.replaceChildren(p);button(this.vi?'Ra hiệu dừng ở chỗ giao đường':'Signal at crossing',{kind:'vendor_stop'});}
  }else if(target.type==='tourist'){
   const tourist=e.tourists[target.id],offer=tourist?.offer;
   if(offer?.actorId===id){const info=document.createElement('p');info.textContent=(this.vi?'Khách trả: ':'Counteroffer: ')+money(offer.counterPrice);this.form.append(info);for(const reply of ['accept','reject'])button(reply==='accept'?(this.vi?'Đồng ý':'Accept'):(this.vi?'Từ chối':'Reject'),{kind:'trade_reply',touristId:target.id,offerId:offer.id,reply});}
   else{
    const field=document.createElement('label');field.innerHTML=`${this.vi?'Giá chào bán một chai (₫)':'Offer for one bottle (₫)'}<input name="price" inputmode="numeric" autocomplete="off" value="12000" aria-describedby="mq-price-note mq-error" required>`;this.form.append(field);
    const note=document.createElement('p');note.id='mq-price-note';note.textContent=this.vi?`Giá tối đa ${money(e.limits.price)}. Chào quá ${money(e.limits.riskyAbove)} sẽ làm cả đội mất một mạng.`:`Maximum ${money(e.limits.price)}. Above ${money(e.limits.riskyAbove)} costs the entire team one life.`;this.form.append(note);
    const confirm=document.createElement('label');confirm.className='mq-risk hidden';confirm.innerHTML=`<input type="checkbox" name="risk"> ${this.vi?'Tôi hiểu cả đội sẽ mất một mạng.':'I understand the entire team loses one life.'}`;this.form.append(confirm);
    const input=field.querySelector('input');input.addEventListener('input',()=>confirm.classList.toggle('hidden',(parsePrice(input.value,e.limits.price)||0)<=e.limits.riskyAbove));
    const submit=button(this.vi?'Chào giá':'Make offer',{});submit.onclick=()=>{const price=parsePrice(input.value,e.limits.price),risk=confirm.querySelector('input').checked;
     if(!price||price>e.limits.riskyAbove&&!risk){document.getElementById('mq-error').textContent=this.vi?'Nhập giá nguyên dương hợp lệ và xác nhận cảnh báo.':'Enter a positive whole price and confirm the warning.';input.focus();return;}
     this.send({kind:'offer_water',touristId:target.id,price,confirmRisk:risk});};
   }
  }else if(['kitchen','altar'].includes(target.type)){
   const objectives=this.game.modules.ritual.getObjectives(snapshot.ritual,e),steps=target.type==='kitchen'?objectives.kitchen.steps:objectives.altar.steps;
   for(const s of steps){if(s.kind==='wait'){const info=document.createElement('p');info.textContent=(this.vi?'Đang nấu · ':'Cooking · ')+Math.max(0,Math.ceil((s.readyAt-this.game.now)/1000))+'s';this.form.append(info);continue;}
    const item=s.itemId??s.alternatives?.find(i=>inv[i]>0),action={kind:s.kind};if(item&&s.kind!=='place_stove'&&s.kind!=='place_pot'&&s.kind!=='light_stove'&&s.kind!=='serve')action.itemId=item;if(s.kind==='place_stove')action.siteId=target.id;
    const b=button(this.vi?s.label:(s.kind.replaceAll('_',' ')+(item?' · '+label(item,lang):'')),action);b.disabled=!!s.itemId&&!inv[s.itemId]||!!s.alternatives&&!item;
   }
   if(target.type==='altar'&&objectives.final.ready){const info=document.createElement('p');info.textContent=this.vi?'Đóng bảng rồi giữ E / nút tương tác liên tục 6 giây. Rời đi hoặc bị bắt sẽ ngắt lễ.':'Close this panel and hold E / Interact for six seconds. Moving away or capture interrupts it.';this.form.append(info);}
  }else if(target.type==='inventory'){
   const note=document.createElement('p');note.textContent=this.vi?'Đặt đồ xuống tại các điểm nhặt tiền để đồng đội lấy. Khi bị bắt hoặc rời phòng, đồ và tiền trở về điểm tiền đầu tiên trên bản đồ.':'Leave items at cash points for teammates. Capture or disconnect recovers holdings to the first cash point on the map.';this.form.append(note);
   for(const [item,n] of Object.entries(inv))button(`${this.vi?'Đặt xuống':'Drop'} ${label(item,lang)} (${n})`,{kind:'drop_item',itemId:item,qty:1});
   const field=document.createElement('label');field.innerHTML=`${this.vi?'Chuyển tiền':'Transfer cash'}<input name="amount" inputmode="numeric" value="5000" aria-describedby="mq-error"><select name="recipient">${Object.values(snapshot.players).filter(p=>p.id!==id&&p.connected).map(p=>`<option value="${L(p.id)}">${L(this.game.players.get(p.id)?.name||p.id)}</option>`).join('')}</select>`;this.form.append(field);
   const send=button(this.vi?'Chuyển':'Transfer',{});send.onclick=()=>{const amount=parsePrice(field.querySelector('input').value,10000000),recipientId=field.querySelector('select').value;if(!amount||!recipientId)return;this.send({kind:'transfer_cash',recipientId,amount});};
  }else if(target.type==='map')for(const t of this.game.navigation.targets||[]){const b=button(`${t.title} · ${Math.round(t.distance)}m`,{});b.onclick=()=>{this.game.navigation.selected=t.id;this.close();};}
  const status=document.createElement('p');status.id='mq-error';status.setAttribute('role','status');status.setAttribute('aria-live','polite');this.form.append(status);
 }
 dispose(){this.close(false);this.dialog.removeEventListener('cancel',this.cancelHandler);document.getElementById('mq-close').onclick=null;document.getElementById('btn-inventory').onclick=null;}
}
