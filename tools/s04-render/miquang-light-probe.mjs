import assert from 'node:assert/strict';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openRuntime, ROOT } from './browser-runtime.mjs';

// Do not launch Chromium before the GPU owner releases the shared machine.
const marker = '/private/tmp/chillnight-miquang-v2-20261109/s01/docs/miquang-v2/S01-GPU-DONE.json';
if (process.env.S04_GPU_GRANTED !== '1') {
  await access(marker).catch(() => { throw new Error(`GPU reserved for S01; wait for ${marker} or explicit coordinator grant`); });
}
const out = resolve(ROOT,process.env.OUT || 'raw/verification/s04-render/miquang-light');
const quality = process.env.QUALITY || 'high';
assert(['low','high'].includes(quality));
await mkdir(out,{recursive:true});
const runtime = await openRuntime();
try {
  const page = await runtime.browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:1});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/.test(m.text()))errors.push(m.text());});
  // An empty diagnostic page, not a claim of integrated gameplay.
  await page.goto(`${runtime.url}/tools/s04-render/miquang-light-fixture.html`);
  const results = await page.evaluate(async quality => {
    const THREE = await import('/node_modules/three/build/three.module.js');
    const {createFlashlightPool} = await import('/src/miquang/render/index.js');
    const {PostFX} = await import('/src/postfx.js');
    const {patchLightmap} = await import('/src/world.js');
    const renderer = new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.setSize(960,640);renderer.setPixelRatio(1);
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
    document.body.append(renderer.domElement);
    const scene = new THREE.Scene();scene.background=new THREE.Color(0x030609);
    const camera = new THREE.PerspectiveCamera(72,1.5,.12,100);
    camera.position.set(0,1.6,0);
    scene.add(new THREE.AmbientLight(0xffffff,.025));
    const texture=new THREE.DataTexture(new Uint8Array([8,10,14,0]),1,1,THREE.RGBAFormat);texture.needsUpdate=true;
    const uniforms={uLightMap:{value:texture},uLMWorld:{value:new THREE.Vector2(100,100)},uLMSize:{value:new THREE.Vector2(1,1)},uLMStrength:{value:1.2},uLMSmooth:{value:0}};
    const mat=patchLightmap(new THREE.MeshStandardMaterial({color:0x888079,roughness:.85}),uniforms);
    const wall=new THREE.Mesh(new THREE.PlaneGeometry(100,100),mat);scene.add(wall);
    const post=new PostFX(renderer,scene,camera,quality);post.setSize(960,640,quality==='low'?.75:1);
    const width=renderer.domElement.width,height=renderer.domElement.height;
    const gl=renderer.getContext(), pixels=new Uint8Array(width*height*4);
    function draw(){post.render(0,0,0,0);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);}
    function sample(){
      let luma=0,white=0,black=0,n=0;
      // Center 15% patch on same receiver at every distance. Whole frame also
      // measures clipping; no exposure/ambient/material changes between A/B.
      for(let y=Math.floor(height*.425);y<height*.575;y++)for(let x=Math.floor(width*.425);x<width*.575;x++){
        const i=(y*width+x)*4;
        luma+=(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])/255;n++;
      }
      for(let i=0;i<pixels.length;i+=4){
        if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>=250)white++;
        if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<=5)black++;
      }
      return {centerLuma:luma/n,whiteFraction:white/(pixels.length/4),blackFraction:black/(pixels.length/4)};
    }
    const old=new THREE.SpotLight(0xfff1d6,24,26,.5,.55,1.4);
    old.position.set(.25,1.4,0);old.target.position.set(.1,1.45,-1);scene.add(old,old.target);
    const before=[];
    for(const distance of [1,3,8,12,20,30]){wall.position.z=-distance;draw();before.push({distance,...sample()});}
    old.removeFromParent();old.target.removeFromParent();old.dispose();
    let pool=createFlashlightPool({scene,camera,quality});pool.update({local:{on:true}});
    const after=[];
    for(const distance of [1,3,8,12,20,30]){wall.position.z=-distance;draw();after.push({distance,...sample()});}
    const programCount=renderer.info.programs.length;
    pool.update({local:{on:false}});draw();
    pool.update({local:{on:true},remotes:Array.from({length:7},(_,i)=>({id:`peer${i}`,on:true,origin:[(i-3)*.3,1.6,0],direction:[0,0,-1]}))});
    const eightDistances=[];
    for(const distance of [1,3,8,12,20,30]){wall.position.z=-distance;draw();eightDistances.push({distance,...sample()});}
    const eight={distances:eightDistances,programs:renderer.info.programs.length,expectedPrograms:programCount,lights:pool.lights.length};
    function percentile(values,p){return values.toSorted((a,b)=>a-b)[Math.floor((values.length-1)*p)];}
    const costs=[];for(let i=0;i<90;i++){const start=performance.now();draw();if(i>=15)costs.push(performance.now()-start);}
    const timing={p50:percentile(costs,.5),p95:percentile(costs,.95),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    // Moving peers across the old hard boundary must not pump the receiver.
    wall.position.z=-12;
    const spatial=[];
    for(let i=0;i<=48;i++){
      const x=1.8+i*.05;
      pool.update({local:{on:false},remotes:[{id:'left',on:true,origin:[0,1.6,0],direction:[0,0,-1]},{id:'right',on:true,origin:[x,1.6,0],direction:[0,0,-1]}]});
      draw();spatial.push({x,luma:sample().centerLuma});
    }
    const maxSpatialStep=Math.max(...spatial.slice(1).map((v,i)=>Math.abs(v.luma-spatial[i].luma)));
    const coLocated=[{id:'a',on:true,origin:[0,1.6,0],direction:[0,0,-1]},{id:'b',on:true,origin:[0,1.6,0],direction:[0,0,-1]}];
    pool.update({local:{on:false},remotes:coLocated});draw();const beforeDisconnect=sample().centerLuma;
    pool.update({local:{on:false},remotes:coLocated.slice(0,1)});draw();const afterDisconnect=sample().centerLuma;
    const movement={spatial,maxSpatialStep,beforeDisconnect,afterDisconnect};
    // End image is one useful local torch, not a white overlap stress frame.
    pool.update({local:{on:true}});draw();
    const equivalence=[];
    for(const active of [1,8]){
      const remotes=Array.from({length:7},(_,i)=>({id:`peer${i}`,on:active===8,origin:[(i-3)*.3,1.6,0],direction:[0,0,-1]}));
      pool.update({local:{on:true},remotes});draw();const reference=pixels.slice();pool.dispose();
      pool=createFlashlightPool({scene,camera,quality,optimizeMaterials:false});pool.update({local:{on:true},remotes});draw();
      let maxDelta=0,changed=0;for(let i=0;i<pixels.length;i+=4){let delta=0;for(let c=0;c<3;c++)delta=Math.max(delta,Math.abs(pixels[i+c]-reference[i+c]));maxDelta=Math.max(maxDelta,delta);if(delta>1)changed++;}
      equivalence.push({active,maxDelta,changedFraction:changed/(width*height)});pool.dispose();pool=createFlashlightPool({scene,camera,quality});
    }
    pool.update({local:{on:true}});draw();
    window.__lightProbe={renderer,scene,camera,pool,post,wall,draw};
    return {quality,canvas:[width,height],before,after,eight,movement,equivalence,timing,glError:gl.getError(),renderer:gl.getParameter(gl.RENDERER),label:'Synthetic fixed PBR+existing patchLightmap+current PostFX receiver fixture. No Game, AI or physical phone performance claim.'};
  }, quality);
  await page.screenshot({path:resolve(out,'eight-torches.png')});
  await writeFile(resolve(out,'results.json'),JSON.stringify({...results,errors},null,2));
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(results.glError,0);
  assert.equal(results.eight.programs,results.eight.expectedPrograms,'torch toggles/joins must not recompile lighting programs');
  for(const distance of [8,12,20,30])assert(results.after.find(v=>v.distance===distance).centerLuma>results.before.find(v=>v.distance===distance).centerLuma,'mid/far receiver brighter');
  assert(results.after.every(v=>v.whiteFraction<.01),'single torch avoids broad white clipping');
  assert(results.eight.distances.every(v=>v.whiteFraction<.01),'overlapping eight torches avoid broad white clipping');
  assert(results.movement.maxSpatialStep<.01,'no abrupt receiver brightness step across moving peer cluster boundary');
  assert(Math.abs(results.movement.beforeDisconnect-results.movement.afterDisconnect)<.002,'co-located disconnect preserves remote brightness budget');
  assert(results.equivalence.every(v=>v.maxDelta<=1&&v.changedFraction===0),'native and optimized spotlight pixels match within one byte');
  console.log(JSON.stringify(results,null,2));
} finally {await runtime.close();}
