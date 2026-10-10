// Neutral lighting reveals the sheet outlines independently of night fog/VHS.
import { mkdir } from 'node:fs/promises';
const runtime='/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const out='raw/verification/A-dragon-after';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'});
try {
const page=await browser.newPage({viewport:{width:1200,height:800}});page.setDefaultTimeout(90000);
page.on('pageerror',e=>console.log(e.message)); page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
await page.route('**/head-studio',r=>r.fulfill({contentType:'text/html',body:'<html><body style="margin:0"><div style="position:absolute;bottom:10px;left:14px;color:#243746;font:16px sans-serif">Geometry preview - neutral lighting</div></body></html>'}));
await page.goto(`${process.env.DANANG_URL || 'http://127.0.0.1:5179'}/head-studio`);
console.log(await page.evaluate(async()=>{
const THREE=await import('/node_modules/.vite/deps/three.js');
const {buildDragonHead}=await import('/src/dragon-head.js');
const b=new THREE.Box3(new THREE.Vector3(268.38837588368426,8.675833449391503,-4.665969818036958),new THREE.Vector3(295.3742919921876,22.348697611033163,5.081670182367927));
const h=buildDragonHead({world:(s,d=0)=>({x:s,z:d}),angle:0,heightAt:()=>8.5},new THREE.Color(1,.68,.15),b);
const scene=new THREE.Scene(); scene.background=new THREE.Color(0xb6d2e8); scene.add(h.group);
scene.add(new THREE.HemisphereLight(0xe9f6ff,0x634828,1.8));
const key=new THREE.DirectionalLight(0xffffff,3); key.position.set(294,40,35);key.target.position.set(282,15.5,0);scene.add(key,key.target);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(1200,800);renderer.toneMapping=THREE.ACESFilmicToneMapping; document.body.append(renderer.domElement);
const camera=new THREE.OrthographicCamera(-20,20,13.333,-13.333,.1,500); camera.position.set(282,15.5,70); camera.lookAt(282,15.5,0);renderer.render(scene,camera);
window.studio={scene,renderer,THREE};
return {bounds:new THREE.Box3().setFromObject(h.group).min.toArray(),mouth:h.mouth.toArray()};
}));
await page.screenshot({path:`${out}/head-studio-profile.png`});
await page.evaluate(()=>{const {scene,renderer,THREE}=studio;const camera=new THREE.PerspectiveCamera(44,1.5,.1,500);camera.position.set(313,18,37);camera.lookAt(281,15.5,0);renderer.render(scene,camera);});
await page.screenshot({path:`${out}/head-studio-oblique.png`});
await page.evaluate(()=>{const {scene,renderer,THREE}=studio;const camera=new THREE.PerspectiveCamera(54,1.5,.1,500);camera.position.set(310,6,19);camera.lookAt(282,15.5,0);renderer.render(scene,camera);});
await page.screenshot({path:`${out}/head-studio-underside.png`});
await page.evaluate(()=>{const {scene,renderer,THREE}=studio;const camera=new THREE.PerspectiveCamera(34,1.5,.1,500);camera.position.set(320,14.5,0.2);camera.lookAt(282,15.5,0);renderer.render(scene,camera);});
await page.screenshot({path:`${out}/head-studio-front.png`});
} finally{await browser.close();}
