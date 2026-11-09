import * as THREE from 'three';
import { keepBackEgg } from './egg-display.js';
import { NIGHT1_STALLS } from '../../night1-rules.js';

// Procedural placeholders; round world owns geometry/material disposal.
export class NightView {
 constructor(world,q){
  this.world=world;this.q=q;this.root=new THREE.Group();this.root.name='night1-cast';world.add(this.root);
  const mat=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1});
  const figure=(color,opacity=1,egg=false)=>{
   const g=new THREE.Group(),m=mat(color,opacity);
   const body=new THREE.Mesh(new THREE.CylinderGeometry(.2,.35,1.1,8),m);body.position.y=.85;g.add(body);
   const head=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),m);head.scale.y=egg?1.35:1;head.position.y=1.62;g.add(head);
   this.root.add(g);return g;
  };
  this.stalls=NIGHT1_STALLS.map((s,i)=>{
   const g=new THREE.Group();g.name='safe-stall:'+i;g.position.set(s.x,world.level.heightAt(s.x,s.z),s.z);this.root.add(g);
   if(!world.night1){
   const table=new THREE.Mesh(new THREE.BoxGeometry(2.2,.12,.8),world.mat({color:0x776146}));table.position.set(0,.85,0);g.add(table);
   const canopy=new THREE.Mesh(new THREE.ConeGeometry(1.8,.7,4),world.mat({color:0xddd1ac}));canopy.position.y=2.5;g.add(canopy);
   const glow=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),mat(0xffa451));glow.position.set(0,1.8,0);g.add(glow);
   const ring=new THREE.Mesh(new THREE.RingGeometry(5.7,6,48),new THREE.MeshBasicMaterial({color:0xffb866,transparent:true,opacity:.15,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.07;g.add(ring);
   }
   const person=figure(0xd4c5aa);g.add(person);person.position.set(-.8,0,-.6);return g;
  });
  this.clues=q.clues.map((p,i)=>{const g=figure(0xa9c5cd,.5);g.name='co-hon:'+i;g.position.set(p.x,world.level.heightAt(p.x,p.z),p.z);return g;});
  this.eggs=q.patrols.map((_,i)=>{const g=figure(0xb7d1de,.65,true);g.name='egg-ghost:'+i;return g;});
  this.soul=figure(0xd4e6ed,.65);this.soul.name='lost-soul';
  this.keeper=figure(0x232b38);this.keeper.name='keeper-of-names-15';
  const hat=new THREE.Mesh(new THREE.SphereGeometry(.25,10,5,0,Math.PI*2,0,Math.PI/2),mat(0x151a21));hat.position.y=1.75;this.keeper.add(hat);
  this.ember=new THREE.Sprite(new THREE.SpriteMaterial({map:world.tex.glowWarm,color:0xffb46e,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));this.ember.position.set(1054.4,23.5,585.8);this.ember.scale.setScalar(7);this.root.add(this.ember);
 }
 update(now,mon,camera,flash,players=[],dt=0){
  const q=this.q,L=this.world.level,dark=q.dark;
  this.clues.forEach((g,i)=>{g.visible=['seek','lantern','call'].includes(q.stage);g.position.y=L.heightAt(g.position.x,g.position.z)+.12+Math.sin(now*1.3+i)*.06;g.children.forEach(o=>{if(o.material)o.material.opacity=q.found.includes(i)?.25:.5;});});
  this.eggs.forEach((g,i)=>{const target=q.eggAt(i,now),p=keepBackEgg(g.userData.eggPosition,target,players,dt,L.collide.bind(L));g.userData.eggPosition=p;g.visible=dark;g.position.set(p.x,L.heightAt(p.x,p.z)+.12,p.z);g.rotation.y=target.yaw;
   const d=g.position.distanceTo(camera.position),opacity=THREE.MathUtils.clamp((d-1.6)/1.8,0,1)*.65;
   const dir=new THREE.Vector3();camera.getWorldDirection(dir);const to=g.position.clone().add(new THREE.Vector3(0,1.6,0)).sub(camera.position).normalize();
   const lit=flash&&d<9&&dir.dot(to)>Math.cos(24*Math.PI/180);
   g.children.forEach(o=>{if(o.material)o.material.opacity=opacity*(lit?.45:1);});
  });
  this.keeper.visible=mon.s!=='dormant';this.keeper.position.set(mon.x,L.heightAt(mon.x,mon.z),mon.z);this.keeper.rotation.y=mon.yaw;
  const r=q.riverFront();this.soul.visible=['call','dawn'].includes(q.stage);this.soul.position.set(r.x,L.heightAt(r.x,r.z)+.2,r.z);this.soul.rotation.y=Math.atan2(camera.position.x-r.x,camera.position.z-r.z);
  if(q.stage==='dawn'){this.keeper.visible=true;this.keeper.position.set(r.x-2,L.heightAt(r.x-2,r.z+2.5),r.z+2.5);this.keeper.rotation.x=.14;}this.ember.visible=q.stage==='dawn'&&!this.world.night1;
  // Face returned is visibly distinct even with placeholder art.
  if(q.stage==='dawn'&&!this.face){this.face=true;const eyes=new THREE.Mesh(new THREE.BoxGeometry(.18,.035,.03),new THREE.MeshBasicMaterial({color:0x35485c}));eyes.position.set(0,1.65,.21);this.soul.add(eyes);}
 }
}
