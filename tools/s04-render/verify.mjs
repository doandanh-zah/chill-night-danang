import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cullTiny, resetTinyCulling, splitTiles } from '../../src/culling.js';
import { splitStaticInstances } from '../../src/web-demo/render/static-instances.js';
import { VisualUpdateBudget } from '../../src/web-demo/render/visual-updates.js';
import { boundedPixelRatio, auditRenderBudget } from '../../src/web-demo/render/quality.js';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 16/9, .1, 10000);
scene.add(camera);
const material = new THREE.MeshBasicMaterial();
const prop = new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.1), material);
prop.position.z = -1000;
scene.add(prop);
assert.equal(cullTiny(scene,camera,720,2),1,'tiny mesh hidden');
assert.equal(prop.visible,true,'render cull never mutates visible');
prop.position.z = -1;
cullTiny(scene,camera,720,2);
assert(prop.layers.isEnabled(0),'current transform returns immediately, without a preceding renderer call');
prop.layers.set(3);
cullTiny(scene,camera,720,2);
assert.equal(prop.layers.mask,8,'application layer ownership retained');
prop.layers.enable(0);prop.position.z=-1000;
cullTiny(scene,camera,720,2);
prop.userData.keepVisible=true;
cullTiny(scene,camera,720,2);
assert(prop.layers.isEnabled(0),'new opt-out restores culler-owned bit');
prop.userData.keepVisible=false;
cullTiny(scene,camera,720,2);
resetTinyCulling(scene);
assert(prop.layers.isEnabled(0));assert(prop.layers.isEnabled(3));
cullTiny(scene,camera,720,2);cullTiny(scene,camera,720,0);
assert(prop.layers.isEnabled(0),'disabling pixel culling restores owned bits');
prop.position.z=-1000;cullTiny(scene,camera,720,2);camera.layers.set(2);
cullTiny(scene,camera,720,2);
assert(prop.layers.isEnabled(0),'a different camera layer releases default-layer ownership');camera.layers.set(0);
prop.visible=false;cullTiny(scene,camera,720,2);assert.equal(prop.visible,false);
resetTinyCulling(scene);assert.equal(prop.visible,false,'reset does not reveal gameplay-hidden props');prop.visible=true;

const sprite = new THREE.Sprite(new THREE.SpriteMaterial());
sprite.position.z=-1000;scene.add(sprite);
assert.doesNotThrow(()=>cullTiny(scene,camera,720,2),'sprite has no geometry');
const ortho = new THREE.OrthographicCamera(-100,100,100,-100,.1,10000);
scene.add(ortho);cullTiny(scene,ortho,720,2);
assert(!prop.layers.isEnabled(0),'orthographic projection uses projected scale');
ortho.zoom=100;ortho.updateProjectionMatrix();cullTiny(scene,ortho,720,2);
assert(prop.layers.isEnabled(0),'orthographic zoom respected');

// Parent-transformed camera, moving parent, and moving instance bounds.
const rig=new THREE.Group();scene.add(rig);rig.add(camera);
rig.position.x=500;prop.position.set(500,0,-1);
cullTiny(scene,camera,720,2);assert(prop.layers.isEnabled(0),'camera parent transform respected');
const instances=new THREE.InstancedMesh(new THREE.BoxGeometry(),material,2);
instances.setMatrixAt(0,new THREE.Matrix4().makeTranslation(-2000,0,-10));
instances.setMatrixAt(1,new THREE.Matrix4().makeTranslation(-2001,0,-10));
instances.instanceMatrix.needsUpdate=true;scene.add(instances);cullTiny(scene,camera,720,2);
const before=instances.boundingSphere.clone();
instances.setMatrixAt(1,new THREE.Matrix4().makeTranslation(500,0,-10));
instances.instanceMatrix.needsUpdate=true;cullTiny(scene,camera,720,2);
assert(instances.boundingSphere.radius>before.radius+1000,'dirty instance expands conservative bound');
assert(instances.layers.isEnabled(0),'moving instance cannot remain tiny-culled');

// Static chunking preserves every matrix/color, shared resources and masks.
const source = new THREE.InstancedMesh(new THREE.BoxGeometry(2,3,4), material, 4);
source.name='static-chairs';source.layers.enable(2);source.position.set(7,2,-3);
const original=[];
for(let i=0;i<4;i++){
  const m=new THREE.Matrix4().compose(new THREE.Vector3((i-2)*240,0,-i*100),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),i*.4),new THREE.Vector3(1+i,.5+i,1));
  source.setMatrixAt(i,m);source.setColorAt(i,new THREE.Color(i/4,.2,.3));original.push(m.toArray());
}
const chunks=splitStaticInstances(source);
assert(chunks.length>=2&&chunks.length<=4);const matrices=[];let count=0;
for(const chunk of chunks){
  assert.equal(chunk.geometry,source.geometry);assert.equal(chunk.material,source.material);
  assert.deepEqual(chunk.position.toArray(),source.position.toArray());assert.equal(chunk.layers.mask,source.layers.mask);
  const bound=chunk.boundingSphere;const matrix=new THREE.Matrix4(),localSphere=source.geometry.boundingSphere.clone();
  for(let i=0;i<chunk.count;i++){
    chunk.getMatrixAt(i,matrix);matrices.push(matrix.toArray());count++;
    const sphere=localSphere.clone().applyMatrix4(matrix);
    assert(bound.center.distanceTo(sphere.center)+sphere.radius<=bound.radius+1e-5,'bound contains full scaled instance');
    const index=original.findIndex(m=>Math.abs(m[12]-matrix.elements[12])<.001);
    const color=new THREE.Color();chunk.getColorAt(i,color);assert(Math.abs(color.r-index/4)<1e-6);
  }
}
assert.equal(count,source.count);
for(const m of original)assert(matrices.some(n=>m.every((v,i)=>Math.abs(v-n[i])<1e-4)));
source.userData.renderDynamic=true;assert.deepEqual(splitStaticInstances(source),[source]);
assert.throws(()=>splitStaticInstances(source,0),RangeError);

