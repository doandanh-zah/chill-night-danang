// Explicit coordinator slot only. Isolated art checks, never an FPS benchmark.
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const profile=process.env.S06_CAPTURE_PROFILE||'robe';
if(!['full','robe','cuff-low'].includes(profile))throw Error('S06_CAPTURE_PROFILE must be full, robe or cuff-low');
const gpuMarker='/private/tmp/chillnight-miquang-v2-20261109/s04/docs/miquang-v2/S04-GPU-DONE.json';
let ownRelease;
try{ownRelease=JSON.parse(await fs.readFile('docs/miquang-v2/S06-GPU-DONE.json','utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
if(ownRelease?.requiresCoordinatorRegrant&&process.env.S06_GPU_GRANTED!=='1')throw Error('S06 released GPU; an explicit new coordinator grant is required before capture.');
if(process.env.S06_GPU_GRANTED!=='1'){
 try{await fs.access(gpuMarker);}catch{throw Error('S06 GPU capture gated: wait for coordinator grant (S06_GPU_GRANTED=1).');}
}
const url=new URL(process.env.S06_URL||'http://127.0.0.1:5266/tools/miquang-actors/studio.html');
url.searchParams.set('profile',profile==='cuff-low'?'robe':profile);
const dir='docs/miquang-v2/s06-evidence';
const reportName=profile==='cuff-low'?'robe-low-verification.json':profile==='robe'?'robe-studio-verification.json':'studio-verification.json';
const robeShots=[
 ['robe-walk-high',{kind:'pursuer',state:'walk',time:.25}],
 ['robe-walk-low',{kind:'pursuer',state:'walk',time:.25,quality:'low'}],
 ['robe-chase-high',{kind:'pursuer',state:'chase',time:.20}],
 ['robe-chase-low',{kind:'pursuer',state:'chase',time:.20,quality:'low'}],
 ['robe-cuff-capture-late-high',{kind:'pursuer',state:'capture',time:.99}],
 ['robe-cuff-capture-late-low',{kind:'pursuer',state:'capture',time:.99,quality:'low'}],
];
const fullShots=[
 ['selected-ghost-idle',{kind:'pursuer'}],
 ['selected-ghost-walk',{kind:'pursuer',state:'walk',time:.25}],
 ['selected-ghost-chase',{kind:'pursuer',state:'chase',time:.33}],
 ['selected-ghost-capture',{kind:'pursuer',state:'capture',time:.65}],
 ['selected-ghost-capture-late-high',{kind:'pursuer',state:'capture',time:.99}],
 ['selected-ghost-capture-late-low',{kind:'pursuer',state:'capture',time:.99,quality:'low'}],
 ['selected-ghost-face-clearance',{kind:'pursuer',state:'capture',time:.65,closeup:true}],
 ['selected-ghost-low',{kind:'pursuer',quality:'low'}],
 ['selected-ghost-torch',{kind:'pursuer',night:true}],
 ['vendor-underbone',{kind:'vendor_rider',heading:.8}],
 ['vendor-rear',{kind:'vendor_rider',heading:3.1}],
 ['convoy-underbone',{kind:'rowdy_rider',heading:.8}],
 ['fallback-player',{kind:'player'}],
];
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
const errors=[],shots=[],responseJobs=[],assetHashes={};
const expectedAssets=['/assets/miquang/actors/pursuer-high.glb','/assets/miquang/actors/pursuer-low.glb','/assets/models/realism/player.glb'];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
page.on('requestfailed',request=>errors.push(`Failed asset request ${request.url()}: ${request.failure()?.errorText}`));
page.on('response',response=>{
 const path=new URL(response.url()).pathname;
 if(expectedAssets.includes(path))responseJobs.push(response.body().then(bytes=>{assetHashes[path]=createHash('sha256').update(bytes).digest('hex');}));
});
try{
 await page.goto(url.href);
 await page.waitForFunction(()=>window.s06Ready,undefined,{timeout:90000});
 await Promise.all(responseJobs);
 const manifest=JSON.parse(await fs.readFile('public/assets/miquang/actors/manifest.json','utf8'));
 for(const asset of manifest.assets)if(assetHashes['/'+asset.url]!==asset.sha256)throw Error(`Browser GLB differs from manifest ${asset.id}`);
 for(const path of expectedAssets){
  const actual=createHash('sha256').update(await fs.readFile('public'+path)).digest('hex');
  if(assetHashes[path]!==actual)throw Error(`Browser loaded stale/wrong asset ${path}`);
 }
 for(const [name,options]of profile==='cuff-low'?robeShots.slice(-1):profile==='robe'?robeShots:fullShots){
  // Reset each actor so High/Low comparisons use the same clip time, not cumulative phases.
  const opts={...options,resetPose:profile!=='full'};
  const stats=await page.evaluate(o=>window.s06.render(o),opts);
  if(opts.closeup&&(stats.cameraStandOff<.549||stats.cameraMinimumSurfaceDistance<=stats.cameraNearClipPlane))throw Error('Capture camera intersects model or lacks stand-off');
  if(profile!=='full'&&(stats.actors.length!==1||stats.actors[0].kind!=='pursuer'||!stats.actors[0].visible))throw Error('Robe profile must render the visible pursuer only');
  await page.screenshot({path:`${dir}/${name}.png`});shots.push({name,...opts,...stats});
 }
 let firstPersonSelfHidden=null;
 if(profile==='full'){
  const first=await page.evaluate(()=>window.s06.render({kind:'player',firstPerson:true}));
  if(first.actors.find(a=>a.kind==='player').visible)throw Error('First-person self visible');
  firstPersonSelfHidden=true;
 }
 await page.evaluate(()=>window.s06.dispose());
 await fs.writeFile(`${dir}/${reportName}`,JSON.stringify({profile,scope:'Isolated local Chromium WebGL art review only; no gameplay, FPS benchmark or physical device verification',errors,assetHashes,manifestHashesMatched:true,shots,firstPersonSelfHidden},null,2)+'\n');
 if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
console.log(`S06 ${profile} capture completed: ${shots.length} screenshots; ${reportName}`);
