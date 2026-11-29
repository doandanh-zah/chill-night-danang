// One browser, sequential quality passes, production-bundled map diagnostic.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {resolve, dirname, extname, sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {loadavg, platform, release, totalmem, freemem, cpus} from 'node:os';
import {build} from 'vite';
import {chromium} from 'playwright';

const root=process.cwd(),out=resolve(process.env.MAP_BASELINE_OUT??'../finalist-map-artifacts/baseline-455bf4c');
assert(out!==root&&!out.startsWith(root+sep),'Raw evidence/build must be outside served checkout');
await mkdir(dirname(out),{recursive:true});
await mkdir(out); // Each attempt gets a new directory; never overwrite evidence.
const survey=JSON.parse(await readFile('docs/miquang-v2/finalist-map/evidence/survey.json'));
const sha=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const initialHashes=Object.fromEntries(await Promise.all(Object.keys(survey.sourceHashes).map(async p=>[p,hash(await readFile(p))])));
assert.equal(survey.source,sha());assert.deepEqual(initialHashes,survey.sourceHashes);
const runtimeDirty=execFileSync('git',['status','--porcelain','--untracked-files=no','--','src','public','index.html','package.json','package-lock.json'],{encoding:'utf8'}).trim();
assert.equal(runtimeDirty,'','Runtime source must stay pristine');
const lock=resolve(root,'../FINALIST_GPU.lock');await mkdir(lock); // never break someone else's lease
await writeFile(resolve(lock,'owner.json'),JSON.stringify({pid:process.pid,root,source:sha(),at:new Date().toISOString()}));
const report={source:sha(),finalistBaseSha:null,fixture:'Production-bundled V2 World + current PostFX; diagnostic daylight .85, fixed time, no Game/AI/shop/ritual actors/audio. Not production gameplay acceptance.',
  sourceHashes:initialHashes,startedAt:new Date().toISOString(),videoEnabledDuringMeasurement:true,
  metric:'frameMs = rAF callback interval during continuous 4 m out/back and 360-degree rotation, after warm-up. submitMs = CPU time of update/culling/post submission; not GPU execution time. Draw/triangle counts accumulate all post passes (info.autoReset=false). Screenshot calls excluded from samples.',
  host:{platform:platform(),release:release(),cpu:cpus()[0].model,cpus:cpus().length,totalmem:totalmem(),freemem:freemem(),loadavg:loadavg()},profiles:[],errors:[],cleanup:{}};
let browser,server,context;
const save=()=>writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const quantile=(values,q)=>{const a=[...values].sort((a,b)=>a-b);return a[Math.max(0,Math.ceil(a.length*q)-1)];};
try{
  const dist=resolve(out,'fixture-dist');
  await build({root,base:'/',configFile:false,envDir:false,cacheDir:resolve(out,'vite-cache'),logLevel:'warn',build:{outDir:dist,emptyOutDir:true,rollupOptions:{input:resolve(root,'tools/finalist-map/fixture.html')}}});
  const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.svg':'image/svg+xml','.css':'text/css'};
  server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(dist,'.'+pathname);if(!file.startsWith(dist+sep))throw Error('Invalid path');const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${server.address().port}`;report.origin=origin;
  browser=await chromium.launch({headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']});
  report.browser=browser.version();
  for(const quality of ['low','high']){
    context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,recordVideo:{dir:resolve(out,'video-tmp'),size:{width:1280,height:720}}});
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    const page=await context.newPage(),video=page.video();page.on('pageerror',e=>report.errors.push({quality,message:e.message}));
    page.on('console',m=>{if(m.type()==='error')report.errors.push({quality,console:m.text()});});
    await page.goto(`${origin}/tools/finalist-map/fixture.html?quality=${quality}`,{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>window.mapBaselineReady,null,{timeout:90000});
    const profile=await page.evaluate(()=>({renderer:mapBaseline.renderer,settings:mapBaseline.settings,inventory:mapBaseline.inventory}));
    assert(profile.renderer.includes('Metal'),'Reject software rendering as native performance evidence');profile.quality=quality;profile.stations=[];report.profiles.push(profile);
    for(const station of survey.stations){
      const measured=await page.evaluate(s=>mapBaseline.station(s),station),samples=measured.samples;
      assert(samples.length>=60,`Insufficient native samples: ${quality}/${station.id}`);
      const summary={id:station.id,samples:samples.length,frameMs:{p50:quantile(samples.map(s=>s.frameMs),.5),p95:quantile(samples.map(s=>s.frameMs),.95),max:Math.max(...samples.map(s=>s.frameMs))},
        submitMs:{p50:quantile(samples.map(s=>s.submitMs),.5),p95:quantile(samples.map(s=>s.submitMs),.95)},
        calls:{p50:quantile(samples.map(s=>s.calls),.5),p95:quantile(samples.map(s=>s.calls),.95),max:Math.max(...samples.map(s=>s.calls))},
        triangles:{p50:quantile(samples.map(s=>s.triangles),.5),p95:quantile(samples.map(s=>s.triangles),.95),max:Math.max(...samples.map(s=>s.triangles))},
        screenshot:`${quality}-${station.id}.png`,raw:`${quality}-${station.id}.json`};
      await writeFile(resolve(out,summary.raw),JSON.stringify(measured)+'\n');
      await page.screenshot({path:resolve(out,summary.screenshot)});profile.stations.push(summary);await save();
      console.log(JSON.stringify({quality,...summary}));
    }
    await page.evaluate(()=>mapBaseline.dispose());await context.close();context=null;
    await video.saveAs(resolve(out,`${quality}-continuous.webm`));profile.video=`${quality}-continuous.webm`;await save();
  }
  assert.deepEqual(report.errors,[]);report.completed=true;
}catch(error){report.completed=false;report.errors.push({message:error.stack});process.exitCode=1;}
finally{
  if(context)await context.close().catch(e=>report.errors.push({cleanup:e.message}));
  if(browser){await browser.close();report.cleanup.browserClosed=true;}
  if(server){await new Promise(r=>server.close(r));report.cleanup.httpClosed=true;}
  report.runtimeUnchanged=true;for(const[p,h]of Object.entries(initialHashes))if(hash(await readFile(p))!==h)report.runtimeUnchanged=false;
  if(!report.runtimeUnchanged){report.completed=false;report.errors.push({message:'Runtime source changed during capture'});process.exitCode=1;}
  await rm(lock,{recursive:true});report.cleanup.lockReleased=true;report.endedAt=new Date().toISOString();await save();
}
console.log(JSON.stringify({completed:report.completed,errors:report.errors,cleanup:report.cleanup,out}));
