import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {LIMITS} from './plan.mjs';
import {RUN_BUDGET,requireRunConfig,readBrokerPlan,frontendOptions} from './runner-config.mjs';
import {installController} from './browser-controller.mjs';
const proposal={preparedOnly:true,gpuLaunched:false,roles:{host:'chef: wood first, batch cookware, stock, garnish/bowl, meal and hold',guest:'provisioner: typed trade, cash/transfer, altar, real vendor'},limits:{...LIMITS,bootMs:RUN_BUDGET.bootMs,cleanupMs:RUN_BUDGET.cleanupMs},network:'S03-owned reviewed normal relay-ready service; Vite env configuration; no Net override',requires:['root approval AFTER S04 GPU release','pristine composed source with approved vendor audio A and credits','S03 fixture JSON path + reviewed SHA256, explicit SSD source/output paths','S02_COOP_SOURCE_REF 40-character SHA plus identical root-issued S02_COOP_GPU_GRANT','separate frozen worktree; no HMR or source patching'],boundary:'CPU preparation only; no game playthrough proven'};
if(process.argv.includes('--prepare')){console.log(JSON.stringify(proposal,null,2));}
else{
 // This hard gate occurs before Vite, Playwright, servers or browser imports.
 const {sourceRef,root,out,fixturePath,fixtureHash}=requireRunConfig(process.env);
 const network=readBrokerPlan(await readFile(fixturePath),fixtureHash);
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 const assertFrozen=()=>{if(git('rev-parse','HEAD')!==sourceRef)throw Error('Frozen SHA changed');git('diff','--exit-code','HEAD','--');if(git('ls-files','--others','--exclude-standard','--','src','public','index.html','tools/s02-coop-v2'))throw Error('Untracked served source');};
 assertFrozen();
 const paths=git('ls-files','src','public','index.html','package.json','package-lock.json','tools/s02-coop-v2').split('\n').filter(Boolean),hashes={};
 for(const p of paths)hashes[p]=createHash('sha256').update(await readFile(resolve(root,p))).digest('hex');
 const report={sourceRef,sourceRoot:root,sourceHashes:hashes,fixturePlanSha256:fixtureHash,network:{...network,owner:'S03',serviceStoppedByHarness:false,rotationAdapterExecuted:false},roomReleases:[],roomAdmissions:[false,false],roles:proposal.roles,limits:proposal.limits,status:'starting',gpuLaunched:false,fullPlaythrough:false,errors:[],consoleErrors:[],boundary:'two browser contexts, actual normal wall-clock Game; S03 normal local relay-ready broker, default requireRelay; candidate route observed separately, not WAN/TURN/real mic/physical device; scripted Input and DOM UI; observed camera/LOS callouts are test-side cooperation, not voice verification'};
 const save=()=>writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
 report.harnessHashes={};for(const name of ['run.mjs','runner-config.mjs','plan.mjs','browser-controller.mjs','lifecycle.mjs'])report.harnessHashes[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
 report.harnessHashes['s04-fixture-policy']=createHash('sha256').update(await readFile(new URL('../s04-render/capture-game-policy.mjs',import.meta.url))).digest('hex');
 for(const name of ['plan.mjs','browser-controller.mjs'])if(report.harnessHashes[name]!==hashes['tools/s02-coop-v2/'+name])throw Error('External controller/policy differs from frozen served source: '+name);
 await mkdir(out,{recursive:true});await writeFile(resolve(out,'ATTEMPT-STARTED'),'One root-granted co-op attempt; preserve failures.\n',{flag:'wx'});
 let browser,vite,pages=[];
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const bounded=(job,ms,what)=>Promise.race([job,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error(what+' timed out')),ms);t.unref();})]);
 try{
  const{createServer}=await import('vite'),{chromium}=await import('playwright');
  const bootStarted=Date.now(),remainingBoot=(max=15000)=>{const left=RUN_BUDGET.bootMs-(Date.now()-bootStarted);if(left<=0)throw Error('120-second boot budget');return Math.min(max,left);};
  vite=await createServer(frontendOptions({root,out,network}));await bounded(vite.listen(),remainingBoot(15000),'frontend listen');
  const origin=network.origin;
  browser=await chromium.launch({headless:true,timeout:remainingBoot(15000),args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});report.gpuLaunched=true;
  for(let i=0;i<2;i++){
   const context=await bounded(browser.newContext({viewport:{width:1000,height:700},deviceScaleFactor:1}),remainingBoot(),'context'),page=await bounded(context.newPage(),remainingBoot(),'page');pages.push(page);page.setDefaultTimeout(15_000);
   page.on('pageerror',e=>report.errors.push({actor:i,message:e.message.slice(0,300)}));page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push({actor:i,message:m.text().slice(0,300)});});
   await page.addInitScript(()=>localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,analog:'light',vol:.3,ambVol:.4})));
   page.on('response',response=>{try{const url=new URL(response.url());if(url.origin===network.serviceUrl&&url.pathname==='/api/session'&&response.request().method()==='DELETE')report.roomReleases.push({actor:i,status:response.status()});}catch{}});
   await page.goto(origin,{timeout:remainingBoot(LIMITS.bootMs)});await page.waitForSelector('#title.show',{timeout:remainingBoot(LIMITS.bootMs)});
   await bounded(page.evaluate(async()=>{(await import('/src/i18n.js')).setLang('vi');}),remainingBoot(),'language');
   const renderer=await page.evaluate(()=>{const gl=__cnd.post.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');return d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);});
   if(!/Metal|Apple/.test(renderer))throw Error('Software/unexpected renderer: '+renderer);(report.renderers??=[]).push(renderer);
  }
  await pages[0].locator('#name').fill('S02 Chef',{timeout:remainingBoot()});await pages[0].locator('#btn-host').click({timeout:remainingBoot()});await pages[0].waitForSelector('#lobby.show',{timeout:remainingBoot()});report.roomAdmissions[0]=true;
  const code=await pages[0].locator('#lobby-code').textContent({timeout:remainingBoot()});await pages[1].locator('#name').fill('S02 Provisioner',{timeout:remainingBoot()});await pages[1].locator('#code').fill(code,{timeout:remainingBoot()});await pages[1].locator('#btn-join').click({timeout:remainingBoot()});await pages[1].waitForSelector('#lobby.show',{timeout:remainingBoot()});report.roomAdmissions[1]=true;
  await pages[0].waitForFunction(()=>document.querySelectorAll('#lobby-players li').length===2,null,{timeout:remainingBoot()});
  report.roundStartEpoch=Date.now();await pages[0].locator('#btn-start').click({timeout:remainingBoot()});
  await bounded(Promise.all(pages.map(p=>p.waitForFunction(()=>window.__cnd?.game?.started))),remainingBoot(LIMITS.bootMs),'round readiness');report.bootMs=Date.now()-bootStarted;
  const baseline=await Promise.all(pages.map(p=>p.evaluate(()=>({id:__cnd.game.myId,roundId:__cnd.game.run.roundId,seed:__cnd.game.seed,vendorSpeechReady:__cnd.audio.atmosphere?.vendorSpeechReady===true,horrorReady:__cnd.audio.atmosphere?.diagnostics().horrorReady===true,captureHasScream:__cnd.audio.atmosphere?.diagnostics().captureHasScream===true,requireRelay:__cnd.game.net.session?.requireRelay===true,relayReady:__cnd.game.net.session?.ice?.relayReady===true,serviceUrl:__cnd.game.net.session?.base,version:__cnd.game.run.version}))));report.baseline=baseline;
  if(baseline[0].roundId!==baseline[1].roundId||baseline[0].seed!==baseline[1].seed)throw Error('Round identity mismatch');
  if(!baseline.every(b=>b.vendorSpeechReady))throw Error('Approved vendor audio A not ready in frozen source; no silent substitution');
  if(!baseline.every(b=>b.requireRelay&&b.relayReady&&b.serviceUrl===network.serviceUrl))throw Error('Normal S03 requireRelay/relay-ready broker not confirmed');
  if(!baseline.every(b=>b.horrorReady&&b.captureHasScream))throw Error('Horror score or capture scream is not ready');
  const chefId=baseline[0].id;
  await Promise.all(pages.map((p,i)=>p.evaluate(installController,{role:i===0?'chef':'provisioner',chefId,sourceRef})));
  report.status='running';let lastMilestones='',lastSnapshot=0,victoryDeadline=0;
  while(Date.now()-report.roundStartEpoch<LIMITS.maxWallMs){
   assertFrozen();const states=await bounded(Promise.all(pages.map(p=>p.evaluate(()=>__s02Coop.status()))),10_000,'status');report.latest=states;
   if(states.some(s=>s.roundId!==baseline[0].roundId))throw Error('Round identity changed');
   const marks=JSON.stringify(states.map(s=>s.milestones));
   if(marks!==lastMilestones){lastMilestones=marks;console.log(JSON.stringify({kind:'milestones',states}));await save();}
   if(states.every(s=>s.phase==='won')){report.fullPlaythrough=states.some(s=>s.milestones.typedSale!==undefined)&&states.some(s=>s.milestones.fuelCollected!==undefined)&&states.some(s=>s.milestones.served!==undefined)&&states.some(s=>s.milestones.bun!==undefined);report.status=report.fullPlaythrough?'won':'won-with-missing-milestone-proof';break;}
   if(states.some(s=>s.phase==='won')){victoryDeadline||=Date.now()+5000;if(Date.now()>victoryDeadline)throw Error('Terminal win did not reach both contexts within5s');await pause(200);continue;}
   if(states.some(s=>s.stopReason||s.phase==='lost')){report.status='stopped';report.stopReason=states.map(s=>s.stopReason??s.phase);break;}
   for(let i=0;i<2;i++)if(states[1-i].seen?.source==='camera-los')await pages[i].evaluate(seen=>__s02Coop.callout(seen),states[1-i].seen);
   if(Date.now()-lastSnapshot>30_000){lastSnapshot=Date.now();await save();await Promise.all(pages.map((p,i)=>p.locator('#game').screenshot({path:resolve(out,`latest-${i}.png`)})));}
   await pause(1000);
  }
  if(report.status==='running'){report.status='stopped';report.stopReason='wall-budget';}
 }catch(error){report.status='failed';report.failure=String(error.stack);}
 finally{
  report.endedEpoch=Date.now();const cleanupDeadline=Date.now()+RUN_BUDGET.cleanupMs,cleanupBound=(job,max,label)=>bounded(job,Math.max(1,Math.min(max,cleanupDeadline-Date.now())),label);
  for(let i=0;i<pages.length;i++)try{await cleanupBound(pages[i].evaluate(()=>window.__s02Coop?.stop('driver-teardown')),3000,'controller stop');const evidence=await cleanupBound(pages[i].evaluate(async()=>({...await window.__s02Coop?.evidence(),transportFailure:window.__cnd?.transportFailure})),5000,'final evidence');await writeFile(resolve(out,`actor-${i}.json`),JSON.stringify(evidence,null,2));await cleanupBound(pages[i].screenshot({path:resolve(out,`final-${i}.png`)}),5000,'final screenshot');}catch(error){(report.teardownErrors??=[]).push(String(error.message));}
  // Collect both final states first, then normal UI quit guest before host.
  for(const page of [...pages].reverse())try{await cleanupBound(page.evaluate(()=>{const id=window.__cnd?.game?.finished?'btn-end-menu':'btn-quit';document.getElementById(id)?.click();}),3000,'UI quit');}catch(error){(report.teardownErrors??=[]).push(String(error.message));}
  const releaseDeadline=Math.min(Date.now()+5000,cleanupDeadline);
  while(Date.now()<releaseDeadline&&report.roomAdmissions.some((admitted,actor)=>admitted&&!report.roomReleases.some(r=>r.actor===actor&&r.status===204)))await pause(100);
  report.roomLeaseReleaseConfirmed=[0,1].map(actor=>report.roomReleases.some(r=>r.actor===actor&&r.status===204));
  if(report.roomAdmissions.some((admitted,actor)=>admitted&&!report.roomLeaseReleaseConfirmed[actor])){report.status='failed';(report.teardownErrors??=[]).push('Admitted room lease DELETE204 not confirmed');}
  for(const [key,cleanup]of [['browserClosed',()=>browser?.close()],['viteClosed',()=>vite?.close()]]){try{await cleanupBound(Promise.resolve().then(cleanup),10000,key);report[key]=true;}catch(error){report[key]=false;report.status='failed';(report.teardownErrors??=[]).push(String(error.message));}}
  try{assertFrozen();for(const[p,hash]of Object.entries(hashes))if(createHash('sha256').update(await readFile(resolve(root,p))).digest('hex')!==hash)throw Error('Source bytes changed: '+p);}catch(error){report.status='failed';report.failure=String(error.message);report.fullPlaythrough=false;}
  await save();console.log(JSON.stringify({status:report.status,fullPlaythrough:report.fullPlaythrough,out,browserClosed:report.browserClosed,viteClosed:report.viteClosed,roomLeaseReleaseConfirmed:report.roomLeaseReleaseConfirmed,networkServiceStoppedByHarness:false}));
 }
 if(!report.fullPlaythrough||report.status!=='won'||report.errors.length||report.consoleErrors.length)process.exitCode=1;
 // Standalone owned CLI: all evidence/cleanup above is awaited before leaving
 // any residual library handles. Do not force-exit after failed GPU cleanup.
 if(report.browserClosed&&report.viteClosed){await new Promise(r=>process.stdout.write('',r));process.exit(process.exitCode||0);}
}
