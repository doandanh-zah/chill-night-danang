// Default is CPU-only preparation. A separate root source/scope grant is mandatory.
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {PLAN,requireGrant,requestPolicy} from './policy.mjs';
import {persistPublicCameraVideo} from '../miquang-public-camera-policy.mjs';
import {createOwnedProcesses} from './owned-processes.mjs';

if(!process.argv.includes('--run')){console.log(JSON.stringify({prepared:true,gpuLaunched:false,httpSent:false,plan:PLAN},null,2));process.exit(0);}
requireGrant(process.env); // before any browser/server import or launch
const sourceRoot=resolve(process.env.S01_ROTATION_SOURCE_ROOT),out=resolve(process.env.S01_ROTATION_OUT),ownRoot=resolve(new URL('../..',import.meta.url).pathname);
if(!relative(sourceRoot,out).startsWith('..'))throw Error('Evidence must be outside served source');
const git=(...a)=>execFileSync('git',a,{cwd:sourceRoot,encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
const assertFrozen=()=>{if(git('rev-parse','HEAD')!==PLAN.source)throw Error('Source SHA mismatch');if(git('status','--porcelain','--untracked-files=no'))throw Error('Tracked source dirty');if(git('ls-files','--others','--exclude-standard','--','src','public','index.html','package.json','package-lock.json','vite.config.js'))throw Error('Untracked served source');};
assertFrozen();await mkdir(out,{recursive:true});await writeFile(resolve(out,'ATTEMPT-STARTED'),'One root-granted attempt. Never reload/retry.\n',{flag:'wx'});
const report={plan:PLAN,source:PLAN.source,sourceHashes:{},harnessCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:ownRoot,encoding:'utf8'}).trim(),harnessHashes:{},startedAt:new Date().toISOString(),errors:[],gpuLaunched:false,completed:false,cleanup:{},boundary:PLAN.boundary};
for(const p of git('ls-files','src','public/assets','index.html','package.json','package-lock.json','tools/s02-coop-v2/tactics.mjs','tools/s02-coop-v2/plan.mjs').split('\n'))report.sourceHashes[p]=hash(await readFile(resolve(sourceRoot,p)));
for(const p of ['policy.mjs','observer.mjs','run.mjs','decode.mjs','owned-processes.mjs'])report.harnessHashes[p]=hash(await readFile(new URL(p,import.meta.url)));
report.harnessHashes['../miquang-public-camera-policy.mjs']=hash(await readFile(new URL('../miquang-public-camera-policy.mjs',import.meta.url)));
let vite,server,browser,context,page,video,browserPid,owned,ownershipError,hardTimer;const start=Date.now(),streamed={samples:[],events:[]};
const bound=(promise,ms,code)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(code)),Math.max(1,ms));})]).finally(()=>clearTimeout(timer));};
const remaining=ms=>Math.min(ms,PLAN.scenarioMs-(Date.now()-start));
const save=()=>writeFile(resolve(out,'report.json'),JSON.stringify({...report,wallMs:Date.now()-start},null,2)+'\n');
const snapshot=()=>{if(!owned)return[];try{return owned.snapshot();}catch(e){ownershipError=e.message;report.cleanup.ownershipError=e.message;return null;}};
const kill=()=>{if(owned)try{report.cleanup.killedOwned=owned.kill();}catch(e){ownershipError=e.message;report.cleanup.ownershipError=e.message;}};
hardTimer=setTimeout(()=>{kill();report.errors.push({kind:'hard-deadline',message:'240s including cleanup exceeded'});report.cleanup.deadlineKilled=true;report.cleanup.ownedSurvivors=snapshot();report.cleanup.gpuReleased=false;void Promise.all([save(),writeFile(resolve(out,'trace-streamed.json'),JSON.stringify(streamed)),writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:'cleanup-required',source:PLAN.source,...report.cleanup}))]).finally(()=>process.exit(1));setTimeout(()=>process.exit(1),1000).unref();},PLAN.wallMs);
try {
  const {createServer}=await import('vite'),{chromium}=await import('playwright');
  vite=await createServer({root:sourceRoot,configFile:false,envFile:false,cacheDir:resolve(out,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[sourceRoot,ownRoot]}}});
  await bound(vite.listen(),remaining(10000),'vite-start-timeout');report.port=vite.httpServer.address().port;
  server=await chromium.launchServer({headless:true,timeout:remaining(15000),args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});browserPid=server.process().pid;report.gpuLaunched=true;report.browserPid=browserPid;
  const namespace=server.process().spawnargs.find(a=>a.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
  report.browserNamespace=namespace??null;owned=createOwnedProcesses(browserPid,namespace??'');if(!snapshot())throw Error('Owned PID snapshot unavailable');
  if(!namespace){ownershipError='Owned browser user-data namespace unavailable';throw Error(ownershipError);}
  browser=await chromium.connect(server.wsEndpoint(),{timeout:remaining(10000)});
  context=await bound(browser.newContext({viewport:PLAN.viewport,deviceScaleFactor:1,permissions:[],serviceWorkers:'block',recordVideo:{dir:resolve(out,'video-temporary'),size:PLAN.viewport}}),remaining(5000),'context-timeout');
  await context.addInitScript(plan=>{localStorage.setItem('cnd.lang','en');localStorage.setItem('cnd.settings',JSON.stringify({quality:plan.quality,fps:plan.fps,analog:plan.analog,vol:0,ambVol:0,name:'S01 rotation'}));},PLAN);
  await context.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url()),policy=requestPolicy(r.url(),r.method(),`http://127.0.0.1:${report.port}`);
    if(policy==='local-read')return route.continue();
    if(policy==='expected-font-fallback'){
      (report.expectedFontFallback??=[]).push({url:r.url(),method:r.method(),action:'HTTP 200 empty local CSS; browser fallback font; no external font fetch'});
      return route.fulfill({status:200,contentType:'text/css',body:'/* S01 expected offline VT323 fallback: no external font fetch. */'});
    }
    report.errors.push({kind:'blocked-external-or-write',url:url.origin+url.pathname,method:r.method()});return route.abort();
  });
  page=await context.newPage();video=page.video();await page.exposeBinding('__s01RotationSink',(_source,value)=>{if(value.sample&&streamed.samples.length<24000)streamed.samples.push(value.sample);if(value.event&&streamed.events.length<100)streamed.events.push(value.event);});
  page.on('pageerror',e=>report.errors.push({kind:'pageerror',message:e.message}));page.on('console',m=>{if(m.type()==='error')report.errors.push({kind:'console',message:m.text()});});
  page.setDefaultTimeout(5000);await page.goto(`http://127.0.0.1:${report.port}`,{timeout:remaining(35000),waitUntil:'domcontentloaded'});await page.locator('#title.show').waitFor({timeout:remaining(30000)});
  await page.locator('#btn-solo').click();await page.waitForFunction(()=>window.__cnd?.game?.started,null,{timeout:remaining(35000)});
  report.observer=await bound(page.evaluate(async ({url,plan})=>{const {installRotationObserver}=await import(url);return installRotationObserver(plan);},{url:`/@fs${ownRoot}/tools/s01-rotation/observer.mjs`,plan:PLAN}),remaining(5000),'observer-install-timeout');
  if(!report.observer.renderer.includes('Metal'))throw Error('Native Metal renderer required');
  while(Date.now()-start<PLAN.scenarioMs) {
    const status=await bound(page.evaluate(()=>window.__s01Rotation.status()),remaining(1500),'observer-read-timeout');report.latest=status;
    if(status.stopped){report.completed=!status.failure&&status.phase==='done';break;}
    if(report.errors.length)throw Error('Page/request error; preserving partial evidence');
    await new Promise(r=>setTimeout(r,250));
  }
  if(!report.completed)throw Error(report.latest?.failure??'Scenario deadline/incomplete');
} catch(error){report.errors.push({kind:'runner',message:error.stack});}
finally {
  snapshot(); // retain descendants before a close can reparent them
  if(page) {
    await bound(page.evaluate(()=>{window.__s01Rotation?.stop();return window.__s01Rotation?.export();}),1500,'trace-export-timeout').then(data=>writeFile(resolve(out,'trace.json'),JSON.stringify(data,null,2)+'\n')).catch(e=>report.errors.push({kind:'trace-save',message:e.message}));
    // UI quit observation is separate from guaranteed process teardown. On a
    // never-locked desktop Escape need not open pause; do not fake a UI success.
    await bound((async()=>{await page.keyboard.press('Escape');if(await page.locator('#pause.show').count())await page.locator('#btn-quit').click({timeout:1000});report.cleanup.uiReturnedToTitle=!!await page.locator('#title.show').count();})(),2000,'ui-quit-timeout').catch(e=>{report.cleanup.uiReturnedToTitle=false;report.cleanup.uiError=e.message;});
  }
  await writeFile(resolve(out,'trace-streamed.json'),JSON.stringify(streamed,null,2)+'\n');
  snapshot(); // capture current renderer/GPU descendants before context teardown
  if(context)await bound(context.close(),7000,'context-close-timeout').then(()=>report.cleanup.contextClosed=true).catch(e=>report.cleanup.contextError=e.message);
  // Reuse the corrected connected-recorder helper from PR50. No remote path().
  if(video)await persistPublicCameraVideo(video,resolve(out,'solo-continuous.webm'),bound).then(()=>report.cleanup.videoSaved=true).catch(e=>report.cleanup.videoError=e.message);
  snapshot(); // retain any new child before BrowserServer teardown/reparenting
  if(server)await bound(server.close(),4000,'browser-server-close-timeout').catch(e=>{report.cleanup.browserError=e.message;kill();});
  if(snapshot()?.length)kill();await new Promise(r=>setTimeout(r,250));report.cleanup.ownedSurvivors=snapshot();report.cleanup.ownedHistory=owned?.history()??[];
  report.cleanup.browserExited=Array.isArray(report.cleanup.ownedSurvivors)&&!report.cleanup.ownedSurvivors.some(r=>r.pid===browserPid);
  if(vite)await bound(vite.close(),3000,'vite-close-timeout').then(()=>report.cleanup.viteClosed=true).catch(e=>report.cleanup.viteError=e.message);
  report.cleanup.gpuReleased=!ownershipError&&Array.isArray(report.cleanup.ownedSurvivors)&&report.cleanup.ownedSurvivors.length===0&&(!report.gpuLaunched||!!owned)&&(!vite||report.cleanup.viteClosed===true);
  try{assertFrozen();for(const[p,h]of Object.entries(report.sourceHashes))if(hash(await readFile(resolve(sourceRoot,p)))!==h)throw Error(`Source hash changed: ${p}`);report.sourceUnchanged=true;}catch(e){report.errors.push({kind:'source-integrity',message:e.message});}
  report.visualAcceptance='pending-decode-and-human-review';report.audioRecorded=false;
  await save();await writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:report.cleanup.gpuReleased?'released':'cleanup-required',source:PLAN.source,wallMs:Date.now()-start,...report.cleanup},null,2)+'\n');clearTimeout(hardTimer);
}
console.log(JSON.stringify({completed:report.completed,errors:report.errors.length,...report.cleanup}));process.exit(report.completed&&report.errors.length===0&&report.cleanup.gpuReleased&&report.cleanup.videoSaved?0:1);
