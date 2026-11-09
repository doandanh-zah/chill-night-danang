// Run only after the coordinator releases the GPU slot. This is a studio art check, never an FPS benchmark.
import {chromium} from 'playwright';import fs from 'node:fs/promises';import {createHash} from 'node:crypto';
const gpuMarker='/private/tmp/chillnight-miquang-v2-20261109/s04/docs/miquang-v2/S04-GPU-DONE.json';
let ownRelease;try{ownRelease=JSON.parse(await fs.readFile('docs/miquang-v2/S06-GPU-DONE.json','utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
if(ownRelease?.requiresCoordinatorRegrant&&process.env.S06_GPU_GRANTED!=='1')throw Error('S06 released GPU to S02; an explicit new coordinator grant is required before capture.');
if(process.env.S06_GPU_GRANTED!=='1'){try{await fs.access(gpuMarker);}catch{throw Error('S06 GPU capture gated: wait for S04-GPU-DONE.json or explicit root grant (S06_GPU_GRANTED=1).');}}
const url=process.env.S06_URL||'http://127.0.0.1:5266/tools/miquang-actors/studio.html';const dir='docs/miquang-v2/s06-evidence';const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});const shots=[],responseJobs=[],assetHashes={};const expectedAssets=['/assets/miquang/actors/pursuer-high.glb','/assets/miquang/actors/pursuer-low.glb','/assets/models/realism/player.glb'];
page.on('response',response=>{const path=new URL(response.url()).pathname;if(expectedAssets.includes(path))responseJobs.push(response.body().then(bytes=>{assetHashes[path]=createHash('sha256').update(bytes).digest('hex');}));});
page.on('requestfailed',request=>errors.push(`Failed asset request ${request.url()}: ${request.failure()?.errorText}`));
try{
 await page.goto(url);await page.waitForFunction(()=>window.s06Ready,undefined,{timeout:90000});await Promise.all(responseJobs);
 const manifest=JSON.parse(await fs.readFile('public/assets/miquang/actors/manifest.json','utf8'));
 for(const asset of manifest.assets)if(assetHashes['/'+asset.url]!==asset.sha256)throw Error(`Browser GLB differs from manifest ${asset.id}`);
 for(const path of expectedAssets){const actual=createHash('sha256').update(await fs.readFile('public'+path)).digest('hex');if(assetHashes[path]!==actual)throw Error(`Browser loaded stale/wrong asset ${path}`);}
 for(const [name,opts] of [['selected-ghost-idle',{kind:'pursuer'}],['selected-ghost-walk',{kind:'pursuer',state:'walk',time:.25}],['selected-ghost-chase',{kind:'pursuer',state:'chase',time:.33}],['selected-ghost-capture',{kind:'pursuer',state:'capture',time:.65}],['selected-ghost-capture-late-high',{kind:'pursuer',state:'capture',time:.99}],['selected-ghost-capture-late-low',{kind:'pursuer',state:'capture',time:.99,quality:'low'}],['selected-ghost-face-clearance',{kind:'pursuer',state:'capture',time:.65,closeup:true}],['selected-ghost-low',{kind:'pursuer',quality:'low'}],['selected-ghost-torch',{kind:'pursuer',night:true}],['vendor-underbone',{kind:'vendor_rider',heading:.8}],['vendor-rear',{kind:'vendor_rider',heading:3.1}],['convoy-underbone',{kind:'rowdy_rider',heading:.8}],['fallback-player',{kind:'player'}]]){
  const stats=await page.evaluate(o=>window.s06.render(o),opts);if(opts.closeup&&(stats.cameraStandOff<.549||stats.cameraMinimumSurfaceDistance<=stats.cameraNearClipPlane))throw Error('Capture camera intersects the model or lacks stand-off');await page.screenshot({path:`${dir}/${name}.png`});shots.push({name,...opts,...stats});
 }
 const first=await page.evaluate(()=>window.s06.render({kind:'player',firstPerson:true}));if(first.actors.find(a=>a.kind==='player').visible)throw Error('First-person self visible');
 await page.evaluate(()=>window.s06.dispose());await fs.writeFile(`${dir}/studio-verification.json`,JSON.stringify({scope:'Isolated local Chromium WebGL art review only; no gameplay, FPS benchmark or physical device verification',errors,assetHashes,manifestHashesMatched:true,shots,firstPersonSelfHidden:true},null,2)+'\n');if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
console.log('S06 studio art captures completed; see studio-verification.json');
