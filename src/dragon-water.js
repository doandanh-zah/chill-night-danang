import * as THREE from 'three';
import { DRAGON_AXIS } from './geography.js';
import { glowTexture, smokeTexture } from './textures.js';

// Pooled mist and ballistic droplets. Water is pale, normal-blended, falls
// under gravity and emits no light; it shares the fire nozzle's world position.
export class DragonWater {
  constructor(parent,quality) {
    this.group=new THREE.Group();this.group.name='Cầu Rồng — tia nước và sương';parent.add(this.group);
    this.mist=[];
    this.mistBudget=0;this.dropBudget=0;
    this.mistRate=quality==='low'?11:18;this.dropRate=quality==='low'?35:70;
    const mistMat=new THREE.SpriteMaterial({map:smokeTexture(),color:0xd8ebf5,transparent:true,opacity:0,depthWrite:false,fog:true});
    for(let i=0;i<(quality==='low'?24:40);i++){
      const s=new THREE.Sprite(mistMat.clone());s.visible=false;this.group.add(s);
      this.mist.push({s,life:0,total:1,p:new THREE.Vector3(),v:new THREE.Vector3()});
    }
    mistMat.dispose();
    this.drops=Array.from({length:quality==='low'?96:192},()=>({life:0,p:new THREE.Vector3(),v:new THREE.Vector3()}));
    this.positions=new Float32Array(this.drops.length*3).fill(-100000);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(this.positions,3));
    this.points=new THREE.Points(geo,new THREE.PointsMaterial({map:glowTexture('210,235,255'),color:0xe8f5ff,size:0.32,transparent:true,opacity:0.8,depthWrite:false,fog:true}));
    this.points.frustumCulled=false;this.points.visible=false;this.group.add(this.points);
  }
  launch(p,mouth,mist) {
    p.p.copy(mouth);p.life=p.total=mist?1.9+Math.random()*.6:2.4+Math.random()*.7;
    const speed=mist?19+Math.random()*6:23+Math.random()*7;
    const spread=(Math.random()-.5)*(mist?3.8:2.2);
    p.v.set(DRAGON_AXIS.ux*speed-DRAGON_AXIS.uz*spread,2+Math.random()*2,DRAGON_AXIS.uz*speed+DRAGON_AXIS.ux*spread);
  }
  update(dt,on,mouth) {
    // Stagger births so the jet stays connected to the nozzle instead of
    // launching the whole pool as one disconnected puff.
    this.mistBudget=on?Math.min(2,this.mistBudget+dt*this.mistRate):0;
    this.dropBudget=on?Math.min(4,this.dropBudget+dt*this.dropRate):0;
    let visible=0;
    for(const p of this.mist){
      if(p.life<=0&&this.mistBudget>=1){this.launch(p,mouth,true);this.mistBudget--;}
      if(p.life<=0){p.s.visible=false;continue;}
      p.life-=dt;p.v.y-=dt*4;p.p.addScaledVector(p.v,dt);p.s.position.copy(p.p);p.s.visible=true;
      const age=1-p.life/p.total;
      p.s.scale.setScalar(.5+age*5);p.s.material.opacity=Math.sin(Math.PI*Math.max(0,age))*.48;
      visible++;
    }
    let drops=0;
    for(let i=0;i<this.drops.length;i++){
      const p=this.drops[i];if(p.life<=0&&this.dropBudget>=1){this.launch(p,mouth,false);this.dropBudget--;}
      if(p.life>0){p.life-=dt;p.v.y-=dt*9.81;p.p.addScaledVector(p.v,dt);this.positions[i*3]=p.p.x;this.positions[i*3+1]=p.p.y;this.positions[i*3+2]=p.p.z;drops++;}
      else this.positions.fill(-100000,i*3,i*3+3);
    }
    this.points.geometry.attributes.position.needsUpdate=true;this.points.visible=drops>0;this.group.visible=visible+drops>0;
  }
}
