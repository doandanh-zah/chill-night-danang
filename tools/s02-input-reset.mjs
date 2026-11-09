import assert from 'node:assert/strict';
const controls=Array.from({length:4},()=>({classes:new Set(['down']),classList:{remove(name){this.owner.classes.delete(name);}}}));
for(const c of controls)c.classList.owner=c;
const sprint={classes:new Set(['on']),classList:{remove(name){sprint.classes.delete(name);}}};
const joy={style:{display:'block'}},knob={style:{transform:'translate(22px,-11px)'}};
globalThis.matchMedia=()=>({matches:false});globalThis.window={};globalThis.addEventListener=()=>{};
globalThis.document={addEventListener(){},getElementById:id=>id==='joy'?joy:knob,querySelector:()=>sprint,querySelectorAll:()=>controls};
const {Input}=await import('../src/input.js');
const input=new Input({});
for(let round=0;round<3;round++){
 input.edges=new Set(['T:interact','Tap','KeyF','T:menu']);input.lookDX=1.5;input.lookDY=-.8;
 input.touchHeld=new Set(['interact','breath']);input.touchSprint=true;Object.assign(input.joy,{x:.9,y:-1,id:42});input.lookTouch={id:43};
 for(const c of controls)c.classes.add('down');sprint.classes.add('on');
 input.resetTouchState();
 assert.deepEqual(input.takeLook(),[0,0],'Pause/replay cannot consume stale camera motion');
 assert(Object.values(input.takeActions()).every(x=>!x),'Pause/replay cannot consume queued touch/action edges');
 assert.deepEqual(input.move,{x:0,y:0});assert.equal(input.sprint,false);assert.equal(input.interactHeld,false);assert.equal(input.holdBreath,false);
 assert(controls.every(c=>!c.classes.has('down')));assert(!sprint.classes.has('on'));assert.equal(joy.style.display,'none');
 // Reset does not disable future input: fresh edge/look are consumed once.
 input.edges.add('T:interact');input.lookDX=.25;assert(input.takeActions().interact);assert(!input.takeActions().interact);assert.deepEqual(input.takeLook(),[.25,0]);
}
console.log(JSON.stringify({resetRounds:3,noStaleLook:true,noStaleActions:true,noHeldMovement:true,buttonVisualsCleared:true,freshInputWorks:true},null,2));
