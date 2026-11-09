window.installBot=async function(){
 const {Game}=await import('/src/game.js');const {Net}=await import('/src/net.js');const {nearbyTargets,chooseNavigationTarget}=await import('/src/quest.js');
 window.qaTrace??={events:[],samples:[],wire:{},clickAt:performance.now()};
 if(!window.qaHooksInstalled){window.qaHooksInstalled=true;
 const raw=Net.prototype.rawSend;Net.prototype.rawSend=function(c,m){const ok=raw.call(this,c,m);if(ok){const w=qaTrace.wire[m.t]??={count:0,bytes:0};w.count++;w.bytes+=new TextEncoder().encode(JSON.stringify(m)).length;}return ok;};
 const begin=Game.prototype.begin;Game.prototype.begin=function(){const fresh=!this.started;const r=begin.call(this);if(fresh){qaTrace.readyMs=performance.now()-qaTrace.clickAt;qaTrace.events.push({kind:'begin',at:this.elapsed,seed:this.seed,roundId:this.run.roundId,balance:this.balanceProfile});startBot();}return r;};
 const request=Game.prototype.request;Game.prototype.request=async function(a){const r=await request.call(this,a);qaTrace.events.push({kind:'action',at:this.elapsed,action:a,result:r.accepted,reason:r.reason,wallet:this.projection().economy.wallets[this.myId]});return r;};
 }
 window.startBot=function(){clearInterval(window.botTimer);window.bot={tick:0,lastAction:0,blocked:[],target:null};window.botTimer=setInterval(()=>{try{
 const g=__cnd.game,input=__cnd.input,b=bot;if(!g?.started||g.finished){input.keys.clear();return;}const s=g.projection(),e=s.economy,inv=e.inventories[g.myId]||{},o=g.modules.ritual.getObjectives(s.ritual,e),targets=nearbyTargets(s,g.anchors,g.me,g.modules,'vi');
 if(b.tick++%10===0)qaTrace.samples.push({epoch:Date.now(),at:g.elapsed,lives:s.teamLives,phase:s.phase,p:{x:g.me.x,z:g.me.z},mon:g.mon,wallet:e.wallets[g.myId],inv:{...inv},target:b.target,ui:g.ui.target?.type,counters:{...g.net.counters}});
 if(s.players[g.myId].recoverUntil>g.now){input.keys.clear();return;}
 if(g.dialogOpen){input.keys.clear();if(g.ui.pending)return;let btn;
  const type=g.ui.target.type;
  if(type==='tourist'){
   btn=[...g.ui.form.querySelectorAll('button')].find(x=>x.textContent==='Đồng ý');if(!btn){const price=g.ui.form.querySelector('[name=price]');if(price){price.value='20000';price.dispatchEvent(new Event('input',{bubbles:true}));btn=[...g.ui.form.querySelectorAll('button')].find(x=>x.textContent==='Chào giá');}}
   const t=e.tourists[g.ui.target.id],st=s.street.tourists.find(t=>t.id===g.ui.target.id);if(!inv.bottled_water||t.availableAt>g.now||st?.state!=='waiting'){g.ui.close();b.until=g.elapsed+.4;return;}
  }else if(type==='shop'){
   const wanted=b.wanted;btn=[...g.ui.form.querySelectorAll('button')].find(x=>{try{return JSON.parse(x.dataset.actionKey).itemId===wanted;}catch{return false;}});
  }else if(type==='kitchen'||type==='altar'||type==='vendor')btn=[...g.ui.form.querySelectorAll('button')].find(x=>!x.disabled);
  if(btn&&!btn.disabled&&g.elapsed-b.lastAction>.32){btn.click();b.lastAction=g.elapsed;setTimeout(()=>{if(g.ui.openNow&&!g.ui.pending)g.ui.close();},180);}else if(!btn||btn.disabled)g.ui.close();return;
 }
 if(g.elapsed<(b.until||0))return;
 let target=chooseNavigationTarget(targets,s,g.myId,g.modules);b.wanted=null;
 if(window.botRole==='fuel'&&!s.ritual.kitchen.fuel){target=inv.firewood||inv.charcoal?targets.find(t=>t.type==='kitchen'):targets.find(t=>t.type==='drop'&&['firewood','charcoal'].includes(t.itemId)&&(s.elapsed<30||Math.hypot(t.x-g.mon.x,t.z-g.mon.z)>35));}
 // Use the ordinary objective projection and visible catalog to choose shop buttons.
 if(target?.type==='shop'){const steps=[...o.kitchen.steps,...o.altar.steps];b.wanted=steps.map(x=>x.itemId||x.alternatives?.[0]).find(i=>!inv[i]&&i!=='mi_quang'&&e.items[i]?.price<=e.wallets[g.myId]&&e.shops[target.id]?.stock[i]>0)??'bottled_water';}
 if(target?.type==='tourist')target=targets.filter(t=>t.type==='tourist'&&s.street.tourists.find(x=>x.id===t.id)?.state==='waiting'&&e.tourists[t.id]?.availableAt<=g.now).sort((a,b)=>a.distance-b.distance)[0]??target;
 if(!target)return;b.target=target.id;g.navigation.selected=target.id;
 const range=target.range??(target.type==='drop'?2.5:2.8);
 if(target.distance<=range-.3&&g.worldAuthority.lineOfSight(g.me,target)){
  input.keys.clear();if(target.type==='altar'&&o.final.ready){input.keys.add('KeyE');if(!o.final.holdingActorId)input.edges.add('KeyE');return;}
  if(g.elapsed-b.lastAction>.4){input.edges.add('KeyE');b.lastAction=g.elapsed;b.until=g.elapsed+.35;}return;
 }
 const blockedKey=target.id+':'+Math.floor(target.x/8)+':'+Math.floor(target.z/8);
 if(!b.path||b.pathKey!==blockedKey){const path=g.level.path(g.level.openCellAt(g.me.x,g.me.z),g.level.openCellAt(target.x,target.z));b.path=(path||[]).map(c=>{const[x,z]=g.level.center(c);return{x,z}}).slice(1);b.path.push({x:target.x,z:target.z});b.pathKey=blockedKey;b.i=0;b.progress={x:g.me.x,z:g.me.z,at:g.elapsed};}
 while(b.i<b.path.length-1&&Math.hypot(g.me.x-b.path[b.i].x,g.me.z-b.path[b.i].z)<.85)b.i++;
 for(let k=0;k<12&&b.i+1<b.path.length&&g.worldAuthority.canMove(g.me,b.path[b.i+1],{radius:.3});k++)b.i++;
 let p=b.path[b.i]??target;
 if(Math.hypot(g.me.x-b.progress.x,g.me.z-b.progress.z)>1)b.progress={x:g.me.x,z:g.me.z,at:g.elapsed};
 if(g.elapsed-b.progress.at>2){const opts=[];for(let a=0;a<16;a++){const q={x:g.me.x+Math.cos(a*Math.PI/8)*2,z:g.me.z+Math.sin(a*Math.PI/8)*2};if(g.worldAuthority.canMove(g.me,q,{radius:.3}))opts.push(q);}opts.sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));if(opts.length)p=opts[0];if(g.elapsed-b.progress.at>5){qaTrace.events.push({kind:'controller-stall',at:g.elapsed,target:target.id,p:{x:g.me.x,z:g.me.z}});b.path=null;}}
 const yaw=Math.atan2(-(p.x-g.me.x),-(p.z-g.me.z));let delta=g.me.yaw-yaw;delta-=Math.PI*2*Math.floor((delta+Math.PI)/(Math.PI*2));input.lookDX=delta;input.keys.add('KeyW');if(g.me.stamina>.45&&!g.me.exhausted)input.keys.add('ShiftLeft');else input.keys.delete('ShiftLeft');
 }catch(e){qaTrace.events.push({kind:'bot-error',error:e.message});}},100);};
 return true;
};
installBot()
