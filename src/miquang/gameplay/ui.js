import {getLang} from '../../i18n.js';
import {label,money,errorText,selectGuidance} from './text.js';
export const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function parsePrice(value,max){if(typeof value!=='string'||!/^\d{1,7}$/.test(value.trim()))return null;const n=Number(value);return Number.isSafeInteger(n)&&n>0&&n<=max?n:null;}
const ECONOMIC=new Set(['cash_pickup','shop_buy','vendor_buy','offer_water','trade_reply','drop_item','take_item','transfer_cash']);
export class GameplayUI{
 constructor(game){this.game=game;this.dialog=document.getElementById('mq-dialog');this.form=document.getElementById('mq-form');this.target=null;this.pending=false;this.lastError='';this.touch=typeof matchMedia==='function'&&(matchMedia('(pointer: coarse)').matches||'ontouchstart' in globalThis);
  this.closeHandler=()=>this.close();document.getElementById('mq-close').onclick=this.closeHandler;
  this.cancelHandler=e=>{e.preventDefault();this.close();};this.dialog.addEventListener('cancel',this.cancelHandler);
  document.getElementById('btn-inventory').onclick=()=>this.open({type:'inventory',title:this.vi?'Túi đồ & đồng đội':'Inventory & team'});
 }
 get vi(){return getLang()==='vi';}
 get openNow(){return this.dialog.open;}
 update(snapshot,objectives){
  const $=id=>document.getElementById(id),id=this.game.myId,inv=snapshot.economy?.inventories?.[id]||{};
  $('mq-lives').textContent=`${'♥'.repeat(snapshot.teamLives)}${'♡'.repeat(3-snapshot.teamLives)} ${snapshot.teamLives}/3 · ${this.vi?'Mạng chung cả đội':'Shared team lives'}`;
  $('mq-wallet').textContent=`${this.vi?'Ví của bạn':'Your wallet'} · ${money(snapshot.economy?.wallets?.[id])}`;$('inv').textContent=`${Object.keys(inv).length}/6 · ${Object.entries(inv).map(([item,n])=>`${label(item,getLang())} ×${n}`).join(' · ')}`;
  $('mq-kitchen').textContent=objectives?.kitchen.complete?(this.vi?'Bếp · Đã phục vụ':'Kitchen · Served'):this.vi?'Bếp · '+(objectives?.kitchen.steps[0]?.label||'Chuẩn bị').split(' — ')[0]:'Kitchen · '+(objectives?.kitchen.stage||'setup');
  $('mq-altar').textContent=this.vi?'Bàn thờ · '+(objectives?.altar.complete?'Đã dựng':`${snapshot.ritual?.altar.items.length||0}/5`):`Altar · ${snapshot.ritual?.altar.items.length||0}/5`;
  const hint=snapshot.elapsed<30?(this.vi?`Ma bắt đầu đi săn sau ${Math.ceil(30-snapshot.elapsed)} giây.`:`Pursuit starts in ${Math.ceil(30-snapshot.elapsed)} seconds.`):(this.vi?'Ma đang tuần tra. Chạy và lắng nghe đường phố.':'The pursuer is active. Keep moving and listen.');$('night-hint').textContent=hint;
  const captureActive=this.game.capture?.active===true;$('mq-progress').classList.toggle('mq-progress-yield',captureActive||this.game.finished===true);
  this.renderGuidance(selectGuidance({snapshot,objectives,actorId:id,now:this.game.now,lang:getLang(),touch:this.touch,captureActive}),hint);
  const t=snapshot.elapsed||0;$('clock').textContent=`${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;
  const hold=$('hold'),progress=objectives?.final.progress||0;hold.classList.toggle('hidden',!objectives?.final.holdingActorId);hold.firstElementChild.style.width=`${progress*100}%`;
  this.syncDialog(snapshot);
 }
 renderGuidance(guide,hint){
  const el=document.getElementById('objective');el.classList.add('mq-guide');el.classList.toggle('mq-guide-yield',!guide.visible||this.game.finished===true);
  if(!guide.visible)return;
  const signature=JSON.stringify([guide.tag,guide.nextLabel,guide.tasks.map(t=>[t.title,t.detail]),guide.pending,hint]);if(signature===this.guideSignature)return;this.guideSignature=signature;
  if(guide.pending.length)el.dataset.guidePending=guide.pending.join(' ');else delete el.dataset.guidePending;
  const part=(tag,className,text)=>{const node=document.createElement(tag);node.className=className;node.textContent=text;return node;},[first,second]=guide.tasks,title=part('strong','mq-guide-title',first.title);title.setAttribute('role','status');
  el.replaceChildren(part('span','mq-guide-tag',guide.tag),title);
  if(first.detail)el.append(part('span','mq-guide-detail',first.detail));
  if(second)el.append(part('span','mq-guide-next',`${guide.nextLabel}: ${second.title}`));
  el.append(part('small','mq-guide-hint',hint));
 }
 yieldGuidance(){document.getElementById('objective')?.classList.add('mq-guide-yield');document.getElementById('mq-progress')?.classList.add('mq-progress-yield');this.guideSignature=null;}
 dialogSignature(s){
  if(!this.target||!s.economy)return null;const t=this.target,e=s.economy,id=this.game.myId,inv=e.inventories[id]||{};
  let value;
  if(t.type==='shop'||t.type==='vendor')value=[e.wallets[id],inv,e.shops[t.id]?.stock,t.type==='vendor'?[s.street?.vendor.state,s.street?.vendor.stoppedUntil,s.street?.vendor.state==='driving'&&s.street.vendor.speed<=4.5&&s.street.vendor.crossing]:null];
  else if(t.type==='tourist'){const tourist=e.tourists[t.id];value=[e.wallets[id],inv.bottled_water,tourist?.offer,tourist?.window,(tourist?.availableAt??0)<=(this.game.now??0),s.street?.tourists?.find(x=>x.id===t.id)?.state];}
  else if(t.type==='kitchen')value=[s.ritual.kitchen,inv];
  else if(t.type==='altar')value=[s.ritual.altar,s.ritual.kitchen?.served,inv];
  else if(t.type==='inventory')value=[e.wallets,inv,Object.values(s.players).map(p=>[p.id,p.connected])];
  else value=t.type;
  return JSON.stringify(value);
 }
 syncDialog(snapshot){
  if(!this.openNow||!this.target||this.pending)return;
  if(this.dialogSignature(snapshot)!==this.renderSignature)this.render();
  for(const el of this.form.querySelectorAll('[data-wait-until]')){const seconds=Math.max(0,Math.ceil((Number(el.dataset.waitUntil)-(this.game.now??0))/1000)),text=(this.vi?'Đang nấu · ':'Cooking · ')+seconds+'s';if(el.textContent!==text)el.textContent=text;}
 }
 open(target){if(this.disposed)return;this.lastRenderedKey=null;this.lastError='';this.target=target;this.game.cancelHold();this.game.input.enabled=false;this.game.input.keys.clear();this.game.input.resetTouchState();this.render();if(!this.dialog.open)this.dialog.showModal();this.game.input.releaseLock();this.form.querySelector('input,button,select')?.focus();}
 close(resume=true){if(!resume&&this.game.finished)this.yieldGuidance();this.dialog.close();this.target=null;this.lastRenderedKey=null;this.lastError='';this.game.cancelHold();this.game.input.keys.clear();this.game.input.resetTouchState();if(resume&&!this.game.finished){this.game.input.enabled=true;this.game.input.requestLock();}}
 feedback(result){if(this.disposed)return;this.pending=false;const el=document.getElementById('mq-error');if(!result.accepted){this.lastError=errorText(result.reason,getLang());if(this.target)this.render();else if(el)el.textContent=this.lastError;}else if(this.target){this.lastError='';this.render();}}
 async send(action){if(this.disposed||this.pending)return;this.pending=true;this.lastError='';this.form.querySelectorAll('button').forEach(b=>b.disabled=true);const intent=ECONOMIC.has(action.kind)?{...action,expectedRevision:this.quoteRevision}:action;const result=await this.game.request(intent);if(!result.accepted||this.game.isHost)this.feedback(result);}
 render(){
  if(this.disposed)return;const snapshot=this.game.projection(),target=this.target;if(!target)return;const e=snapshot.economy,id=this.game.myId,inv=e.inventories[id]||{},L=s=>escapeHtml(s),lang=getLang();
  const key=target.type+':'+(target.id??''),draft=this.lastRenderedKey===key?[...this.form.querySelectorAll('input[name],select[name]')].map(el=>({name:el.name,value:el.value,checked:el.checked,active:el===document.activeElement,start:el.selectionStart,end:el.selectionEnd})):[];
  const activeButton=document.activeElement?.dataset?.actionKey;
  const nextSignature=this.dialogSignature(snapshot),changed=this.lastRenderedKey===key&&this.renderSignature!==nextSignature;
  if(changed&&target.type==='tourist')for(const saved of draft)if(saved.name==='risk'&&saved.checked){saved.checked=false;this.lastError=this.vi?'Khách hoặc túi đồ đã đổi. Kiểm tra và xác nhận lại giá.':'The tourist or your holdings changed. Review and confirm the price again.';}
  this.lastRenderedKey=key;this.renderSignature=nextSignature;this.quoteRevision=e.revision;
  document.getElementById('mq-heading').textContent=target.title;this.form.replaceChildren();
  const p=document.createElement('p');p.textContent=money(e.wallets[id])+' · '+Object.keys(inv).length+'/6';this.form.append(p);
  const button=(text,action)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.dataset.actionKey=JSON.stringify(action);b.onclick=()=>this.send(action);this.form.append(b);return b;};
  if(target.type==='shop'||target.type==='vendor'){
   const shop=e.shops[target.id];if(shop)for(const [item,n] of Object.entries(shop.stock)){const cost=e.items[item]?.price;const b=button(`${label(item,lang)} · ${money(cost)} · ${this.vi?'Còn':'Stock'} ${n}`,{kind:target.type==='vendor'?'vendor_buy':'shop_buy',shopId:target.id,itemId:item,qty:1});b.disabled=n<1||e.wallets[id]<cost;}
   if(target.type==='vendor'&&snapshot.street.vendor.state!=='stopped'){this.form.replaceChildren(p);const signal=button(this.vi?'Ra hiệu dừng ở chỗ giao đường':'Signal at crossing',{kind:'vendor_stop'});const v=snapshot.street.vendor;signal.disabled=v.state!=='driving'||v.speed>4.5||!v.crossing;}
  }else if(target.type==='tourist'){
   const tourist=e.tourists[target.id],offer=tourist?.offer,hasWater=(inv.bottled_water??0)>0;
   if(!hasWater){const availability=document.createElement('p');availability.dataset.mqTradeAvailability='missing-water';availability.setAttribute('role','status');availability.textContent=this.vi?'Bạn đã hết nước. Mua hoặc nhặt lại một chai trước khi chào giá.':'You have no bottled water. Buy or recover a bottle before making an offer.';this.form.append(availability);}
   if(offer?.actorId===id){const info=document.createElement('p');info.textContent=(this.vi?'Khách trả: ':'Counteroffer: ')+money(offer.counterPrice);this.form.append(info);for(const reply of ['accept','reject']){const b=button(reply==='accept'?(this.vi?'Đồng ý':'Accept'):(this.vi?'Từ chối':'Reject'),{kind:'trade_reply',touristId:target.id,offerId:offer.id,reply});b.disabled=reply==='accept'&&!hasWater;}}
   else{
    const field=document.createElement('label');field.innerHTML=`${this.vi?'Giá chào bán một chai (₫)':'Offer for one bottle (₫)'}<input name="price" inputmode="numeric" autocomplete="off" value="12000" aria-describedby="mq-price-note mq-error" required>`;this.form.append(field);
    const note=document.createElement('p');note.id='mq-price-note';note.textContent=this.vi?`Giá tối đa ${money(e.limits.price)}. Chào quá ${money(e.limits.riskyAbove)} sẽ làm cả đội mất một mạng.`:`Maximum ${money(e.limits.price)}. Above ${money(e.limits.riskyAbove)} costs the entire team one life.`;this.form.append(note);
    const confirm=document.createElement('label');confirm.className='mq-risk hidden';confirm.innerHTML=`<input type="checkbox" name="risk"> ${this.vi?'Tôi hiểu cả đội sẽ mất một mạng.':'I understand the entire team loses one life.'}`;this.form.append(confirm);
    const input=field.querySelector('input');input.addEventListener('input',()=>confirm.classList.toggle('hidden',(parsePrice(input.value,e.limits.price)||0)<=e.limits.riskyAbove));
    const submit=button(this.vi?'Chào giá':'Make offer',{});submit.disabled=!hasWater;submit.onclick=()=>{const price=parsePrice(input.value,e.limits.price),risk=confirm.querySelector('input').checked;
     if(!price||price>e.limits.riskyAbove&&!risk){document.getElementById('mq-error').textContent=this.vi?'Nhập giá nguyên dương hợp lệ và xác nhận cảnh báo.':'Enter a positive whole price and confirm the warning.';input.focus();return;}
     this.send({kind:'offer_water',touristId:target.id,price,confirmRisk:risk});};
   }
  }else if(['kitchen','altar'].includes(target.type)){
   const objectives=this.game.modules.ritual.getObjectives(snapshot.ritual,e),steps=target.type==='kitchen'?objectives.kitchen.steps:objectives.altar.steps;
   for(const s of steps){if(s.kind==='wait'){const info=document.createElement('p');info.dataset.waitUntil=String(s.readyAt);info.textContent=(this.vi?'Đang nấu · ':'Cooking · ')+Math.max(0,Math.ceil((s.readyAt-this.game.now)/1000))+'s';this.form.append(info);continue;}
    const item=s.itemId??s.alternatives?.find(i=>inv[i]>0),action={kind:s.kind};if(item&&s.kind!=='place_stove'&&s.kind!=='place_pot'&&s.kind!=='light_stove'&&s.kind!=='serve')action.itemId=item;if(s.kind==='place_stove')action.siteId=target.id;
    const b=button(this.vi?s.label:(s.kind.replaceAll('_',' ')+(item?' · '+label(item,lang):'')),action);b.disabled=!!s.itemId&&!inv[s.itemId]||!!s.alternatives&&!item;
   }
   if(target.type==='altar'&&objectives.final.ready){const info=document.createElement('p');info.textContent=this.vi?'Đóng bảng rồi giữ E / nút tương tác liên tục 6 giây. Rời đi hoặc bị bắt sẽ ngắt lễ.':'Close this panel and hold E / Interact for six seconds. Moving away or capture interrupts it.';this.form.append(info);}
  }else if(target.type==='inventory'){
   const note=document.createElement('p');note.textContent=this.vi?'Đặt đồ xuống tại các điểm nhặt tiền để đồng đội lấy. Khi bị bắt hoặc rời phòng, đồ và tiền trở về điểm tiền đầu tiên trên bản đồ.':'Leave items at cash points for teammates. Capture or disconnect recovers holdings to the first cash point on the map.';this.form.append(note);
   for(const [item,n] of Object.entries(inv))button(`${this.vi?'Đặt xuống':'Drop'} ${label(item,lang)} (${n})`,{kind:'drop_item',itemId:item,qty:1});
   const field=document.createElement('label');field.innerHTML=`${this.vi?'Chuyển tiền':'Transfer cash'}<input name="amount" inputmode="numeric" value="5000" aria-describedby="mq-error"><select name="recipient">${Object.values(snapshot.players).filter(p=>p.id!==id&&p.connected).map(p=>`<option value="${L(p.id)}">${L(this.game.players.get(p.id)?.name||p.id)}</option>`).join('')}</select>`;this.form.append(field);
   const send=button(this.vi?'Chuyển':'Transfer',{});send.onclick=()=>{const amount=parsePrice(field.querySelector('input').value,10000000),recipientId=field.querySelector('select').value;if(!amount||!recipientId)return;this.send({kind:'transfer_cash',recipientId,amount});};
  }else if(target.type==='map'){const auto=button(this.vi?'Theo việc cần làm tiếp':'Follow next task',{});auto.onclick=()=>{this.game.navigation.selected=null;this.close();};for(const t of this.game.navigation.targets||[]){const b=button(`${t.title} · ${Math.round(t.distance)}m`,{});b.onclick=()=>{this.game.navigation.selected=t.id;this.close();};}}
  const status=document.createElement('p');status.id='mq-error';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.textContent=this.lastError;this.form.append(status);
  for(const saved of draft){const el=[...this.form.querySelectorAll('input[name],select[name]')].find(x=>x.name===saved.name);if(!el)continue;if(el.type==='checkbox')el.checked=saved.checked;else el.value=saved.value;
   if(saved.active&&this.dialog.open){el.focus();if(typeof saved.start==='number'&&typeof el.setSelectionRange==='function')el.setSelectionRange(saved.start,saved.end);}}
  const priceInput=this.form.querySelector('input[name=price]'),risk=this.form.querySelector('.mq-risk');if(priceInput&&risk)risk.classList.toggle('hidden',(parsePrice(priceInput.value,e.limits.price)||0)<=e.limits.riskyAbove);
  if(activeButton&&this.dialog.open)[...this.form.querySelectorAll('button')].find(b=>b.dataset.actionKey===activeButton)?.focus();
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.close(false);this.dialog.removeEventListener('cancel',this.cancelHandler);document.getElementById('mq-close').onclick=null;document.getElementById('btn-inventory').onclick=null;}
}
