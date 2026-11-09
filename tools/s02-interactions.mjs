// Explicit state/position/time fixtures. Exercises runtime gaze, faint, naming,
// timeout, replay, touch controls and snapshot repair; not a route/difficulty proof.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});
const url=process.env.DANANG_URL||'http://127.0.0.1:5202',report={kind:'runtime-interaction-fixtures',fixtures:['initial dark event','actor positions','late night timeout','call setup'],runs:[],errors:[]};await mkdir('docs/web-demo/s02-evidence',{recursive:true});
try{for(const touch of [false,true]){
 const mode=touch?'horror':'casual',c=await browser.newContext({viewport:touch?{width:844,height:390}:{width:1000,height:700},hasTouch:touch,isMobile:touch}),p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));
 await p.addInitScript(({mode})=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,mode}));},{mode});
 await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await p.goto(url);await p.waitForSelector('#title.show',{timeout:120000});await p.click('#btn-solo');await p.waitForFunction(()=>__cnd?.game?.started,null,{timeout:120000});
 const checks=await p.evaluate(async()=>{
  const {NightDriver}=await import('/tools/s02-driver.js'),g=__cnd.game,d=new NightDriver(g),q=g.quest,checks={};window.driver=d;
  g.hostEvent({k:'q',a:'dark',by:null,at:g.elapsed});
  // Stare at the actual time-dependent ghost head; input remains controlled.
  const egg=q.eggAt(0,g.elapsed),L=g.level;let pos;
  for(let i=0;i<16;i++){const a=i*Math.PI/8,p={x:egg.x+Math.sin(a)*7,z:egg.z+Math.cos(a)*7},before={...p};L.collide(p,.3);if(Math.hypot(p.x-before.x,p.z-before.z)<.01&&L.los(p.x,p.z,egg.x,egg.z)){pos=p;break;}}
  if(!pos)throw Error('No clear stare fixture');Object.assign(g.me,pos);Object.assign(g.local,pos);g.me.groundY=g.me.camY=L.heightAt(pos.x,pos.z);
  const need=q.mode==='casual'?3:2;
  const look=()=>{const e=q.eggAt(0,g.elapsed),dx=e.x-g.me.x,dz=e.z-g.me.z;g.me.yaw=Math.atan2(-dx,-dz);g.me.pitch=Math.atan2((L.heightAt(e.x,e.z)+1.74)-(g.me.camY+g.me.eye),Math.hypot(dx,dz));};
  for(let t=0;t<need-.1;t+=.05){look();d.step();}
  checks.noEarlyLoss=q.breaths(g.myId)===3;for(let i=0;i<5;i++){look();d.step();}checks.gazeCostsOne=q.breaths(g.myId)===2;
  for(let i=0;i<20;i++){look();d.step();}checks.gazeCooldown=q.breaths(g.myId)===2;
  g.me.yaw+=Math.PI;d.input.enabled=false;for(let i=0;i<100;i++)d.step();d.input.enabled=true;
  // Correctly positioned, holder-only call. Wrong name removes precisely one.
  q.stage='call';q.items.lantern.holder=g.myId;q.items.lantern.lit=true;
  const river=q.riverFront();Object.assign(g.me,river);Object.assign(g.local,river);g.me.pitch=0;
  const wrong=q.options.findIndex(v=>v!==q.vong),right=q.options.indexOf(q.vong);g.openNaming();g.hideNaming();g.request({k:'name',pick:wrong});checks.wrongCostsOne=q.breaths(g.myId)===1;
  await d.idle(1.2);checks.namingReopens=g.naming;g.hideNaming();g.request({k:'name',pick:wrong});await d.idle(2);checks.faintRefills=q.breaths(g.myId)===3;checks.faintNotElimination=g.local.alive&&!g.local.escaped;checks.safeWake=Math.hypot(g.me.x-451.5,g.me.z-549.6)<9||Math.hypot(g.me.x-453.5,g.me.z-437.6)<9||Math.hypot(g.me.x-453.5,g.me.z-325.6)<9;
  checks.carrierRetained=q.holderOf('lantern')===g.myId;
  // Caught jump budget is enforced by the runtime, not a direct kill event.
  Object.assign(g.me,{x:462,z:520});Object.assign(g.local,{x:462,z:520});q.stage='seek';
  const lunges=[];for(let i=0;i<3;i++){g.hostFaint(g.local,true);lunges.push(q.wakes[g.myId].lunge);await d.idle(2);Object.assign(g.me,{x:462,z:520});Object.assign(g.local,{x:462,z:520});}
  checks.jumpBudget=JSON.stringify(lunges)===JSON.stringify(q.mode==='casual'?[false,false,false]:[true,true,false]);
  // Timeout uses the selected mode deadline and reaches a real result panel.
  q.dreamAt=0;q.stage='seek';g.elapsed=(q.mode==='casual'?1800:1320)+1;d.step();checks.timeout=g.finished;
  d.restore();return checks;
 });
 console.log(mode,checks);
 for(const [key,ok] of Object.entries(checks))assert(ok,`${mode}: ${key}`);
 await p.waitForSelector('#end.show');await p.click('#btn-again');await p.waitForFunction(()=>__cnd.game?.started&&__cnd.game.quest.stage==='prologue',null,{timeout:120000});
 const replay=await p.evaluate(()=>({stage:__cnd.game.quest.stage,alive:__cnd.game.local.alive,breaths:__cnd.game.quest.breaths(__cnd.game.myId),naming:__cnd.game.naming||false,stalls:__cnd.game.world.group.getObjectByName('night1-safe-stalls')?.children.length,hasLegacy:['rented-house-door','wet-bag','old-ferry-landing','hairpin'].some(name=>__cnd.game.world.group.getObjectByName(name))}));
 assert.equal(replay.breaths,3);assert.equal(replay.naming,false);assert.equal(replay.hasLegacy,false);
 if(touch){await p.locator('[data-act="sprint"]').dispatchEvent('touchstart',{touches:[{identifier:1,clientX:700,clientY:200}],changedTouches:[{identifier:1,clientX:700,clientY:200}]});await p.locator('[data-act="sprint"]').dispatchEvent('touchend',{touches:[],changedTouches:[{identifier:1,clientX:700,clientY:200}]});await p.locator('#btn-map').tap();await p.locator('#route-panel').waitFor({state:'visible',timeout:5000});await p.locator('#btn-journal').tap();await p.locator('#journal').waitFor({state:'visible',timeout:5000});}

 await p.locator('#journal').evaluate(el=>el.classList.add('hidden'));
 const choices=await p.evaluate(()=>{const g=__cnd.game,q=g.quest;g.journalOpen=false;q.stage='call';q.dreamAt=g.elapsed;q.items.lantern.holder=g.myId;q.items.lantern.lit=true;const p=q.riverFront();Object.assign(g.me,{x:p.x-1,z:p.z,vx:0,vz:0});Object.assign(g.local,{x:p.x-1,z:p.z});g.me.groundY=g.me.camY=g.level.heightAt(p.x,p.z);g.openNaming();return{right:q.options.indexOf(q.vong),wrong:q.options.findIndex(v=>v!==q.vong)};});
 await p.locator('#night-naming').waitFor({state:'visible'});
 if(touch)await p.locator('#night-naming button').nth(choices.wrong).tap();else await p.keyboard.press(String(choices.wrong+1));
 await p.waitForFunction(()=>__cnd.game.quest.breaths(__cnd.game.myId)===2);
 await p.locator('#night-naming').waitFor({state:'visible',timeout:5000});
 if(touch)await p.locator('#night-naming button').nth(choices.right).tap();else await p.locator('#night-naming button').nth(choices.right).click();
 await p.waitForFunction(()=>__cnd.game.quest.stage==='dawn');checks.realNameButtons=true;checks.numberKeys=!touch;
 await p.screenshot({path:`docs/web-demo/s02-evidence/${mode}-${touch?'touch':'desktop'}-name-choice.png`});report.runs.push({mode,touch,checks,replay});await c.close();
}assert.deepEqual(report.errors,[]);}catch(e){report.failure=e.stack;console.error(e);}finally{await writeFile('docs/web-demo/s02-evidence/interactions.json',JSON.stringify(report,null,2));await browser.close();}console.log(JSON.stringify(report,null,2));if(report.failure)process.exitCode=1;
