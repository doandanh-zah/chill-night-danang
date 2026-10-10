// Host-policy tests on a real seeded level, with sight/movement controlled to
// isolate timing. Map pathfinding, collisions and physical chases are separate B tests.
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {MonsterAI} from '../src/monsterAI.js';
import {generateLevel} from '../src/level.js';
import {MONSTER} from '../src/config.js';
import {mulberry32} from '../src/rng.js';
const level=generateLevel(42), [x,z]=level.center(level.spawnCell);
const L=Object.create(level);L.los=()=>true;
const cases=[];
for(const playerCount of [1,8])for(const power of [false,true]){
 const rng=mulberry32(42),ai=new MonsterAI(L,rng);
 ai.x=x;ai.z=z-10;ai.yaw=0;ai.setState('wander');ai.move=()=>{};
 const ctx={fuses:power?6:2,power,playerCount,elapsed:60};
 const p={id:'a',x,z,alive:true,escaped:false,hidden:null,flash:true,crouch:false};
 const tick=()=>ai.update(0.05,[p],ctx);
 tick();assert.equal(ai.state,'alert');assert.equal(ai.targetId,'a');
 for(let i=0;i<29;i++)tick();
 assert.equal(ai.state,'alert','No immediate chase before warning ends');
 for(let i=0;i<4;i++)tick();assert.equal(ai.state,'chase');
 const cap=power?MONSTER.huntChaseSeconds:MONSTER.chaseSeconds;
 for(let i=0;i<Math.ceil(cap/0.05)+2;i++)tick();
 assert.equal(ai.state,'retreat','Visible target cannot cause an endless chase');
 assert.equal(ai.targetId,null);
 const recovery=ai.recoveryUntil-ai.time;
 assert(recovery>=(power?18:32)-0.2);
 const warps=ai.warps;
 for(let i=0;i<100;i++){ai.hear(x,z,10000,ctx,0);ai.contactT=999;tick();assert.equal(ai.state,'retreat');}
 assert.equal(ai.warps,warps,'Director cannot interrupt recovery');
 ai.time=ai.recoveryUntil+0.1;tick();tick();assert.equal(ai.state,'alert','Threat can return after the break');
 // Losing line of sight ends the chase and its targeted soundtrack state.
 ai.setState('chase');ai.lastSeenT=ai.time-MONSTER.trackSeconds-0.1;L.los=()=>false;tick();assert.equal(ai.state,'retreat');L.los=()=>true;
 // Catching somebody also grants surviving teammates a break.
 ai.kill('a',null);ai.update(3.6,[p],ctx);assert.equal(ai.state,'retreat');
 cases.push({playerCount,power,warningSeconds:MONSTER.alertSeconds,chaseCapSeconds:cap,recoverySeconds:+recovery.toFixed(2)});
}
await mkdir('raw/verification',{recursive:true});await writeFile('raw/verification/encounter-policy.json',JSON.stringify({cases,pass:true},null,2));
console.log('PASS warning, chase caps, recovery, noise/director suppression, reacquisition and post-kill recovery',JSON.stringify(cases));
