// Eight-player authority regression. Every position change below is an explicit
// fixture; full controller/collision routes are tested separately by NightDriver.
import { VIEW } from '../src/quest.js';
import { NIGHT1_STALLS } from '../src/night1-rules.js';
export async function partyToCall(d){
 const g=d.g,q=g.quest;
 const place=p=>{d.metrics.teleports.push({x:p.x,z:p.z,stage:q.stage});Object.assign(g.me,{x:p.x,z:p.z,vx:0,vz:0});Object.assign(g.local,{x:p.x,z:p.z});g.me.groundY=g.me.camY=g.level.heightAt(p.x,p.z);};
 place(VIEW);d.step();await d.idle(22);
 place({...NIGHT1_STALLS[0],x:NIGHT1_STALLS[0].x+1.5});d.step();await d.idle(50);
 for(let id=0;id<3;id++){place({...q.clues[id],x:q.clues[id].x+1});await d.act('clue',id,q.clues[id]);}
 place({...NIGHT1_STALLS[0],x:NIGHT1_STALLS[0].x+1.5});await d.act('lantern',0,NIGHT1_STALLS[0]);
 place({...q.riverFront(),x:q.riverFront().x-1});await d.act('light',0,q.riverFront());
 if(q.stage!=='call')throw Error('Party fixture did not reach call');
 return {mode:q.mode,stage:q.stage,metrics:d.metrics,aiMeters:d.aiMeters,aiStates:[...d.aiStates]};
}
export async function partyEnd(d){
 const g=d.g,q=g.quest,before=q.breaths(g.myId),wrong=q.options.findIndex(v=>v!==q.vong);
 g.request({k:'name',pick:wrong});if(q.breaths(g.myId)!==before-1)throw Error('Wrong name did not lose exactly one');
 await d.idle(1.2);if(!g.naming)throw Error('Naming did not reopen');g.hideNaming();
 g.request({k:'name',pick:q.options.indexOf(q.vong)});await d.idle(9);
 return {mode:q.mode,stage:q.stage,finished:g.finished,metrics:d.metrics,aiMeters:d.aiMeters,aiStates:[...d.aiStates],fixture:true,wrongNameOneBreath:true};
}
