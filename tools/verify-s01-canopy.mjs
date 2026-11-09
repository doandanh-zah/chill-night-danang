import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const out = 'docs/web-demo/S01-evidence/canopy-review'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
const report = { fixture: 'Current S01 World/Level with snapshot S04 PostFX. Static VIEW (482,1.62,640), yaw0..345 step15, pitch0; raw and post, prologue/seek, High/Low. No AI/gameplay/phone/live-production acceptance or render benchmark.', qualities: {} };
try {
  for (const quality of ['high','low']) {
    const page = await browser.newPage({ viewport: { width:1000, height:700 } }); const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram/.test(m.text()))errors.push(m.text());});
    await page.goto(`${process.env.S01_URL || 'http://127.0.0.1:5201'}/src/web-demo/map/preview.html?quality=${quality}`);
    await page.waitForSelector('#status[data-ready=true]',{timeout:90000});
    const data = await page.evaluate(async quality => {
      const { world:w, level:L, renderer:R, scene, camera:C } = __s01;
      const T = await import('/node_modules/three/build/three.module.js');
      const { PostFX } = await import('/src/postfx.js');
      const post = new PostFX(R,scene,C,quality); post.setSize(innerWidth,innerHeight,1);
      C.fov=72; C.updateProjectionMatrix(); C.position.set(482,1.62,640); C.rotation.order='YXZ';
      const leaves=[]; w.group.traverse(o=>{if(o.isInstancedMesh&&o.material.userData.foliageSkyFill)leaves.push(o);});
      const mats=[...new Set(leaves.map(o=>o.material))];
      const ray=new T.Raycaster(); ray.far=30;
      const target=new T.Vector2(.8,.5), results=[], images={};
      const sample=()=>{
        const gl=R.getContext(), width=R.domElement.width,height=R.domElement.height, pixels=new Uint8Array(width*height*4);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let black=0,total=0;for(let y=10;y<height-10;y++)for(let x=10;x<width-10;x++){const i=(y*width+x)*4;black+=Math.max(pixels[i],pixels[i+1],pixels[i+2])<=2;total++;}
        const x=Math.floor((target.x+1)*.5*width),y=Math.floor((target.y+1)*.5*height),i=(y*width+x)*4;
        return {nearBlackFraction:black/total, rayPixel:[...pixels.slice(i,i+3)]};
      };
      for(const stage of ['prologue','seek']) {
        w.setNight1State({stage,showTime:-1,dawn:0});
        for(let angle=0;angle<360;angle+=15) {
          C.rotation.set(0,angle*Math.PI/180,0,'YXZ'); C.updateMatrixWorld(true);
          w.nextLightUpdate=-1; w.update(12,C.position); scene.updateMatrixWorld(true);
          ray.setFromCamera(target,C);
          const hit=ray.intersectObjects(leaves,true)[0];
          const origin=new T.Vector3(),m=new T.Matrix4();
          if(hit){hit.object.getMatrixAt(hit.instanceId,m);origin.setFromMatrixPosition(m).applyMatrix4(hit.object.matrixWorld);}
          const row={stage,angle,canopyHit:hit?{distance:hit.distance,instance:hit.instanceId,center:origin.toArray()}:null};
          for(const [label,fill] of [['before',0],['after',.14]]) {
            for(const mat of mats)mat.userData.foliageSkyFill.value=fill;
            R.setRenderTarget(null); R.render(scene,C); row[label]={raw:sample()};
            if(angle===120&&quality==='high')images[`${stage}-${label}-raw`]=R.domElement.toDataURL('image/jpeg',.82);
            post.render(12,0,0,0);row[label].post=sample();
            if(angle===120&&quality==='high')images[`${stage}-${label}-post`]=R.domElement.toDataURL('image/jpeg',.82);
          }
          results.push(row);
        }
      }
      // Materials only: source tree transforms/collision must stay intact.
      const near=[];ray.far=1;for(let angle=0;angle<360;angle+=15){C.rotation.set(0,angle*Math.PI/180,0,'YXZ');C.updateMatrixWorld(true);ray.setFromCamera(target,C);if(ray.intersectObjects(leaves,true).length)near.push(angle);}
      const result={rows:results,images,treeCount:L.props.filter(p=>p.type==='tree').length,canopyInstances:leaves.reduce((n,o)=>n+o.count,0),nearCanopyHeadings:near,materialFill:mats[0].userData.foliageSkyFill.value};
      post.dispose();w.dispose();return result;
    },quality);
    assert.equal(data.canopyInstances,data.treeCount*3);assert.equal(data.materialFill,.14);assert.deepEqual(data.nearCanopyHeadings,[]);
    for(const row of data.rows) for(const pass of ['raw','post']) assert(row.after[pass].nearBlackFraction <= row.before[pass].nearBlackFraction + 1e-6, `Sky fill darkened ${quality}/${row.stage}/${row.angle}/${pass}`);
    const target=data.rows.find(r=>r.stage==='prologue'&&r.angle===120);
    assert(target.canopyHit&&target.canopyHit.distance>1&&target.canopyHit.distance<8);
    assert(target.after.raw.rayPixel.reduce((a,b)=>a+b,0)>target.before.raw.rayPixel.reduce((a,b)=>a+b,0),'Moon/sky fill makes foreground leaves distinguishable');
    for(const [name,url]of Object.entries(data.images))await writeFile(`${out}/${quality}-${name}.jpg`,Buffer.from(url.split(',')[1],'base64'));
    delete data.images;assert.deepEqual(errors,[]);report.qualities[quality]={...data,errors};
    await page.close();
  }
  await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
  console.log(JSON.stringify({ok:true,summary:Object.fromEntries(Object.entries(report.qualities).map(([q,d])=>[q,{headings:d.rows.length,treeCount:d.treeCount,target:d.rows.filter(r=>r.angle===120),errors:d.errors}]))},null,2));
} finally { await browser.close(); }
