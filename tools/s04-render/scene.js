// Real World scene, isolated from mutable gameplay/PeerJS and media permissions.
import * as THREE from 'three';
import { World, loadTextures } from '/src/world.js';
import { loadRealismAssets } from '/src/realism-assets.js';
import { generateLevel } from '/src/level.js';
import { loadBridgeModel } from '/src/dragon.js';
import { PostFX } from '/src/postfx.js';
import { cullTiny } from '/src/culling.js';
import { CITY, DRAGON_AXIS } from '/src/geography.js';

const quality = new URLSearchParams(location.search).get('quality') || 'high';
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a12);
scene.fog = new THREE.FogExp2(0x101624, 0.00054);
scene.add(new THREE.AmbientLight(0x8b9aba, 0.14));
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.12, 18000);
scene.add(camera);
const [tex, bridge] = await Promise.all([loadTextures(renderer), loadBridgeModel(), loadRealismAssets()]);
tex.bridgeModel = bridge;
const level = generateLevel(48271);
let world = new World(scene, level, tex, quality);
async function chunkOversized() {
  const {splitStaticInstances} = await import('/src/web-demo/render/static-instances.js');
  const originals=[];
  world.group.traverse(o=>{
    if(!o.isInstancedMesh)return;
    if(!o.boundingSphere)o.computeBoundingSphere();
    if(o.boundingSphere.radius>400)originals.push(o);
  });
  let chunks=0;
  for(const source of originals){
    const parts=splitStaticInstances(source);
    if(parts.length<2)continue;
    const parent=source.parent;
    for(const part of parts)parent.add(part);
    parent.remove(source);source.dispose();chunks+=parts.length;
  }
  return {originals:originals.length,chunks};
}
const chunkResult = new URLSearchParams(location.search).has('chunks') ? await chunkOversized() : null;
let post = new PostFX(renderer, scene, camera, quality);
function resize(w = innerWidth, h = innerHeight, ratio = quality === 'low' ? 0.75 : 1) {
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 85 : 72;
  camera.updateProjectionMatrix();
  post.setSize(w, h, ratio);
}
resize();
const gl = renderer.getContext(), pixel = new Uint8Array(4);
const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
const pct = (a, p) => [...a].sort((a,b)=>a-b)[Math.min(a.length-1, Math.floor(a.length*p))];
function route() {
  const out = [];
  // Actual street positions; fixed order and direction in both variants.
  for (const name of [/Bạch Đằng/, /Trần Hưng Đạo/, /Ngô Quyền/, /Trưng Nữ Vương/]) {
    const roads = CITY.roads.filter(r => name.test(r.name || '') && !r.bridge);
    const pts = roads.flatMap(r=>r.points).filter(([x,z])=>x>50&&x<1550&&z>80&&z<1120).sort((a,b)=>a[1]-b[1]);
    for (let i=0;i<4;i++) {
      const p = pts[Math.floor((i+0.5)*pts.length/4)];
      if (p) out.push({ id: `${name.source}-${i}`, x:p[0], z:p[1], dx: i%2 ? -0.2:0.2, dz:i%2?-1:1 });
    }
  }
  for (let i=0;i<8;i++) {
    const f = (i+0.5)/8, a=DRAGON_AXIS;
    out.push({ id:`bridge-${i}`, x:a.a[0]+(a.b[0]-a.a[0])*f, z:a.a[1]+(a.b[1]-a.a[1])*f, dx:i%2?-1:1, dz:0 });
  }
  out.unshift({id:'spawn-bridge',x:470.9,z:562,dx:1,dz:0.2});
  return out;
}
function place(p) {
  const y = level.heightAt(p.x,p.z)+1.7;
  camera.position.set(p.x,y,p.z);
  camera.lookAt(p.x+p.dx*40,y+1,p.z+p.dz*40);
  world.nextLightUpdate = -1;
  world.update(12,camera.position);
  scene.updateMatrixWorld(true);
}
function draw() {
  cullTiny(scene,camera,renderer.domElement.clientHeight,quality==='low'?3:quality==='medium'?2:1.5);
  post.render(12,0,0,0);
}
function survey() {
  const totals={meshes:0,instances:0,lights:0,shadowLights:0,transparentMeshes:0}, largest=[];
  scene.traverse(o=>{
    if(o.isLight){totals.lights++;if(o.castShadow)totals.shadowLights++;}
    if(!o.isMesh)return;
    totals.meshes++;
    const materials=Array.isArray(o.material)?o.material:[o.material];
    if(materials.some(m=>m.transparent))totals.transparentMeshes++;
    if(o.isInstancedMesh){
      totals.instances+=o.count;
      if(!o.boundingSphere)o.computeBoundingSphere();
      largest.push({name:o.name,count:o.count,radius:o.boundingSphere.radius,triangles:(o.geometry.index?.count||o.geometry.attributes.position.count)/3*o.count});
    }
  });
  return {...totals,largestInstances:largest.sort((a,b)=>b.radius-a.radius).slice(0,10)};
}
function env() {
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),quality,seed:48271,canvas:[renderer.domElement.width,renderer.domElement.height],dpr:renderer.getPixelRatio(),heapMB:performance.memory?.usedJSHeapSize/1048576,memory:{...renderer.info.memory},programs:renderer.info.programs?.length,shadowMap:renderer.shadowMap.enabled};
}
window.s04={THREE,renderer,scene,camera,level,tex,chunkResult,chunkOversized,get world(){return world;},get post(){return post;},setPost(value){post=value;},resize,route,place,draw,sync,survey,env,
  measure(points,n=5) {
    const rows=[];
    for(const p of points){
      place(p);
      for(let i=0;i<3;i++){draw();sync();}
      const ms=[],cpu=[];let counts;
      for(let i=0;i<n;i++){
        renderer.info.autoReset=false;renderer.info.reset();
        const t=performance.now();draw();cpu.push(performance.now()-t);sync();ms.push(performance.now()-t);
        counts={...renderer.info.render};renderer.info.autoReset=true;
      }
      rows.push({id:p.id,frameMs:pct(ms,.5),p95Ms:pct(ms,.95),cpuMs:pct(cpu,.5),calls:counts.calls,triangles:counts.triangles,memory:{...renderer.info.memory}});
    }
    return rows;
  },
  replay(){world.dispose();post.dispose();world=new World(scene,level,tex,quality);post=new PostFX(renderer,scene,camera,quality);resize();},
  dispose(){world.dispose();post.dispose();renderer.dispose();},
};
window.s04Ready=true;
