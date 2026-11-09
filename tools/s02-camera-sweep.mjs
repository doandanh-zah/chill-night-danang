// Functional camera QA through real Game + main post pipeline. Positions are
// explicit fixtures; no FPS/thermal benchmark and no route/difficulty claim.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.DANANG_URL||'http://127.0.0.1:5202',out='raw/verification/S02-camera-sweep';await mkdir(out,{recursive:true});
const report={kind:'actual-Game-camera-yaw-visual-QA',url,fixturePositions:true,performanceMeasurement:false,runs:[],errors:[]};
const browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});
try{for(const quality of (process.env.S02_QUALITY||'low,high').split(',')){
 const c=await browser.newContext({viewport:{width:960,height:600}}),p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
 await p.addInitScript(q=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:q,fps:30,mode:'casual'}));},quality);
 await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await p.goto(url);await p.waitForSelector('#title.show',{timeout:120000});await p.click('#btn-solo');await p.waitForFunction(()=>__cnd.game?.started,null,{timeout:120000});
 await p.evaluate(async()=>{const {NightDriver}=await import('/tools/s02-driver.js');window.d=new NightDriver(__cnd.game);d.input.enabled=false;});
 for(const scene of ['spawn','river','bridge','flashlight','bike']){
  const meta=await p.evaluate(scene=>{
   const g=__cnd.game,q=g.quest,L=g.level,ride=scene==='bike';if(g.riding){const b=q.bikeOf(g.myId);if(b){b.rider=null;b.locked=false;}g.endRidingLocal(true);}
   const pos=scene==='river'?{x:474,z:548}:scene==='bridge'?{x:650,z:L.frame.zc+8}:scene==='flashlight'?{x:462,z:520}:{x:470.9,z:562};L.collide(pos,.3);
   q.stage=scene==='flashlight'?'seek':'prologue';q.showAt=-1;q.dreamAt=q.stage==='seek'?g.elapsed:null;g.blackedOut=false;g.world.setNight1State?.({stage:q.stage,showTime:-1,dawn:0});g.me.camOverride=false;
   Object.assign(g.me,{...pos,vx:0,vz:0,flash:scene==='flashlight'||ride});Object.assign(g.local,pos);g.me.groundY=g.me.camY=L.heightAt(pos.x,pos.z);
   if(ride){const b=q.bikes[0];Object.assign(b,{...pos,locked:false,rider:g.myId});g.startRidingLocal(b.id);Object.assign(g.riding.pose,{...pos,yaw:0,speed:0});g.me.eye=1.48;}
   return{scene,pos,flash:g.me.flash,riding:!!g.riding};
  },scene);
  const continuous=await p.evaluate(async()=>{const g=__cnd.game;g.me.yaw=0;for(let frame=0;frame<240;frame++){const sign=frame<120?1:-1;g.me.look(-sign*Math.PI/60,0);d.step();g.me.applyCamera(g.time);__cnd.renderNow();if(frame%4===0)await new Promise(requestAnimationFrame);}return{frames:240,clockwiseDegrees:360,counterclockwiseDegrees:360,fadeOpacity:Number(document.querySelector('#fade').style.opacity),hideOverlayHidden:document.querySelector('#hide-overlay').classList.contains('hidden')};});
  assert.equal(continuous.fadeOpacity,0,'Normal yaw has no faint/blackout overlay');assert(continuous.hideOverlayHidden,'No hiding mask during normal yaw');meta.continuous=continuous;
  for(let i=0;i<8;i++){
   const check=await p.evaluate(i=>{const g=__cnd.game;g.me.yaw=i*Math.PI/4;g.me.pitch=-.06;g.me.applyCamera(g.time);d.step();g.me.applyCamera(g.time);__cnd.renderNow();const attached=[];g.camera.traverse(o=>{if(o.isMesh||o.isSprite)attached.push(o.name||o.type);});return{yaw:i*45,cameraAttachedRenderable:attached,localView:!!g.local.view,localBikeGlow:!!g.props.bikeViewOf(g.myId)?.glow.visible,near:g.camera.near};},i);
   assert.equal(check.cameraAttachedRenderable.length,0,'Local camera has no model/quad attached');assert.equal(check.localView,false,'Local survivor body is not rendered');assert.equal(check.localBikeGlow,false,'Own bike glow cannot cover camera');
   await p.locator('#game').screenshot({path:`${out}/${quality}-${scene}-${i*45}.png`});report.runs.push({...meta,quality,...check});
  }
  await p.evaluate(()=>{const post=__cnd.post;window.__restorePostRender=post.render;post.render=()=>__cnd.renderScene();__cnd.renderScene();});
  await p.locator('#game').screenshot({path:`${out}/${quality}-${scene}-direct-315.png`});
  await p.evaluate(()=>{__cnd.post.render=window.__restorePostRender;__cnd.renderNow();});
 }
 await c.close();
}assert.deepEqual(report.errors,[]);}catch(e){report.failure=e.stack;console.error(e);}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}console.log(JSON.stringify({captures:report.runs.length,errors:report.errors,failure:report.failure}));if(report.failure)process.exitCode=1;
