import assert from 'node:assert/strict';
import {generateLevel} from '../src/level.js';
import {QuestState,VIEW,STAGES,CLUE_KINDS} from '../src/quest.js';
import {NIGHT1_STALLS,night1TimedOut} from '../src/night1-rules.js';
import {MonsterAI} from '../src/monsterAI.js';
import {keepBackEgg} from '../src/web-demo/gameplay/egg-display.js';
import {validMessage} from '../src/web-demo/network/protocol.js';
import {mulberry32} from '../src/rng.js';
const report={seeds:[],modes:[]};
for(const mode of ['casual','horror'])for(const seed of [1,42,48271,987654]){
 const L=generateLevel(seed),q=new QuestState(L,8,mode,seed),client=new QuestState(L,8,mode,seed);
 assert.deepEqual(q.snapshot(),client.snapshot());assert.deepEqual(STAGES,['prologue','dark','seek','lantern','call','dawn']);assert.equal(q.breaths('A'),3);
 const paths=L.bfs(L.spawnCell);
 for(const p of [VIEW,...NIGHT1_STALLS,...q.clues,q.riverFront()])assert(paths[L.openCellAt(p.x,p.z)]>=0,'Reachable Night 1 site');
 const actor=(p,id='A')=>({id,...p,alive:true,escaped:false,hidden:null,riding:null});
 let serial=0;const apply=ev=>{assert(ev);ev.eid='test:'+ ++serial;assert(q.apply(ev));assert(client.apply(ev));assert(!q.apply(ev),'duplicate event is inert');assert.deepEqual(client.snapshot(),q.snapshot());};
 assert.equal(q.showDue([],74),null);apply(q.showDue([actor(VIEW)],5));assert.equal(q.darkDue(25.9),null);apply(q.darkDue(26));apply(q.stallReached([actor(NIGHT1_STALLS[0])]));
 assert.equal(q.validate({k:'clue',id:999},actor(q.clues[0]),30),null);
 for(let id=0;id<3;id++){assert.equal(q.validate({k:'clue',id},actor({x:0,z:0}),30),null);apply(q.validate({k:'clue',id},actor(q.clues[id]),30));assert.equal(q.validate({k:'clue',id},actor(q.clues[id]),31),null);}
 assert.equal(q.stage,'lantern');apply(q.validate({k:'lantern'},actor(NIGHT1_STALLS[0]),40));
 assert.equal(q.validate({k:'light'},actor(q.riverFront(),'B'),41),null);apply(q.validate({k:'light'},actor(q.riverFront()),41));assert.equal(q.stage,'call');
 const wrong=q.options.findIndex(v=>v!==q.vong),right=q.options.indexOf(q.vong);
 for(let i=0;i<3;i++){apply(q.validate({k:'name',pick:wrong},actor(q.riverFront()),43+i*2));assert.equal(q.breaths('A'),2-i);assert.equal(q.validate({k:'name',pick:wrong},actor(q.riverFront()),43+i*2+.1),null,'Spam rate limit');}
 assert.equal(q.breaths('A'),0);apply({a:'faint',by:'A',at:48,x:451.5,z:549.6,wakeAfter:.9,jumpscaresLeft:0});assert.equal(q.breaths('A'),3);assert.equal(q.validate({k:'name',pick:right},actor(q.riverFront()),48.2),null,'No actions during faint');
 apply(q.validate({k:'name',pick:right},actor(q.riverFront()),50));assert.equal(q.stage,'dawn');assert.equal(q.holderOf('lantern'),null);
 const repaired=new QuestState(L,8,mode,seed);repaired.restore(q.snapshot());assert.deepEqual(repaired.snapshot(),q.snapshot());
 const timed=new QuestState(L,1,mode,seed);timed.apply({a:'dark',at:100});assert(night1TimedOut({stage:timed.stage,dreamAt:100,elapsed:100+(mode==='casual'?1800:1320)+1,mode}));
 const drop=new QuestState(L,2,mode,seed);drop.stage='lantern';drop.items.lantern.holder='A';const ev=drop.dropsFor('A',470,480)[0];assert(drop.apply(ev));assert(drop.items.lantern.ground);assert(drop.apply(drop.validate({k:'take',item:'lantern'},actor({x:470,z:480},'B'),30)));assert.equal(drop.holderOf('lantern'),'B');
 report.seeds.push({mode,seed,soul:q.vongId,kinds:q.clues.map(c=>CLUE_KINDS[c.kind])});
}
// Active AI, genuine LOS/movement/catch plus safe-zone protection (not frozen).
{
 const L=generateLevel(48271),ai=new MonsterAI(L,mulberry32(5));ai.x=462;ai.z=510;
 const target={id:'A',x:462,z:520,alive:true,escaped:false,hidden:null,flash:true};
 const ctx={stage:'call',mode:'horror',dreamAt:0,elapsed:1};let caught=false,moved=0;
 for(let i=0;i<200;i++){const ox=ai.x,oz=ai.z;ai.update(.05,[target],{...ctx,elapsed:1+i*.05});moved+=Math.hypot(ai.x-ox,ai.z-oz);if(ai.takeEvents().some(e=>e.type==='faint')){caught=true;break;}}
 assert(moved>1,'AI actually moves');assert(caught,'AI actually catches');
 for(let i=0;i<200;i++){ai.update(.05,[{...target,...NIGHT1_STALLS[0]}],{...ctx,elapsed:20+i*.05});assert(!ai.takeEvents().some(e=>e.type==='faint'),'Safe stall never catches');}
 report.activeAI={moved,caught};
}
{
 const player={alive:true,x:0,z:0};
 const back=keepBackEgg(null,{x:0,z:0},[player],.05);
 assert(Math.abs(Math.hypot(back.x,back.z)-3.6)<1e-9);
 assert(Math.abs(keepBackEgg({x:0,z:0},{x:1,z:0},[],.05).x-.08)<1e-9);
 assert(Math.abs(keepBackEgg({x:-3.6,z:0},{x:0,z:0},[{...player,x:.1}],.1).x+3.5)<1e-9);
 const q=new QuestState(generateLevel(48271),8,'horror',48271);
 for(let i=0;i<2000;i++)q.apply({a:'money',value:1,eid:'long-night:'+i});
 assert(q.eventIds.size<=256);assert(validMessage({t:'snap',q:q.snapshot()}),'Long night snapshots fit the real transport budget');
 report.longNightSnapshotBytes=JSON.stringify(q.snapshot()).length;report.eggDisplay=true;
}
console.log(JSON.stringify(report,null,2));
