import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from 'three';
import {createPursuerAnimation, createPursuerPresentation} from '../../src/miquang/actors/pursuer-motion.js';
import {createMiquangActor, loadMiquangCharacterAssets} from '../../src/miquang/actors/index.js';
import {cpuGLTF} from './verify.mjs';
import {authorPursuerGlide} from '../../src/miquang/actors/authored-glide.js';
import {createThighClothProbe} from './robe-checks.mjs';

const sameQuaternion = (a, b) => a.toArray().every((v, i) => Math.abs(v - b.toArray()[i]) < 1e-10);

test('interrupted chase/idle transitions retain total pose weight and resume gait phase', () => {
  const root = new THREE.Group(), bone = new THREE.Bone();
  bone.name = 'Probe'; root.add(bone);
  const mixer = new THREE.AnimationMixer(root), actions = {};
  for (const [name, duration] of [['idle', 2], ['walk', 1.08333], ['run', .75]]) {
    const clip = new THREE.AnimationClip(name, duration, [new THREE.NumberKeyframeTrack('Probe.position[x]', [0, duration], [0, 1])]);
    actions[name] = mixer.clipAction(clip);
  }
  const player = createPursuerAnimation(mixer, actions);
  player.play('idle'); player.update(0, 0);
  assert.equal(actions.idle.getEffectiveWeight(), 1, 'no rest-pose dip on initialization');
  player.play('run'); player.update(.05, 4.5);
  const interruptedPose = bone.position.x;
  player.play('idle'); player.update(0, 0);
  assert.ok(Math.abs(bone.position.x - interruptedPose) < 1e-10, 'interrupt keeps the exact current blended pose');
  for (let frame = 0; frame < 90; frame++) {
    if (frame % 5 === 0) player.play(frame % 10 === 0 ? 'run' : 'idle');
    player.update(1 / 60, 4.5);
    const sum = Object.values(actions).reduce((n, action) => n + (action.isScheduled() ? action.getEffectiveWeight() : 0), 0);
    assert.ok(Math.abs(sum - 1) < 1e-10, 'complete pose under rapid interrupted transitions');
  }
  player.play('walk');
  for (let i = 0; i < 30; i++) player.update(1 / 60, 1.8);
  const phase = actions.walk.time / actions.walk.getClip().duration;
  player.play('run');
  assert.ok(Math.abs(actions.run.time / .75 - phase) < 1e-10, 'walk/run phase continuous');
  for (let i = 0; i < 30; i++) player.update(1 / 60, 4.5);
  assert.equal(actions.walk.isScheduled(), false, 'completed outgoing actions stop');
  assert.equal(actions.run.getEffectiveWeight(), 1);
});

test('turn presentation follows the short arc, converges, and resets at a discontinuity', () => {
  const view = createPursuerPresentation();
  const initial = Math.PI - .05, target = -Math.PI + .05;
  view.update(initial, 'walk', 1.8, 0);
  let pose = view.update(target, 'walk', 1.8, 1 / 60);
  assert.ok(Math.abs(pose.yawOffset) < .1, 'no full spin at the +/- pi boundary');
  for (let i = 0; i < 60; i++) pose = view.update(target, 'walk', 1.8, 1 / 60);
  assert.ok(Math.abs(pose.yawOffset) < .00002);
  pose = view.update(0, 'run', 4.5, 1 / 60);
  assert.ok(Math.abs(pose.yawOffset) > 1 && Math.abs(pose.yawOffset) < Math.PI, 'visible holder does not snap with root');
  pose = view.update(1, 'run', 4.5, 0, true);
  assert.equal(pose.yawOffset, 0, 'teleport/hidden reset');
  pose = view.update(1, 'capture', 0, 1 / 60);
  assert.equal(pose.turn, 0); assert.equal(pose.amount, 0);
  const atRate = fps => {
    const view = createPursuerPresentation(); view.update(0, 'run', 4.5, 0);
    let result; for (let frame = 0; frame < fps; frame++) result = view.update(1, 'run', 4.5, 1 / fps);
    return result.yawOffset;
  };
  assert.ok(Math.abs(atRate(30) - atRate(144)) < 1e-10, 'turn timing independent of render rate');
  const stopped = createPursuerPresentation();
  for (let i = 0; i < 60; i++) stopped.update(0, 'run', 4.5, 1 / 60);
  let stoppedPose;
  for (let i = 0; i < 90; i++) stoppedPose = stopped.update(0, 'run', 4.5, 1 / 60, false, 0);
  assert.ok(stoppedPose.amount < .0001, 'blocked root suppresses the large shuffle despite intended AI speed');
  assert.equal(stoppedPose.animation,'idle','confirmed stop blends to the original idle');
});

