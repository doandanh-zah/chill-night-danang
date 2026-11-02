import * as THREE from 'three';
import { CITY } from './geography.js';
import { polygonGeometry } from './city.js';

// Existing local OSM north extract: way/295178280 was omitted from the baked
// map. Keep this repair visual-only; both towers are outside the playable area.
export const NOVOTEL = {
  id: 'way/295178280', name: 'Novotel Danang Premier Han River', height: 155,
  points: [[368.4,-1239.3],[420.6,-1246.6],[425.2,-1208.1],[423.6,-1195.2],[420.4,-1187.3],[414.7,-1183.5],[410.9,-1181],[396.1,-1179.3],[371.1,-1175.8],[364.7,-1234.4],[368.4,-1239.3]],
};
export const ADMINISTRATIVE_CENTRE = { id: 'way/295178275', height: 166.8 };

function facadeTexture(hotel) {
  const c=document.createElement('canvas'); c.width=512;c.height=1024;
  const ctx=c.getContext('2d');ctx.fillStyle=hotel?'#17212d':'#152b38';ctx.fillRect(0,0,512,1024);
  for(let floor=0;floor<35;floor++) for(let bay=0;bay<12;bay++) {
    const on=(floor*13+bay*7)%11<4;
    ctx.fillStyle=on?(hotel?'#c8a77d':'#71949a'):(hotel?'#2b3b4b':'#214651');
    ctx.fillRect(bay*512/12+4,floor*1024/35+3,512/12-8,1024/35-7);
  }
  // Novotel's fine vertical pink / warm-white facade accents, distinct from
  // the solid red flag display on M Landmark.
  if(hotel)for(let bay=0;bay<=12;bay++) {
    ctx.fillStyle=bay%3?'#b99084':'#c692bc';ctx.fillRect(bay*512/12,25,2,974);
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=THREE.RepeatWrapping;return t;
}
function mesh(parent, geometry, material, name) {
  const m=new THREE.Mesh(geometry,material);m.name=name;parent.add(m);return m;
}
function podium(w,parent,points,height) {
  const shape=new THREE.Shape(points.slice(0,-1).map(([x,z])=>new THREE.Vector2(x,-z)));
  const g=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false});g.rotateX(-Math.PI/2);
  mesh(parent,g,w.mat({color:0x89949c,roughness:0.8}),'Khối đế');
  const roof=mesh(parent,polygonGeometry(points),w.mat({color:0x67727a}),'Mái khối đế');roof.position.y=height+0.02;
}
function novotel(w,parent) {
  const g=new THREE.Group();g.name=NOVOTEL.name;g.userData.landmarkId=NOVOTEL.id;parent.add(g);
  podium(w,g,NOVOTEL.points,14);
  const footprint=[[374,-1236],[412,-1241],[418,-1191],[380,-1186],[374,-1236]];
  const shape=new THREE.Shape(footprint.slice(0,-1).map(([x,z])=>new THREE.Vector2(x,-z)));
  const solid=new THREE.ExtrudeGeometry(shape,{depth:141,bevelEnabled:false});solid.rotateX(-Math.PI/2);solid.translate(0,14,0);
  mesh(g,solid,w.mat({color:0x485967,roughness:0.45,metalness:0.25}),'Tháp Novotel');
  const pos=[],uv=[],normals=[],indices=[];
  for(let i=0;i<4;i++) {
    const a=footprint[i],b=footprint[i+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=dz/len,nz=-dx/len;
    const j=pos.length/3;
    pos.push(a[0]+nx*.04,16,a[1]+nz*.04,b[0]+nx*.04,16,b[1]+nz*.04,b[0]+nx*.04,150,b[1]+nz*.04,a[0]+nx*.04,150,a[1]+nz*.04);
    uv.push(0,0,len/40,0,len/40,1,0,1);for(let k=0;k<4;k++)normals.push(nx,0,nz);
    indices.push(j,j+1,j+2,j,j+2,j+3);
  }
  const facade=new THREE.BufferGeometry();facade.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));facade.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));facade.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));facade.setIndex(indices);
  mesh(g,facade,new THREE.MeshBasicMaterial({map:facadeTexture(true),color:0xb3a9ba,side:THREE.DoubleSide}),'LED và cửa sổ Novotel');
  const sign=document.createElement('canvas');sign.width=512;sign.height=128;
  const ctx=sign.getContext('2d');ctx.fillStyle='#17212d';ctx.fillRect(0,0,512,128);ctx.fillStyle='#e6e8ec';ctx.font='bold 65px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('NOVOTEL',256,67);
  const t=new THREE.CanvasTexture(sign);t.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide});
  for(const side of [-1,1]){
    const logo=mesh(g,new THREE.PlaneGeometry(32,8),mat,'NOVOTEL trên mái');logo.position.set(side>0?415:377,151,side>0?-1215:-1211);logo.rotation.y=Math.PI/2-0.13;
  }
}
function administration(w,parent) {
  const building=CITY.buildings.find(b=>b.id===ADMINISTRATIVE_CENTRE.id);if(!building)return;
  const g=new THREE.Group();g.name='Trung tâm Hành chính Đà Nẵng';g.userData.landmarkId=building.id;parent.add(g);
  podium(w,g,building.points,16);
  const profile=[[16,.58],[36,.72],[66,.9],[104,1],[138,.95],[158,.78],[166.8,.64]];
  const positions=[],uvs=[],indices=[],segments=48;
  for(let row=0;row<profile.length;row++) {
    const [y,r]=profile[row],lean=-5*(y/166.8);
    for(let i=0;i<=segments;i++) {
      const a=i/segments*Math.PI*2;
      positions.push(302+lean+25*r*Math.cos(a),y,-1179+22*r*Math.sin(a));uvs.push(i/segments*4,(y-16)/150.8);
      if(row&&i) {const n=row*(segments+1)+i;indices.push(n-segments-2,n-1,n,n-segments-2,n,n-segments-1);}
    }
  }
  const glass=new THREE.BufferGeometry();glass.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));glass.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));glass.setIndex(indices);glass.computeVertexNormals();
  mesh(g,glass,new THREE.MeshBasicMaterial({map:facadeTexture(false),color:0x8099b5,side:THREE.DoubleSide}),'Tháp kính thuôn Trung tâm Hành chính');
  const roof=new THREE.CylinderGeometry(16,16,.55,48);roof.scale(1,1,22/25);roof.translate(297,166.5,-1179);
  mesh(g,roof,w.mat({color:0x8f9ba7,metalness:0.4}),'Chỏm mái');
}
export function buildSkylineLandmarks(w) {
  const g=new THREE.Group();g.name='Cụm cao tầng bờ Tây — Novotel và Hành chính';
  w.add(g);novotel(w,g);administration(w,g);w.skylineLandmarks=g;
}
