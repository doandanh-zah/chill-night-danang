import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeGamePlan,requireGameGrant,summarizeFrames,boundedGameCase} from './miquang-game-plan.mjs';
import {runActualGameCase} from './miquang-game-frame.mjs';

const ownRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),plan=makeGamePlan();
if(process.argv.includes('--prepare')){
  console.log(JSON.stringify({preparedOnly:true,gpuLaunched:false,requires:['new root GPU grant after S02 freeze','exact pristine frozen source SHA/worktree','S02 __cnd.benchmarkV1 hooks'],...plan},null,2));
}else{
  // Hard gate BEFORE importing Vite/Playwright or starting any browser/server.
  const sourceRef=process.env.S04_SOURCE_REF,sourceRoot=process.env.S04_SOURCE_ROOT;
  requireGameGrant(sourceRef,process.env.S04_GPU_GRANT);
  if(!sourceRoot)throw Error('Read-only frozen source worktree required');
  const git=(...args)=>execFileSync('git',args,{cwd:sourceRoot,encoding:'utf8'}).trim();
  function assertFrozen(){
    if(git('rev-parse','HEAD')!==sourceRef)throw Error('Frozen source HEAD changed');git('diff','--exit-code','HEAD','--');
    if(git('ls-files','--others','--exclude-standard','--','src','public','index.html','package.json','package-lock.json'))throw Error('Untracked served source/assets are outside the frozen manifest');
  }
  assertFrozen();
  if(!(await readFile(resolve(sourceRoot,'src/main.js'),'utf8')).includes('benchmarkV1'))throw Error('S02 DEV benchmarkV1 hook missing; stop before browser/GPU launch');
  const out=resolve(ownRoot,process.env.OUT||`raw/verification/s04-render/actual-game-${sourceRef.slice(0,8)}`);await mkdir(out,{recursive:true});
  const paths=git('ls-files','src','public/assets','index.html','package.json','package-lock.json').split('\n').filter(Boolean),hashes={};
  for(const path of paths)hashes[path]=createHash('sha256').update(await readFile(resolve(sourceRoot,path))).digest('hex');
  const report={plan,sourceRef,sourceRoot,sourceHashes:hashes,scope:'Actual frozen V2 Game DEV source. Seven additional avatars/remote torches are labelled render fixtures only. Manual fixed-dt frame pump advances normal Game AI/street; no state/time/win injection.',cases:[],boot:[],status:'running'};
  const batchStarted=performance.now();
  const {createServer}=await import('vite'),{chromium}=await import('playwright');
  let server,browser;
  try{
    server=await createServer({root:sourceRoot,configFile:false,cacheDir:resolve(out,'vite-cache'),logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[sourceRoot]},watch:{ignored:['**/raw/**','**/docs/**']}}});
    await server.listen();const url=`http://127.0.0.1:${server.httpServer.address().port}`;
    browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--enable-precise-memory-info',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
    for(const quality of ['low','high']){
      const context=await browser.newContext({viewport:plan.viewport,deviceScaleFactor:1}),page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/.test(m.text()))errors.push(m.text());});
      await page.addInitScript(quality=>{localStorage.setItem('cnd.lang','vi');localStorage.setItem('cnd.settings',JSON.stringify({quality,fps:60,analog:'light',vol:0,ambVol:0,name:'S04 render fixture'}));},quality);
      const navigation=performance.now();
      await boundedGameCase(async()=>{await page.goto(url);await page.waitForSelector('#title.show',{timeout:180000});},Math.min(180000,plan.maxBatchWallMs-(performance.now()-batchStarted)));
      const bootMs=performance.now()-navigation;
      const hooks=await page.evaluate(()=>({version:window.__cnd?.benchmarkV1?.version,startSolo:typeof window.__cnd?.benchmarkV1?.startSolo,setManualFrames:typeof window.__cnd?.benchmarkV1?.setManualFrames}));
      if(hooks.version!==1||hooks.startSolo!=='function'||hooks.setManualFrames!=='function')throw Error('Frozen source lacks requested benchmarkV1 DEV hooks; do not rewrite main in transit');
      report.boot.push({quality,bootMs,freshContext:true,cacheLimit:'OS/browser-driver cache not controlled',resources:await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>({name:r.name,duration:r.duration,transferSize:r.transferSize,decodedBodySize:r.decodedBodySize})))});
      for(const test of plan.cases.filter(c=>c.quality===quality)){
        assertFrozen();const start=performance.now();
        const budget=Math.min(plan.maxCaseWallMs,plan.maxBatchWallMs-(performance.now()-batchStarted));
        const run=await boundedGameCase(()=>page.evaluate(runActualGameCase,{...plan,...test}),budget);
        run.wallMs=performance.now()-start;run.summary=summarizeFrames(run.rows,plan.excludedTicks);run.errors=[...errors];
        run.pathHash=createHash('sha256').update(JSON.stringify(run.path)).digest('hex');
        if(run.glError||errors.length)throw Error(`${test.id} GL/page/shader error: ${JSON.stringify({gl:run.glError,errors})}`);
        await page.locator('#game').screenshot({path:resolve(out,`${test.id}.png`)});
        await writeFile(resolve(out,`${test.id}-frames.json`),JSON.stringify(run));
        const {rows,path,...summary}=run;report.cases.push(summary);
        await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
        console.log(JSON.stringify({id:test.id,summary:run.summary,ai:run.ai,street:run.street,distance:run.distance,renderer:run.environment.renderer}));
      }
      await context.close();
    }
    assertFrozen();
    for(const [path,hash]of Object.entries(hashes))if(createHash('sha256').update(await readFile(resolve(sourceRoot,path))).digest('hex')!==hash)throw Error(`Source bytes changed during measurement: ${path}`);
    // Mismatched paths are retained as a failed comparability result, never
    // silently treated as a faster pipeline or repaired with a teleport.
    if(new Set(report.cases.map(c=>c.pathHash)).size!==1)throw Error('Case paths diverged; do not accept as matched-path comparison');
    report.status='completed';
  }catch(error){report.status='failed';report.failure=error.stack;throw error;
  }finally{
    await browser?.close();await server?.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
  }
}
