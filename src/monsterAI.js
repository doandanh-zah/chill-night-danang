import {MONSTER,GRACE_SECONDS} from './config.js';
// Host-only ghost director. It hunts in waves and vanishes between them so a
// round has quiet stretches. Logic is independent of rendering/culling and of
// any inventory, conversation, cooking or altar milestone.
export const GHOST_RHYTHM=Object.freeze({
 hunt:[75,115],rest:[40,75],restAfterEscape:[30,50],restAfterCapture:[55,85],
 noticeSeconds:.9,chaseSeconds:20,loseSightSeconds:3.5,searchSeconds:7,
 closeSense:4,stillVision:5,stillSpeed:.4,scent:.55,scentOffset:[15,35],
 startDistance:60,reappearDistance:[55,110],
});
const between=(rng,[lo,hi])=>lo+rng()*(hi-lo);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class MonsterAI{
 constructor(level,rng,{anchors={},avoid=[]}={}){
  this.L=level;this.rng=rng;this.events=[];this.time=0;this.state='grace';this.anim='idle';this.speed=0;this.yaw=0;this.targetId=null;this.repath=0;this.path=null;this.captureSerial=0;this.retreatUntil=0;this.warps=0;this.phaseUntil=null;this.noticeUntil=0;this.chaseUntil=0;this.lastSeenAt=0;this.searchUntil=0;this.waypoint=null;
  const spawn=level.center(level.spawnCell);
  this.patrol=[...(anchors.shops||[]),...(anchors.kitchenSites||[]),...(anchors.altar?[anchors.altar]:[])].map(a=>a.approach??a).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
  if(!this.patrol.length){const p=level.center(level.openCellAt(spawn[0]+35,spawn[1]+35));this.patrol=[{x:p[0],z:p[1]}];}
  const people=avoid.length?avoid:[{x:spawn[0],z:spawn[1]}],nearest=a=>Math.min(...people.map(p=>distance(a,p)));
  const far=this.patrol.filter(a=>nearest(a)>=GHOST_RHYTHM.startDistance),pool=far.length?far:[...this.patrol].sort((a,b)=>nearest(b)-nearest(a)).slice(0,1),p=pool[Math.floor(rng()*pool.length)];this.x=p.x;this.z=p.z;
 }
 get active(){return this.time>=GRACE_SECONDS;}
 emit(e){this.events.push(e);}
 takeEvents(){return this.events.splice(0);}
 hear(x,z,r,context){if(this.active&&this.state!=='rest'&&Number.isFinite(x)&&Number.isFinite(z)&&r>0&&Math.hypot(x-this.x,z-this.z)<=r)this.noise={x,z,until:this.time+8};}
 startHunt(){this.state='wander';this.phaseUntil=this.time+between(this.rng,GHOST_RHYTHM.hunt);this.waypoint=null;this.path=null;this.targetId=null;this.noise=null;}
 vanish(range){this.state='rest';this.anim='idle';this.speed=0;this.targetId=null;this.path=null;this.waypoint=null;this.noise=null;this.phaseUntil=this.time+between(this.rng,range);this.retreatUntil=this.phaseUntil;}
 // Invisible while resting, so this move cannot be seen by anyone.
 reappear(players){
  const [lo,hi]=GHOST_RHYTHM.reappearDistance,nearest=a=>players.length?Math.min(...players.map(p=>distance(a,p))):Infinity;
  const hiddenFromAll=a=>players.every(p=>!this.L.los(a.x,a.z,p.x,p.z));
  const ring=this.patrol.filter(a=>nearest(a)>=lo&&(nearest(a)<=hi||!players.length)&&hiddenFromAll(a)),pool=ring.length?ring:[...this.patrol].sort((a,b)=>nearest(b)-nearest(a)).slice(0,1),p=pool[Math.floor(this.rng()*pool.length)];
  this.x=p.x;this.z=p.z;this.warps++;this.startHunt();
 }
 eligible(players,now){return players.filter(p=>p.connected!==false&&p.alive!==false&&p.hidden==null&&(p.recoverUntil??0)<=now&&(p.protectedUntil??0)<=now&&(p.interactionSafeUntil??0)<=now);}
 // A player with the torch off who holds still is nearly invisible.
 sightRange(p){if(!p.flash&&(p.speed??0)<GHOST_RHYTHM.stillSpeed)return GHOST_RHYTHM.stillVision;return p.flash?MONSTER.vision+MONSTER.visionFlashBonus:MONSTER.vision;}
 inCone(p){const d=distance(this,p);if(d<=GHOST_RHYTHM.closeSense)return true;const dot=(-Math.sin(this.yaw)*(p.x-this.x)-Math.cos(this.yaw)*(p.z-this.z))/(d||1);return dot>=Math.cos(MONSTER.fov/2);}
 canNotice(p){return distance(this,p)<=this.sightRange(p)&&this.inCone(p)&&this.L.los(this.x,this.z,p.x,p.z);}
 canKeepSight(p){return distance(this,p)<=MONSTER.vision+MONSTER.visionFlashBonus&&this.L.los(this.x,this.z,p.x,p.z);}
 pickWaypoint(targets){
  if(targets.length&&this.rng()<GHOST_RHYTHM.scent){
   const t=targets[Math.floor(this.rng()*targets.length)],a=this.rng()*Math.PI*2,r=between(this.rng,GHOST_RHYTHM.scentOffset),c=this.L.center(this.L.openCellAt(t.x+Math.cos(a)*r,t.z+Math.sin(a)*r));
   return{x:c[0],z:c[1]};
  }
  return this.patrol[Math.floor(this.rng()*this.patrol.length)];
 }
 faceTowards(p){const dx=p.x-this.x,dz=p.z-this.z;if(dx||dz)this.yaw=Math.atan2(-dx,-dz);}
 update(dt,players,context){
  this.time=context.now/1000;
  if(['won','lost'].includes(context.phase)||!this.active){this.state=this.active?'idle':'grace';this.speed=0;this.anim='idle';return;}
  const targets=this.eligible(players,context.now);
  if(this.phaseUntil===null)this.startHunt();
  if(this.state==='rest'){this.speed=0;this.anim='idle';if(this.time>=this.phaseUntil)this.reappear(targets);return;}
  const held=this.targetId?targets.find(p=>p.id===this.targetId):null;
  if(this.state==='notice'){
   if(!held){this.state='wander';this.targetId=null;}
   else{this.speed=0;this.anim='scream';this.faceTowards(held);if(this.time<this.noticeUntil)return;this.state='chase';this.chaseUntil=this.time+GHOST_RHYTHM.chaseSeconds;this.lastSeenAt=this.time;this.lastKnown={x:held.x,z:held.z};this.path=null;}
  }
  let target=null;
  if(this.state==='chase'){
   if(!held||this.time>=this.chaseUntil){this.vanish(GHOST_RHYTHM.restAfterEscape);return;}
   if(this.canKeepSight(held)){this.lastSeenAt=this.time;this.lastKnown={x:held.x,z:held.z};target=held;}
   else if(this.time-this.lastSeenAt>=GHOST_RHYTHM.loseSightSeconds){this.state='investigate';this.searchUntil=this.time+GHOST_RHYTHM.searchSeconds;this.noise={...this.lastKnown,until:this.searchUntil};this.targetId=null;this.path=null;}
   else target=held;
  }
  if(this.state!=='chase'){
   if(this.time>=this.phaseUntil){this.vanish(GHOST_RHYTHM.rest);return;}
   const seen=targets.filter(p=>this.canNotice(p)).sort((a,b)=>distance(a,this)-distance(b,this))[0];
   if(seen){this.state='notice';this.targetId=seen.id;this.noticeUntil=this.time+GHOST_RHYTHM.noticeSeconds;this.speed=0;this.anim='scream';this.faceTowards(seen);return;}
   if(this.noise?.until>this.time){target=this.noise;this.state='investigate';}
   else{
    this.state='wander';
    if(!this.waypoint||distance(this,this.waypoint)<3){this.waypoint=this.pickWaypoint(targets);this.path=null;}
    target=this.waypoint;
   }
  }
  this.repath-=dt;if(this.repath<=0||!this.path){this.repath=.7;this.path=this.L.path(this.L.openCellAt(this.x,this.z),this.L.openCellAt(target.x,target.z))||[];this.pathI=1;}
  const next=distance(this,target)<14&&this.clearCorridor(target.x,target.z)?[target.x,target.z]:this.path[this.pathI]!=null?this.L.center(this.path[this.pathI]):null;
  this.speed=this.state==='chase'?MONSTER.chase:this.state==='wander'?MONSTER.wander:MONSTER.investigate;
  if(next){const dx=next[0]-this.x,dz=next[1]-this.z,d=Math.hypot(dx,dz),step=Math.min(d,this.speed*dt),p={x:this.x+dx/(d||1)*step,z:this.z+dz/(d||1)*step};this.L.collide(p,MONSTER.radius,true);this.x=p.x;this.z=p.z;this.yaw=Math.atan2(-dx,-dz);if(d<1)this.pathI++;}
  this.anim=this.state==='chase'?'run':'walk';
  if(this.state==='chase'&&target.id&&distance(this,target)<MONSTER.killRange&&this.L.los(this.x,this.z,target.x,target.z)){
   this.emit({type:'capture_requested',actorId:target.id,serial:++this.captureSerial});this.vanish(GHOST_RHYTHM.restAfterCapture);
  }
 }
 clearCorridor(x,z){const dx=x-this.x,dz=z-this.z,n=Math.ceil(Math.hypot(dx,dz)/.5);for(let i=1;i<=n;i++){const p={x:this.x+dx*i/n,z:this.z+dz*i/n},b={...p};this.L.collide(p,MONSTER.radius,true);if(Math.hypot(p.x-b.x,p.z-b.z)>.02)return false;}return true;}
 snapshot(){return{x:this.x,z:this.z,yaw:this.yaw,s:this.state,a:this.anim,v:this.speed,t:this.targetId,w:0};}
}