test('actual High/Low GLBs retain roots, independent poses, synchronized LOD and bounded skin', async () => {
  const assets = await loadMiquangCharacterAssets({loader: {loadAsync: url => cpuGLTF(`public/${url}`)}});
  const a = createMiquangActor({kind: 'pursuer', id: 'a', assets});
  const b = createMiquangActor({kind: 'pursuer', id: 'b', assets, quality: 'low'});
  const holders = a.root.children, models = holders.map(h => h.children[0]);
  const bones = models.map(m => m.getObjectByName('Head'));
  const otherHead = b.root.children[1].getObjectByName('Head');
  const otherPose = otherHead.quaternion.clone();
  let maxRadius = 0;
  for (let frame = 0; frame < 180; frame++) {
    const yaw = frame < 60 ? 0 : frame < 120 ? Math.PI / 2 : -.2;
    const pose = {x: 5 + frame * .03, y: 0, z: 9, yaw, speed: frame < 90 ? 1.8 : 4.5,
      animation: frame < 90 ? 'walk' : 'run', state: frame < 90 ? 'wander' : 'chase', cameraDistance: frame % 2 ? 23.9 : 24.1};
    a.update(pose, 1 / 60);
    assert.deepEqual(a.root.position.toArray(), [pose.x, 0, 9]);
    assert.equal(a.root.rotation.y, yaw, 'simulation root yaw remains exact');
    assert.equal(holders[0].rotation.y, holders[1].rotation.y, 'same presentation on both LOD');
    assert.ok(sameQuaternion(bones[0].quaternion, bones[1].quaternion), 'LOD pose clocks agree');
    for (const name of ['Hips', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm']) {
      const left = models[0].getObjectByName(name), right = models[1].getObjectByName(name);
      assert.ok(sameQuaternion(left.quaternion, right.quaternion), 'limb LOD rotations agree');
      assert.ok(left.position.distanceTo(right.position) < 1e-8, 'limb LOD translations agree');
    }
    a.root.updateMatrixWorld(true);
    if (frame % 6 === 0) for (const model of models) model.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      mesh.skeleton.update();
      const p = new THREE.Vector3();
      for (let i = 0; i < mesh.geometry.attributes.position.count; i += 257) {
        mesh.getVertexPosition(i, p); assert.ok(p.toArray().every(Number.isFinite));
        maxRadius = Math.max(maxRadius, p.length());
      }
    });
  }
  assert.ok(maxRadius < 4, 'bounded skin at actual turn/transition samples');
  assert.ok(sameQuaternion(otherHead.quaternion, otherPose), 'actor A never mutates B');
  const fixed = {x: 11, z: 9, yaw: -.2, animation: 'run', speed: 4.5, cameraDistance: 5};
  a.update(fixed, 0); const q = bones[0].quaternion.clone();
  for (let i = 0; i < 50; i++) a.update(fixed, 0);
  assert.ok(sameQuaternion(bones[0].quaternion, q), 'zero-delta mixer optimization cannot accumulate overlay');
  // Check the authored one-shot after all locomotion/turn overlays have run.
  a.update({...fixed, animation: 'capture', state: 'capture', speed: 0}, .1);
  for (let i = 0; i < 12; i++) a.update({...fixed, animation: 'capture', speed: 0}, .1);
  const capturePose = bones[0].quaternion.clone();
  for (let i = 0; i < 20; i++) a.update({...fixed, animation: 'capture', speed: 0}, .1);
  assert.ok(sameQuaternion(bones[0].quaternion, capturePose), 'held capture pose stable');
  for (const [i, lod] of ['high', 'low'].entries()) {
    const template = assets.templates[lod], mixer = new THREE.AnimationMixer(template.root);
    const reference = mixer.clipAction(template.clips.capture);
    reference.setLoop(THREE.LoopOnce, 1); reference.clampWhenFinished = true; reference.play(); mixer.update(1.3);
    models[i].traverse(bone => {
      if (bone.isBone) {
        const source = template.root.getObjectByName(bone.name);
        assert.ok(sameQuaternion(bone.quaternion, source.quaternion), 'authored capture bone rotations preserved');
        assert.ok(bone.position.distanceTo(source.position) < 1e-8, 'authored capture bone translations preserved');
      }
    });
    mixer.stopAllAction(); mixer.uncacheRoot(template.root);
  }
  a.dispose(); b.dispose(); assets.dispose();
  assert.equal(assets.activeActors, 0); assert.equal(assets.disposed, true);
});