const thresholdScene=new THREE.Scene(),thresholdCamera=new THREE.PerspectiveCamera(90,1,.1,1000);
const thresholdProp=new THREE.Mesh(new THREE.SphereGeometry(.1),material);
thresholdScene.add(thresholdCamera,thresholdProp);
thresholdProp.position.z=-100;cullTiny(thresholdScene,thresholdCamera,1000,2);assert(!thresholdProp.layers.isEnabled(0));
thresholdProp.position.z=-49;cullTiny(thresholdScene,thresholdCamera,1000,2);assert(!thresholdProp.layers.isEnabled(0),'hysteresis keeps a hidden prop stable above hide threshold');
thresholdProp.position.z=-40;cullTiny(thresholdScene,thresholdCamera,1000,2);assert(thresholdProp.layers.isEnabled(0),'prop returns once it clears the hysteresis band');
thresholdProp.position.z=-49;cullTiny(thresholdScene,thresholdCamera,1000,2);assert(thresholdProp.layers.isEnabled(0),'small camera reversal does not flicker the prop');

// Existing ground tiling retains triangle totals, indexed attributes and bounds.
const ground=new THREE.BufferGeometry();
ground.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,0,1, 400,0,400, 401,0,400, 400,0,401],3));
ground.setAttribute('color',new THREE.Uint8BufferAttribute([255,0,0,255,0,0,255,0,0,0,255,0,0,255,0,0,255,0],3,true));
ground.setIndex([0,1,2,3,4,5]);
let disposed=false;ground.addEventListener('dispose',()=>disposed=true);
const tiles=splitTiles(ground,160);assert.equal(tiles.length,2);assert(disposed);assert.equal(tiles.reduce((s,g)=>s+g.index.count,0),6);
assert(tiles.every(g=>g.boundingSphere.radius<2&&g.attributes.color.normalized));
const grouped=new THREE.BoxGeometry();assert.deepEqual(splitTiles(grouped,1),[grouped],'multi-material geometry conservatively retained');
const morphed=ground.clone();morphed.morphAttributes.normal=[ground.attributes.position.clone()];
assert.deepEqual(splitTiles(morphed,1),[morphed],'normal-only morph targets remain intact');
const customInstances=ground.clone();customInstances.setAttribute('custom',new THREE.InstancedBufferAttribute(new Float32Array([1]),1));
assert.deepEqual(splitTiles(customInstances,1),[customInstances],'instance attributes cannot be remapped as per-vertex attributes');

// Scheduler cannot touch authority; offscreen time is accumulated and caught up.
const scheduler=new VisualUpdateBudget('low'), actor=new THREE.Group();
const vcam=new THREE.PerspectiveCamera(72,1,.1,1000);scene.add(vcam);scene.add(actor);actor.position.set(100,0,10);
let authoritativeTicks=0,visualTicks=0,visualTime=0;
const unregister=scheduler.register(actor,new THREE.Sphere(new THREE.Vector3(),2),(dt)=>{visualTicks++;visualTime+=dt;});
for(let i=0;i<60;i++){authoritativeTicks++;scheduler.update(1/60,vcam);}
assert.equal(authoritativeTicks,60);assert(visualTicks>=3&&visualTicks<=5,'offscreen visual cadence bounded at 4 Hz');
actor.position.set(0,0,-5);const old=visualTicks;scheduler.update(1/60,vcam);
assert.equal(visualTicks,old+1,'moving NPC refreshes on camera re-entry');
assert(Math.abs(visualTime-61/60)<1e-9,'elapsed animation time is conserved on re-entry');
for(let i=0;i<10;i++)scheduler.update(1/60,vcam);
assert.equal(visualTicks,old+11,'near visible actor animates each frame');
unregister();assert.equal(scheduler.entries.size,0);scheduler.dispose();scheduler.dispose();
assert.throws(()=>scheduler.register(actor,null,()=>{}),TypeError);

assert(boundedPixelRatio(3840,2160,3,'high')<=.5);
assert(boundedPixelRatio(844,390,3,'low')<=.9375);
assert(Number.isFinite(boundedPixelRatio(NaN,Infinity,NaN,'high')),'invalid resize arguments cannot create NaN targets');
assert.equal(auditRenderBudget(scene,'low').exceeded.length,0);
console.log('S04: culling/ownership/sprites/orthographic/current transforms, instance bounds/chunks, tiling, moving visual cadence/time, DPR budgets passed');
