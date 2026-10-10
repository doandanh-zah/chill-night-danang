import { installIceFixture } from './verify-gameplay-ice-fixture.mjs';
// Real PeerJS, three contexts. Controlled load delays force early/late ready
// packets. Deaths are authoritative host events; jumpscare completes normally.
// Continuous 3D render is disabled to keep three worlds cheap; screenshots use
// the real renderNow path. This is not physical-device or FPS evidence.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.DANANG_CHROMIUM?{executablePath:process.env.DANANG_CHROMIUM}:{})});
const url=process.env.DANANG_URL||'http://127.0.0.1:5204';
const opened=[];
const report={url,contexts:3,physicalDevices:false,renderMode:'logic ticks + manual real screenshots; no FPS claim',rounds:[],errors:[]};
await mkdir('raw/verification',{recursive:true});
async function tab(name,touch,delay){
 const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:touch,isMobile:touch});
 opened.push({name,p});
 await installIceFixture(p);
 await p.addInitScript(()=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',vol:0,ambVol:0}));Element.prototype.requestFullscreen=()=>new Promise(()=>{});});
 await p.route('**/src/main.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('await new Promise((r) => setTimeout(r, 30));',`await new Promise(r => { window.__releaseLoad = r; setTimeout(() => { if (!window.__holdLoad) r(); }, window.__loadDelay ?? ${delay}); });`).replace('  renderer.compile(scene, camera);','').replace('  step(true);\n}\nconst ticker','  step(false);\n}\nconst ticker')+'\nwindow.__roundTest={get net(){return net},get roster(){return roster},get round(){return round},get ready(){return [...readySet]},stopBackdrop:stopAttract};\n'});});
 await p.route('**/src/rng.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('return (Math.random() * 0xffffffff) >>> 0;','return 42;')});});
 p.on('pageerror',e=>report.errors.push(name+': '+e.message));
 await p.goto(url);await p.waitForSelector('#title.show',{timeout:90000});await p.evaluate(()=>__roundTest.stopBackdrop());await p.fill('#name',name);return p;
}
const waitAll=(pages,fn,arg,timeout=40000)=>Promise.all(pages.map(p=>p.waitForFunction(fn,arg,{timeout})));
async function kill(host,p){const id=await p.evaluate(()=>__cnd.game.myId);await host.evaluate(id=>__cnd.game.hostEvent({k:'kill',id}),id);}
async function finish(host,pages){await host.evaluate(()=>{const g=__cnd.game;for(const id of g.players.keys())g.hostEvent({k:'kill',id});});await Promise.all(pages.map(p=>p.waitForSelector('#end.show',{timeout:25000})));}
async function lobby(host,pages){await host.click('#btn-again');await Promise.all(pages.map(p=>p.waitForSelector('#lobby.show',{timeout:30000})));for(const p of pages)await p.evaluate(()=>__roundTest.stopBackdrop());}
async function started(host,pages){await host.click('#btn-start');await waitAll(pages,()=>__cnd.game?.started,null,60000);await host.evaluate(()=>__cnd.game.ai.update=()=>{});report.rounds.push(await host.evaluate(()=>({id:__roundTest.round.id,seed:__cnd.game.seed,ready:__roundTest.ready.length})));}
async function spectator(p,touch){
 await p.waitForFunction(()=>!__cnd.game.local.alive&&!__cnd.game.jumpscare&&!document.querySelector('#btn-spectate-next').classList.contains('hidden'),null,{timeout:30000});
 assert(await p.evaluate(()=>__cnd.input.enabled),'Spectator controls stay enabled after death');
 await p.evaluate(()=>{__cnd.game.toggleJournal();__cnd.renderNow();});
 const before=await p.evaluate(()=>{const g=__cnd.game,t=g.spectateTarget();return {target:t.id,cameraDistance:Math.hypot(g.camera.position.x-t.x,g.camera.position.z-t.z),flash:g.flashlight.intensity,targetHidden:!t.view.root.visible,fade:document.querySelector('#fade').style.opacity,journalClosed:!g.journalOpen};});
 assert(before.cameraDistance<0.1&&before.flash>0&&before.targetHidden&&before.fade==='0'&&before.journalClosed);
 if(touch)await p.tap('#btn-spectate-next');else await p.keyboard.press('q');
 await p.waitForFunction(id=>__cnd.game.spectateTarget()?.id!==id,before.target);
 const after=await p.evaluate(()=>({target:__cnd.game.spectateTarget().id,idx:__cnd.game.spectateIdx}));
 assert.equal(after.idx,1,'One input advances exactly one teammate');
 await p.evaluate(()=>__cnd.renderNow());await p.screenshot({path:`raw/verification/spectator-${touch?'touch':'desktop'}.png`});
 const views=await p.evaluate(async()=>{
  const {BIKE}=await import('/src/bike.js');
  const g=__cnd.game,t=g.spectateTarget(),saved={hidden:t.hidden,flags:t.flags,yaw:t.yaw,pitch:t.pitch};
  let hide=true;
  for(const type of [...new Set(g.level.hides.map(h=>h.type))]){
   const spot=g.level.hides.find(h=>h.type===type);if(!spot)throw new Error('Missing hiding fixture '+type);
   t.hidden=spot.id;t.yaw=0.73;t.pitch=-0.21;g.updateSpectator();
   const back=type==='locker'?0.05:-0.15;
   hide&&=Math.abs(g.camera.position.x-(spot.x+spot.nx*back))<0.001&&Math.abs(g.camera.rotation.y-t.yaw)<0.001&&Math.abs(g.camera.rotation.x-t.pitch)<0.001&&document.querySelector('#hide-overlay').className===type;
  }
  t.hidden=null;t.flags=32;g.updateSpectator();
  const bike=Math.abs(g.camera.position.y-g.level.heightAt(t.x,t.z)-BIKE.eye)<0.001;
  Object.assign(t,saved);g.updateSpectator();return {hide,bike,hideTypes:[...new Set(g.level.hides.map(h=>h.type))]};
 });
 assert(views.hide&&views.bike,'Hiding direction and rider eye height match the watched player');
 return {firstPerson:true,flashlight:true,journalClosed:true,switchOnce:true,hidingLook:views.hideTypes,riderEye:true};
}
try{
 const host=await tab('Host',true,1100),touch=await tab('Phone',true,30),desktop=await tab('Desktop',false,45);
 let pages=[host,touch,desktop];
 await host.click('#btn-host');await host.waitForSelector('#lobby.show');const code=await host.locator('#lobby-code').innerText();
 for(const p of [touch,desktop]){await p.fill('#code',code);await p.click('#btn-join');await p.waitForSelector('#lobby.show');}
 await host.waitForFunction(()=>__roundTest.roster.length===3);
 await started(host,pages);report.earlyReadyAndPendingFullscreen=true;
 // Only the selected player gets the warning/score; it stops when target changes.
 const id=await touch.evaluate(()=>__cnd.game.myId);
 await host.evaluate(id=>{const g=__cnd.game;g.ai.setState('alert');g.ai.targetId=id;g.ai.x=g.me.x+5;g.ai.z=g.me.z;},id);
 await touch.waitForFunction(()=>__cnd.audio.chaseActive===true&&!!__cnd.audio.chaseLaugh);
 assert.equal(await desktop.evaluate(()=>!!__cnd.audio.chaseActive),false);
 await host.evaluate(()=>__cnd.game.ai.setState('retreat'));
 await waitAll(pages,()=>!__cnd.audio.chaseActive&&!__cnd.audio.chaseLaugh);report.targetedMusic=true;report.targetedFemaleLaugh=true;
 report.riverCry=await host.evaluate(()=>{
  const g=__cnd.game,original=g.audio.play,plays=[],timer=g.ambientT,mon={...g.mon},pos=g.camera.position.clone();
  g.audio.play=(name,opts)=>plays.push({name,opts});g.ambientT=0;
  g.camera.position.x=g.level.bridge.x0-3;
  Object.assign(g.mon,{s:'dormant',t:null});g.updateAudio(0.1);
  Object.assign(g.mon,{s:'chase',x:g.camera.position.x+3,z:g.camera.position.z,t:g.myId});g.ambientT=0;g.updateAudio(0.1);
  const cries=plays.filter(p=>p.name==='femalecry');
  const result=cries.length===1&&cries[0].opts.rate===1&&cries[0].opts.pos[0]===g.level.bridge.x0&&!plays.some(p=>p.name==='howl'||p.name.startsWith('weird'));
  g.audio.play=original;g.ambientT=timer;g.mon=mon;g.camera.position.copy(pos);g.audio.setTension(0,false);return result;
 });assert(report.riverCry,'River uses natural-pitch female crying and suppresses ambience during pursuit');
 await desktop.evaluate(()=>__cnd.game.setJournalOpen(true));
 await kill(host,desktop);report.desktopSpectator=await spectator(desktop,false);
 await finish(host,pages);await lobby(host,pages);console.log('Round returned to lobby');
 // Second round: host finishes first. Old ready/go must not release its barrier.
 const old=report.rounds[0].id;
 await host.evaluate(()=>window.__loadDelay=30);await touch.evaluate(()=>window.__holdLoad=true);await desktop.evaluate(()=>window.__holdLoad=true);
 await host.click('#btn-start');await host.waitForFunction(()=>__cnd.game&&!__cnd.game.started);await waitAll([touch,desktop],old=>__roundTest.round?.id!==old&&!!__roundTest.round,old);
 await touch.evaluate(old=>__roundTest.net.send({t:'ready',round:old}),old);
 await host.evaluate(old=>{for(const r of __roundTest.roster)if(r.id!==__roundTest.net.id)__roundTest.net.sendTo(r.id,{t:'go',round:old});},old);
 await new Promise(r=>setTimeout(r,250));assert.equal(await host.evaluate(()=>__cnd.game.started),false);
 await Promise.all([touch,desktop].map(p=>p.evaluate(()=>{window.__holdLoad=false;window.__releaseLoad();})));
 await waitAll(pages,()=>__cnd.game?.started,null,60000);await host.evaluate(()=>__cnd.game.ai.update=()=>{});
 report.rounds.push(await host.evaluate(()=>({id:__roundTest.round.id,seed:__cnd.game.seed,ready:__roundTest.ready.length})));report.staleReadyGoIgnored=true;
 await touch.evaluate(()=>__cnd.game.setJournalOpen(true));await kill(host,touch);report.touchSpectator=await spectator(touch,true);
 // Watch the teammate who then disconnects: follow the remaining host.
 const watched=await touch.evaluate(()=>__cnd.game.spectateTarget().id),desktopId=await desktop.evaluate(()=>__cnd.game.myId);
 assert.equal(watched,desktopId);await desktop.evaluate(()=>document.querySelector('#btn-quit').click());
 await touch.waitForFunction(()=>__cnd.game.spectateTarget()?.name==='Host');report.disconnectedTargetFallback=true;
 pages=[host,touch];await finish(host,pages);await lobby(host,pages);console.log('Round returned to lobby');
 await started(host,pages);await finish(host,pages);await lobby(host,pages);console.log('Round returned to lobby');
 assert.equal(new Set(report.rounds.map(r=>r.id)).size,3);assert(report.rounds.every(r=>r.seed===42));
 // Cancel while loading; a deferred constructor may not resurrect the round.
 await host.evaluate(()=>window.__loadDelay=1200);await touch.evaluate(()=>window.__loadDelay=1400);
 await host.click('#btn-start');await host.evaluate(()=>document.querySelector('#btn-end-menu').click());
 await waitAll(pages,()=>!__cnd.game&&document.querySelector('#title').classList.contains('show'));
 await new Promise(r=>setTimeout(r,1700));await waitAll(pages,()=>!__cnd.game&&document.querySelector('#title').classList.contains('show'));report.cancelLoading=true;
 // Solo round: cancel actual game/end timers by leaving before they fire.
 await host.evaluate(()=>window.__loadDelay=30);await host.click('#btn-solo');await host.waitForFunction(()=>__cnd.game?.started);
 await host.evaluate(()=>{const g=__cnd.game;window.__oldGame=g;g.hostEvent({k:'kill',id:g.myId});g.checkOver();g.finish({win:false,time:0,escaped:[],total:1});document.querySelector('#btn-end-menu').click();});
 await new Promise(r=>setTimeout(r,3000));
 assert(await host.evaluate(()=>__oldGame.destroyed&&__oldGame.timers.size===0&&!__cnd.game&&document.querySelector('#title').classList.contains('show')));report.oldRoundTimersCancelled=true;
 assert.deepEqual(report.errors,[]);report.pass=true;
 console.log('PASS',JSON.stringify(report));
}catch(e){report.failure=e.message;report.states=await Promise.all(opened.map(async ({name,p})=>({name,...await p.evaluate(()=>({screens:[...document.querySelectorAll('.screen.show')].map(el=>el.id),round:__roundTest.round?.id,ready:__roundTest.ready,roster:__roundTest.roster,game:__cnd.game&&{started:__cnd.game.started,over:__cnd.game.over,destroyed:__cnd.game.destroyed},net:__roundTest.net&&{id:__roundTest.net.id,connections:__roundTest.net.conns.size},message:document.querySelector('#title-msg').textContent})).catch(err=>({error:err.message}))})));console.error(JSON.stringify(report.states));throw e;}finally{await writeFile('raw/verification/round-replay-spectator.json',JSON.stringify(report,null,2));await browser.close();}
