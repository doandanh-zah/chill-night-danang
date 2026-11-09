import {Driver} from './verify-gameplay-driver.js';
import {VIEW} from '../src/quest.js';
import {NIGHT1_STALLS} from '../src/night1-rules.js';
export class NightDriver extends Driver {
 constructor(g){super(g,{freezeGhost:false,dt:.05});Object.assign(this.input,{enabled:true,keys:new Set(),edges:new Set(),releaseLock(){},requestLock(){}});this.input.sprint=true;this.aiMeters=0;this.aiStates=new Set();this.faintEvents=0;}
 step(actions={}){const ai=this.g.ai,old=ai?{x:ai.x,z:ai.z}:null;super.step(actions);if(ai&&old){this.aiMeters=(this.aiMeters||0)+Math.hypot(ai.x-old.x,ai.z-old.z);this.aiStates?.add(ai.state);}}
 async walk(target,radius,label,maxSeconds=500){
  const g=this.g,field=this.route(target);let stuck=0,lastX=g.me.x,lastZ=g.me.z;
  for(let t=0;t<maxSeconds;t+=this.dt){
   const d=Math.hypot(g.me.x-target.x,g.me.z-target.z);if(d<=radius){this.input.move={x:0,y:0};this.input.sprint=false;for(let i=0;i<8;i++)this.step();return this.note(label,{metres:Math.round(this.metrics.walked),at:g.elapsed});}
   const p=d<3?target:this.aim(field,target,1),want=Math.atan2(-(p.x-g.me.x),-(p.z-g.me.z));g.me.yaw=d>3?this.clearHeading(g.me.x,g.me.z,want,.32):want;
   this.input.move={x:0,y:-1};this.input.sprint=true;this.step();
   if(g.finished)throw Error(label+': round ended');
   if(this.metrics.steps%80===0){const moved=Math.hypot(g.me.x-lastX,g.me.z-lastZ);stuck=moved<.2?stuck+1:0;lastX=g.me.x;lastZ=g.me.z;if(stuck>6)throw Error(`${label}: stuck ${g.me.x},${g.me.z}, d=${d}`);await new Promise(r=>setTimeout(r,0));}
  }throw Error(`${label}: timeout stage=${g.quest.stage},pos=${g.me.x},${g.me.z}`);
 }
 async act(kind,id,target){
  const g=this.g;this.input.move={x:0,y:0};this.input.sprint=false;
  if(target)g.me.yaw=Math.atan2(-(target.x-g.me.x),-(target.z-g.me.z));
  g.interactTarget=g.findInteractTarget();if(g.interactTarget?.kind!==kind||(id!=null&&g.interactTarget.id!==id))throw Error(`Expected ${kind}:${id}, got ${JSON.stringify(g.interactTarget)} at ${g.me.x},${g.me.z}`);
  this.input.interactHeld=true;this.step({interact:true});for(let i=0;i<65;i++)this.step();this.input.interactHeld=false;this.step();await new Promise(r=>setTimeout(r,0));
 }
 async round(){
  const g=this.g,q=g.quest;await this.walk(VIEW,7,'view');if(q.showAt<0)throw Error('show missing');await this.idle(22);
  await this.walk(NIGHT1_STALLS[0],3,'coba');if(q.stage!=='seek')throw Error('stall stage '+q.stage);
  for(let id=0;id<3;id++){await this.walk(q.clues[id],1.6,'clue '+id);await this.act('clue',id,q.clues[id]);}
  await this.walk(NIGHT1_STALLS[0],3,'lantern');await this.act('lantern',0,NIGHT1_STALLS[0]);
  await this.walk(q.riverFront(),2,'river');await this.act('light',0,q.riverFront());if(q.stage!=='call')throw Error('call stage '+q.stage);
  await this.act('name',0,q.riverFront());if(!g.naming)throw Error('name dialog missing');
  g.hideNaming();g.request({k:'name',pick:q.options.indexOf(q.vong)});if(q.stage!=='dawn')throw Error('dawn missing');await this.idle(9);
  return {mode:q.mode,stage:q.stage,finished:g.finished,elapsed:g.elapsed,metrics:this.metrics,log:this.log,aiMeters:this.aiMeters,aiStates:[...this.aiStates],wakes:Object.keys(q.wakes).length};
 }
}
