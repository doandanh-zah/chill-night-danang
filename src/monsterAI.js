import {MONSTER,GRACE_SECONDS} from './config.js';
// Traditional active pursuit. Logic is independent of rendering/culling and any
// inventory, conversation, cooking or altar milestone.
export class MonsterAI{
 constructor(level,rng,{anchors={}}={}){
  this.L=level;this.rng=rng;this.events=[];this.time=0;this.state='grace';this.anim='idle';this.speed=0;this.yaw=0;this.targetId=null;this.repath=0;this.path=null;this.patrolIndex=0;this.captureSerial=0;this.retreatUntil=0;this.warps=0;
  const spawn=level.center(level.spawnCell);
  this.patrol=[...(anchors.shops||[]),...(anchors.kitchenSites||[]),...(anchors.altar?[anchors.altar]:[])].map(a=>a.approach??a).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
  if(!this.patrol.length){const p=level.center(level.openCellAt(spawn[0]+35,spawn[1]+35));this.patrol=[{x:p[0],z:p[1]}];}
  const candidates=this.patrol.filter(a=>Math.hypot(a.x-spawn[0],a.z-spawn[1])>=35);
  const p=[...(candidates.length?candidates:this.patrol)].sort((a,b)=>Math.hypot(a.x-spawn[0],a.z-spawn[1])-Math.hypot(b.x-spawn[0],b.z-spawn[1]))[0];this.x=p.x;this.z=p.z;
 }
 get active(){return this.time>=GRACE_SECONDS;}
 emit(e){this.events.push(e);}
 takeEvents(){return this.events.splice(0);}
 hear(x,z,r,context){if(this.active&&Number.isFinite(x)&&Number.isFinite(z)&&r>0&&Math.hypot(x-this.x,z-this.z)<=r)this.noise={x,z,until:this.time+8};}
 retreat(){this.retreatUntil=this.time+3;this.path=null;}
 update(dt,players,context){
  this.time=context.now/1000;
  if(['won','lost'].includes(context.phase)||!this.active){this.state=this.active?'idle':'grace';this.speed=0;this.anim='idle';return;}
  const targets=players.filter(p=>p.connected!==false&&p.alive!==false&&p.hidden==null&&(p.recoverUntil??0)<=context.now&&(p.protectedUntil??0)<=context.now&&(p.interactionSafeUntil??0)<=context.now);
  let target=targets.filter(p=>Math.hypot(p.x-this.x,p.z-this.z)<(p.flash?MONSTER.vision+MONSTER.visionFlashBonus:MONSTER.vision)&&this.L.los(this.x,this.z,p.x,p.z)).sort((a,b)=>Math.hypot(a.x-this.x,a.z-this.z)-Math.hypot(b.x-this.x,b.z-this.z))[0];
  if(!target&&this.noise?.until>this.time)target=this.noise;
  const wander=!target;if(!target){target=this.patrol[this.patrolIndex];if(Math.hypot(this.x-target.x,this.z-target.z)<3){this.patrolIndex=(this.patrolIndex+1)%this.patrol.length;target=this.patrol[this.patrolIndex];this.path=null;}}
  this.state=wander?'wander':target.id?'chase':'investigate';this.targetId=target.id??null;
  if(this.time<this.retreatUntil){this.speed=0;this.anim='idle';return;}
  this.repath-=dt;if(this.repath<=0||!this.path){this.repath=.7;this.path=this.L.path(this.L.openCellAt(this.x,this.z),this.L.openCellAt(target.x,target.z))||[];this.pathI=1;}
  const next=Math.hypot(this.x-target.x,this.z-target.z)<14&&this.clearCorridor(target.x,target.z)?[target.x,target.z]:this.path[this.pathI]!=null?this.L.center(this.path[this.pathI]):null;
  this.speed=this.state==='chase'?MONSTER.chase:this.state==='wander'?MONSTER.wander:MONSTER.investigate;
  if(next){const dx=next[0]-this.x,dz=next[1]-this.z,d=Math.hypot(dx,dz),step=Math.min(d,this.speed*dt),p={x:this.x+dx/(d||1)*step,z:this.z+dz/(d||1)*step};this.L.collide(p,MONSTER.radius,true);this.x=p.x;this.z=p.z;this.yaw=Math.atan2(-dx,-dz);if(d<1)this.pathI++;}
  this.anim=this.state==='chase'?'run':'walk';
  if(target.id&&Math.hypot(this.x-target.x,this.z-target.z)<MONSTER.killRange&&this.L.los(this.x,this.z,target.x,target.z)){
   this.emit({type:'capture_requested',actorId:target.id,serial:++this.captureSerial});this.retreat();
  }
 }
 clearCorridor(x,z){const dx=x-this.x,dz=z-this.z,n=Math.ceil(Math.hypot(dx,dz)/.5);for(let i=1;i<=n;i++){const p={x:this.x+dx*i/n,z:this.z+dz*i/n},b={...p};this.L.collide(p,MONSTER.radius,true);if(Math.hypot(p.x-b.x,p.z-b.z)>.02)return false;}return true;}
 snapshot(){return{x:this.x,z:this.z,yaw:this.yaw,s:this.state,a:this.anim,v:this.speed,t:this.targetId,w:0};}
}
