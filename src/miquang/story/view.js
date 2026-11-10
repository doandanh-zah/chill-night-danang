import * as THREE from 'three';
// A small roadside offering beside each player's start. The flicker is a sprite,
// not a light, so eight shrines add no shader or shadow cost.
function glowTexture(){
 const size=64,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const c=canvas.getContext('2d'),g=c.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
 g.addColorStop(0,'rgba(255,214,150,1)');g.addColorStop(.35,'rgba(255,150,70,.55)');g.addColorStop(1,'rgba(255,120,40,0)');
 c.fillStyle=g;c.fillRect(0,0,size,size);return new THREE.CanvasTexture(canvas);
}
export function createClueView({scene,site,itemId,createItemVisual,assets,quality,heightAt,prepare}){
 const root=new THREE.Group();root.name='miquang-clue';root.position.set(site.x,heightAt(site.x,site.z),site.z);
 try{const prop=createItemVisual({itemId,assets,quality});(prop.root??prop).scale?.setScalar(1.15);root.add(prop.root??prop);}catch(error){console.info('[miquang] clue prop gap',error.message);}
 const map=glowTexture(),material=new THREE.SpriteMaterial({map,color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),glow=new THREE.Sprite(material);glow.position.y=.5;glow.scale.setScalar(1.6);root.add(glow);
 scene.add(root);prepare?.(root);
 return{
  update(time,read){const beat=Math.sin(time*11.3)*.14+Math.sin(time*4.7)*.1;glow.scale.setScalar((read?.8:1.6)+beat*.5);material.opacity=read?.25:.72+beat;},
  dispose(){root.removeFromParent();map.dispose();material.dispose();root.clear();},
 };
}
