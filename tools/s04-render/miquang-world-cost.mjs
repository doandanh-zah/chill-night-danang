import assert from 'node:assert/strict';
import {access,mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {openRuntime,ROOT} from './browser-runtime.mjs';

const marker='/private/tmp/chillnight-miquang-v2-20261109/s01/docs/miquang-v2/S01-GPU-DONE.json';
if(process.env.S04_GPU_GRANTED!=='1')await access(marker).catch(()=>{throw new Error(`GPU reserved for S01: ${marker}`);});
const out=resolve(ROOT,process.env.OUT||'raw/verification/s04-render/miquang-world-cost');await mkdir(out,{recursive:true});
const baseline=execFileSync('git',['show','e153ad058f0a7024e8dfb075e19fff33a0e41e71:src/postfx.js'],{cwd:ROOT,encoding:'utf8'}).replace("'./web-demo/render/quality.js'","'/src/web-demo/render/quality.js'");
await writeFile(resolve(out,'baseline-postfx.js'),baseline);
const baselineUrl=`/${resolve(out,'baseline-postfx.js').slice(ROOT.length+1)}`;
const runtime=await openRuntime();
const report={label:'Real World geometry fixture at six fixed route cameras; no Game/AI/actors. Controlled render costs, not gameplay FPS. Same geometry/culling/PostFX/camera points in all variants. Two reversed-order repetitions; first4 draws excluded per case/camera.',qualities:{}};
try{
  for(const quality of ['low','high']){
    const page=await runtime.browser.newPage({viewport:{width:1000,height:700},deviceScaleFactor:1});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/.test(m.text()))errors.push(m.text());});
    await page.goto(`${runtime.url}/tools/s04-render/index.html?quality=${quality}`);
    await page.waitForFunction(()=>window.s04Ready,null,{timeout:180000});
    const data=await page.evaluate(async ({quality,baselineUrl})=>{
      const s=window.s04,{THREE,scene,camera,renderer}=s;
      const {createFlashlightPool}=await import('/src/miquang/render/index.js');
      const {PostFX:BaselinePost}=await import(baselineUrl);
      const currentPost=s.post,oldPost=new BaselinePost(renderer,scene,camera,quality);
      oldPost.setSize(1000,700,quality==='low'?.75:1);
      const points=s.route().filter((_,i)=>[0,2,7,11,17,23].includes(i));
      const rows=[];
      const percentile=(a,p)=>a.toSorted((x,y)=>x-y)[Math.floor((a.length-1)*p)];
      const baseCases=['released1','pool1-off','released8','pool8-off','pool1-light','pool8-light','pool1-burst','pool8-burst'];
      const direction=new THREE.Vector3();
      for(let rep=0;rep<2;rep++)for(const p of points)for(const mode of rep?baseCases.toReversed():baseCases){
        let pool;const lights=[];
        s.setPost(mode.startsWith('released')?oldPost:currentPost);
        const isEight=mode.startsWith('released')?mode.endsWith('8'):mode.startsWith('pool8');
        if(!mode.startsWith('released')){
          currentPost.setAnalog({enabled:true,intensity:mode.endsWith('off')?0:mode.endsWith('burst')?.7:.35,reducedMotion:false});
          currentPost.resetAnalog();currentPost.render(11.82,0,0,0);
          if(mode.endsWith('burst'))currentPost.triggerAnalog('capture');
        }
        if(mode.startsWith('pool'))pool=createFlashlightPool({scene,camera,quality});
        else for(let i=0;i<(quality==='low'?1:4);i++){
          const l=new THREE.SpotLight(0xfff1d6,0,i?20:26,.5,i?.6:.55,1.4);scene.add(l,l.target);lights.push(l);
        }
        {
          s.place(p);camera.getWorldDirection(direction);
          const remotes=Array.from({length:7},(_,i)=>({id:`p${i}`,on:isEight,origin:[camera.position.x+(i-3)*.35,camera.position.y-.1,camera.position.z+.1],direction}));
          if(pool)pool.update({local:{on:true},remotes});
          else lights.forEach((l,i)=>{
            l.position.copy(camera.position).add(new THREE.Vector3(i*.35,-.15,0));l.target.position.copy(l.position).addScaledVector(direction,5);
            l.intensity=i?(isEight?30:0):24;
          });
          for(let i=0;i<4;i++){s.draw();s.sync();}
          const total=[],cpu=[];let counts;
          for(let i=0;i<20;i++){
            renderer.info.autoReset=false;renderer.info.reset();const start=performance.now();s.draw();cpu.push(performance.now()-start);s.sync();total.push(performance.now()-start);counts={...renderer.info.render};renderer.info.autoReset=true;
          }
          rows.push({rep,mode,id:p.id,p50:percentile(total,.5),p95:percentile(total,.95),cpuP50:percentile(cpu,.5),cpuP95:percentile(cpu,.95),calls:counts.calls,triangles:counts.triangles,samples:total});
        }
        pool?.dispose();for(const l of lights){l.removeFromParent();l.target.removeFromParent();l.dispose();}
      }
      s.setPost(currentPost);oldPost.dispose();
      return {env:s.env(),releasedNativeSpotSlots:quality==='low'?1:4,points,rows,glError:renderer.getContext().getError()};
    },{quality,baselineUrl});
    assert.equal(data.glError,0);assert.equal(errors.length,0,errors.join('\n'));
    for(const p of data.points){const counts=data.rows.filter(r=>r.id===p.id).map(r=>`${r.calls}/${r.triangles}`);assert.equal(new Set(counts).size,1,'same draws/triangles across light variants');}
    report.qualities[quality]={...data,errors};
    await page.close();
  }
  report.hashes={};for(const path of ['src/miquang/render/flashlights.js','src/culling.js','src/postfx.js','src/world.js','src/city.js','src/level.js'])report.hashes[path]=createHash('sha256').update(await readFile(resolve(ROOT,path))).digest('hex');
  await writeFile(resolve(out,'results.json'),JSON.stringify(report,null,2));
  for(const [quality,data]of Object.entries(report.qualities)){
    const percentile=(a,p)=>a.toSorted((x,y)=>x-y)[Math.floor((a.length-1)*p)];
    const summary={};for(const mode of [...new Set(data.rows.map(r=>r.mode))]){const values=data.rows.filter(r=>r.mode===mode).flatMap(r=>r.samples);summary[mode]={p50:percentile(values,.5),p95:percentile(values,.95)};}
    console.log(JSON.stringify({quality,env:data.env,summary}));
  }
}finally{await runtime.close();}
