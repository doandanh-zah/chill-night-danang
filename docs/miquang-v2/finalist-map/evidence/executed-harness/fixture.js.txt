// Production-bundled World diagnostic. No Game, AI, shops, ritual actors or audio.
import * as T from 'three';
import {World,loadTextures} from '../../src/world.js';
import {loadBridgeModel} from '../../src/dragon.js';
import {generateMiquangLevel} from '../../src/level.js';
import {PostFX} from '../../src/postfx.js';
import {cullTiny} from '../../src/culling.js';
const quality=new URLSearchParams(location.search).get('quality')??'low';
const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(quality==='low'?.75:1);renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
renderer.info.autoReset=false;document.body.append(renderer.domElement);
const scene=new T.Scene();scene.fog=new T.FogExp2(0x101624,.00054);
const camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.1,20000);
const [tex,model]=await Promise.all([loadTextures(renderer),loadBridgeModel()]);tex.bridgeModel=model;
const level=generateMiquangLevel(48271),world=new World(scene,level,tex,quality);
world.sky.userData.setNightLook(false,.85);world.waterU.uDawn.value=.85;
const post=new PostFX(renderer,scene,camera,quality,{analog:{enabled:false,intensity:0}});post.setSize(innerWidth,innerHeight,renderer.getPixelRatio());
const label=document.querySelector('#label');
function draw(position,yaw,pitch=0){
  camera.position.fromArray(position);camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateMatrixWorld();
  world.update(12,camera.position);cullTiny(scene,camera,innerHeight,quality==='low'?3:1.5);
  renderer.info.reset();post.render(12,0,0,0);
  return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures};
}
function inventory(){
  const groups=new Map(),materials=new Set(),geometries=new Set();let meshes=0,instances=0,lights=0,shadowLights=0;
  scene.traverse(o=>{if(o.isLight){lights++;if(o.castShadow)shadowLights++;}if(!o.isMesh)return;
    meshes++;if(o.isInstancedMesh)instances+=o.count;
    for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m.uuid);geometries.add(o.geometry.uuid);
    const key=o.userData.cityShell?'city-shell':o.name.startsWith('city-')?o.name:o.isInstancedMesh?'other-instanced':'other-mesh';
    const row=groups.get(key)??{name:key,meshes:0,triangles:0,materials:new Set()};
    row.meshes++;row.triangles+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3*(o.isInstancedMesh?o.count:1);
    for(const m of Array.isArray(o.material)?o.material:[o.material])row.materials.add(m.uuid);groups.set(key,row);
  });
  return{meshes,instances,materials:materials.size,geometries:geometries.size,lights,shadowLights,cityChunks:world.cityChunks.length,groups:[...groups.values()].map(r=>({...r,materials:r.materials.size})),note:'Resident scene buffers including culled geometry; not submitted draw counts.'};
}
window.mapBaseline={renderer:renderer.getContext().getParameter(renderer.getContext().getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??0x1f01),quality,
  settings:{seed:48271,viewport:[innerWidth,innerHeight],pixelRatio:renderer.getPixelRatio(),drawingBuffer:renderer.getDrawingBufferSize(new T.Vector2()).toArray(),fov:68,time:12,dawn:.85,flashlight:false,post:true,analog:'off',dynamicResolution:false},
  inventory:inventory(),
  async station(station,{warmMs=1500,measureMs=6000}={}){
    const start=performance.now(),baseYaw=Math.atan2(station.from[0]-station.lookAt[0],station.from[2]-station.lookAt[2]);
    label.textContent=`V2 map diagnostic | ${quality} | ${station.id} | seed 48271`;
    const samples=[];let last=null;
    await new Promise((resolve,reject)=>{
      function frame(now){try{
        const dt=now-start,total=warmMs+measureMs,phase=Math.max(0,Math.min(1,(dt-warmMs)/measureMs));
        // 4 m outward and back while turning 360 degrees; every segment swept on CPU.
        const motion=dt<warmMs?0:Math.sin(phase*Math.PI),x=station.x+(station.moveTo.x-station.x)*motion,z=station.z+(station.moveTo.z-station.z)*motion;
        const position=[x,level.visualHeightAt(x,z)+1.62,z],yaw=baseYaw+phase*2*Math.PI;
        const before=performance.now(),stats=draw(position,yaw),submitMs=performance.now()-before;
        if(dt>=warmMs&&last!==null)samples.push({atMs:dt,frameMs:now-last,submitMs,...stats,position,yaw});
        last=now;if(dt<total)requestAnimationFrame(frame);else{const gl=renderer.getContext();if(gl.getError()||gl.isContextLost())throw Error('WebGL error');resolve();}
      }catch(error){reject(error);}}
      requestAnimationFrame(frame);
    });
    // Canonical screenshot pose, outside measured interval.
    draw(station.from,baseYaw);return{station,samples};
  },
  dispose(){post.dispose();world.dispose();renderer.dispose();},
};
window.mapBaselineReady=true;
