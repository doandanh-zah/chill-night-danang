// A: actual main.js replay path; checks bounded GPU resources and own disposal.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless:true, ...(process.env.DANANG_CHROMIUM ? {executablePath:process.env.DANANG_CHROMIUM} : {}) });
const page = await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',vol:0,ambVol:0})));
await page.route('**/src/main.js*',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:(await response.text()).replaceAll('randomSeed()','48271')});
});
const rounds=[];
try {
  await page.goto(process.env.DANANG_URL||'http://127.0.0.1:5179');
  await page.waitForSelector('#title.show',{timeout:90000});
  await page.click('#btn-solo');
  for(let i=0;i<3;i++) {
    await page.waitForFunction(()=>__cnd.game?.started&&__cnd.game?.world?.apparitions,{timeout:90000});
    await page.waitForTimeout(500);
    const result=await page.evaluate(()=>{
      const g=__cnd.game;
      const data={memory:{...g.renderer.info.memory},seed:g.seed,apparitionAttached:g.world.apparitions.root.parent===g.world.group};
      window.__A_previous=g;
      // Capture residual GPU resources at the end of actual round disposal,
      // before startRound constructs the next World.
      const disposeMonster = g.mview.dispose.bind(g.mview);
      g.mview.dispose = () => { disposeMonster(); window.__A_disposalMemory = { ...g.renderer.info.memory }; };
      return data;
    });
    assert.equal(result.seed,48271);
    assert(result.apparitionAttached,'Main mounts local apparition inside World');
    rounds.push(result);
    if(i===2)break;
    await page.evaluate(()=>document.querySelector('#btn-again').click());
    await page.waitForFunction(()=>__cnd.game!==window.__A_previous&&__cnd.game?.started);
    const disposal=await page.evaluate(()=>{
      const old=window.__A_previous;
      return {world:old.world.disposed,detached:old.world.group.parent===null,apparition:old.world.apparitions.disposed,monster:old.mview.disposed,memory:window.__A_disposalMemory};
    });
    assert(['world','detached','apparition','monster'].every(k=>disposal[k]),'Replay disposes World, apparition and character through main');
    rounds.at(-1).disposal=disposal;
  }
  console.log('Replay resource samples', JSON.stringify(rounds));
  // Residency can decrease after the menu/first render. Leaks are growth:
  // check both live-round upper bounds and resources left between Worlds.
  const baseline=rounds[0].memory;
  assert(rounds.every(r=>r.memory.geometries<=baseline.geometries+3 && r.memory.textures<=baseline.textures+3), 'Active resources do not grow over real replays');
  const disposed=rounds.filter(r=>r.disposal).map(r=>r.disposal.memory);
  assert(disposed.every(r=>r.geometries<=disposed[0].geometries+3 && r.textures<=disposed[0].textures+3), 'Disposed resource baseline does not grow');
  assert.deepEqual(errors,[]);
  await mkdir('raw/verification',{recursive:true});
  const report={group:'A',quality:'low',touchEmulation:true,rounds,errors,limits:'Headless Chromium resource counters, not physical mobile GPU/voice or new quest proof'};
  await writeFile('raw/verification/A-lifecycle-report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
}finally{await browser.close();}
