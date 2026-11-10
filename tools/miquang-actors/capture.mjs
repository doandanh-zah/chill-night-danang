// Explicit coordinator slot only. Isolated art checks, never an FPS benchmark.
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const profile=process.env.S06_CAPTURE_PROFILE||'robe';
if(!['full','robe','cuff-low','motion'].includes(profile))throw Error('S06_CAPTURE_PROFILE must be full, robe, cuff-low or motion');
const hash=b=>createHash('sha256').update(b).digest('hex');
let motion=null;
const viewAngle=Number(process.env.S06_MOTION_VIEW_ANGLE??0);
if(![0,45].includes(viewAngle))throw Error('Motion view must be0 or45 degrees');
if(profile==='motion'){
 const sourceRef=process.env.S06_MOTION_SOURCE_REF,poseFile=process.env.S06_MOTION_POSE_FILE;
 if(!/^[a-f0-9]{40}$/.test(sourceRef??'')||!poseFile)throw Error('Exact runtime source and shared observed-pose file required');
 const git=(...args)=>execFileSync('git',args,{maxBuffer:128*1024*1024});
 git('merge-base','--is-ancestor',sourceRef,'HEAD');
 const runtimeHashes={},paths=git('ls-tree','-rz','--name-only',sourceRef,'src','public/assets/miquang/actors','public/assets/models/realism/player.glb','package.json','package-lock.json').toString().split('\0').filter(Boolean);
 for(const path of paths){const expected=hash(git('show',`${sourceRef}:${path}`)),actual=hash(await fs.readFile(path));if(actual!==expected)throw Error(`Runtime/asset changed versus source: ${path}`);runtimeHashes[path]=actual;}
 const poseBytes=await fs.readFile(poseFile),poses=JSON.parse(poseBytes);
 if(poses.fps!==24||!Array.isArray(poses.frames)||poses.frames.length<24||poses.frames.length>120)throw Error('Expected1–5s of matched24fps observed-path frames');
 for(const [i,f]of poses.frames.entries())if(![f.x,f.y,f.z,f.yaw,f.speed,f.dt].every(Number.isFinite)||f.speed<0||f.speed>7||Math.abs(f.dt-(i?1/24:0))>1e-9||!['walk','chase'].includes(f.state))throw Error('Invalid matched travel frame');
 if(poses.frames.slice(1).reduce((sum,f,i)=>sum+Math.hypot(f.x-poses.frames[i].x,f.z-poses.frames[i].z),0)<1)throw Error('Observed path must actually translate the actor');
 motion={sourceRef,viewAngle,toolCommit:git('rev-parse','HEAD').toString().trim(),runtimeHashes,toolHashes:Object.fromEntries(await Promise.all(['tools/miquang-actors/studio.js','tools/miquang-actors/capture.mjs'].map(async p=>[p,hash(await fs.readFile(p))]))),poseFile,poseSha256:hash(poseBytes),poses};
 if(process.argv.includes('--prepare')){console.log(JSON.stringify({prepared:true,gpuLaunched:false,scope:'Synthetic asset visual only; fixed24fps frame stepping, no Game/AI/lives/round proof',...motion},null,2));process.exit(0);}
 if(process.env.S06_GPU_GRANTED!=='1'||process.env.S06_MOTION_GPU_GRANT!==sourceRef)throw Error('No motion launch: new root grant must match runtime source, plus existing S06 GPU gate');
 if(!process.env.S06_CAPTURE_OUT)throw Error('Explicit synthetic evidence output required');
 if(execFileSync('git',['status','--porcelain','--untracked-files=normal']).toString().trim())throw Error('Commit tool patch and preserve a clean source before native motion review');
}else if(process.argv.includes('--prepare'))throw Error('--prepare is supported only by the synthetic motion profile');
const gpuMarker='/private/tmp/chillnight-miquang-v2-20261109/s04/docs/miquang-v2/S04-GPU-DONE.json';
let ownRelease;
try{ownRelease=JSON.parse(await fs.readFile('docs/miquang-v2/S06-GPU-DONE.json','utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
if(ownRelease?.requiresCoordinatorRegrant&&process.env.S06_GPU_GRANTED!=='1')throw Error('S06 released GPU; an explicit new coordinator grant is required before capture.');
if(process.env.S06_GPU_GRANTED!=='1'){
 try{await fs.access(gpuMarker);}catch{throw Error('S06 GPU capture gated: wait for coordinator grant (S06_GPU_GRANTED=1).');}
}
const url=new URL(process.env.S06_URL||'http://127.0.0.1:5266/tools/miquang-actors/studio.html');
url.searchParams.set('profile',['cuff-low','motion'].includes(profile)?'robe':profile);
if(motion)url.searchParams.set('motionRef',motion.sourceRef.slice(0,7));
const dir=process.env.S06_CAPTURE_OUT||'docs/miquang-v2/s06-evidence';
const reportName=motion?'motion-travel-verification.json':profile==='cuff-low'?'robe-low-verification.json':profile==='robe'?'robe-studio-verification.json':'studio-verification.json';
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
if(motion){await fs.mkdir(dir,{recursive:true});await fs.writeFile(`${dir}/ATTEMPT-STARTED`,'Single root-granted synthetic asset attempt; preserve partial frames.\n',{flag:'wx'});}
const started=Date.now(),errors=[],shots=[],responseJobs=[],assetHashes={},servedModuleHashes={},servedRuntimeRawHashes={};let nativeRenderer=null,failure=null,browser;
const expectedAssets=['/assets/miquang/actors/pursuer-high.glb','/assets/miquang/actors/pursuer-low.glb','/assets/models/realism/player.glb'];
try{
browser=await chromium.launch({headless:true,...(motion?{args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']}:{})});
const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
page.on('requestfailed',request=>errors.push(`Failed asset request ${request.url()}: ${request.failure()?.errorText}`));
page.on('response',response=>{
 const u=new URL(response.url()),path=u.pathname;
 if(expectedAssets.includes(path))responseJobs.push(response.body().then(bytes=>{assetHashes[path]=createHash('sha256').update(bytes).digest('hex');}));
 if(motion&&path.startsWith('/src/miquang/actors/')&&path.endsWith('.js'))responseJobs.push(response.body().then(bytes=>{servedModuleHashes[path+u.search]=hash(bytes);}));
});
 await page.goto(url.href);
 await page.waitForFunction(()=>window.s06Ready,undefined,{timeout:90000});
 await Promise.all(responseJobs);
 const manifest=JSON.parse(await fs.readFile('public/assets/miquang/actors/manifest.json','utf8'));
 for(const asset of manifest.assets)if(assetHashes['/'+asset.url]!==asset.sha256)throw Error(`Browser GLB differs from manifest ${asset.id}`);
 for(const path of expectedAssets){
  const actual=createHash('sha256').update(await fs.readFile('public'+path)).digest('hex');
  if(assetHashes[path]!==actual)throw Error(`Browser loaded stale/wrong asset ${path}`);
 }
 if(motion){
  // GLBs alone cannot detect accidentally serving the other runtime: both
  // sources share identical skin bytes. Verify source text from this origin,
  // and retain hashes of the executed Vite-transformed actor modules too.
  for(const path of ['src/miquang/actors/index.js','src/miquang/actors/pursuer-motion.js','src/miquang/actors/vehicle.js','src/miquang/actors/authored-glide.js','tools/miquang-actors/studio.js'].filter(p=>({...motion.runtimeHashes,...motion.toolHashes})[p])){
   const source=await page.evaluate(async p=>(await import('/'+p+'?raw')).default,path);
   servedRuntimeRawHashes[path]=hash(source);if(servedRuntimeRawHashes[path]!==({...motion.runtimeHashes,...motion.toolHashes})[path])throw Error(`Wrong served runtime/tool origin: ${path}`);
  }
  await Promise.all(responseJobs);
  nativeRenderer=await page.evaluate(()=>{const gl=window.s06.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');return gl.getParameter(d?d.UNMASKED_RENDERER_WEBGL:gl.RENDERER);});
  if(!/Metal/.test(nativeRenderer)||/SwiftShader|software/i.test(nativeRenderer))throw Error('Native Metal required for matched asset review');
  for(const cameraMetres of [6,3])for(const [i,travelFrame]of motion.poses.frames.entries()){
   if(Date.now()-started>120000)throw Error('Synthetic source wall-time cap120s reached');
   const name=`motion-${cameraMetres}m-${String(i).padStart(3,'0')}`,options={kind:'pursuer',quality:'low',state:travelFrame.state,time:i/motion.poses.fps,resetPose:i===0,cameraMetres,travelFrame,viewAngle};
   const stats=await page.evaluate(o=>window.s06.render(o),options);
   if(stats.actors.length!==1||stats.actors[0].lod!=='low'||!stats.actors[0].visible||stats.cameraFov!==72||stats.viewAngle!==viewAngle)throw Error('Matched Low/FOV72 actor view failed');
   await page.screenshot({path:`${dir}/${name}.png`});shots.push({name,...options,...stats});
  }
 }
 for(const [name,options]of motion?[]:profile==='cuff-low'?robeShots.slice(-1):profile==='robe'?robeShots:fullShots){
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
}catch(error){failure=String(error.message);throw error;}
finally{let browserClosed=false;try{await browser?.close();browserClosed=true;}finally{if(motion){let sourceStillMatched=true;for(const [path,expected]of Object.entries({...motion.runtimeHashes,...motion.toolHashes}))if(hash(await fs.readFile(path))!==expected)sourceStillMatched=false;if(!sourceStillMatched){failure??='Runtime/tool changed during review';process.exitCode=1;}await fs.writeFile(`${dir}/${reportName}`,JSON.stringify({profile,scope:'SYNTHETIC asset visual only; explicit fixed24fps stepping and tool-follow camera, not Game/AI/lives/round/FPS evidence',motion,nativeRenderer,errors,failure,assetHashes,servedModuleHashes,servedRuntimeRawHashes,shots,wallMs:Date.now()-started,sourceStillMatched,visualAccepted:false,browserClosed},null,2)+'\n');await fs.writeFile(`${dir}/GPU-DONE.json`,JSON.stringify({sourceRef:motion.sourceRef,status:browserClosed?'released':'cleanup-required',browserClosed,failure,visualAccepted:false},null,2)+'\n');}}}
console.log(`S06 ${profile} capture completed: ${shots.length} screenshots; ${reportName}`);
