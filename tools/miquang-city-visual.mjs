import assert from 'node:assert/strict';
import{mkdir,writeFile}from'node:fs/promises';
import{execFileSync}from'node:child_process';
const{chromium}=await import('/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const out='docs/miquang-v2/S01-evidence';await mkdir(out,{recursive:true});
const base='e153ad058f0a7024e8dfb075e19fff33a0e41e71';
const baseline=execFileSync('git',['show',`${base}:src/building-massing.js`],{encoding:'utf8'});
const browser=await chromium.launch({headless:true,executablePath:'/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'});
const report={base,fixture:'Static V2 World, same neutral dawn .85, existing assets, no actors/AI/post/torch. Before replays base shared-edge and winding code plus DoubleSide shell; diagnostic tags and V2 level identical both controls.',variants:{}};
try{for(const variant of ['before','after']){
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL/.test(m.text()))errors.push(m.text());});
 if(variant==='before'){
   await page.route('**/src/map-data.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('[...streets.buildings, ...streets.infill].map(cleanBuilding)','[...streets.buildings, ...streets.infill]')});});
   await page.route('**/src/building-massing.js*',r=>r.fulfill({contentType:'application/javascript',body:baseline}));
   await page.route('**/src/world.js*',async r=>{const response=await r.fetch(),body=(await response.text()).replace(/const ab = br\.map[\s\S]*?else this\.idx\.push\(i, i \+ 1, i \+ 2, i, i \+ 2, i \+ 3\);/,'this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);');await r.fulfill({response,body});});
   await page.route('**/src/city.js*',async r=>{const response=await r.fetch();let body=(await response.text()).replaceAll('side: THREE.FrontSide','side: THREE.DoubleSide').replace("if (key === 'roof') orientGeometryToNormals(mesh.geometry);",'');body=body.replace(/const \[a,b,c\]=tri\.map[\s\S]*?else chunk\.roof\.idx\.push\(idx,idx\+2,idx\+1\);/,'chunk.roof.idx.push(idx, idx+2, idx+1);');await r.fulfill({response,body});});
 }
 await page.goto('http://127.0.0.1:5203/src/miquang/city/preview.html');await page.waitForFunction(()=>window.cityReady,null,{timeout:90000});
 const frames=[];
 for(const[id,from,to]of[['street',[425,8,448],[410,7,440]],['repaired-house',[158,12,817],[166,6,836]],['roofs',[410,85,530],[380,0,400]],['skyline',[470,10,530],[900,50,-800]],['bridge-apec',[490,35,800],[720,7,605]]]){
   await page.evaluate(({from,to})=>cityQA.draw(from,to),{from,to});const path=`${out}/${variant}-${id}.jpg`;await page.screenshot({path,type:'jpeg',quality:82});frames.push({id,from,to,path});
 }
 const geometry=await page.evaluate(()=>{
   const{world:w,THREE:T,renderer:r,scene:s,camera:c}=cityQA;let triangles=0,reversed=0,degenerate=0,shells=0,nonfinite=0;const bad=[];
   const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),n=new T.Vector3(),cross=new T.Vector3();
   w.group.traverse(o=>{if(!o.userData.cityShell)return;shells++;const g=o.geometry,p=g.attributes.position,nor=g.attributes.normal,index=g.index;for(let i=0;i<index.count;i+=3){const ia=index.getX(i),ib=index.getX(i+1),ic=index.getX(i+2);a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib).sub(a);d.fromBufferAttribute(p,ic).sub(a);n.fromBufferAttribute(nor,ia);cross.crossVectors(b,d);if(cross.lengthSq()<1e-12)degenerate++;else if(cross.dot(n)<-1e-7){reversed++;if(bad.length<6)bad.push({name:o.name,a:a.toArray(),b:b.toArray(),d:d.toArray(),normal:n.toArray(),dot:cross.dot(n)});}triangles++;}if(!Number.isFinite(g.boundingSphere.radius))nonfinite++;});
   const sweep=[];for(let yaw=0;yaw<360;yaw+=15){c.position.set(452,1.7,470);c.rotation.set(0,yaw*Math.PI/180,0,'YXZ');c.updateMatrixWorld();w.update(12,c.position);r.render(s,c);sweep.push({yaw,calls:r.info.render.calls,triangles:r.info.render.triangles});}
   return{shells,triangles,reversed,degenerate,nonfinite,bad,sweep};
 });
 console.log(JSON.stringify({variant,geometry}));assert.deepEqual(errors,[]);if(variant==='after'){assert.equal(geometry.reversed,0);assert.equal(geometry.nonfinite,0);assert(geometry.shells>100);}report.variants[variant]={frames,geometry,errors};await page.close();
}assert(report.variants.before.geometry.reversed>0);await writeFile(`${out}/visual.json`,JSON.stringify(report,null,2));console.log(JSON.stringify({before:report.variants.before.geometry,after:report.variants.after.geometry},null,2));}finally{await browser.close();}
