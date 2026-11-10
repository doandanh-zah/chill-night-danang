import { MIQUANG_VERSION, TEAM_LIVES } from '../contract.js';
import { routeGeometry,routePose,distance,segmentDistance,finite,safely } from './routes.js';
export const STREET_VERSION = `${MIQUANG_VERSION}/street1`;
export const VENDOR_ID = 'street:banh-bao';
export const STREET_LIMITS = Object.freeze({cruise:12,crossing:3.2,brake:6,buyRange:2.8,stopCooldown:14,stopSeconds:14,maxTourists:12,maxConvoyRiders:5,maxCues:12,maxSnapshotBytes:12000,vendorCallSeconds:10});
const idOk = x => typeof x==='string' && x.length>0 && x.length<=96 && !/[\x00-\x1f]/.test(x);
export const VENDOR_CALL_RANGE=220;
const copy = s => ({...s,vendor:{...s.vendor},tourists:s.tourists.map(t=>({...t})),convoy:{...s.convoy,riders:s.convoy.riders.map(r=>({...r}))},actions:[...s.actions],receipts:[...s.receipts],cues:s.cues.map(c=>({...c,...(c.actorIds?{actorIds:[...c.actorIds]}:{}),...(c.position?{position:{...c.position}}:{})}))});
function random(s) {s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
function emit(s,events,kind,data={},ttl=8) {
  const e={eventId:`${s.roundId}:street:${++s.eventSeq}`,kind,at:s.now,expiresAt:s.now+ttl,...Object.fromEntries(Object.entries(data).filter(([,v])=>v!==undefined))};
  events.push(e);s.cues.push(e);s.cues=s.cues.slice(-STREET_LIMITS.maxCues);return e;
}
function actorsOf(c) {return c.actors.filter(p=>idOk(p?.id)&&finite(p.x)&&finite(p.z)&&p.alive===true&&!p.incapacitated).slice(0,8).sort((a,b)=>a.id.localeCompare(b.id));}
function authority(s,c,dt) {
  if(c?.isHost!==true||!idOk(c.roundId)||!finite(c.now)||!['explore','offering','won','lost'].includes(c.phase)||!Number.isInteger(c.teamLives)||c.teamLives<0||c.teamLives>TEAM_LIVES||!Array.isArray(c.actors)||c.actors.length>8||!Array.isArray(c.tradeResults??[])||(c.tradeResults??[]).length>32||c.actors.some(p=>!idOk(p?.id)||!finite(p.x)||!finite(p.z)||typeof p.alive!=='boolean')||new Set(c.actors.map(p=>p.id)).size!==c.actors.length)return 'authority-context';
  if(s.roundId&&s.roundId!==c.roundId)return 'round-mismatch';
  if(typeof c.world?.canMove!=='function'||typeof c.world?.lineOfSight!=='function')return 'world-context';
  if(dt!==undefined&&(!Number.isFinite(dt)||dt<0||dt>.100001||Math.abs(c.now-s.now-dt)>.001))return 'clock-step';
  if(dt===undefined&&Math.abs(c.now-s.now)>.15)return 'stale-context';
  return null;
}
function visible(c,a,b) {return safely(c.world.lineOfSight,{x:a.x,z:a.z},{x:b.x,z:b.z})===true;}
function clear(c,a,b,kind,radius) {
  const vehicle=['vendor','convoy'].includes(kind),options={kind,radius,halfLength:0,yawFrom:a.yaw??0,yawTo:b.yaw??0};
  if(safely(c.world.canMove,{x:a.x,z:a.z},{x:b.x,z:b.z},options)!==true)return false;
  if(!vehicle)return true;
  // S01's baseline query checks centre discs. Independently sweep front/rear
  // wheels as well, including rotation, rather than assuming optional body args.
  const turn=Math.atan2(Math.sin(options.yawTo-options.yawFrom),Math.cos(options.yawTo-options.yawFrom));
  const count=Math.max(1,Math.ceil(Math.abs(turn)/(.125*Math.PI)));
  for(const side of [-1,1]){let prev={x:a.x+Math.sin(options.yawFrom)*.9*side,z:a.z+Math.cos(options.yawFrom)*.9*side};for(let i=1;i<=count;i++){const t=i/count,yaw=options.yawFrom+turn*t,to={x:a.x+(b.x-a.x)*t+Math.sin(yaw)*.9*side,z:a.z+(b.z-a.z)*t+Math.cos(yaw)*.9*side};if(safely(c.world.canMove,prev,to,{...options,radius:.35})!==true)return false;prev=to;}}
  return true;
}
function vendorPose(s) {return routePose(s.routes.vendor,s.vendor.s,s.vendor.dir);}
function vehicleHits(actor,from,to,halfLength,radius) {
  const a={x:from.x-Math.sin(from.yaw)*halfLength,z:from.z-Math.cos(from.yaw)*halfLength},b={x:to.x+Math.sin(to.yaw)*halfLength,z:to.z+Math.cos(to.yaw)*halfLength};
  return segmentDistance(actor,a,b)<radius;
}
function stopVendor(s,events,reason,actorId) {
  const v=s.vendor;if(v.state==='stopped')return;
  v.state='stopped';v.speed=0;v.stoppedUntil=s.now+STREET_LIMITS.stopSeconds;v.stopCooldownUntil=s.now+STREET_LIMITS.stopCooldown;
  emit(s,events,'vendor_stopped',{vendorId:VENDOR_ID,reason,actorId,position:vendorPose(s)});
}
export function createStreetSimulation({seed,routes,anchors={}}) {
  if(!Number.isSafeInteger(seed)||!routes)throw new TypeError('street-seed/routes');
  const vendor=routeGeometry(routes.vendor),convoys=(routes.convoys??[]).slice(0,8).map(r=>routeGeometry(r.points??r));
  const seen=new Set();
  const tourists=(anchors.tourists??[]).slice(0,STREET_LIMITS.maxTourists).map(p=>{
    if(!idOk(p.id)||seen.has(p.id)||!finite(p.x)||!finite(p.z))throw new TypeError('street-tourist');seen.add(p.id);
    return {id:p.id,x:p.x,z:p.z,homeX:p.x,homeZ:p.z,goalX:p.x,goalZ:p.z,yaw:0,state:'wandering',until:0,nextGoalAt:0,window:0};
  });
  return {version:STREET_VERSION,seed,roundId:null,revision:0,eventSeq:0,now:0,active:false,phase:'explore',rng:seed>>>0,routes:{vendor,convoys},vendor:{id:VENDOR_ID,s:0,dir:1,state:'driving',speed:0,stoppedUntil:0,stopCooldownUntil:0,callDue:1,lastCallAt:-100,lastWindow:null},tourists,convoy:{serial:0,state:'idle',route:0,s:0,speed:12,count:3+(Math.abs(seed)%3),until:0,nextAt:90+(Math.abs(seed)%21),damageRequested:false,riders:[]},actions:[],receipts:[],cues:[]};
}
function advanceVendor(s,dt,c,actors,events) {
  const v=s.vendor,route=s.routes.vendor,old=vendorPose(s);
  if(!clear(c,old,old,'vendor',.7))return;
  if(v.state==='stopped') {
    if(s.now>=v.stoppedUntil){v.state='departing';v.callDue=s.now+3;emit(s,events,'vendor_departing',{position:old});}
    else return;
  }
  const crossing=old.toCrossing<18||old.fromCrossing<8;
  const forward={x:Math.sin(old.yaw),z:Math.cos(old.yaw)};
  const fronts=actors.map(a=>({a,front:(a.x-old.x)*forward.x+(a.z-old.z)*forward.z,side:Math.abs((a.x-old.x)*forward.z-(a.z-old.z)*forward.x)})).filter(a=>a.front>0&&a.side<1.3).sort((a,b)=>a.front-b.front);
  if(fronts[0]&&fronts[0].front<Math.max(3,v.speed*v.speed/(2*STREET_LIMITS.brake)+3))v.state='braking';
  let target=old.toCrossing<32||crossing?STREET_LIMITS.crossing:STREET_LIMITS.cruise;
  if(v.state==='braking')target=0;
  const edge=v.dir>0?route.length-v.s:v.s;
  if(!route.closed&&edge<Math.max(2,v.speed*v.speed/12+1))target=Math.min(target,Math.sqrt(12*Math.max(0,edge)));
  const previousSpeed=v.speed;
  v.speed+=Math.max(-STREET_LIMITS.brake*dt,Math.min(3*dt,target-v.speed));v.speed=Math.max(0,v.speed);
  let travel=(previousSpeed+v.speed)*.5*dt;
  if(route.closed) {
    // Explicitly closed path only; never invent a straight closing road.
    if(v.s+travel>route.length)travel=route.length-v.s;
  } else travel=Math.min(travel,edge);
  let proposed=routePose(route,v.s+travel*v.dir,v.dir);
  if(!clear(c,old,proposed,'vendor',.7)){v.speed=0;v.state='braking';travel=0;proposed=old;}
  const blocker=travel>.00001&&actors.find(a=>vehicleHits(a,old,proposed,1.7,1.1));
  if(blocker) {
    // Conservatively stop before crossing a body; emergency braking never takes a life.
    let lo=0,hi=travel;for(let i=0;i<12;i++){const m=(lo+hi)/2,p=routePose(route,v.s+m*v.dir,v.dir);if(vehicleHits(blocker,old,p,1.7,1.1))hi=m;else lo=m;}
    travel=lo;v.speed=0;v.state='braking';
  }
  v.s+=travel*v.dir;
  if(v.state==='braking'&&v.speed<.02)stopVendor(s,events,'physical_intercept',blocker?.id??fronts[0]?.a.id);
  if(route.closed&&v.s>=route.length-.001)v.s=0; // equal endpoint positions, not a teleport
  else if(!route.closed&&(v.dir>0?route.length-v.s:v.s)<.001){v.speed=0;v.dir*=-1;v.state='departing';}
  if(v.state==='departing'&&v.speed>=3)v.state='driving';
  const pose=vendorPose(s);
  if(crossing&&v.lastWindow!==`${v.dir}:${Math.round(v.s-old.fromCrossing)}`&&actors.some(a=>distance(a,pose)<35)) {
    if(s.now-v.lastWindowAt>8||v.lastWindowAt===undefined){v.lastWindowAt=s.now;v.lastWindow=`${v.dir}:${Math.round(v.s-old.fromCrossing)}`;emit(s,events,'vendor_crossing',{position:pose},6);}
  }
  if(v.state!=='stopped'&&s.now>=v.callDue&&s.now-v.lastCallAt>=18&&actors.some(a=>distance(a,pose)<=VENDOR_CALL_RANGE)){
    v.lastCallAt=s.now;v.callDue=s.now+20;emit(s,events,'vendor_call',{position:pose,vendorId:VENDOR_ID},STREET_LIMITS.vendorCallSeconds);
  }
}
function advanceTourists(s,dt,c,actors,events) {
  for(const r of c.tradeResults??[]) {
    if(!idOk(r?.id)||s.receipts.includes(r.id)||!['accepted','counter','rejected','overpriced'].includes(r.outcome))continue;
    const t=s.tourists.find(t=>t.id===r.touristId);if(!t)continue;
    s.receipts.push(r.id);s.receipts=s.receipts.slice(-128);t.state=r.outcome==='accepted'?'thanking':r.outcome==='counter'?'waiting':'refusing';t.until=s.now+6;
    emit(s,events,'tourist_reaction',{touristId:t.id,outcome:r.outcome,position:{x:t.x,z:t.z}});
  }
  for(const t of s.tourists) {
    const actor=actors.filter(a=>distance(a,t)<=12&&visible(c,a,t)).sort((a,b)=>distance(a,t)-distance(b,t)||a.id.localeCompare(b.id))[0];
    if(['thanking','refusing'].includes(t.state)){if(s.now<t.until)continue;t.state='leaving';t.until=s.now+5;t.goalX=t.homeX;t.goalZ=t.homeZ;}
    if(t.state==='waiting'&&s.now>=t.until){t.state='leaving';t.until=s.now+5;t.goalX=t.homeX;t.goalZ=t.homeZ;}
    if(t.state==='leaving'&&s.now>=t.until)t.state='wandering';
    if(actor&&t.state!=='leaving') {
      t.yaw=Math.atan2(actor.x-t.x,actor.z-t.z);
      if(distance(actor,t)<=3){if(t.state!=='waiting'){t.state='waiting';t.until=s.now+18;t.window++;emit(s,events,'tourist_waiting',{touristId:t.id,windowId:`${s.roundId}:${t.id}:${t.window}`,position:{x:t.x,z:t.z}});}continue;}
      t.state='noticing';
    } else if(t.state==='noticing')t.state='wandering';
    if(s.now>=t.nextGoalAt&&t.state==='wandering'){
      const angle=random(s)*Math.PI*2,radius=1+random(s)*3;t.goalX=t.homeX+Math.cos(angle)*radius;t.goalZ=t.homeZ+Math.sin(angle)*radius;t.nextGoalAt=s.now+6+random(s)*6;
    }
    const d=Math.hypot(t.goalX-t.x,t.goalZ-t.z),move=Math.min(d,dt*.75);
    if(d>.02){const to={x:t.x+(t.goalX-t.x)*move/d,z:t.z+(t.goalZ-t.z)*move/d};if(clear(c,t,to,'tourist',.35)){t.x=to.x;t.z=to.z;t.yaw=Math.atan2(t.goalX-t.x,t.goalZ-t.z);}}
  }
}
function escapeAvailable(c,actors,route) {
  const exposed=actors.filter(a=>route.points.some(p=>distance(a,p)<45)||route.points.slice(1).some((p,i)=>segmentDistance(a,route.points[i],p)<12));
  return exposed.length>0&&exposed.every(a=>{
    const e=safely(c.world.escapeFor,a,route.points);return e?.reachable===true&&finite(e.x)&&finite(e.z)&&distance(a,e)<=8&&clear(c,a,e,'escape',.4)&&route.points.slice(1).every((p,i)=>segmentDistance(e,route.points[i],p)>2.6);
  });
}
function advanceConvoy(s,dt,c,actors,events) {
  const v=s.convoy;
  if(v.state==='idle'||v.state==='cleared') {
    if(s.now<v.nextAt||!s.routes.convoys.length)return;
    const candidates=s.routes.convoys.map((r,i)=>({r,i})).filter(({r})=>actors.every(a=>distance(a,r.points[0])>=72&&distance(a,r.points.at(-1))>=60)&&escapeAvailable(c,actors,r));
    if(!candidates.length){v.nextAt=s.now+10;return;}
    const {r,i}=candidates[Math.floor(random(s)*candidates.length)];v.route=i;v.serial++;v.s=0;v.state='approaching';v.until=s.now+6;v.damageRequested=false;v.nearWarned=false;v.riders=[];
    emit(s,events,'convoy_approach',{convoyId:`${s.roundId}:convoy:${v.serial}`,position:r.points[0],leadSeconds:6,actorIds:actors.filter(a=>r.points.slice(1).some((p,j)=>segmentDistance(a,r.points[j],p)<12)).map(a=>a.id)},14);return;
  }
  const route=s.routes.convoys[v.route];
  if(v.state==='approaching'){if(s.now<v.until)return;v.state='passing';}
  const previous=v.s;v.s+=v.speed*dt;
  for(let i=0;i<v.count;i++) {
    const progress=v.s-i*3.5,prev=previous-i*3.5;
    if(progress<0||progress>route.length){v.riders[i]={id:`rowdy:${v.serial}:${i}`,active:false};continue;}
    const p=routePose(route,progress),q=routePose(route,Math.max(0,prev)),side=i%2?.6:-.6;
    p.x+=Math.cos(p.yaw)*side;p.z-=Math.sin(p.yaw)*side;q.x+=Math.cos(q.yaw)*side;q.z-=Math.sin(q.yaw)*side;
    if(!clear(c,q,p,'convoy',.65)){v.state='cleared';v.nextAt=s.now+150;v.riders=[];emit(s,events,'convoy_cancelled',{reason:'route_blocked'});return;}
    v.riders[i]={id:`rowdy:${v.serial}:${i}`,active:true,x:p.x,z:p.z,yaw:p.yaw,speed:v.speed};
    if(i===0&&!v.nearWarned&&actors.some(a=>distance(a,p)<85)){v.nearWarned=true;emit(s,events,'convoy_near',{convoyId:`${s.roundId}:convoy:${v.serial}`,position:{x:p.x,z:p.z}},10);}
    const hit=actors.find(a=>(a.invulnerableUntil??0)<=s.now&&vehicleHits(a,q,p,1.1,1.0));
    if(hit&&!v.damageRequested){v.damageRequested=true;emit(s,events,'life_loss_requested',{eventId:`${s.roundId}:convoy:${v.serial}:hit`,reason:'convoy_hit',actorId:hit.id,convoyId:`${s.roundId}:convoy:${v.serial}`});}
  }
  if(v.s>route.length+(v.count-1)*3.5){v.state='cleared';v.nextAt=s.now+150+random(s)*60;v.riders=[];emit(s,events,'convoy_passed');}
}
export function stepStreet(state,dt,context) {
  const reason=authority(state,context,dt);if(reason)return {accepted:false,state,events:[],reason};
  if(!state.roundId&&!clear(context,vendorPose(state),vendorPose(state),'vendor',.7))return {accepted:false,state,events:[],reason:'vendor-anchor-blocked'};
  const s=copy(state),events=[];s.roundId=context.roundId;s.now=context.now;s.phase=context.phase;s.active=context.teamLives>0&&['explore','offering'].includes(context.phase);s.revision++;s.cues=s.cues.filter(e=>e.expiresAt>s.now);
  if(!s.active)return {accepted:true,state:s,events};
  const actors=actorsOf(context);advanceVendor(s,dt,context,actors,events);advanceTourists(s,dt,context,actors,events);advanceConvoy(s,dt,context,actors,events);
  return {accepted:true,state:s,events};
}
export function reduceStreet(state,actorId,action,context) {
  const fail=reason=>({accepted:false,state,events:[],reason});
  const auth=authority(state,context);if(auth)return fail(auth);
  if(!state.active||!['explore','offering'].includes(context.phase)||!context.teamLives)return fail('round-inactive');
  if(!action||action.roundId!==state.roundId||!idOk(action.actionId)||(action.version!==undefined&&action.version!==MIQUANG_VERSION)||Object.keys(action).some(k=>!['roundId','actionId','version','kind','itemId','qty'].includes(k)))return fail('bad-action');
  if(state.actions.includes(action.actionId))return fail('duplicate-action');
  const actor=actorsOf(context).find(p=>p.id===actorId);if(!actor)return fail('actor-unavailable');
  const pose=vendorPose(state),v=state.vendor;if(!visible(context,actor,pose))return fail('line-of-sight');
  const s=copy(state),events=[];
  if(action.kind==='vendor_stop'){
    const fx=Math.sin(pose.yaw),fz=Math.cos(pose.yaw),dx=actor.x-pose.x,dz=actor.z-pose.z,front=dx*fx+dz*fz,side=Math.abs(dx*fz-dz*fx);
    if(v.state!=='driving'||context.now<v.stopCooldownUntil||v.speed>4.5||front<Math.max(2.1,v.speed*v.speed/12+2.1)||front>9||side>1.3||!(pose.toCrossing<18||pose.fromCrossing<8))return fail('unsafe-intercept');
    s.vendor.state='braking';emit(s,events,'vendor_braking',{actorId,position:pose});
  } else if(action.kind==='vendor_buy') {
    if(v.state!=='stopped'||v.speed>.02||distance(actor,pose)>STREET_LIMITS.buyRange||context.now>=v.stoppedUntil)return fail('vendor-not-stopped-nearby');
    if((action.itemId!==undefined&&action.itemId!=='banh_bao')||(action.qty!==undefined&&action.qty!==1))return fail('bad-item');
    emit(s,events,'vendor_sale_requested',{actorId,vendorId:VENDOR_ID,itemId:'banh_bao',qty:1,actionId:action.actionId});
  } else return fail('unknown-action');
  s.actions.push(action.actionId);s.actions=s.actions.slice(-128);s.revision++;
  return {accepted:true,state:s,events};
}
export function streetSnapshot(s) {
  const p=vendorPose(s);
  return {version:STREET_VERSION,roundId:s.roundId,revision:s.revision,now:s.now,active:s.active,phase:s.phase,vendor:{id:VENDOR_ID,x:p.x,z:p.z,yaw:p.yaw,speed:s.vendor.speed,state:s.vendor.state,crossing:p.toCrossing<18||p.fromCrossing<8,stoppedUntil:s.vendor.stoppedUntil},tourists:s.tourists.map(({id,x,z,yaw,state,window,until})=>({id,x,z,yaw,state,window,until})),convoy:{serial:s.convoy.serial,state:s.convoy.state,riders:s.convoy.riders.map(r=>({...r}))},cues:s.cues.map(e=>({...e,...(e.position?{position:{...e.position}}:{}),...(e.actorIds?{actorIds:[...e.actorIds]}:{})}))};
}
