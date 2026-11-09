import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WebGLPrograms} from 'three/src/renderers/webgl/WebGLPrograms.js';
import {PostFX} from '../../src/postfx.js';
import {patchLightmap} from '../../src/world.js';
import {prepareTorchMaterials} from '../../src/miquang/render/torch-materials.js';

function fixture(){
  let target=null,cube=3,mip=2;
  const renderer={getRenderTarget:()=>target,getActiveCubeFace:()=>cube,getActiveMipmapLevel:()=>mip,
    setRenderTarget(t,c=0,m=0){target=t;cube=c;mip=m;},
    state:{buffers:{depth:{getReversed:()=>false}}},toneMapping:THREE.ACESFilmicToneMapping,
    outputColorSpace:THREE.SRGBColorSpace,shadowMap:{enabled:false,type:THREE.PCFSoftShadowMap}};
  const programs=WebGLPrograms(renderer,{get:()=>null},{has:()=>false},{precision:'highp',getMaxPrecision:p=>p,logarithmicDepthBuffer:false},{},{numPlanes:0,numIntersection:0});
  const lights=Object.fromEntries(['sun','directional','point','spot','spotLightMap','rectArea','hemi','sunShadowMap','directionalShadowMap','pointShadowMap','spotShadowMap'].map(k=>[k,[]]));
  Object.assign(lights,{spot:Array(8).fill({}),numSpotLightShadowsWithMaps:0,numLightProbes:0});
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),mat=patchLightmap(new THREE.MeshStandardMaterial(),{}),mesh=new THREE.Mesh(new THREE.BoxGeometry(),mat);scene.add(mesh);
  const target1=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
  const post=Object.assign(Object.create(PostFX.prototype),{renderer,composer:{renderTarget1:target1}});
  const parameters=()=>programs.getParameters(mat,lights,[],scene,mesh,[]);
  return {renderer,post,scene,camera,mat,parameters,key:()=>programs.getProgramCacheKey(parameters()),cleanup(){target1.dispose();mat.dispose();mesh.geometry.dispose();programs.dispose();}};
}

test('prewarm uses actual HDR RenderPass cache parameters and restores before readiness resolves',async()=>{
  const f=fixture();let resolveReady;
  const screen=f.parameters(),screenKey=f.key();
  let during;
  f.renderer.compileAsync=(scene,camera)=>{assert.equal(scene,f.scene);assert.equal(camera,f.camera);during={parameters:f.parameters(),key:f.key()};return new Promise(r=>{resolveReady=r;});};
  const pending=f.post.compileSceneAsync(f.scene,f.camera);
  assert.equal(screen.toneMapping,THREE.ACESFilmicToneMapping);assert.equal(screen.outputColorSpace,THREE.SRGBColorSpace);
  assert.equal(during.parameters.toneMapping,THREE.NoToneMapping);assert.equal(during.parameters.outputColorSpace,THREE.LinearSRGBColorSpace);assert.notEqual(during.key,screenKey);
  assert.equal(f.renderer.getRenderTarget(),null,'target restored while compile promise still pending');
  assert.equal(f.renderer.getActiveCubeFace(),3);assert.equal(f.renderer.getActiveMipmapLevel(),2);
  resolveReady();assert.equal(await pending,true);f.cleanup();
});

test('sync failure, async failure and sync fallback restore the caller render target',async()=>{
  const f=fixture(),outer=new THREE.WebGLRenderTarget(1,1);f.renderer.setRenderTarget(outer,4,1);
  f.renderer.compileAsync=()=>{throw new Error('dispatch failed');};
  await assert.rejects(f.post.compileSceneAsync(f.scene,f.camera),/dispatch failed/);assert.equal(f.renderer.getRenderTarget(),outer);
  f.renderer.compileAsync=()=>Promise.reject(new Error('readiness failed'));
  await assert.rejects(f.post.compileSceneAsync(f.scene,f.camera),/readiness failed/);assert.equal(f.renderer.getRenderTarget(),outer);
  delete f.renderer.compileAsync;let called=0;f.renderer.compile=()=>{called++;assert.equal(f.renderer.getRenderTarget(),f.post.composer.renderTarget1);};
  assert.equal(await f.post.compileSceneAsync(f.scene,f.camera),true);assert.equal(called,1);assert.equal(f.renderer.getRenderTarget(),outer);assert.equal(f.renderer.getActiveCubeFace(),4);assert.equal(f.renderer.getActiveMipmapLevel(),1);
  outer.dispose();f.cleanup();
});

test('disposed post skips dispatch and reports false after disposal while readiness is pending',async()=>{
  const f=fixture();let finish,count=0;f.renderer.compileAsync=()=>{count++;return new Promise(r=>{finish=r;});};
  const pending=f.post.compileSceneAsync(f.scene,f.camera);f.post.disposed=true;finish();assert.equal(await pending,false);
  assert.equal(await f.post.compileSceneAsync(f.scene,f.camera),false);assert.equal(count,1);f.cleanup();
});

test('repeated material preparation has one stable cache key and one install version',()=>{
  const f=fixture(),a=prepareTorchMaterials(f.scene),version=f.mat.version,b=prepareTorchMaterials(f.scene);
  const keys=[f.key(),f.key(),f.key()];assert.equal(new Set(keys).size,1);assert.equal(f.mat.version,version);
  a.restore();b.restore();f.cleanup();
});
