import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import net from 'node:net';
const plan={before:'80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6',after:'8dfeb0476515f70495fa73d6bd892683ee763293',seed:48271,viewport:{width:1000,height:700},headings:[0,-15,15,-45,45,-90,90,180,0],modes:['off','light'],maxSources:2,maxImages:36,maxWallMs:120000,pathHash:'13a7d61b2c49742e8ffe87c55c00233789fa461bd61e2396497c396b56fd9a94'};
if(process.argv.includes('--prepare')){console.log(JSON.stringify({gpuLaunched:false,plan},null,2));process.exit(0);}
if(process.env.S01_GPU_GRANT!==plan.after)throw Error('Separate root GPU grant matching8dfeb04 required before browser/Vite import');
const ownRoot=process.cwd(),s04Root=resolve(process.env.S04_HARNESS_ROOT??'../s04'),out=resolve('docs/miquang-v2/S01-evidence/facade-capture-8dfeb04');await mkdir(out,{recursive:true});
const hash=x=>createHash('sha256').update(x).digest('hex'),git=(root,...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8'}).trim();
const sources=[{id:'before',root:process.env.S01_BEFORE_ROOT,ref:plan.before},{id:'after',root:process.env.S01_AFTER_ROOT,ref:plan.after}];
const report={plan,status:'prepared',sources:[],harness:{commit:git(ownRoot,'rev-parse','HEAD'),files:{}},cleanup:[],gpuLaunched:false};
const assertFrozen=s=>{if(!s.root||git(s.root,'rev-parse','HEAD')!==s.ref)throw Error('Pristine exact detached source required');if(git(s.root,'status','--porcelain','--untracked-files=no'))throw Error('Frozen tracked source dirty');if(git(s.root,'ls-files','--others','--exclude-standard','--','src','public','index.html','package.json','package-lock.json'))throw Error('Untracked served files');};
for(const s of sources){assertFrozen(s);s.hashes={};for(const p of git(s.root,'ls-files','src','public/assets','index.html','package.json','package-lock.json').split('\n'))s.hashes[p]=hash(await readFile(resolve(s.root,p)));}
for(const [root,p]of [[ownRoot,'tools/miquang-facade-capture.mjs'],[ownRoot,'tools/miquang-facade-capture-frame.mjs'],[s04Root,'tools/s04-render/miquang-game-frame.mjs'],[s04Root,'tools/s04-render/miquang-game-metrics.mjs']])report.harness.files[p]=hash(await readFile(resolve(root,p)));
const {runActualGameCase}=await import(pathToFileURL(resolve(s04Root,'tools/s04-render/miquang-game-frame.mjs')).href);
const {createServer}=await import(pathToFileURL(resolve(s04Root,'node_modules/vite/dist/node/index.js')).href),{chromium}=await import(pathToFileURL(resolve(s04Root,'node_modules/playwright/index.mjs')).href);
const batchStart=performance.now();let browser,server,page;
const bounded=async(task,ms)=>{let t;try{return await Promise.race([task(),new Promise((_,reject)=>{t=setTimeout(()=>reject(Error('Granted capture budget exhausted')),ms);})]);}finally{clearTimeout(t);}};
const closedPort=port=>new Promise(resolve=>{const socket=net.connect({port,host:'127.0.0.1'});socket.once('connect',()=>{socket.destroy();resolve(false);});socket.once('error',()=>resolve(true));socket.setTimeout(800,()=>{socket.destroy();resolve(false);});});
try{
 report.gpuLaunched=true;report.startedAt=new Date().toISOString();
 await bounded(async()=>{
  browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
  for(const s of sources){
   assertFrozen(s);const row={id:s.id,ref:s.ref,sourceRoot:s.root,sourceHashes:s.hashes,frames:[],turns:[],errors:[]};report.sources.push(row);
   server=await createServer({root:s.root,configFile:false,cacheDir:resolve(out,`vite-cache-${s.id}`),logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[s.root,ownRoot,s04Root]},watch:{ignored:['**/raw/**','**/docs/**']}}});await server.listen();row.port=server.httpServer.address().port;
   const context=await browser.newContext({viewport:plan.viewport,deviceScaleFactor:1});page=await context.newPage();
   page.on('pageerror',e=>row.errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/.test(m.text()))row.errors.push(m.text());});
   await page.addInitScript(()=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality:'high',fps:60,analog:'off',vol:0,ambVol:0,name:'S01 facade capture'}));});
   await page.goto(`http://127.0.0.1:${row.port}`);await page.waitForSelector('#title.show',{timeout:30000});
   const run=await page.evaluate(runActualGameCase,{seed:plan.seed,quality:'high',torches:1,analog:'off',dt:1/60,warmupTicks:2100,measuredTicks:240,metricsModuleUrl:`/@fs${s04Root}/tools/s04-render/miquang-game-metrics.mjs`});
   row.controllerPathHash=hash(JSON.stringify(run.path));row.controller=run;delete row.controller.rows;
   if(row.controllerPathHash!==plan.pathHash)throw Error('Controller path diverged; no teleport or forced alignment');
   const helperUrl=`/@fs${ownRoot}/tools/miquang-facade-capture-frame.mjs`;
   row.initial=await page.evaluate(async a=>(await import(a.helperUrl)).initializeFacadeCapture(a),{helperUrl,threeUrl:`/@fs${s04Root}/node_modules/three/build/three.module.js`,cullUrl:'/src/culling.js'});
   for(let i=0;i<plan.headings.length;i++){
    const degrees=plan.headings[i];if(i)row.turns.push(await page.evaluate(async a=>(await import(a.helperUrl)).turnFacadeCapture(a),{helperUrl,degrees}));
    for(const mode of plan.modes){
     const frame=await page.evaluate(async a=>(await import(a.helperUrl)).readFacadeCapture(a),{helperUrl,mode,index:i,degrees});
     if(frame.glError||frame.activeTorches!==1||!frame.renderer.includes('Metal'))throw Error('GL/torch/native backend guard failed');
     for(const f of frame.facade){const expected=s.id==='after'||f.id==='infill/231/3596';if((f.hits>0)!==expected)throw Error(`Actual facade ray mismatch:${s.id}:${f.id}`);}
     frame.path=`${s.id}-${i}-${mode}.png`;await page.locator('#game').screenshot({path:resolve(out,frame.path)});row.frames.push(frame);
    }
   }
   row.close=await page.evaluate(()=>{const g=window.__cnd.game;window.dispatchEvent(new Event('beforeunload'));return{gameDestroyed:g.destroyed,netClosed:g.net.closed};});
   if(!row.close.gameDestroyed||!row.close.netClosed)throw Error('Actual solo room did not close');
   await context.close();page=null;await server.close();server=null;row.portClosed=await closedPort(row.port);if(!row.portClosed)throw Error('Vite port still listening');
   assertFrozen(s);for(const [p,expected]of Object.entries(s.hashes))if(hash(await readFile(resolve(s.root,p)))!==expected)throw Error('Source or asset changed');
   await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({source:s.id,images:row.frames.length,turnFrames:row.turns.reduce((n,t)=>n+t.frames,0),roomClosed:row.close,portClosed:row.portClosed}));
  }
  report.status='completed';
 },110000);
}catch(error){report.status='failed';report.failure=error.stack;throw error;}
finally{
 if(page)await bounded(()=>page.close(),2000).catch(()=>{});
 if(browser)await bounded(()=>browser.close(),4000).catch(()=>{});
 if(server)await bounded(()=>server.close(),2000).catch(()=>{});
 report.wallMs=performance.now()-batchStart;report.finishedAt=new Date().toISOString();report.cleanup={browserClosed:!browser?.isConnected(),serversClosed:!server?.httpServer?.listening};report.cleanup.gpuReleased=report.cleanup.browserClosed&&report.cleanup.serversClosed;if(!report.cleanup.gpuReleased)report.status='failed';
 if(report.wallMs>plan.maxWallMs){report.status='failed';report.budgetExceeded=true;}
 await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
 await writeFile(resolve(out,'GPU-DONE.json'),JSON.stringify({status:report.cleanup.gpuReleased?'released-to-S02':'cleanup-required',ref:plan.after,reportStatus:report.status,...report.cleanup,wallMs:report.wallMs},null,2));
 console.log(JSON.stringify({status:report.status,wallMs:report.wallMs,...report.cleanup}));
}
