import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {repairLowCalf} from './repair-low-calf.mjs';
import {cpuGLTF} from './verify.mjs';
import {calfWeightProfile} from './robe-checks.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
function kneeResponse(gltf){
  const root=gltf.scene,points=[];root.updateMatrixWorld(true);const p=new T.Vector3();
  root.traverse(mesh=>{if(!mesh.isSkinnedMesh||!mesh.material.name.includes('25'))return;mesh.skeleton.update();
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){p.fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld);
      if(p.y>=.15&&p.y<.5&&Math.abs(p.x)>=.04&&Math.abs(p.x)<=.2){const before=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);points.push({mesh,index:i,side:p.x>0?'Left':'Right',before});}}
  });
  const bone=root.getObjectByName('LeftLeg'),axis=new T.Vector3(1,0,0).applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
  bone.quaternion.multiply(new T.Quaternion().setFromAxisAngle(axis,.3));root.updateMatrixWorld(true);
  root.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.skeleton.update();});
  const sums={Left:0,Right:0},counts={Left:0,Right:0};for(const point of points){point.mesh.getVertexPosition(point.index,p).applyMatrix4(point.mesh.matrixWorld);sums[point.side]+=p.distanceTo(point.before);counts[point.side]++;}
  return {Left:sums.Left/counts.Left,Right:sums.Right/counts.Right};
}
test('bounded Low calf derivative reproduces from original bytes and is idempotent', async t => {
  const dir = await fs.mkdtemp(join(tmpdir(), 's06-low-calf-')); t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const path = 'public/assets/miquang/actors/pursuer-low.glb', fixed = await fs.readFile(path);
  const evidence = JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/low-calf-repair.json', 'utf8'));
  const original = Buffer.from(fixed), allowed = new Set();
  assert.equal(evidence.records.length, 45); assert.equal(fixed.length, 1486808);
  for (const record of evidence.records) {
    assert.ok(record.position[1] >= .15 && record.position[1] < .5 && record.position[0] >= .04 && record.position[0] <= .2);
    for (const block of record.beforeBytes) {
      const bytes = Buffer.from(block.hex, 'hex'); bytes.copy(original, block.offset);
      for (let i = 0; i < bytes.length; i++) allowed.add(block.offset + i);
    }
  }
  assert.equal(sha(original), '17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817', 'recover exact old GLB without an ignored/SSD source dependency');
  assert.equal(sha(fixed), evidence.afterSha256);
  let changes = 0; for (let i = 0; i < fixed.length; i++) if (fixed[i] !== original[i]) { changes++; assert.ok(allowed.has(i), 'all geometry/images/binds/clips and other weights byte-identical'); }
  assert.equal(changes, 749);
  const before = join(dir, 'before.glb'), after = join(dir, 'after.glb'), again = join(dir, 'again.glb');
  await fs.writeFile(before, original);
  const result = await repairLowCalf({low: before, output: after});
  assert.ok(result.maxSurfaceDistance < .003); assert.deepEqual(await fs.readFile(after), fixed, 'pipeline recreates shipped bytes');
  await repairLowCalf({low: after, output: again}); assert.deepEqual(await fs.readFile(again), fixed, 'no iterative smoothing drift');
  const high = calfWeightProfile(await cpuGLTF('public/assets/miquang/actors/pursuer-high.glb'));
  const oldGltf=await cpuGLTF(before),currentGltf=await cpuGLTF(path);
  const old = calfWeightProfile(oldGltf), current = calfWeightProfile(currentGltf);
  assert.ok(old[0].meanWeights.LeftLeg < .2, 'old anatomical regression exists');
  assert.ok(current[0].meanWeights.LeftLeg > .5);
  assert.ok(Math.abs(current[0].meanWeights.LeftLeg - high[0].meanWeights.LeftLeg) < .05, 'Low knee ownership agrees anatomically with High');
  assert.ok(current[0].dominant.LeftLeg / current[0].vertices > .8, 'most calf vertices follow the knee');
  assert.deepEqual(current[1], old[1], 'right calf stays byte-identical and anatomically valid');
  assert.ok(current[1].meanWeights.RightLeg > .7);
  const oldBend=kneeResponse(oldGltf),newBend=kneeResponse(currentGltf);
  assert.ok(newBend.Left>oldBend.Left*1.3,'actual Low calf surface responds more to its knee, not just metadata');
  assert.ok(newBend.Right<1e-7,'left knee cannot drag the right calf');
  const manifest = JSON.parse(await fs.readFile('public/assets/miquang/actors/manifest.json', 'utf8'));
  assert.equal(manifest.assets.find(a => a.id === 'pursuer-low').sha256, sha(fixed));
  assert.equal(manifest.integration.currentAssetVisualCaptured, false, 'old hash visual proof cannot accept the derivative');
});
