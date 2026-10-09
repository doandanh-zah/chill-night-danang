// Short active-AI play smoke: real input/collision, no quest or AI state injection.
// This is automated play on one browser, not a human balance/fear playtest.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({headless:true,...(process.env.DANANG_CHROMIUM?{executablePath:process.env.DANANG_CHROMIUM}:{})});
const page = await browser.newPage({viewport:{width:1280,height:720}}), errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>localStorage.setItem('cnd.settings',JSON.stringify({quality:'low'})));
await page.route('**/src/rng.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('return (Math.random() * 0xffffffff) >>> 0;','return 42;')});});
try {
  await page.goto(process.env.DANANG_URL||'http://127.0.0.1:5197',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#title.show',{timeout:90000});await page.click('#btn-solo');
  await page.waitForFunction(()=>__cnd.game?.started,null,{timeout:90000});
  await page.evaluate(async()=>{document.exitPointerLock?.();await new Promise(r=>setTimeout(r,150));document.querySelectorAll('.screen').forEach(e=>e.classList.remove('show'));});
  const result=await page.evaluate(async()=>{
    const g=__cnd.game, {Driver}=await import('/tools/verify-gameplay-driver.js'), d=new Driver(g,{freezeGhost:false});
    const states=new Set(), step=d.step.bind(d);
    d.step=a=>{step(a);states.add(g.ai.state);if(!g.local.alive)throw new Error('natural-death');};
    let outcome='reached-ferry';
    try {
      await d.walkTo(g.quest.sites.bag,1.3);await d.use(g.quest.sites.bag,'bag');
      await d.walkTo(g.quest.machineFront(),1.2);await d.use(g.quest.sites.machine,'machine');
      await d.walkTo(g.quest.stationFront(),1.2);await d.use(g.quest.sites.station,'rent');
      await d.rideTo(g.quest.sites.ferry,6,'active-ai-ride');await d.idle(45);
    }catch(e){if(e.message!=='natural-death')throw e;outcome='natural-death';}
    const result={seed:g.seed,stage:g.quest.stage,alive:g.local.alive,elapsed:g.elapsed,states:[...states],warps:g.ai.warps,metrics:d.metrics,outcome,aiFrozen:false};
    d.restore();return result;
  });
  assert(result.elapsed>30 && result.states.some(s=>s!=='dormant'));
  assert.equal(result.metrics.teleports.length,0);assert.equal(errors.length,0);
  await mkdir('raw/verification',{recursive:true});await page.screenshot({path:'raw/verification/integration-active-ai.png'});
  await writeFile('raw/verification/integration-active-ai.json',JSON.stringify({...result,errors,limits:'Automated partial ride with active AI; not a full human playtest.'},null,2));
  console.log(JSON.stringify(result));console.log('verify-gameplay-live-smoke: OK');
}finally{await browser.close();}
