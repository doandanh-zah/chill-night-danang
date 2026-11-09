// Serialized into the owned browser only AFTER an exact root GPU grant.
// Writes only normal Input state and DOM form controls. No Game.update/clock,
// authority, player position, inventory, wallet, lives, AI or manual-frame writes.
export async function installController({role,chefId,sourceRef}){
 const plan=await import('/tools/s02-coop-v2/plan.mjs'),tactics=await import('/tools/s02-coop-v2/tactics.mjs'),lifecycle=await import('/tools/s02-coop-v2/lifecycle.mjs');
 const{nearbyTargets}=await import('/src/quest.js'),{inCarriageway}=await import('/src/street-space.js');
 const{routeGeometry,routePose}=await import('/src/miquang/street/routes.js');
 const g=window.__cnd?.game;if(!g?.started)throw Error('Actual Game must begin normally before controller installation');
 if(window.__s02Coop)throw Error('One controller installation per fresh round');
 const {input}=g,world=g.worldAuthority,navigator=tactics.createNavigator(g.level,world,{roadPenalty:p=>inCarriageway(p.x,p.z,.4)?2:0});
 const trace={sourceRef,role,startedAt:Date.now(),events:[],samples:[],milestones:{},boundary:'normal wall-clock Game; scripted Input and actual DOM UI; camera/LOS-gated ghost observations; no grants/manual stepping'};
 const memory={me:{x:g.me.x,z:g.me.z},tradeCompleted:false},state={intent:null,path:[],pathKey:null,pathAt:0,seen:null,cover:null,coverUntil:0,lastScan:0,scan:0,lastAction:-100,lastSample:-1,lastProgress:Date.now(),progressKey:'',stalls:0,recoveries:0,lastRecovery:0,stopReason:null};
 const event=(kind,data={})=>{if(trace.events.length>=8192){stop('event-budget');return;}trace.events.push({kind,epoch:Date.now(),at:g.elapsed,...data});};
 function stop(reason){if(state.stopReason)return;state.stopReason=reason;clearInterval(timer);input.keys.clear();if(!g.destroyed&&window.__cnd?.game===g&&g.dialogOpen)document.getElementById('mq-close').click();event('stopped',{reason});}
 function sessionState(){const current=lifecycle.controllerSessionState(g,window.__cnd?.game);if(current.closed)stop(current.reason);return current;}
 const allButtons=()=>[...document.querySelectorAll('#mq-form button')];
 const matches=(b,a)=>{try{const key=JSON.parse(b.dataset.actionKey);return Object.entries(a).every(([k,v])=>key[k]===v);}catch{return false;}};
 const close=()=>document.getElementById('mq-close').click();
 function clickAction(b,intent){if(!b||b.disabled||g.elapsed-state.lastAction<.35)return false;if(['offer_water','trade_reply'].includes(intent.kind)){const s=g.projection(),touristId=g.ui.target.id;memory.tradeBefore={touristId,at:g.elapsed,window:s.economy.tourists[touristId].window,bottles:s.economy.inventories[g.myId]?.bottled_water??0,wallet:s.economy.wallets[g.myId]};}b.click();state.lastAction=g.elapsed;event('ui-intent',{intent});return true;}
 function chooseMapTarget(id){if(g.navigation.selected===id)return true;document.getElementById('btn-map').click();const index=(g.navigation.targets||[]).findIndex(t=>t.id===id);const b=allButtons()[index+1];if(index<0||!b){close();return false;}b.click();return true;}
 function dialog(intent,s){
  input.keys.clear();if(g.ui.pending)return;
  const error=document.getElementById('mq-error')?.textContent;if(error&&error!==state.lastError){event('ui-error',{text:error.slice(0,160)});state.lastError=error;}
  if(g.ui.target.type==='inventory'&&intent.kind==='transfer'){
   const amount=document.querySelector('[name=amount]'),recipient=document.querySelector('[name=recipient]');if(!amount||!recipient){close();return;}amount.value=String(intent.amount);recipient.value=intent.recipientId;
   if(clickAction(allButtons().at(-1),{kind:'transfer_cash',amount:intent.amount,recipient:'chef'}))memory.lastTransfer=g.elapsed;return;
  }
  if(intent.kind==='trade'&&g.ui.target.type==='tourist'){
   const tourist=s.economy.tourists[intent.target.id],offer=tourist?.offer,st=s.street.tourists.find(t=>t.id===intent.target.id),inv=s.economy.inventories[g.myId]||{};
   if(!inv.bottled_water||tourist?.availableAt>g.now||st?.state!=='waiting'){close();return;}
   if(offer?.actorId===g.myId){clickAction(allButtons().find(b=>matches(b,{kind:'trade_reply',reply:'accept'})),{kind:'trade_reply',reply:'accept'});return;}
   const field=document.querySelector('[name=price]');if(!field){close();return;}field.value='20000';field.dispatchEvent(new Event('input',{bubbles:true}));
   const b=allButtons().find(b=>{try{return Object.keys(JSON.parse(b.dataset.actionKey)).length===0;}catch{return false;}});clickAction(b,{kind:'offer_water',price:20000});return;
  }
  if(intent.action){const b=allButtons().find(b=>matches(b,intent.action));if(b){clickAction(b,intent.action);return;}}
  close();
 }
 function sample(s){
  const inv=s.economy.inventories[g.myId]||{},wallet=s.economy.wallets[g.myId]||0;
  if(plan.canonicalSaleObserved({baseline:memory.tradeBefore,s,id:g.myId})){memory.tradeCompleted=true;trace.milestones.typedSale??=g.elapsed;event('typed-sale-observed',{wallet});memory.tradeBefore=null;}
  const k=s.ritual.kitchen,a=s.ritual.altar;
  for(const[key,ready]of Object.entries({fuelCollected:!!(inv.firewood||inv.charcoal),stove:k.stove,pot:k.pot,fuel:!!k.fuel,lit:k.lit,stockCooking:k.stage==='cooking',garnishCooking:k.stage==='finishing',served:k.served,altar:a.items.length===5,bun:!!inv.banh_bao||a.offerings.includes('banh_bao'),offerings:a.offerings.length===2,won:s.phase==='won'}))if(ready&&trace.milestones[key]===undefined){trace.milestones[key]=g.elapsed;event('milestone',{key});}
  const key=JSON.stringify([s.economy.wallets,s.economy.inventories,k,a,s.teamLives,memory.tradeCompleted]);if(key!==state.progressKey){state.progressKey=key;state.lastProgress=Date.now();event('canonical-progress',{wallet,inv:{...inv},kitchen:k.stage,altar:a.items.length,offerings:a.offerings.length,lives:s.teamLives});}
  if(Math.floor(g.elapsed)!==state.lastSample){state.lastSample=Math.floor(g.elapsed);if(trace.samples.length>=1502){stop('sample-budget');return;}trace.samples.push({epoch:Date.now(),at:g.elapsed,p:{x:g.me.x,z:g.me.z,yaw:g.me.yaw,stamina:g.me.stamina},seen:state.seen,lives:s.teamLives,wallet,inv:{...inv},intent:state.intent?.kind,target:state.intent?.target?.id,cover:state.cover?.point,counters:{...g.net.counters},navigator:navigator.diagnostics()});}
 }
 function tick(){const tickAt=performance.now();try{
  if(state.stopReason||sessionState().closed)return;const s=g.projection();if(g.finished||['lost','won'].includes(s.phase)){sample(s);stop(s.phase);return;}
  if(Date.now()-trace.startedAt>plan.LIMITS.maxWallMs||g.elapsed>plan.LIMITS.maxSimSeconds){stop('round-budget');return;}
  if(Date.now()-state.lastProgress>plan.LIMITS.progressMs){stop('no-canonical-progress-180s');return;}
  sample(s);if(document.querySelector('#pause.show')){document.getElementById('btn-resume').click();event('resume-ui');return;}memory.me={x:g.me.x,z:g.me.z};
  const fov=2*Math.atan(Math.tan(g.camera.fov*Math.PI/360)*g.camera.aspect),seen=tactics.observeThreat({me:g.me,mon:g.mon,elapsed:g.elapsed,world,horizontalFov:fov});
  if(seen){state.seen=seen;if(g.elapsed-(state.lastSeenLog??-1)>1){state.lastSeenLog=g.elapsed;event('ghost-seen',{point:seen});}}
  const p=s.players[g.myId];if(p.recoverUntil>g.now){if(p.recoverUntil!==state.lastRecovery){state.lastRecovery=p.recoverUntil;state.recoveries++;memory.tradeBefore=null;state.path=[];state.cover=null;event('recovery',{count:state.recoveries});}input.keys.clear();return;}
  // Ordinary flashlight switch limits detection range; no light/AI parameter edit.
  if(g.me.flash){input.edges.add('KeyF');return;}
  if(state.cover&&seen&&state.path.some(p=>plan.dist(p,seen)<Math.min(8,plan.dist(g.me,seen)-2))){state.cover=null;state.path=[];event('cover-route-reconsidered');}
  const danger=state.seen&&g.elapsed-state.seen.at<12&&plan.dist(g.me,state.seen)<30;
  if(danger&&!state.cover){state.cover=tactics.chooseCover({me:g.me,seen:state.seen,now:g.elapsed,navigator})??tactics.chooseRetreat({me:g.me,seen:state.seen,now:g.elapsed,navigator});if(state.cover){state.coverUntil=g.elapsed+8;state.path=state.cover.route.points.map(p=>({...p}));event('cover-route',{point:state.cover.point});}else if(g.elapsed-(state.lastCoverLog??-10)>2){state.lastCoverLog=g.elapsed;event('cover-unavailable');}}
  if(state.cover){if(g.dialogOpen)close();const arrived=tactics.drivePath({me:g.me,path:state.path,input,world,sprint:plan.dist(g.me,state.seen)<22&&!g.me.exhausted,shortcut:false});
   if(arrived){if(state.cover.reason==='early-retreat-no-cover-claim'){state.cover=null;state.pathKey=null;state.scan=8;event('retreat-arrived');return;}if(!state.cover.arrivedAt){state.cover.arrivedAt=g.elapsed;state.coverUntil=g.elapsed+8;}if(!g.me.crouch)input.edges.add('KeyC');if(!seen&&g.elapsed>=state.coverUntil){state.cover=null;state.pathKey=null;event('cover-release');}else{input.keys.clear();input.lookDX=.35;}}
   return;
  }
  if(danger){
   if(g.dialogOpen)close();if(g.me.crouch){input.edges.add('KeyC');return;}
   const p=tactics.chooseBackoff({me:g.me,seen:state.seen,world});input.keys.clear();
   if(p)tactics.drivePath({me:g.me,path:[p],input,world,sprint:plan.dist(g.me,state.seen)<22,shortcut:false});
   if(g.elapsed-(state.lastBackoffLog??-10)>2){state.lastBackoffLog=g.elapsed;event(p?'local-backoff':'no-observed-exit',{point:p});}return;
  }
  if(g.me.crouch){input.edges.add('KeyC');return;}
  const holdingFinal=s.ritual.final?.actorId===g.myId;
  // Short 360-degree look scans use normal mouse-look input. Hidden poses never
  // refresh the remembered threat, including while a shared callout is stale.
  if(!holdingFinal&&!g.dialogOpen&&g.elapsed*1000-state.lastScan>plan.LIMITS.scanEveryMs){state.lastScan=g.elapsed*1000;state.scan=8;}
  if(!holdingFinal&&state.scan>0&&!g.dialogOpen){input.keys.clear();input.lookDX=Math.PI/4;state.scan--;return;}
  const warning=(s.street.cues||[]).find(c=>['convoy_approach','convoy_near'].includes(c.kind)&&c.expiresAt>s.elapsed&&(c.actorIds?.includes(g.myId)||c.position&&plan.dist(g.me,c.position)<85));
  if(warning&&!state.convoyEscape&&state.lastConvoy!==s.street.convoy.serial){
   const nearest=g.anchors.convoyRoutes.map(route=>({route,d:Math.min(...route.slice(1).map((p,i)=>{const a=route[i],dx=p.x-a.x,dz=p.z-a.z,t=Math.max(0,Math.min(1,((g.me.x-a.x)*dx+(g.me.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(g.me.x-a.x-t*dx,g.me.z-a.z-t*dz);}))})).sort((a,b)=>a.d-b.d)[0];
   const p=nearest&&world.escapeFor(g.me,nearest.route);if(p&&world.canMove(g.me,p,{radius:.3})&&!inCarriageway(p.x,p.z,.35)){state.convoyEscape={...p};state.lastConvoy=s.street.convoy.serial;event('convoy-sidewalk',{point:p});}
  }
  if(state.convoyEscape){if(g.dialogOpen)close();input.keys.clear();if(!['idle','cleared'].includes(s.street.convoy.state)){tactics.drivePath({me:g.me,path:[state.convoyEscape],input,world,sprint:false});return;}state.convoyEscape=null;state.pathKey=null;event('convoy-cleared');}
  const targets=nearbyTargets(s,g.anchors,g.me,g.modules,'vi');
  const vendorPlan=v=>{
   if(v.crossing&&v.speed<=4.5&&plan.dist(g.me,v)<18){const q=tactics.interceptSignalPoint(v);if(world.canMove(g.me,q,{radius:.3}))return{...q,id:'vendor-intercept',type:'stage',distance:plan.dist(g.me,q)};}
   if(!state.vendorStage||g.elapsed-state.vendorStage.at>90){const p=tactics.chooseVendorStage({vendor:v,anchors:g.anchors,me:g.me,world,inRoad:inCarriageway,routeGeometry,routePose});state.vendorStage=p&&{...p,at:g.elapsed};}const stage=state.vendorStage;return stage&&{...stage,distance:plan.dist(g.me,stage)};
  };
  const intent=plan.selectIntent({s,id:g.myId,chefId,role,targets,memory,vendorPlan});state.intent=intent;
  if(g.dialogOpen){dialog(intent,s);return;}
  if(intent.kind==='terminal'){stop(s.phase);return;}
  if(intent.kind==='transfer'){document.getElementById('btn-inventory').click();return;}
  const target=intent.target;if(!target){input.keys.clear();return;}
  const range=intent.kind==='vendor-stage'?(target.id==='vendor-intercept'?.35:.7):intent.kind==='vendor-signal'?8.8:intent.kind==='pickup'?2.2:intent.kind==='vendor-buy'?2.4:2.3;
  if(plan.dist(g.me,target)<=range&&world.lineOfSight(g.me,target)){
   input.keys.clear();if(intent.kind.startsWith('wait')||['lookout','vendor-stage'].includes(intent.kind))return;
   if(intent.kind==='hold'){input.keys.add('KeyE');if(!s.ritual.final.actorId)input.edges.add('KeyE');return;}
   if(!chooseMapTarget(target.id))return;
   if(g.elapsed-state.lastAction>.4){input.edges.add('KeyE');state.lastAction=g.elapsed;}return;
  }
  if(state.segmentID!==target.id){state.segmentID=target.id;state.stalls=0;state.pathFailures=0;state.failedPathAt=0;state.positionMark=null;}
  if(state.failedPathAt&&g.elapsed-state.failedPathAt<5){input.keys.clear();return;}
  const key=target.id+':'+Math.floor(target.x/4)+':'+Math.floor(target.z/4)+':'+(state.seen?Math.floor(state.seen.at/2):'none');
  if(state.pathKey!==key||!state.path.length||g.elapsed-state.pathAt>5){const result=navigator.path(g.me,target,{seen:state.seen,now:g.elapsed});state.pathKey=key;state.pathAt=g.elapsed;state.path=result?.points||[];if(!result){state.failedPathAt=g.elapsed;state.pathFailures=(state.pathFailures||0)+1;if(state.pathFailures>=3){event('path-unavailable',{target:target.id,from:{x:g.me.x,z:g.me.z},to:{x:target.x,z:target.z},directClear:world.canMove(g.me,target,{radius:.3})});stop('three-unavailable-paths');return;}}else{state.failedPathAt=0;state.pathFailures=0;}event('route',{target:target.id,points:state.path.length,expanded:result?.expanded??null});}
  if(navigator.diagnostics().replans>plan.LIMITS.maxReplans){stop('replan-budget');return;}
  if(!state.path.length){input.keys.clear();return;}
  const sprint=intent.kind==='vendor-stage'&&target.id==='vendor-intercept';
  // Save stamina for cover/interception. Ordinary travel uses walking speed.
  tactics.drivePath({me:g.me,path:state.path,input,world,sprint,arrival:sprint?.25:.8,shortcut:!state.seen||g.elapsed-state.seen.at>20});
  if(!state.positionMark||plan.dist(g.me,state.positionMark)>1)state.positionMark={x:g.me.x,z:g.me.z,at:g.elapsed};
  else if(g.elapsed-state.positionMark.at>5){state.stalls++;state.pathKey=null;state.positionMark=null;event('route-stall',{count:state.stalls,target:target.id});if(state.stalls>=plan.LIMITS.maxSegmentStalls)stop('three-controller-stalls');}
 }catch(error){event('controller-error',{message:String(error.message).slice(0,180)});stop('controller-error');}finally{const ms=performance.now()-tickAt;trace.cpu??={maxTickMs:0,over250ms:0};trace.cpu.maxTickMs=Math.max(trace.cpu.maxTickMs,ms);if(ms>250){trace.cpu.over250ms++;event('slow-controller-tick',{ms});if(trace.cpu.over250ms>=3)stop('controller-cpu-budget');}}}
 const timer=setInterval(tick,100);
 window.__s02Coop={stop,trace,status:()=>{const session=sessionState();return{role,stopReason:state.stopReason,milestones:trace.milestones,elapsed:g.elapsed,phase:g.projection().phase,roundId:g.run.roundId,lives:g.projection().teamLives,lastProgress:state.lastProgress,seen:state.seen,ready:g.started&&!session.closed,lifecycle:session};},
  async evidence(){return{trace,...await lifecycle.collectGameEvidence(g,window.__cnd?.game)};},
  callout(observed){if(observed?.source==='camera-los'&&Number.isFinite(observed.at)&&g.elapsed-observed.at>=-1&&g.elapsed-observed.at<12&&(!state.seen||observed.at>state.seen.at)){state.seen={x:observed.x,z:observed.z,at:observed.at,speed:observed.speed,source:'teammate-camera-los'};event('teammate-callout',{point:state.seen});}}};
 event('controller-installed',{role});return window.__s02Coop.status();
}
