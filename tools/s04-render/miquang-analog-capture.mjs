import {access,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openRuntime,ROOT} from './browser-runtime.mjs';
if(process.env.S04_GPU_GRANTED!=='1')await access('/private/tmp/chillnight-miquang-v2-20261109/s01/docs/miquang-v2/S01-GPU-DONE.json');
const out=resolve(ROOT,process.env.OUT||'raw/verification/s04-render/miquang-analog-capture');await mkdir(out,{recursive:true});
const runtime=await openRuntime();
try{
  const page=await runtime.browser.newPage({viewport:{width:1000,height:700}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(`${runtime.url}/tools/s04-render/miquang-analog-preview.html`);
  await page.waitForFunction(()=>window.s04Ready,null,{polling:100,timeout:180000});
  await page.evaluate(async()=>{
    const {createFlashlightPool}=await import('/src/miquang/render/index.js');
    s04.place(s04.route()[2]);window.__captureTorches=createFlashlightPool({scene:s04.scene,camera:s04.camera});__captureTorches.update({local:{on:true}});
  });
  for(const [name,intensity]of [['off',0],['light',.35],['retro-peak',.7]]){
    await page.selectOption('#mode',String(intensity));
    await page.evaluate(peak=>{s04.post.resetAnalog();s04.post.render(10,0,0,0);if(peak)s04.post.triggerAnalog('capture');s04.post.render(10.18,0,0,0);},name==='retro-peak');
    await page.screenshot({path:resolve(out,`${name}.png`)});
  }
  const env=await page.evaluate(()=>s04.env());
  await writeFile(resolve(out,'capture.json'),JSON.stringify({label:'Static legacy World geometry, fixed route camera and one new torch. Manually rendered off/light/held-peak analog modes. Preview DOM controls are outside canvas. No Game/AI/phone acceptance.',env,errors},null,2));
  if(errors.length)throw new Error(errors.join('\n'));
  console.log(JSON.stringify({env,errors}));
}finally{await runtime.close();}
