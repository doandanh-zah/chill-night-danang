import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createVendorVehicle } from './vehicle.js';
import { createPursuerAnimation, createPursuerPresentation, createPursuerArticulation } from './pursuer-motion.js';

export const ACTOR_KINDS = Object.freeze(['player','pursuer','tourist','vendor_rider','rowdy_rider']);
export const ACTOR_BUDGETS = Object.freeze({pursuerHighTriangles:52000,pursuerLowTriangles:14000,vehicleHighTriangles:18000,vehicleLowTriangles:11000,lodDistance:24,shadowDistance:32,cullDistance:125});
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const paths={high:'assets/miquang/actors/pursuer-high.glb',low:'assets/miquang/actors/pursuer-low.glb',player:'assets/models/realism/player.glb'};
const loadRetryDelays=[200,600];
function transientLoadError(error){
 if(error?.name==='AbortError')return false;
 // Three FileLoader's private HttpError retains the original Response here.
 const status=error?.response?.status;
 if(Number.isInteger(status))return [408,500,502,503,504].includes(status)&&!error.response.headers?.get?.('Retry-After');
 return error?.name==='NetworkError'||error?.name==='TypeError'&&/^(Failed to fetch|fetch failed|Load failed|NetworkError when attempting to fetch resource\.?|terminated)$/i.test(error.message);
}
const clipName=n=>n.toLowerCase().replace(/[^a-z]/g,'');
function resources(root){const gs=new Set(),ms=new Set(),ts=new Set();root.traverse(o=>{if(!o.isMesh)return;gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){ms.add(m);for(const v of Object.values(m))if(v?.isTexture)ts.add(v);}});return {gs,ms,ts};}
function template(gltf){
 const root=gltf.scene;root.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(root);
 const clips={};for(const c of gltf.animations)clips[clipName(c.name)]=c;
 if(!clips.capture&&(clips.attack||clips.punch))clips.capture=clips.attack||clips.punch;
 if(!clips.scream&&clips.capture)clips.scream=clips.capture;
 const height=b.max.y-b.min.y;if(!Number.isFinite(height)||height<.01)throw Error('Invalid character bounds');
 return {root,clips,height,floor:b.min.y,centerX:(b.min.x+b.max.x)/2,centerZ:(b.min.z+b.max.z)/2};
}
/** Caller owns one bundle across rounds. dispose() defers shared destruction until the last actor is disposed. */
export async function loadMiquangCharacterAssets({onProgress,baseUrl='',loader=new GLTFLoader()}={}){
 const loaded={},progress=new Map(),failures=new Map(),ownedRoots=new Set();
 const notify=()=>{try{onProgress?.([...progress.values()].reduce((a,b)=>a+b,0)/3);}catch{/* UI callback cannot strand loaded GPU resources. */}};
 for(const k of Object.keys(paths))progress.set(k,0);
 const jobs=Object.entries(paths).map(async([key,path])=>{
  let attempts=0,stage='load';
  try{
   let gltf;
   for(let retry=0;retry<=loadRetryDelays.length;retry++){
    attempts++;let receiving=true;
    try{
     gltf=await loader.loadAsync(`${baseUrl}${path}`,e=>{
      if(receiving&&Number.isFinite(e?.total)&&e.total>0&&Number.isFinite(e.loaded)&&e.loaded>=0){
       progress.set(key,Math.max(progress.get(key),Math.min(.99,e.loaded/e.total)));notify();
      }
     });break;
    }catch(error){if(retry===loadRetryDelays.length||!transientLoadError(error))throw error;}
    finally{receiving=false;}
    // Await the rejected request before retrying; no racing timeout/late result.
    await new Promise(resolve=>setTimeout(resolve,loadRetryDelays[retry]));
   }
   // Retain every returned scene before validation, including a rejected model.
   if(gltf?.scene?.traverse)ownedRoots.add(gltf.scene);
   if(Array.isArray(gltf?.scenes))for(const root of gltf.scenes)if(root?.traverse)ownedRoots.add(root);
   stage='validation';loaded[key]=template(gltf);progress.set(key,1);notify();
  }catch(cause){failures.set(key,{key,path,stage,attempts,cause});}
 });await Promise.all(jobs);
 function destroy(){const gs=new Set(),ms=new Set(),ts=new Set();for(const root of ownedRoots){const r=resources(root);r.gs.forEach(x=>gs.add(x));r.ms.forEach(x=>ms.add(x));r.ts.forEach(x=>ts.add(x));}gs.forEach(x=>x.dispose());ms.forEach(x=>x.dispose());ts.forEach(x=>x.dispose());}
 if(failures.size){
  destroy();const details=[...failures.values()];
  const summary=details.map(f=>{
   const reason=f.stage==='validation'?'invalid character data':Number.isInteger(f.cause?.response?.status)?`HTTP ${f.cause.response.status}`:transientLoadError(f.cause)?'network request failed':f.cause?.name==='AbortError'?'request aborted':'load or decode failed';
   return `${f.key==='player'?'player':`pursuer ${f.key}`} (${f.path}): ${reason} after ${f.attempts} attempt${f.attempts===1?'':'s'}`;
  }).join('; ');
  const error=new Error(`Character assets could not load: ${summary}.`,{cause:details[0].cause});
  error.code='CHARACTER_ASSET_LOAD_FAILED';error.failures=details;throw error;
 }
 let refs=0,closing=false,destroyed=false;
 const maybeDestroy=()=>{if(closing&&refs===0&&!destroyed){destroyed=true;destroy();}};
 return {templates:loaded,status:Object.freeze({pursuer:'selected-ghost-rigged-derivative',player:'development-fallback-selected-player-missing',tourist:'development-fallback-mpfb',rider:'original-authored-stylized'}),
  acquire(){if(closing)throw Error('Character assets disposed');refs++;let released=false;return ()=>{if(released)return;released=true;refs--;maybeDestroy();};},
  dispose(){closing=true;maybeDestroy();},get activeActors(){return refs;},get disposed(){return destroyed;}
 };
}
function animatedClone(t,height,pursuer=false){
 const model=cloneSkeleton(t.root),scale=height/t.height;
 const holder=new THREE.Group();holder.add(model);model.scale.multiplyScalar(scale);model.position.x-=t.centerX*scale;model.position.y-=t.floor*scale;model.position.z-=t.centerZ*scale;
 const mixer=new THREE.AnimationMixer(model),actions={};for(const [name,c] of Object.entries(t.clips))actions[name]=mixer.clipAction(c);
 for(const name of ['death','capture','attack','scream'])if(actions[name]){actions[name].setLoop(THREE.LoopOnce,1);actions[name].clampWhenFinished=true;}
 const animation=pursuer?createPursuerAnimation(mixer,actions):null,articulate=pursuer?createPursuerArticulation(model):null;
 let current;
 return {holder,model,mixer,actions,articulate,headBone:pursuer?model.getObjectByName('Head'):null,
  play(name){
   if(animation){animation.play(name);return;}
   const a=actions[name]||actions[name==='chase'?'run':name==='capture'?'attack':'idle']||actions.idle;
   if(!a||a===current)return;a.reset().fadeIn(.18).play();current?.fadeOut(.18);current=a;
  },
  advance(dt,speed){articulate?.restore();if(animation)animation.update(dt,speed);else mixer.update(dt);},
  dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);model.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});}
 };
}
/** Data-in/view-out. Pose positions are world metres on road/ground: {x,y,z,yaw,pitch,speed,state,on,cameraDistance,firstPerson}. */
export function createMiquangActor({kind,id,appearance={},assets,quality='high'}={}){
 if(!ACTOR_KINDS.includes(kind))throw Error(`Unknown actor kind: ${kind}`);
 const vehicleKind=kind==='vendor_rider'||kind==='rowdy_rider';
 if(!vehicleKind&&!assets?.templates)throw Error('loadMiquangCharacterAssets must finish before creating characters');
 const release=assets?.acquire?.()||(()=>{}),root=new THREE.Group();root.name=`miquang:${kind}:${id??''}`;root.userData.actorId=id;root.userData.kind=kind;
 const lightOrigin=new THREE.Vector3(),lightDir=new THREE.Vector3(0,0,1),revealAnchor=new THREE.Vector3();let on=false,disposed=false,active;
 const variants=[],ownMaterials=new Set();let vehicle;
 const presentation=kind==='pursuer'?createPursuerPresentation():null;
 if(vehicleKind){vehicle=createVendorVehicle({cargo:kind==='vendor_rider',quality,color:appearance.color});root.add(vehicle.root);}
 else if(kind==='pursuer'){
  for(const key of ['high','low']){const v=animatedClone(assets.templates[key],1.85,true);variants.push(v);root.add(v.holder);}active=variants[0];
 }else{active=animatedClone(assets.templates.player,kind==='tourist'?1.7:1.75);variants.push(active);root.add(active.holder);}
 const tinted=new Map();
 for(const v of variants)v.model.traverse(o=>{if(o.isMesh){o.castShadow=quality!=='low';o.receiveShadow=true;o.frustumCulled=false;
  if(kind==='player'&&appearance.color!==undefined){
   const tint=m=>{if(!/casual|shirt|cloth/i.test(m.name))return m;if(!tinted.has(m)){const c=m.clone();c.color.set(appearance.color);tinted.set(m,c);ownMaterials.add(c);}return tinted.get(m);};
   o.material=Array.isArray(o.material)?o.material.map(tint):tint(o.material);
  }
 }});
 // Mat/geometry remain bundle-owned. Each clone owns its skeleton/mixer only.
 const localLight=new THREE.Vector3(),worldQ=new THREE.Quaternion(),head=new THREE.Vector3();
 const actor={root,id,kind,lightOrigin,lightDir,revealAnchor,cameraClearance:.55,assetStatus:vehicleKind?'original-authored-stylized':assets.status[kind==='pursuer'?'pursuer':kind==='tourist'?'tourist':'player'],
  get on(){return on;},
  update(pose={},dt=0){
   if(disposed)return;dt=Math.min(.1,Math.max(0,finite(dt)));
   const travel=Math.hypot(finite(pose.x,root.position.x)-root.position.x,finite(pose.z,root.position.z)-root.position.z),jumped=travel>3;
   root.position.set(finite(pose.x,root.position.x),finite(pose.y,root.position.y),finite(pose.z,root.position.z));root.rotation.y=finite(pose.yaw,root.rotation.y);
   const distance=Math.max(0,finite(pose.cameraDistance));root.visible=pose.visible!==false&&!pose.firstPerson&&distance<ACTOR_BUDGETS.cullDistance;
   on=pose.on===true||pose.torchOn===true;
   if(vehicle){vehicle.update(pose,dt);on=pose.headlights!==false;localLight.copy(vehicle.headlightOrigin);}
   else{
    active=kind==='pursuer'?variants[quality==='low'||distance>ACTOR_BUDGETS.lodDistance?1:0]:variants[0];
    const state=({capturing:'capture',attack:'capture',chasing:'chase',dead:'death',turning:'turn'})[pose.state]||pose.state;const speed=Math.abs(finite(pose.speed));
    const known=['idle','walk','run','turn','chase','capture','death','scream'];
    const motion=known.includes(pose.animation)?pose.animation:known.includes(state)?state:(speed>3?'run':speed>.12?'walk':'idle');
    const travelSpeed=dt>0&&!jumped?Math.min(7,travel/dt):speed;
    const viewMotion=presentation?.update(root.rotation.y,motion,speed,dt,jumped||!root.visible,travelSpeed);
    for(const v of variants){v.holder.visible=v===active;v.play(viewMotion?.animation??motion);v.advance(dt,viewMotion?.speed??speed);if(viewMotion){v.holder.rotation.y=viewMotion.yawOffset;v.articulate.apply(viewMotion);}v.model.traverse(o=>{if(o.isMesh)o.castShadow=quality!=='low'&&distance<ACTOR_BUDGETS.shadowDistance;});}
    localLight.set(.19,1.24,.18);
   }
   root.updateMatrixWorld(true);lightOrigin.copy(localLight);root.localToWorld(lightOrigin);
   const pitch=THREE.MathUtils.clamp(finite(pose.pitch),-1.35,1.35);lightDir.set(0,Math.sin(pitch),Math.cos(pitch));root.getWorldQuaternion(worldQ);lightDir.applyQuaternion(worldQ).normalize();
   // Capture camera should look at this point from >=cameraClearance; never parent camera to head.
   // The face follows the Head bone, so the capture close-up stays on it through a crouch or lunge.
   if(active?.headBone){revealAnchor.set(0,.1,.1);active.headBone.localToWorld(revealAnchor);}
   else{head.set(0,kind==='pursuer'?1.67:1.58,.09);revealAnchor.copy(head);root.localToWorld(revealAnchor);}
  },
  dispose(){if(disposed)return;disposed=true;root.removeFromParent();vehicle?.dispose();variants.forEach(v=>v.dispose());ownMaterials.forEach(m=>m.dispose());root.clear();release();}
 };
 actor.update({},0);return actor;
}
