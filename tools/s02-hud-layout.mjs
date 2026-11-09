// Actual Game HUD text + browser geometry. No duplicated CSS rules or expected
// coordinates: assert readable text stays in viewport and clear of other HUD UI.
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.DANANG_URL||'http://127.0.0.1:5204';
const out=process.env.S02_HUD_OUT||'raw/verification/S02-hud-layout';await mkdir(out,{recursive:true});
const report={kind:'actual-Game-responsive-HUD-geometry',url,fixtureQuestAndWallet:true,renderBypass:false,runtimeChange:'CSS only',portraitPolicy:'Existing rotate guard retained; underlying HUD is inspected with guard hidden only by fixture.',runs:[],errors:[]};
const browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});
let page;
try{
 for(const touch of [false,true]){
  const context=await browser.newContext({viewport:{width:960,height:600},hasTouch:touch,isMobile:touch});page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.addInitScript(()=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,mode:'casual'}));});
  await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  await page.goto(url);await page.waitForSelector('#title.show',{timeout:120000});await page.click('#btn-solo');await page.waitForFunction(()=>__cnd.game?.started,null,{timeout:120000});
  await page.evaluate(async()=>{await document.fonts.ready;const {NightDriver}=await import('/tools/s02-driver.js');window.d=new NightDriver(__cnd.game);});
  const viewports=touch?[{width:844,height:390},{width:740,height:360},{width:390,height:844},{width:375,height:812},{width:320,height:568}]:[{width:960,height:600},{width:1280,height:720},{width:768,height:1024}];
  for(const viewport of viewports){
   // Touch entry requests fullscreen; leave it before emulating orientation.
   await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
   await page.setViewportSize(viewport);
   for(const state of ['grace','night','lantern']){
    await page.evaluate(state=>{
     const g=__cnd.game,q=g.quest;q.stage=state==='lantern'?'call':'seek';g.elapsed=state==='grace'?100:200;q.dreamAt=100;
     q.wallet=state==='lantern'?9999999:10000;q.items.lantern.holder=state==='lantern'?g.myId:null;q.items.lantern.lit=state==='lantern';
     g.hudNext=0;g.updateHud();
    },state);
    const portraitGuard=await page.evaluate(()=>getComputedStyle(document.getElementById('rotate')).display!=='none');
    if(portraitGuard){
     if(state==='grace')await page.screenshot({path:out+`/touch-${viewport.width}x${viewport.height}-rotate-guard.png`});
     await page.evaluate(()=>{document.getElementById('rotate').style.display='none';});
    }
    const run=await page.evaluate(({touch,state,viewport,portraitGuard})=>{
     const rect=r=>({x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom});
     const textRects=el=>{const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),rs=[];let n;while(n=walker.nextNode())if(n.textContent.trim()){const range=document.createRange();range.selectNodeContents(n);rs.push(...[...range.getClientRects()].filter(r=>r.width&&r.height).map(rect));}return rs;};
     const ids=['rec','clock','inv','objective','btn-map','btn-journal','nav-guide'];
     const elements=Object.fromEntries(ids.map(id=>{const e=document.getElementById(id);return[id,{text:e.textContent,box:rect(e.getBoundingClientRect()),textRects:textRects(e)}];}));
     const collision=(a,b)=>Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1;
     const violations=[];
     for(const id of ['rec','inv'])for(const r of elements[id].textRects)if(r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1)violations.push(id+' text outside viewport');
     for(const a of elements.rec.textRects)for(const b of elements.inv.textRects)if(collision(a,b))violations.push('clock/inventory text collision');
     for(const id of ['rec','inv'])for(const r of elements[id].textRects)for(const other of ['objective','btn-map','btn-journal','nav-guide'])if(collision(r,elements[other].box))violations.push(id+' text collides with '+other);
     for(const id of ['clock','inv']){const e=document.getElementById(id),s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0)violations.push(id+' hidden');}
     const pills=[...document.querySelectorAll('#inv span')].map(e=>({text:e.textContent,box:rect(e.getBoundingClientRect())}));
     for(let i=0;i<pills.length;i++)for(let j=i+1;j<pills.length;j++)if(collision(pills[i].box,pills[j].box))violations.push('inventory pill collision');
     return{touch,state,viewport,portraitGuardHiddenByFixture:portraitGuard,elements,pills,violations:[...new Set(violations)]};
    },{touch,state,viewport,portraitGuard});
    report.runs.push(run);
    const name=`${touch?'touch':'desktop'}-${viewport.width}x${viewport.height}-${state}${portraitGuard?'-underlay':''}.png`;
    if(state!=='night')await page.screenshot({path:out+'/'+name});
    if(portraitGuard)await page.evaluate(()=>{document.getElementById('rotate').style.removeProperty('display');});
    assert.match(run.elements.clock.text,/21:00/,'Actual time remains visible');
    if(state==='grace')assert.match(run.elements.clock.text,/ân hạn/,'Grace remains visible');
    assert.match(run.elements.clock.text,/còn/,'Deadline remains visible');
    assert.match(run.elements.inv.text,/●/,'Breaths remain visible');assert.match(run.elements.inv.text,/đ/,'Money remains visible');
    assert.deepEqual(run.violations,[],`${name}: ${run.violations.join(', ')}`);
   }
  }
  await context.close();
 }
 assert.deepEqual(report.errors,[]);
}catch(e){report.failure=e.stack;console.error(e);await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({runs:report.runs.length,errors:report.errors,failure:report.failure}));if(report.failure)process.exitCode=1;
