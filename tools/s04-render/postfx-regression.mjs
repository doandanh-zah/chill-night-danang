import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { openRuntime } from './browser-runtime.mjs';
const runtime=await openRuntime();
try{
 const page=await runtime.browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader|THREE/.test(m.text()))errors.push(m.text());});
 await page.goto(`${runtime.url}/tools/s04-render/postfx.html`);await page.waitForFunction(()=>window.s04Post);
 const result=await page.evaluate(()=>{
  const{renderer:R,scene,camera,PostFX}=s04Post,gl=R.getContext(),coverage=[],resize=[],cycles=[];
  for(const quality of ['high','medium','low']){
   for(let cycle=0;cycle<3;cycle++){
    const post=new PostFX(R,scene,camera,quality);R.setPixelRatio(1);R.setSize(640,360,false);post.setSize(640,360,1);
    for(const[fear,hit,dead]of[[0,0,0],[1,0,0],[1,1,0],[0,0,1],[NaN,Infinity,-Infinity]]){
      post.render(1,fear,hit,dead);const w=R.domElement.width,h=R.domElement.height,p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);
      let black=0;for(let i=0;i<p.length;i+=4)if(Math.max(p[i],p[i+1],p[i+2])<=2)black++;
      coverage.push({quality,cycle,black,pixels:w*h,passes:post.composer.passes.length,samples:post.composer.renderTarget1.samples});
    }
    cycles.push({quality,cycle,memory:{...R.info.memory}});
    for(const[w,h]of[[390,844],[844,390],[1280,720],[3840,2160],[NaN,Infinity]]){
      const sw=Number.isFinite(w)?w:1,sh=Number.isFinite(h)?h:1;R.setSize(sw,sh,false);
      for(let repeat=0;repeat<2;repeat++){
        if(sw<2000)R.setPixelRatio(3);post.setSize(w,h,3);post.render(1,0,0,0);
        resize.push({quality,cycle,repeat,w:sw,h:sh,ratio:R.getPixelRatio(),canvas:[R.domElement.width,R.domElement.height],target:[post.composer.renderTarget1.width,post.composer.renderTarget1.height],maxDPR:post.budget.maxDPR,maxPixels:post.budget.maxPixels});
      }
    }
    post.dispose();post.dispose();post.render(1,1,1,1);post.setSize(100,100,1);
   }
  }
  R.dispose();return{coverage,resize,cycles};
 });
 assert.deepEqual(errors,[]);assert(result.coverage.every(r=>r.black===0&&r.passes===2));
 for(const r of result.resize){assert(Number.isFinite(r.ratio));assert(r.ratio<=r.maxDPR);assert(r.canvas[0]*r.canvas[1]<=r.maxPixels+4);assert(r.target[0]*r.target[1]<=r.maxPixels+4);}
 for(const q of ['high','medium','low'])assert.equal(new Set(result.cycles.filter(r=>r.quality===q).map(r=>r.memory.textures)).size,1,'post resources bounded across repeated resize/disposal');
 const out=process.env.OUT||'raw/verification/s04-render/postfx';await mkdir(out,{recursive:true});await writeFile(`${out}/summary.json`,JSON.stringify({...result,errors},null,2));
 console.log(`S04 postfx: ${result.coverage.length} full-viewport coverage + ${result.resize.length} resize/override cases passed; stable resources and repeat disposal`);
}finally{await runtime.close();}
