// One real deployed Solo UI attempt. --prepare sends no HTTP and opens no browser.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {PUBLIC_CAMERA_PLAN as plan,requirePublicCameraGrant,cameraMouseX,PublicHttpLedger,persistPublicCameraVideo,publicPointerDiagnostics} from './miquang-public-camera-policy.mjs';
if(process.argv.includes('--prepare')||!process.argv.includes('--run')){console.log(JSON.stringify({prepared:true,gpuLaunched:false,httpSent:false,plan},null,2));process.exit(0);}
requirePublicCameraGrant(process.env);
const out=resolve(process.env.S01_PUBLIC_OUT??'raw/verification/s01-public-camera-20261110');await mkdir(out,{recursive:true});
await writeFile(resolve(out,'ATTEMPT-STARTED'),'Single attempt; preserve failures, do not reload/retry.\n',{flag:'wx'});
const hash=x=>createHash('sha256').update(x).digest('hex'),started=Date.now(),report={plan,declaredDeployedSource:plan.source,harnessCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),harnessHashes:{},startedAt:new Date().toISOString(),passed:false,stage:'launch',inputs:[],screenshots:[],errors:[],http:{cdpEncodedBytes:0,sdkTransferBytes:0,statuses:{},cacheEvents:0,blockedWrites:[]},cleanup:{}};
for(const name of ['miquang-public-camera.mjs','miquang-public-camera-policy.mjs'])report.harnessHashes[name]=hash(await readFile(new URL(name,import.meta.url)));
let server,browser,context,page,cdp,video,fatal,timer;const ledger=new PublicHttpLedger(),pending=new Set();let stopping=false;
const abort=new Promise((_,reject)=>{fatal=code=>{if(stopping)return;stopping=true;report.stopCode=code;void cdp?.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0}).catch(()=>{});void cdp?.send('Page.stopLoading').catch(()=>{});reject(Error(code));};});abort.catch(()=>{});
const bound=(promise,ms,code)=>{let t;return Promise.race([promise,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(code)),ms);})]).finally(()=>clearTimeout(t));};
const remaining=ms=>Math.max(1,Math.min(ms,plan.scenarioMs-(Date.now()-started)));
const note=(kind,text)=>{if(report.errors.length<100)report.errors.push({kind,text:String(text).slice(0,1500),atMs:Date.now()-started});};
const safeUrl=url=>{try{const u=new URL(url);return u.origin+u.pathname;}catch{return'non-http';}};
const meter=()=>{report.http.cdpEncodedBytes=ledger.bytes;report.http.observedBytes=Math.max(ledger.bytes,report.http.sdkTransferBytes);if(report.http.observedBytes>=plan.stopHttpBytes)fatal('http-early-stop-28MiB');};
const screenshot=async name=>{await page.screenshot({path:resolve(out,name),timeout:remaining(2500)});report.screenshots.push({name,atMs:Date.now()-started});};
const dom=()=>page.evaluate(()=>({title:document.title,url:location.origin+location.pathname,ingame:document.body.classList.contains('ingame'),screen:['boot','title','loading','pause','end'].find(id=>document.getElementById(id)?.classList.contains('show'))??'play',clock:document.getElementById('clock')?.textContent??'',lives:document.getElementById('mq-lives')?.textContent??'',pointerLocked:document.pointerLockElement===document.getElementById('game'),viewport:[innerWidth,innerHeight],canvas:[document.getElementById('game')?.width,document.getElementById('game')?.height],qualityControlValue:document.getElementById('set-quality')?.value,analogControlValue:document.getElementById('set-analog')?.value,devicePixelRatio}));
try{
 timer=setTimeout(()=>fatal('scenario-deadline-72s'),plan.scenarioMs);
 const {chromium}=await import(pathToFileURL(resolve(process.env.S01_PLAYWRIGHT_ROOT??'../s04/node_modules/playwright','index.mjs')).href);
 await Promise.race([(async()=>{
  server=await chromium.launchServer({headless:true,timeout:15000,args:['--enable-gpu','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[])]});browser=await chromium.connect(server.wsEndpoint(),{timeout:10000});
  context=await browser.newContext({viewport:plan.viewport,deviceScaleFactor:1,permissions:[],serviceWorkers:'block',recordVideo:{dir:out,size:plan.viewport}});
  // Pass ordinary read requests unchanged; abort unexpected external writes.
  await context.route('**/*',async route=>{const request=route.request();if(!['GET','HEAD','OPTIONS'].includes(request.method())){report.http.blockedWrites.push({method:request.method(),url:safeUrl(request.url())});await route.abort();fatal('unexpected-http-write-blocked');}else await route.continue();});
  page=await context.newPage();report.pointerDiagnostics={events:[]};await page.exposeBinding('__s01NativePointerSink',(_source,value)=>{if(report.pointerDiagnostics.events.length<100)report.pointerDiagnostics.events.push({atMs:Date.now()-started,...value});});video=page.video();page.setDefaultTimeout(remaining(8000));
  page.on('pageerror',e=>{note('pageerror',e.message);fatal('page-error');});page.on('console',m=>{if(['error','warning'].includes(m.type()))note('console-'+m.type(),m.text());if(m.type()==='error')fatal('console-error');});page.on('requestfailed',r=>note('requestfailed',safeUrl(r.url())+':'+r.failure()?.errorText));
  context.on('requestfinished',request=>{const task=request.sizes().then(s=>{const n=s.requestHeadersSize+s.requestBodySize+s.responseHeadersSize+s.responseBodySize;if(!Number.isFinite(n)||n<0){fatal('http-transfer-size-unavailable');return;}report.http.sdkTransferBytes+=n;meter();}).catch(()=>{}).finally(()=>pending.delete(task));pending.add(task);});
  page.on('response',response=>{const status=response.status();report.http.statuses[status]=(report.http.statuses[status]??0)+1;const request=response.request();if(request.isNavigationRequest()||request.resourceType()==='script'&&/\/assets\/index-[^/]+\.js$/.test(new URL(response.url()).pathname)){const task=response.body().then(body=>{report.observedEntry??=[];report.observedEntry.push({url:safeUrl(response.url()),status,sha256:hash(body),decodedBytes:body.length});}).catch(()=>{}).finally(()=>pending.delete(task));pending.add(task);}});
  cdp=await context.newCDPSession(page);await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent',e=>{if(e.redirectResponse){ledger.event(e.requestId,'redirect',Math.max(0,e.redirectResponse.encodedDataLength??0));meter();}});
  cdp.on('Network.responseReceived',e=>{ledger.event(e.requestId,'headers',Math.max(0,e.response.encodedDataLength??0));if(e.response.fromDiskCache||e.response.fromServiceWorker)report.http.cacheEvents++;meter();});
  cdp.on('Network.dataReceived',e=>{ledger.event(e.requestId,'data',Math.max(0,e.encodedDataLength??0));meter();});cdp.on('Network.loadingFinished',e=>{ledger.event(e.requestId,'finish',Math.max(0,e.encodedDataLength??0));meter();});
  report.stage='public-boot';await page.goto(plan.site,{waitUntil:'domcontentloaded',timeout:remaining(35000)});await page.locator('#title.show').waitFor({timeout:remaining(35000)});report.title=await dom();report.pointerDiagnostics.atTitle=await page.evaluate(publicPointerDiagnostics,'install');await screenshot('01-title.png');
  report.gpu=await page.evaluate(()=>{const canvas=document.getElementById('game'),gl=canvas.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');return gl?{renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),version:gl.getParameter(gl.VERSION),contextLost:gl.isContextLost()}:null;});
  if(!report.gpu||report.gpu.contextLost)throw Error('existing-webgl-context-unavailable');
  report.stage='solo-ui';await page.locator('#btn-solo').click();await page.locator('body.ingame').waitFor({timeout:remaining(25000)});await page.locator('#loading.show').waitFor({state:'hidden',timeout:remaining(25000)});await screenshot('02-ingame.png');
  report.pointerDiagnostics.beforeCanvasClick=await page.evaluate(publicPointerDiagnostics);if(!report.pointerDiagnostics.beforeCanvasClick.pointerLocked)await page.mouse.click(500,350);await page.waitForFunction(()=>document.pointerLockElement===document.getElementById('game'),null,{timeout:remaining(2500)});report.before=await dom();report.pointerDiagnostics.afterLock=await page.evaluate(publicPointerDiagnostics);
  report.stage='normal-input-video';report.inputStartedAtMs=Date.now()-started;const inputStart=performance.now();let walking=true;await page.keyboard.down('KeyW');
  try{for(let tick=0;tick<plan.videoMs/plan.inputTickMs;tick++){
   const elapsed=performance.now()-inputStart;if(elapsed>=plan.videoMs)break;
   if(walking&&elapsed>=2000){await page.keyboard.up('KeyW');walking=false;}
   const x=cameraMouseX(elapsed);await page.mouse.move(x,350);report.inputs.push({atMs:Date.now()-started,mouseX:x,mouseY:350,walkHeld:walking});
   if([150,250,350].includes(tick))await screenshot(`direction-${tick}.png`);
   if(tick%50===0){const state=await dom();if(!state.pointerLocked||state.screen!=='play')throw Error('pointer-lock-or-gameplay-lost');}
   const next=Math.min(plan.videoMs,(tick+1)*plan.inputTickMs),delay=next-(performance.now()-inputStart);if(delay>0)await new Promise(r=>setTimeout(r,delay));
  }}finally{await page.keyboard.up('KeyW').catch(()=>{});}
  report.inputWallMs=performance.now()-inputStart;report.after=await dom();await screenshot('03-after-turns.png');
  if(report.inputWallMs<19500||report.before.clock===report.after.clock||!report.after.pointerLocked||!report.after.ingame)throw Error('continuous-input-or-game-clock-not-confirmed');
  report.passed=true;report.stage='captured';
 })(),abort]);
}catch(error){report.passed=false;report.failure={stage:report.stage,message:String(error.message).slice(0,1500)};if(page&&!page.isClosed()){report.pointerDiagnostics??={events:[]};report.pointerDiagnostics.atFailure=await bound(page.evaluate(publicPointerDiagnostics),500,'pointer-diagnostics-timeout').catch(()=>({unavailable:true}));}if(page&&!page.isClosed())await bound(page.screenshot({path:resolve(out,'failure.png'),timeout:800}),1000,'failure-screenshot-timeout').catch(()=>{});}
finally{
 clearTimeout(timer);stopping=true;
 if(page&&!page.isClosed()){
  await bound(page.keyboard.up('KeyW'),400,'keyup-cleanup').catch(()=>{});
  await bound((async()=>{await page.keyboard.press('Escape');await page.locator('#pause.show').waitFor({timeout:1200});await page.locator('#btn-quit').click({timeout:1200});await page.locator('#title.show').waitFor({timeout:1200});report.cleanup.uiReturnedToTitle=true;})(),3300,'ui-quit-timeout').catch(()=>{report.cleanup.uiReturnedToTitle=false;});
 }
 await bound(Promise.allSettled([...pending]),500,'pending-metrics-timeout').catch(()=>{});
 if(context)report.cleanup.contextClosed=await bound(context.close(),6500,'context-video-close-timeout').then(()=>true).catch(()=>false);
 if(video){try{report.video=await persistPublicCameraVideo(video,resolve(out,'public-solo-continuous.webm'),bound);}catch(error){report.video={finalizationUnconfirmed:true,message:String(error.message).slice(0,1500)};}}
 if(server){await bound(server.close(),2000,'browser-close-timeout').catch(()=>bound(server.kill(),1000,'browser-kill-timeout').catch(()=>server.process()?.kill('SIGKILL')));const proc=server.process();report.cleanup.browserExited=!!proc&&(proc.exitCode!==null||proc.signalCode!==null);}
 report.http.cdpEncodedBytes=ledger.bytes;report.http.observedBytes=Math.max(ledger.bytes,report.http.sdkTransferBytes);report.wallMs=Date.now()-started;report.finishedAt=new Date().toISOString();
 report.http.boundary='Max of streamed/final per-request CDP encoded receive totals and completed Playwright transfer sizes (request+response). Conservative early stop28MiB, cap32MiB; in-flight overflow is failure, not hidden. Normal browser UI resources only; no full-dist download/reload/retry. Routing passes read requests unchanged and blocks mutating HTTP methods; no response-body rewrite.';
 report.scope='One production UI Solo, no private app handles, seed/pose/time/AI edits, microphone permission/action, local server or provider writes. Source8df is root-declared deployment provenance; observed normal entry URL/hash is recorded, no independent bundle-to-commit attestation.';
 if(report.wallMs>plan.wallMs||report.http.observedBytes>plan.httpBytes||!report.cleanup.contextClosed||!report.cleanup.browserExited||!report.video?.path){report.passed=false;report.budgetOrCleanupFailure=true;}
 await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:report.cleanup.browserExited?'released':'cleanup-required',browserExited:report.cleanup.browserExited,contextClosed:report.cleanup.contextClosed,passed:report.passed,wallMs:report.wallMs,httpBytes:report.http.observedBytes},null,2)+'\n');
 console.log(JSON.stringify({artifact:out,passed:report.passed,failure:report.failure,wallMs:report.wallMs,httpBytes:report.http.observedBytes,cleanup:report.cleanup,video:report.video}));if(!report.passed)process.exitCode=1;
}