test('authored glide loops are closed, deterministic, articulated and independent of original capture/portrait', async () => {
  for(const lod of ['high','low']){
    const gltf=await cpuGLTF(`public/assets/miquang/actors/pursuer-${lod}.glb`),before=gltf.animations.map(c=>c.toJSON());
    const clips=authorPursuerGlide(gltf.scene),again=authorPursuerGlide(gltf.scene);
    assert.deepEqual(gltf.animations.map(c=>c.toJSON()),before,'source idle/capture/death and all GLB motions are untouched');
    assert.equal(clips.walk.duration,3);assert.equal(clips.run.duration,1.8);
    for(const [name,clip]of Object.entries(clips))for(const [i,track]of clip.tracks.entries()){
      assert.ok([...track.values].every(Number.isFinite));assert.deepEqual(track.values,again[name].tracks[i].values);
      const size=track.getValueSize();assert.deepEqual([...track.values.slice(0,size)],[...track.values.slice(-size)],'no loop seam');
      if(track.ValueTypeName==='quaternion')for(let k=0;k<track.values.length;k+=4)assert.ok(Math.abs(Math.hypot(...track.values.slice(k,k+4))-1)<1e-5);
    }
    const head=clips.run.tracks.find(t=>t.name==='Head.quaternion');
    const q0=new THREE.Quaternion().fromArray(head.values),angles=[];for(let i=0;i<head.values.length;i+=4)angles.push(q0.angleTo(new THREE.Quaternion().fromArray(head.values,i)));
    assert.ok(Math.max(...angles)>.15,'head has authored orientation changes, not just vertical translation');
    const mixer=new THREE.AnimationMixer(gltf.scene),actions={walk:mixer.clipAction(clips.walk)},player=createPursuerAnimation(mixer,actions);
    player.play('walk');for(let i=0;i<120;i++)player.update(1/60,1.8);const slow=actions.walk.getEffectiveTimeScale();
    for(let i=0;i<120;i++)player.update(1/60,3);assert.ok(actions.walk.getEffectiveTimeScale()>slow,'tempo follows observed travel');
    mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);
  }
});

test('hover-relative cloth probe removes common lift but still rejects real body/cloth penetration', async () => {
  const gltf=await cpuGLTF('public/assets/miquang/actors/pursuer-low.glb'),root=gltf.scene;
  const probe=createThighClothProbe(root,{frame:root,followHips:true}),before=probe();
  root.getObjectByName('Hips').position.y+=.12;root.updateMatrixWorld(true);const lifted=probe();
  assert.ok(Math.abs(before.maxPenetration-lifted.maxPenetration)<1e-6);assert.equal(before.tested,lifted.tested);
  root.traverse(mesh=>{if(!mesh.isSkinnedMesh||!mesh.material.name.includes('25'))return;
    const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+.03);
  });root.updateMatrixWorld(true);
  assert.ok(probe().maxPenetration>.02,'lift normalization cannot hide a real relative surface defect');
});
