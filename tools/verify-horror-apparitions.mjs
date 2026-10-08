import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Apparitions } from '../src/apparitions.js';
import { generateLevel } from '../src/level.js';

const level = generateLevel(48271), parent = new THREE.Group(), camera = new THREE.PerspectiveCamera();
const [x,z] = level.center(level.spawnCell);
camera.position.set(x,1.62,z);
camera.lookAt(x+50,1.62,z);
const a = new Apparitions(parent,level,'A-test');
const before = JSON.stringify({ fuses:level.fuses, props:level.props, hides:level.hides });
for (let i=0;i<600;i++) a.update(0.1,camera,{alive:false});
assert.equal(a.shown,0);
// Explore actual reachable cells/look directions. The bounded retry has to find
// a real LOS/clearance candidate rather than a hand-written empty level.
for (const cell of level.walkable.filter((_,i)=>i%83===0).slice(0,150)) {
  const [px,pz]=level.center(cell);
  camera.position.set(px,level.heightAt(px,pz)+1.62,pz);
  for (let yaw=0;yaw<6.28;yaw+=0.78) {
    camera.lookAt(px+Math.sin(yaw)*30,camera.position.y,pz+Math.cos(yaw)*30);
    a.nextAt=a.clock;
    a.update(0.1,camera,{alive:true,realMonster:{x:-5000,z:-5000}});
    if (a.active) break;
  }
  if (a.active) break;
}
assert.ok(a.active,'Actual OSM map offers a peripheral accessible candidate');
const pos=a.root.position.clone();
assert.ok(Math.hypot(pos.x-camera.position.x,pos.z-camera.position.z)>=26);
assert.ok(level.los(camera.position.x,camera.position.z,pos.x,pos.z));
const shown=a.shown;
camera.lookAt(pos.x,camera.position.y,pos.z);
for(let i=0;i<4;i++)a.update(0.1,camera,{alive:true});
assert.equal(a.active,null,'Direct gaze dismisses the impression');
assert.ok(a.nextAt-a.clock>=64);
for(let i=0;i<500;i++)a.update(0.1,camera,{alive:true});
assert.equal(a.shown,shown,'No repeat inside cooldown');
a.nextAt=a.clock;
a.update(0.1,camera,{chasing:true});
assert.equal(a.root.visible,false);
assert.ok(a.nextAt>=a.clock+29.9);
assert.equal(JSON.stringify({ fuses:level.fuses, props:level.props, hides:level.hides }),before,'No quest/collision mutation');
let disposals=0;
a.root.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposals++));
a.dispose();a.dispose();
assert.equal(parent.children.length,0);
assert.equal(disposals,3,'Exactly one disposal per owned geometry');
const fresh=new Apparitions(parent,level,'A-test');
assert.equal(fresh.shown,0);assert.ok(fresh.nextAt>=50);
fresh.dispose();
console.log(JSON.stringify({test:'A-apparitions',candidate:pos.toArray(),cooldownSeconds:[65,110],directGaze:true,chaseSuppression:true,replay:true,disposals}));
