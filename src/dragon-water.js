import * as THREE from 'three';
import { DragonJet } from './dragon-jet.js';
import { DRAGON_AXIS } from './geography.js';
import { glowTexture, smokeTexture } from './textures.js';

// Pooled mist and ballistic droplets. Water is pale, normal-blended, falls
// under gravity and emits no light; it shares the fire nozzle's world position.
export class DragonWater {
  constructor(parent,quality) {
    this.group=new THREE.Group();this.group.name='Cầu Rồng — tia nước và sương';parent.add(this.group);
    this.mist=[];
    this.jet=new DragonJet(this.group,true);this.time=0;this.power=0;
    this.mistBudget=0;this.dropBudget=0;
    this.mistRate=quality==='low'?20:32;this.dropRate=quality==='low'?100:180;
    const mistMat=new THREE.SpriteMaterial({map:smokeTexture(),color:0xd8ebf5,transparent:true,opacity:0,depthWrite:false,fog:true});
    for(let i=0;i<(quality==='low'?52:84);i++){
      const s=new THREE.Sprite(mistMat.clone());s.visible=false;this.group.add(s);
      this.mist.push({s,life:0,total:1,p:new THREE.Vector3(),v:new THREE.Vector3()});
    }
    mistMat.dispose();
    this.drops=Array.from({length:quality==='low'?210:420},()=>({life:0,p:new THREE.Vector3(),v:new THREE.Vector3()}));
    this.positions=new Float32Array(this.drops.length*3).fill(-100000);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(this.positions,3));
    this.points=new THREE.Points(geo,new THREE.PointsMaterial({map:glowTexture('210,235,255'),color:0xe8f5ff,size:0.5,transparent:true,opacity:0.8,depthWrite:false,fog:true}));
    this.points.frustumCulled=false;this.points.visible=false;this.group.add(this.points);
  }
  launch(p,mouth,mist) {
    p.p.copy(mouth);p.life=p.total=mist?1.5+Math.random()*.5:1.8+Math.random()*.5;
    const speed=mist?30+Math.random()*8:36+Math.random()*10;
    const spread=(Math.random()-.5)*(mist?7.5:4.5);
    p.v.set(DRAGON_AXIS.ux*speed-DRAGON_AXIS.uz*spread,3+Math.random()*3,DRAGON_AXIS.uz*speed+DRAGON_AXIS.ux*spread);
  }
  update(dt,on,mouth) {
    this.time+=dt;this.power+=((on?1:0)-this.power)*Math.min(1,dt*8);
    this.jet.update(this.time,this.power,mouth);
    // Stagger births so the jet stays connected to the nozzle instead of
    // launching the whole pool as one disconnected puff.
    this.mistBudget=on?Math.min(4,this.mistBudget+dt*this.mistRate):0;
    this.dropBudget=on?Math.min(10,this.dropBudget+dt*this.dropRate):0;
    let visible=0;
    for(const p of this.mist){
      if(p.life<=0&&this.mistBudget>=1){this.launch(p,mouth,true);this.mistBudget--;}
      if(p.life<=0){p.s.visible=false;continue;}
      p.life-=dt;p.v.y-=dt*4;p.p.addScaledVector(p.v,dt);p.s.position.copy(p.p);p.s.visible=true;
      const age=1-p.life/p.total;
      p.s.scale.setScalar(1.2+age*12);p.s.material.opacity=Math.sin(Math.PI*Math.max(0,age))*.68;
      visible++;
    }
    let drops=0;
    for(let i=0;i<this.drops.length;i++){
      const p=this.drops[i];if(p.life<=0&&this.dropBudget>=1){this.launch(p,mouth,false);this.dropBudget--;}
      if(p.life>0){p.life-=dt;p.v.y-=dt*9.81;p.p.addScaledVector(p.v,dt);this.positions[i*3]=p.p.x;this.positions[i*3+1]=p.p.y;this.positions[i*3+2]=p.p.z;drops++;}
      else this.positions.fill(-100000,i*3,i*3+3);
    }
    this.points.geometry.attributes.position.needsUpdate=true;this.points.visible=drops>0;this.group.visible=visible+drops>0||this.jet.mesh.visible;
  }
}
