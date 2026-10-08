// A: existing Game jumpscare hook, sampled in local solo. No quest completion proof.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.DANANG_CHROMIUM?{executablePath:process.env.DANANG_CHROMIUM}:{})});
const reports=[];
await mkdir('raw/verification/A-jump',{recursive:true});
try{
 for(const quality of ['high','low']){
  const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(q=>localStorage.setItem('cnd.settings',JSON.stringify({quality:q,vol:0,ambVol:0})),quality);
  await p.route('**/src/main.js*',async route=>{
   const response=await route.fetch();
   const source=(await response.text()).replaceAll('randomSeed()','48271').replace('elapsed += dt;','elapsed = 12;').replace('post?.render(elapsed, 0.08, 0, 0);','post?.render(elapsed, game?.fear ?? 0.08, game?.hit ?? 0, game?.deadFx ?? 0);');
   await route.fulfill({response,body:source});
  });
  await p.goto(process.env.DANANG_URL||'http://127.0.0.1:5179');
  await p.waitForSelector('#title.show',{timeout:90000});await p.click('#btn-solo');
  await p.waitForFunction(()=>__cnd.game?.started,null,{timeout:90000});
  await p.evaluate(()=>{
   const g=__cnd.game;g.started=false;__cnd.input.enabled=false;
   document.exitPointerLock?.();document.querySelectorAll('.screen,#hud,#touch,#lock-hint,#feed').forEach(e=>e.style.display='none');
   g.me.applyCamera(g.time);g.flashlight.intensity=0;g.startJumpscare();
  });
  let previous=0;const frames=[];
  for(const time of [.12,.32,.7,1.1]){
   const state=await p.evaluate(async({dt,time})=>{
    const g=__cnd.game;for(let left=dt;left>0;left-=1/60)g.updateJumpscare(Math.min(left,1/60));
    const THREE=await import('/node_modules/.vite/deps/three.js');
    g.mview.root.updateMatrixWorld(true);g.camera.updateMatrixWorld(true);
    const face=g.mview.face.getWorldPosition(new THREE.Vector3());const projected=face.clone().project(g.camera);
    __cnd.renderNow();return {time,camera:g.camera.position.toArray(),rotation:g.camera.rotation.toArray(),root:g.mview.root.position.toArray(),face:face.toArray(),projected:projected.toArray(),visible:g.mview.face.visible,reveal:g.mview.revealAmount,jumpTime:g.jumpscare.t};
   },{dt:time-previous,time});previous=time;
   await p.screenshot({path:`raw/verification/A-jump/${quality}-${time}.png`});
   assert(state.visible&&state.reveal>0&&state.projected.every(Number.isFinite),'Existing Game hook animates a finite visible face');
   // Every sampled reveal/lunge frame must retain the face in front of the camera.
   frames.push(state);
  }
  assert(frames.every(f=>Math.abs(f.projected[0])<1&&Math.abs(f.projected[1])<1&&f.projected[2]<1),'Face stays in camera frustum throughout sampled real lunge');
  assert.deepEqual(errors,[]);reports.push({quality,frames,errors});await p.close();
 }
 const report={group:'A',reports,limits:'Directly triggered existing Game.startJumpscare/updateJumpscare locally; no network kill/new quest/listening proof, audio muted'};
 await writeFile('raw/verification/A-jump/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
