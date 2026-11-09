import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { openRuntime } from './browser-runtime.mjs';
const runtime=await openRuntime(),browser=runtime.browser;
const output=process.env.OUT||'raw/verification/s04-render/regressions';
await mkdir(output,{recursive:true});
const report={variants:{},limits:'Real WebGL on desktop Chromium; isolated World replay, not the main.js gameplay replay or phone FPS. Synthetic moving NPC marker proves renderer/scheduler re-entry, not AI difficulty.'};
try{
  for(const quality of ['high','medium','low']){
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/.test(m.text()))errors.push(m.text());});
    await page.route('**/tools/s04-render/assets/**',r=>r.continue({url:r.request().url().replace('/tools/s04-render/assets/','/assets/')}));
    await page.goto(`${runtime.url}/tools/s04-render/index.html?quality=${quality}&chunks=1`);
    await page.waitForFunction(()=>window.s04Ready,null,{timeout:180000});
    const result=await page.evaluate(async()=>{
      const s=s04,{THREE,renderer,scene,camera}=s,quality=s.env().quality;
      const {VisualUpdateBudget}=await import('/src/web-demo/render/visual-updates.js');
      const {cullTiny,resetTinyCulling}=await import('/src/culling.js');
      const {boundedPixelRatio}=await import('/src/web-demo/render/quality.js');
      const records=[];
      const count=()=>{renderer.info.autoReset=false;renderer.info.reset();s.draw();s.sync();const row={...renderer.info.memory,calls:renderer.info.render.calls};renderer.info.autoReset=true;return row;};
      const p=s.route()[0];s.place(p);
      records.push({phase:'initial',...count()});
      const popIn=[];
      // Compare all 25 actual route cameras against pixel culling disabled.
      // Exact t/uniforms, same geometry/renderer. Large changes need review.
      for(const point of s.route()){
        s.place(point);resetTinyCulling(scene);s.post.render(12,0,0,0);
        const w=renderer.domElement.width,h=renderer.domElement.height,gl=renderer.getContext();
        const a=new Uint8Array(w*h*4),b=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
        s.draw();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);
        let changed=0,significant=0;
        for(let i=0;i<a.length;i+=4){const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));if(delta>1)changed++;if(delta>16)significant++;}
        popIn.push({id:point.id,changedFraction:changed/(w*h),significantFraction:significant/(w*h)});
      }
      for(const [w,h,pr]of [[390,844,3],[844,390,3],[3840,2160,3],[1280,720,1]]){
        // Same default-framebuffer cap requested in S04-INTEGRATION for main.
        s.resize(w,h,boundedPixelRatio(w,h,pr,s.env().quality));const c=count();
        records.push({phase:`resize-${w}x${h}`,postRatio:s.post.pixelRatio,target:[s.post.composer.readBuffer.width,s.post.composer.readBuffer.height],bloom:s.post.bloom?[s.post.bloom.renderTargetBright.width,s.post.bloom.renderTargetBright.height]:null,...c});
      }
      const replay=[];
      for(let i=0;i<3;i++){
        const oldWorld=s.world,oldPost=s.post;
        s.replay();await s.chunkOversized();s.place(p);const counts=count();
        replay.push({worldDisposed:oldWorld.disposed,worldDetached:oldWorld.group.parent===null,postDisposed:oldPost.disposed,...counts});
        oldPost.dispose(); // deliberately repeat teardown
      }
      // Native Three frustum rejects a fully offscreen marker; no custom draw
      // frustum loop. It reappears immediately when its parent/root moves.
      const nativeScene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(72,1,.1,1000);
      nativeScene.add(cam);
      const moving=new THREE.Group();nativeScene.add(moving);
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(1,2,1),new THREE.MeshBasicMaterial({color:0xff0000}));moving.add(mesh);
      const scheduler=new VisualUpdateBudget(quality);let ticks=0,authority=0,animationSeconds=0;
      const cancel=scheduler.register(moving,new THREE.Sphere(new THREE.Vector3(),2),dt=>{ticks++;animationSeconds+=dt;mesh.rotation.y+=dt;});
      moving.position.set(1000,0,-10);
      for(let i=0;i<60;i++){authority++;scheduler.update(1/60,cam);}
      renderer.info.reset();renderer.render(nativeScene,cam);const offscreenCalls=renderer.info.render.calls;
      const offscreenTicks=ticks;
      moving.position.set(0,0,-5);scheduler.update(1/60,cam);
      cullTiny(nativeScene,cam,720,3);renderer.render(nativeScene,cam);const onscreenCalls=renderer.info.render.calls;
      const movingResult={authority,offscreenTicks,ticks,animationSeconds,offscreenCalls,onscreenCalls};
      cancel();scheduler.dispose();mesh.geometry.dispose();mesh.material.dispose();
      s.place(p);s.draw();s.sync();
      return{records,replay,popIn,moving:movingResult,env:s.env()};
    });
    for(const row of result.records){if(row.target)assert(row.target[0]*row.target[1]<=2073600+4096);if(row.bloom)assert(Math.max(...row.bloom)<=320);}
    assert(result.replay.every(r=>r.worldDisposed&&r.worldDetached&&r.postDisposed));
    assert.equal(new Set(result.replay.map(r=>r.geometries)).size,1,'same world replay geometry counts bounded');
    assert.equal(new Set(result.replay.map(r=>r.textures)).size,1,'same world replay texture counts bounded');
    assert.equal(result.moving.authority,60);assert.equal(result.moving.offscreenCalls,0);assert.equal(result.moving.onscreenCalls,1);
    assert(result.popIn.every(p=>p.significantFraction<.005),'tiny-culling visual difference below 0.5% of pixels on every route camera');
    assert(result.moving.ticks>result.moving.offscreenTicks);assert.deepEqual(errors,[]);
    await page.screenshot({path:`${output}/${quality}-after-replay.png`});
    // Warm renderer caches can retain internal fullscreen geometry; main resource
    // ownership is checked by stable repeated counts and disposed flags above.
    report.variants[quality]={...result,errors};
    console.log(quality,JSON.stringify({replay:result.replay,moving:result.moving}));
    await page.close();
  }
  await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));
}finally{await runtime.close();}
