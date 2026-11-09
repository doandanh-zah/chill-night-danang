import assert from 'node:assert/strict';
import {access,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openRuntime,ROOT} from './browser-runtime.mjs';
if(process.env.S04_GPU_GRANTED!=='1')await access('/private/tmp/chillnight-miquang-v2-20261109/s01/docs/miquang-v2/S01-GPU-DONE.json');
const runtime=await openRuntime();
try{
  const page=await runtime.browser.newPage({viewport:{width:1000,height:700}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader|THREE/.test(m.text()))errors.push(m.text());});
  await page.goto(`${runtime.url}/tools/s04-render/postfx.html`);await page.waitForFunction(()=>window.s04Post);
  const result=await page.evaluate(async()=>{
    const {renderer:R,scene,camera,PostFX}=s04Post;
    const {default:unused,...THREE}=await import('/node_modules/three/build/three.module.js');
    const gl=R.getContext(),rows=[];
    const mat=new THREE.ShaderMaterial({vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:'varying vec2 vUv;void main(){gl_FragColor=vec4(0.12+0.55*vUv.x,0.15+0.45*vUv.y,0.25+0.15*sin(vUv.x*160.0),1.0);}'});
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);plane.frustumCulled=false;scene.add(plane);
    for(const quality of ['low','high']){
      const post=new PostFX(R,scene,camera,quality);
      const cases=[{enabled:false},{intensity:.35},{intensity:1},{intensity:1,reducedMotion:true},{intensity:NaN},{intensity:Infinity}];
      for(const [w,h]of [[390,844],[844,390],[1000,700],[1920,1080]]){
        R.setSize(w,h,false);post.setSize(w,h,3);
        let programs;
        for(const options of cases){
          post.setAnalog({enabled:true,reducedMotion:false,intensity:.35,...options});post.resetAnalog();
          post.render(10,0,0,0);post.triggerAnalog('capture');post.render(10.18,1,1,0);
          const W=R.domElement.width,H=R.domElement.height,pixels=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          let black=0,white=0,min=255;
          for(let i=0;i<pixels.length;i+=4){const max=Math.max(pixels[i],pixels[i+1],pixels[i+2]);if(max<=2)black++;if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>=250)white++;min=Math.min(min,max);}
          programs??=R.info.programs.length;
          rows.push({quality,w,h,options,black,white,min,canvas:[W,H],passes:post.composer.passes.length,programs:R.info.programs.length,expectedPrograms:programs,glError:gl.getError()});
        }
      }
      post.dispose();
    }
    mat.dispose();plane.geometry.dispose();return {rows};
  });
  assert.deepEqual(errors,[]);assert(result.rows.every(r=>r.black===0&&r.white===0&&r.glError===0&&r.passes===2&&r.programs===r.expectedPrograms));
  const out=resolve(ROOT,process.env.OUT||'raw/verification/s04-render/miquang-analog');await mkdir(out,{recursive:true});await writeFile(resolve(out,'regression.json'),JSON.stringify({...result,errors},null,2));
  console.log(`Analog GPU: ${result.rows.length} max-burst/full-frame/resize/settings cases passed; zero black/white clipped pixels, stable programs, two passes.`);
}finally{await runtime.close();}
