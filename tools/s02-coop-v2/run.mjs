import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {LIMITS,requireGrant} from './plan.mjs';
import {installController} from './browser-controller.mjs';
const ownRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const proposal={preparedOnly:true,gpuLaunched:false,roles:{host:'chef: wood first, batch cookware, stock, garnish/bowl, meal and hold',guest:'provisioner: typed trade, cash/transfer, altar, real vendor'},limits:LIMITS,requires:['root approval AFTER S04 GPU release','pristine composed source with approved vendor audio A and credits','S02_COOP_SOURCE_REF 40-character SHA plus identical root-issued S02_COOP_GPU_GRANT','separate frozen worktree; no HMR or source patching'],boundary:'CPU preparation only; no game playthrough proven'};
if(process.argv.includes('--prepare')){console.log(JSON.stringify(proposal,null,2));}
else{
 // This hard gate occurs before Vite, Playwright, servers or browser imports.
 const sourceRef=process.env.S02_COOP_SOURCE_REF,root=process.env.S02_COOP_SOURCE_ROOT;
 requireGrant({sourceRef,grant:process.env.S02_COOP_GPU_GRANT});if(!root)throw Error('No frozen S02_COOP_SOURCE_ROOT');
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 const assertFrozen=()=>{if(git('rev-parse','HEAD')!==sourceRef)throw Error('Frozen SHA changed');git('diff','--exit-code','HEAD','--');if(git('ls-files','--others','--exclude-standard','--','src','public','index.html','tools/s02-coop-v2'))throw Error('Untracked served source');};
 assertFrozen();
 const out=resolve(process.env.S02_COOP_OUT||ownRoot+'/raw/verification/s02-coop-'+sourceRef.slice(0,8));await mkdir(out,{recursive:true});
 const paths=git('ls-files','src','public','index.html','package.json','package-lock.json','tools/s02-coop-v2').split('\n').filter(Boolean),hashes={};
 for(const p of paths)hashes[p]=createHash('sha256').update(await readFile(resolve(root,p))).digest('hex');
 const report={sourceRef,sourceRoot:root,sourceHashes:hashes,roles:proposal.roles,limits:LIMITS,status:'starting',gpuLaunched:false,fullPlaythrough:false,errors:[],consoleErrors:[],boundary:'two browser contexts, actual normal wall-clock Game; local managed PeerJS DIRECT, not WAN/TURN/real mic/physical device; scripted Input and DOM UI; observed camera/LOS callouts are test-side cooperation, not voice verification'};
 const save=()=>writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
 let browser,vite,network,pages=[];
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const bounded=(job,ms,what)=>Promise.race([job,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error(what+' timed out')),ms);t.unref();})]);
 try{
  const{createServer}=await import('vite'),{chromium}=await import('playwright');
  vite=await createServer({root,configFile:false,cacheDir:resolve(out,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});await vite.listen();
  const origin='http://127.0.0.1:'+vite.httpServer.address().port;
  const{createNetworkService}=await import(pathToFileURL(resolve(root,'server/network.mjs'))),{readConfig}=await import(pathToFileURL(resolve(root,'server/network-config.mjs')));
  network=createNetworkService({...readConfig({NETWORK_ALLOW_DIRECT:'true'}),origins:[origin]});await new Promise(r=>network.server.listen(0,'127.0.0.1',r));
  const backend='http://127.0.0.1:'+network.server.address().port;
  browser=await chromium.launch({headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});report.gpuLaunched=true;
  const bootStarted=Date.now();
  for(let i=0;i<2;i++){
   const context=await browser.newContext({viewport:{width:1000,height:700},deviceScaleFactor:1}),page=await context.newPage();pages.push(page);page.setDefaultTimeout(15_000);
   page.on('pageerror',e=>report.errors.push({actor:i,message:e.message.slice(0,300)}));page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push({actor:i,message:m.text().slice(0,300)});});
   await page.addInitScript(()=>localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,analog:'light',vol:.3,ambVol:.4})));
   await bounded((async()=>{await page.goto(origin);await page.waitForSelector('#title.show');})(),LIMITS.bootMs,'boot');
   await page.evaluate(async backend=>{(await import('/src/i18n.js')).setLang('vi');const{Net}=await import('/src/net.js'),setup=Net.prototype.setup;Net.prototype.setup=function(code){this.options.serviceUrl=backend;this.options.requireRelay=false;return setup.call(this,code);};},backend);
   const renderer=await page.evaluate(()=>{const gl=__cnd.post.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');return d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);});
   if(!/Metal|Apple/.test(renderer))throw Error('Software/unexpected renderer: '+renderer);(report.renderers??=[]).push(renderer);
  }
  report.bootMs=Date.now()-bootStarted;
  await pages[0].locator('#name').fill('S02 Chef');await pages[0].locator('#btn-host').click();await pages[0].waitForSelector('#lobby.show');
  const code=await pages[0].locator('#lobby-code').textContent();await pages[1].locator('#name').fill('S02 Provisioner');await pages[1].locator('#code').fill(code);await pages[1].locator('#btn-join').click();await pages[1].waitForSelector('#lobby.show');
  await pages[0].waitForFunction(()=>document.querySelectorAll('#lobby-players li').length===2);
  report.roundStartEpoch=Date.now();await pages[0].locator('#btn-start').click();
  await bounded(Promise.all(pages.map(p=>p.waitForFunction(()=>window.__cnd?.game?.started))),LIMITS.bootMs,'round readiness');
  const baseline=await Promise.all(pages.map(p=>p.evaluate(()=>({id:__cnd.game.myId,roundId:__cnd.game.run.roundId,seed:__cnd.game.seed,vendorSpeechReady:__cnd.audio.atmosphere?.vendorSpeechReady===true,version:__cnd.game.run.version}))));report.baseline=baseline;
  if(baseline[0].roundId!==baseline[1].roundId||baseline[0].seed!==baseline[1].seed)throw Error('Round identity mismatch');
  if(!baseline.every(b=>b.vendorSpeechReady))throw Error('Approved vendor audio A not ready in frozen source; no silent substitution');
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
  report.endedEpoch=Date.now();
  for(let i=0;i<pages.length;i++)try{await bounded(pages[i].evaluate(()=>window.__s02Coop?.stop('driver-teardown')),3000,'controller stop');const evidence=await bounded(pages[i].evaluate(async()=>({trace:window.__s02Coop?.trace,final:window.__cnd?.game?.projection(),transportFailure:window.__cnd?.transportFailure,diagnostics:await window.__cnd?.game?.net.diagnostics(),ai:{elapsed:window.__cnd?.game?.elapsed,state:window.__cnd?.game?.mon.s}})),5000,'final evidence');await writeFile(resolve(out,`actor-${i}.json`),JSON.stringify(evidence,null,2));await bounded(pages[i].screenshot({path:resolve(out,`final-${i}.png`)}),5000,'final screenshot');}catch(error){(report.teardownErrors??=[]).push(String(error.message));}
  for(const [key,cleanup]of [['browserClosed',()=>browser?.close()],['viteClosed',()=>vite?.close()],['localRoomClosed',async()=>{if(network){network.server.closeAllConnections();await network.close();}}]]){try{await bounded(Promise.resolve().then(cleanup),10000,key);report[key]=true;}catch(error){report[key]=false;report.status='failed';(report.teardownErrors??=[]).push(String(error.message));}}
  try{assertFrozen();for(const[p,hash]of Object.entries(hashes))if(createHash('sha256').update(await readFile(resolve(root,p))).digest('hex')!==hash)throw Error('Source bytes changed: '+p);}catch(error){report.status='failed';report.failure=String(error.message);report.fullPlaythrough=false;}
  await save();console.log(JSON.stringify({status:report.status,fullPlaythrough:report.fullPlaythrough,out,browserClosed:report.browserClosed,viteClosed:report.viteClosed,localRoomClosed:report.localRoomClosed}));
 }
 if(!report.fullPlaythrough||report.status!=='won'||report.errors.length)process.exitCode=1;
 // Standalone owned CLI: all evidence/cleanup above is awaited before leaving
 // any residual library handles. Do not force-exit after failed GPU cleanup.
 if(report.browserClosed&&report.viteClosed&&report.localRoomClosed){await new Promise(r=>process.stdout.write('',r));process.exit(process.exitCode||0);}
}
