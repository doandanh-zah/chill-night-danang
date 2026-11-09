import { MONSTER } from './config.js';
import { night1PursuerActive, inNight1SafeZone, night1Mode } from './night1-rules.js';
import { SAJA_AT } from './quest.js';

// Night 1's fictional keeper of names. Host only: navigation/collision run even offscreen.
export class MonsterAI {
 constructor(level,rng) { this.L=level; this.rng=rng; this.x=SAJA_AT.x; this.z=SAJA_AT.z; this.yaw=0; this.state='dormant'; this.anim='idle'; this.speed=0; this.events=[]; this.targetId=null; this.path=null; this.repath=0; this.retreatUntil=0; this.time=0; this.warps=0; this.patrolIndex=0; this.patrol=[{x:462,z:480},{x:462,z:360},{x:420,z:380},{x:450,z:500},{...SAJA_AT}]; }
 get active(){return this.state!=='dormant';}
 emit(e){this.events.push(e);}
 takeEvents(){const es=this.events;this.events=[];return es;}
 hear(x,z,r,ctx){if(this.active&&Math.hypot(x-this.x,z-this.z)<=r&&!inNight1SafeZone({x,z}))this.noise={x,z,until:this.time+8};}
 retreat(){this.retreatUntil=this.time+5;this.path=null;this.targetId=null;}
 update(dt,players,ctx){
  this.time=ctx.elapsed;
  const dark=['dark','seek','lantern','call'].includes(ctx.stage);
  if(!dark){this.state='dormant';this.anim='idle';return;}
  if(!night1PursuerActive(ctx)||this.time<this.retreatUntil){this.state='watch';this.speed=0;this.anim='idle';return;}
  const targets=players.filter(p=>p.alive&&!p.escaped&&p.hidden==null&&!inNight1SafeZone(p)&&!(p.faintUntil>ctx.elapsed));
  let target=targets.filter(p=>ctx.stage==='call'||(Math.hypot(p.x-this.x,p.z-this.z)<(p.flash?32:22)&&this.L.los(this.x,this.z,p.x,p.z))).sort((a,b)=>Math.hypot(a.x-this.x,a.z-this.z)-Math.hypot(b.x-this.x,b.z-this.z))[0];
  if(!target&&this.noise?.until>this.time) target=this.noise;
  const wandering=!target;
  if(!target){target=this.patrol[this.patrolIndex];if(Math.hypot(this.x-target.x,this.z-target.z)<3){this.patrolIndex=(this.patrolIndex+1)%this.patrol.length;target=this.patrol[this.patrolIndex];this.path=null;}}
  this.state=wandering?'wander':target.id?'chase':'investigate';this.targetId=target.id??null;
  this.repath-=dt;
  if(this.repath<=0||!this.path){this.repath=.7;this.path=this.L.path(this.L.openCellAt(this.x,this.z),this.L.openCellAt(target.x,target.z))||[];this.pathI=1;}
  let next=Math.hypot(this.x-target.x,this.z-target.z)<14&&this.clearCorridor(target.x,target.z)?[target.x,target.z]:this.path[this.pathI]!=null?this.L.center(this.path[this.pathI]):null;
  if(next&&this.path[this.pathI+1]!=null){const n=this.L.center(this.path[this.pathI+1]);if(this.clearCorridor(...n)){this.pathI++;next=n;}}
  this.speed=(this.state==='chase'?4.5:this.state==='wander'?2.1:3)*night1Mode(ctx.mode).pursuerSpeedScale;
  if(next){const dx=next[0]-this.x,dz=next[1]-this.z,d=Math.hypot(dx,dz),step=Math.min(d,this.speed*dt);const pos={x:this.x+dx/(d||1)*step,z:this.z+dz/(d||1)*step};this.L.collide(pos,MONSTER.radius,true);
   if(!inNight1SafeZone(pos)){this.x=pos.x;this.z=pos.z;}this.yaw=Math.atan2(-dx,-dz);if(d<1)this.pathI++;}
  this.anim=this.state==='chase'?'run':'walk';
  if(target.id&&Math.hypot(this.x-target.x,this.z-target.z)<MONSTER.killRange&&this.L.los(this.x,this.z,target.x,target.z)){this.emit({type:'faint',id:target.id});this.retreat();}
 }
 clearCorridor(x,z){const dx=x-this.x,dz=z-this.z,d=Math.hypot(dx,dz),steps=Math.ceil(d/.5);for(let i=1;i<=steps;i++){const p={x:this.x+dx*i/steps,z:this.z+dz*i/steps},before={...p};this.L.collide(p,MONSTER.radius,true);if(Math.hypot(p.x-before.x,p.z-before.z)>.02||inNight1SafeZone(p))return false;}return true;}
 snapshot(){return {x:this.x,z:this.z,yaw:this.yaw,s:this.state,a:this.anim,v:this.speed,t:this.targetId,w:this.warps};}
}
