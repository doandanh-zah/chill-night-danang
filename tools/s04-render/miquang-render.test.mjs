import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFlashlightPool, FLASHLIGHT_PROFILE, preserveFacadeVisibility } from '../../src/miquang/render/index.js';
import { cullTiny, resetTinyCulling } from '../../src/culling.js';
import {prepareTorchMaterials,TORCH_SHADER_SUPPORT} from '../../src/miquang/render/torch-materials.js';
import {patchLightmap} from '../../src/world.js';

test('eight independent torches retain slots, count and teardown across replay', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(20, 1.6, 30);
  const originalParent = camera.parent;
  for (let run = 0; run < 3; run++) {
    const pool = createFlashlightPool({scene, camera, quality: run === 0 ? 'low' : 'high'});
    const remotes = Array.from({length:7}, (_,i) => ({id:`p${i}`,on:true,origin:[i,1.5,10],direction:[0,0,-1]}));
    pool.update({local:{on:true},remotes});
    assert.equal(pool.lights.length, 8);
    assert.equal(scene.children.filter(o=>o.isSpotLight).length, 8);
    assert(pool.lights.every(l=>l.intensity > 0 && l.visible && !l.castShadow));
    const targets = pool.lights.map(l=>l.target.position.clone());
    pool.update({local:{on:true},remotes:remotes.toReversed()});
    assert(pool.lights.every((l,i)=>l.target.position.equals(targets[i])));
    pool.update({local:{on:false},remotes:remotes.map(r=>({...r,on:false}))});
    assert(pool.lights.every(l=>l.intensity===0 && l.visible));
    pool.update({local:{on:true},remotes:[{...remotes[0],origin:[99,1,10]},...remotes.slice(1)]});
    assert.equal(pool.lights[1].position.x,99);
    pool.update({local:{on:true},remotes:remotes.slice(1)});
    assert.equal(pool.lights[1].intensity,0,'departed peer slot dark');
    pool.update({local:{on:true},remotes:[...remotes.slice(1),{id:'new',on:true,origin:[8,1,10],direction:[0,0,-1]}]});
    assert.equal(pool.lights[1].position.x,8,'free slot reused');
    assert.equal(camera.parent, originalParent);
    pool.dispose(); pool.dispose(); pool.update({local:{on:true},remotes});
    assert.equal(scene.children.length,0);
  }
});

test('invalid, hidden/off and duplicate peer poses cannot retain stale illumination', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const pool = createFlashlightPool({scene,camera});
  pool.update({local:{on:true},remotes:[{id:'a',on:true,origin:[1,1,1],direction:[0,0,-1]}]});
  pool.update({local:{on:true,origin:[NaN,0,0],direction:[0,0,-1]},remotes:[
    {id:'a',on:true,origin:[1,1,1],direction:[0,0,0]},
    {id:'a',on:true,origin:[1,1,1],direction:[0,0,-1]},
  ]});
  assert(pool.lights.every(l=>l.intensity===0));
  pool.dispose();
  assert.throws(()=>createFlashlightPool({scene,camera,maxPlayers:9}),RangeError);
});

test('camera defaults use current transformed ancestor and PBR callbacks untouched', () => {
  const scene = new THREE.Scene(), rig = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  scene.add(rig);rig.add(camera);rig.position.set(5,2,7);rig.rotation.y=Math.PI/2;
  const mat = new THREE.MeshStandardMaterial();
  const patch = mat.onBeforeCompile = () => {};
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(),mat));
  const pool = createFlashlightPool({scene,camera,maxPlayers:1});
  pool.update({local:{on:true}});
  assert.equal(pool.lights[0].intensity,FLASHLIGHT_PROFILE.intensity);
  assert(Math.abs(pool.lights[0].position.x-4.92)<1e-6);
  assert(pool.lights[0].target.position.x<pool.lights[0].position.x);
  const shader={fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  // Actual callback identity is restored at pool teardown.
  assert.notEqual(mat.onBeforeCompile,patch);
  mat.onBeforeCompile(shader);
  assert(shader.fragmentShader.includes('if ( directLight.visible )'));
  assert.equal(camera.parent,rig);
  pool.dispose();
  assert.equal(mat.onBeforeCompile,patch);
});

test('spot shader leases preserve actual world lightmap, cache key, clones and nested teardown',()=>{
  assert(TORCH_SHADER_SUPPORT.compatible);
  const root=new THREE.Group(),uniforms={uLightMap:{value:new THREE.DataTexture()},uLMStrength:{value:1.2}};
  const mat=patchLightmap(new THREE.MeshStandardMaterial(),uniforms);
  const prior=mat.onBeforeCompile,priorKey=mat.customProgramCacheKey;
  root.add(new THREE.Mesh(new THREE.BoxGeometry(),mat));
  const first=prepareTorchMaterials(root),second=prepareTorchMaterials(root);
  const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};
  mat.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uLightMap,uniforms.uLightMap);
  assert(shader.vertexShader.includes('vLMPos'));
  assert(shader.fragmentShader.includes('reflectedLight.indirectDiffuse += diffuseColor.rgb'));
  assert(shader.fragmentShader.includes('spotLight.color != vec3( 0.0 )'));
  assert(shader.fragmentShader.includes('spotShadowMap'));
  assert(mat.customProgramCacheKey().startsWith('lightmap-height-v3|'));
  const clone=mat.clone();assert.equal(clone.onBeforeCompile,THREE.Material.prototype.onBeforeCompile);
  first.restore();assert.notEqual(mat.onBeforeCompile,prior);
  second.restore();second.restore();assert.equal(mat.onBeforeCompile,prior);assert.equal(mat.customProgramCacheKey,priorKey);
  const third=prepareTorchMaterials(root),later=()=>{};mat.onBeforeCompile=later;third.restore();assert.equal(mat.onBeforeCompile,later,'later owner callback preserved');
  clone.dispose();mat.dispose();uniforms.uLightMap.value.dispose();
});

test('only overlapping parallel remote beams share brightness, local and separate torches stay useful',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const pool=createFlashlightPool({scene,camera});
  const remotes=Array.from({length:7},(_,i)=>({id:`p${i}`,on:true,origin:[i*.3,1.5,0],direction:[0,0,-1]}));
  pool.update({local:{on:true},remotes});
  assert.equal(pool.lights[0].intensity,FLASHLIGHT_PROFILE.intensity);
  const total=pool.lights.slice(1).reduce((sum,l)=>sum+l.intensity,0);
  assert(Math.abs(total-FLASHLIGHT_PROFILE.intensity*FLASHLIGHT_PROFILE.remoteGain)<1e-6);
  assert(pool.lights.every(l=>l.intensity>0));
  pool.update({local:{on:true},remotes:remotes.map((p,i)=>({...p,origin:[i*10,1.5,0]}))});
  assert(pool.lights.slice(1).every(l=>l.intensity===FLASHLIGHT_PROFILE.intensity*FLASHLIGHT_PROFILE.remoteGain));
  const boundary = distance => {
    pool.update({local:{on:true},remotes:[{...remotes[0],origin:[0,1.5,0]},{...remotes[1],origin:[distance,1.5,0]}]});
    return pool.lights[1].intensity;
  };
  for(const distance of [2,3,4])assert(Math.abs(boundary(distance-.0001)-boundary(distance+.0001))<.005,'continuous spatial boundary');
  const angle = theta => {
    pool.update({local:{on:true},remotes:[{...remotes[0],origin:[0,1.5,0]},{...remotes[1],origin:[0,1.5,0],direction:[Math.sin(theta),0,-Math.cos(theta)]}]});
    return pool.lights[1].intensity;
  };
  for(const theta of [Math.PI/18,Math.acos(.94),Math.PI/6])assert(Math.abs(angle(theta-.00001)-angle(theta+.00001))<.005,'continuous angular boundary');
  pool.update({local:{on:true},remotes});const before=pool.lights.map(l=>l.intensity);
  pool.update({local:{on:true},remotes:remotes.toReversed()});assert.deepEqual(pool.lights.map(l=>l.intensity),before);
  pool.update({local:{on:true},remotes:remotes.slice(1)});
  assert(Math.abs(pool.lights.slice(1).reduce((sum,l)=>sum+l.intensity,0)-total)<1e-6,'cluster budget stable after disconnect');
  pool.dispose();
});

test('closed facade and transparent props survive all headings without overriding visibility or layers', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72,1,0.1,5000);
  const shell = new THREE.Group();scene.add(shell);
  const facade = new THREE.Mesh(new THREE.BoxGeometry(.001,.001,.001),new THREE.MeshStandardMaterial());
  facade.position.z=-100; shell.add(facade);
  assert.equal(preserveFacadeVisibility(shell),1);
  const props = [
    new THREE.MeshStandardMaterial({transparent:true,opacity:.2}),
    new THREE.MeshStandardMaterial({alphaTest:.5}),
    new THREE.MeshPhysicalMaterial({transmission:.8}),
  ].map(mat=>new THREE.Mesh(new THREE.BoxGeometry(.001,.001,.001),mat));
  for(const prop of props){prop.position.z=-100;scene.add(prop);}
  const opaque = new THREE.Mesh(new THREE.BoxGeometry(.001,.001,.001),new THREE.MeshStandardMaterial());
  opaque.position.z=-100;scene.add(opaque);
  cullTiny(scene,camera,720,3);
  assert.equal(opaque.layers.isEnabled(0),false);
  opaque.material.transparent=true;
  cullTiny(scene,camera,720,3);
  assert(opaque.layers.isEnabled(0),'material becoming transparent restores culler bit');
  for(let i=0;i<72;i++){
    camera.rotation.y=i*Math.PI/36;
    cullTiny(scene,camera,720,3);
    for(const mesh of [facade,...props,opaque]) assert(mesh.layers.isEnabled(0));
  }
  facade.layers.disable(0); facade.layers.enable(3);
  cullTiny(scene,camera,720,3); resetTinyCulling(scene);
  assert.equal(facade.layers.isEnabled(0),false,'application-disabled layer remains disabled');
  assert(facade.layers.isEnabled(3));
  assert(facade.frustumCulled);
  facade.visible=false;preserveFacadeVisibility(shell);assert.equal(facade.visible,false);
});
