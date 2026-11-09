import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original unbranded Vietnamese underbone assembly, dimensions in metres, forward +Z.
// Geometry is batched by material; no simulation/audio/authoritative collisions here.
export function createVendorVehicle({ cargo = true, quality = 'high', color = 0x63332c } = {}) {
 const root = new T.Group(); root.userData.artStyle='original authored stylized, requires art review'; root.name = cargo ? 'banh-bao-underbone' : 'convoy-underbone';
 const detail = quality === 'low' ? 12 : 24, batches = new Map(), owned = new Set(), textures = new Set();
 const mats = {
  paint: new T.MeshStandardMaterial({color,roughness:.4,metalness:.32}),
  steel: new T.MeshStandardMaterial({color:0xa6a8a2,roughness:.32,metalness:.86}),
  dark: new T.MeshStandardMaterial({color:0x191c1b,roughness:.7,metalness:.12}),
  rubber: new T.MeshStandardMaterial({color:0x121515,roughness:.95}),
  seat: new T.MeshStandardMaterial({color:0x2b2522,roughness:.92}),
  cream: new T.MeshStandardMaterial({color:0xd4c8ac,roughness:.75}),
  lamp: new T.MeshStandardMaterial({color:0xffe8bb,emissive:0xd1ab62,emissiveIntensity:.45,roughness:.2}),
  red: new T.MeshStandardMaterial({color:0x9b2119,emissive:0x4a0b05,emissiveIntensity:.4}),
  skin: new T.MeshStandardMaterial({color:0x98745b,roughness:.9}),
  shirt: new T.MeshStandardMaterial({color:0x66786e,roughness:.95}),
  pants: new T.MeshStandardMaterial({color:0x2c353d,roughness:.94}),
 };
 function add(g,mat,p=[0,0,0],r=[0,0,0],scale=[1,1,1],target=batches) {
  const m=new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(...scale));
  g.applyMatrix4(m);g.deleteAttribute('uv1');g.deleteAttribute('tangent');
  if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}
  const key=mats[mat];if(!target.has(key))target.set(key,[]);target.get(key).push(g);
 }
 const box=(size,mat,p,r,target)=>add(new T.BoxGeometry(...size),mat,p,r,undefined,target);
 const cyl=(a,b,h,mat,p,r=[0,0,0],target)=>add(new T.CylinderGeometry(a,b,h,quality==='low'?8:16),mat,p,r,undefined,target);
 const ball=(size,mat,p,target)=>add(new T.SphereGeometry(1,quality==='low'?8:12,quality==='low'?6:8),mat,p,undefined,size,target);
 const ring=(radius,tube,mat,p,r=[0,0,0],target)=>add(new T.TorusGeometry(radius,tube,5,quality==='low'?10:16),mat,p,r,undefined,target);
 function tube(a,b,r,mat,target){const av=new T.Vector3(...a),bv=new T.Vector3(...b),d=bv.clone().sub(av);const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());const e=new T.Euler().setFromQuaternion(q);cyl(r,r,d.length(),mat,av.add(bv).multiplyScalar(.5).toArray(),e.toArray().slice(0,3),target);}
 function flush(map,parent){for(const [mat,gs] of map){const g=mergeGeometries(gs,false);gs.forEach(x=>x.dispose());owned.add(g);const m=new T.Mesh(g,mat);m.castShadow=quality!=='low';m.receiveShadow=true;parent.add(m);}}
 // Wheels have separate transforms for rotation about the axle.
 const wheels=[];
 for(const z of [-.64,.66]){
  const wheel=new T.Group();wheel.position.set(0,.30,z);wheel.name=z>0?'front-wheel':'rear-wheel';const wb=new Map();
  ring(.253,.043,'rubber',[0,0,0],[0,Math.PI/2,0],wb);ring(.205,.012,'steel',[0,0,0],[0,Math.PI/2,0],wb);
  cyl(.065,.065,.13,'steel',[0,0,0],[0,0,Math.PI/2],wb);
  const spokes=quality==='low'?8:12;
  for(let i=0;i<spokes;i++){const a=i*Math.PI*2/spokes;tube([0,0,0],[0,Math.sin(a)*.205,Math.cos(a)*.205],.003,'steel',wb);}
  for(const x of [-.065,.065])ring(.15,.003,'dark',[x,0,0],[0,Math.PI/2,0],wb);
  flush(wb,wheel);root.add(wheel);wheels.push(wheel);
 }
 // Step-through chassis, long saddle, pressed leg shield, engine and chain cover.
 tube([0,.36,-.60],[0,.49,.02],.038,'dark');tube([0,.49,.02],[0,.88,.43],.045,'dark');tube([0,.64,-.53],[0,.64,.10],.035,'dark');
 ball([.17,.10,.22],'steel',[0,.39,-.03]);cyl(.105,.105,.27,'steel',[0,.43,.03],[0,0,Math.PI/2]);
 for(let i=0;i<5;i++)cyl(.109,.109,.012,'dark',[0,.39+i*.022,.035],[0,0,Math.PI/2]);
 ball([.13,.17,.32],'paint',[0,.56,-.33]);ball([.17,.065,.46],'seat',[0,.76,-.19]);
 box([.25,.035,.39],'paint',[0,.69,-.54]);
 // Curved narrow leg fairing is a lathed section, not a box placeholder.
 const shape=new T.Shape();shape.moveTo(-.15,.40);shape.quadraticCurveTo(-.21,.66,-.13,.91);shape.lineTo(.13,.91);shape.quadraticCurveTo(.21,.66,.15,.40);shape.closePath();
 add(new T.ExtrudeGeometry(shape,{depth:.035,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.025,bevelThickness:.025,curveSegments:8}),'cream',[0,0,.31],[.20,0,0]);
 for(const x of [-.09,.09])tube([x,.30,.66],[x,.89,.43],.022,'steel');
 for(const x of [-.14,.14])tube([x,.34,-.63],[x,.66,-.36],.018,'steel');
 tube([.16,.29,-.61],[.16,.43,-.18],.041,'steel');cyl(.045,.045,.07,'dark',[.16,.28,-.63],[Math.PI/2,0,0]);
 box([.06,.025,.30],'dark',[.1,.36,-.24],[0,-.12,.05]);
 for(const x of [-.23,.23])box([.14,.035,.11],'rubber',[x,.34,-.05]);
 box([.045,.12,.40],'paint',[0,.56,-.64]);
 const steering=new T.Group();steering.position.set(0,.94,.42);const sb=new Map();
 tube([-.30,0,.02],[.30,0,.02],.018,'steel',sb);
 for(const x of [-.28,.28])cyl(.025,.025,.13,'rubber',[x,0,.02],[0,0,Math.PI/2],sb);
 ball([.14,.09,.12],'paint',[0,.02,.03],sb);ball([.102,.058,.012],'lamp',[0,.025,.145],sb);
 for(const x of [-.25,.25]){tube([x,.02,.02],[x,.25,.02],.006,'steel',sb);ball([.065,.035,.018],'dark',[x,.25,.02],sb);}
 for(const x of [-.15,.15])ball([.03,.025,.028],'lamp',[x,-.04,.1],sb);
 flush(sb,steering);root.add(steering);
 ball([.07,.035,.035],'red',[0,.69,-.83]);box([.14,.10,.009],'cream',[0,.56,-.86],[-.18,0,0]);
 // Tread and fenders give the wheels a distinct underbone silhouette.
 for(const z of [-.64,.66])add(new T.TorusGeometry(.30,.035,5,detail,Math.PI),'paint',[0,.30,z],[0,Math.PI/2,0]);
 // Rear carrier, steel straps and a two-tier round stainless steamer with rolled rims.
 if(cargo){
  for(const x of [-.22,.22]){tube([x,.48,-.65],[x,.91,-.69],.014,'steel');tube([x,.91,-.69],[x,.91,-1.0],.014,'steel');}
  box([.55,.035,.48],'dark',[0,.91,-.83]);
  for(const y of [1.02,1.25]){
   cyl(.255,.255,.215,'steel',[0,y,-.82]);
   for(const dy of [-.106,.102])ring(.257,.009,'steel',[0,y+dy,-.82],[Math.PI/2,0,0]);
   for(const x of [-.29,.29]){tube([x,y-.035,-.88],[x,y+.035,-.88],.009,'dark');tube([x,y-.035,-.76],[x,y+.035,-.76],.009,'dark');tube([x,y+.035,-.88],[x,y+.035,-.76],.009,'dark');}
   if(quality!=='low')for(let i=0;i<12;i++){const a=i*Math.PI/6;ball([.005,.005,.005],'dark',[Math.sin(a)*.256,y-.07,-.82+Math.cos(a)*.256]);}
  }
  const profile=[new T.Vector2(0,0),new T.Vector2(.255,0),new T.Vector2(.251,.035),new T.Vector2(.17,.075),new T.Vector2(.025,.105),new T.Vector2(0,.105)];
  add(new T.LatheGeometry(profile,detail),'steel',[0,1.36,-.82]);ball([.038,.024,.038],'dark',[0,1.485,-.82]);
  for(const x of [-.20,.20])box([.022,.49,.025],'dark',[x,1.18,-1.035]);
  box([.29,.24,.22],'cream',[.37,1.02,-.78]);box([.29,.025,.22],'paint',[.37,1.145,-.78]);
  // Upward angled horn speaker and bracket. Open horn has visible dark throat.
  tube([-.3,.95,-.7],[-.3,1.23,-.65],.012,'steel');
  add(new T.CylinderGeometry(.10,.025,.16,detail,1,true),'cream',[-.31,1.24,-.54],[Math.PI/2-.25,0,0]);
  cyl(.028,.028,.018,'dark',[-.31,1.22,-.61],[Math.PI/2-.25,0,0]);ring(.1,.007,'steel',[-.31,1.26,-.46],[.25,0,0]);
 }
 if(!cargo){
  // Fictional convoy avoidance silhouette; welded carriage prop only, no player weapon API.
  tube([.20,.48,-.50],[.23,1.44,-.89],.013,'cream');
  for(const y of [.65,.78])ring(.024,.005,'dark',[.205,y,-.56-(y-.65)*.4],[0,0,.1]);
  const blade=new T.Shape();blade.moveTo(-.02,0);blade.lineTo(.02,0);blade.lineTo(.065,.16);blade.quadraticCurveTo(.025,.20,-.03,.24);blade.lineTo(-.02,0);
  add(new T.ExtrudeGeometry(blade,{depth:.006,bevelEnabled:false}),'steel',[.23,1.43,-.89],[.1,0,0]);
 }
 // Original stylized clothed rider. No real person's likeness or brand reproduced.
 ball([.17,.27,.12],'shirt',[0,1.00,.02]);ball([.145,.10,.13],'pants',[0,.79,-.10]);
 for(const side of [-1,1]){
  const x=side*.16;
  tube([x,.82,-.07],[side*.205,.63,.19],.080,'pants');tube([side*.205,.63,.19],[side*.20,.37,-.01],.061,'pants');
  ball([.067,.043,.13],'dark',[side*.20,.34,.04]);
  tube([side*.14,1.17,.03],[side*.23,1.00,.16],.065,'shirt');tube([side*.23,1.00,.16],[side*.28,.94,.43],.040,'skin');
  ball([.038,.035,.055],'skin',[side*.28,.94,.43]);
  // Sleeve cuff / trouser hem.
  ring(.061,.004,'cream',[side*.20,1.05,.12],[.4,0,side*.5]);
 }
 cyl(.055,.065,.10,'skin',[0,1.29,.035]);ball([.092,.123,.093],'skin',[0,1.40,.045]);
 ball([.027,.024,.025],'skin',[0,1.395,.135]);
 for(const x of [-.032,.032])ball([.009,.006,.004],'dark',[x,1.43,.131]);
 // Open-face helmet shell, brim and chin strap.
 add(new T.SphereGeometry(.111,detail,12,0,Math.PI*2,0,Math.PI*.61),'paint',[0,1.44,.045]);
 ball([.117,.014,.12],'dark',[0,1.455,.074]);tube([-.085,1.41,.035],[0,1.30,.06],.008,'dark');tube([.085,1.41,.035],[0,1.30,.06],.008,'dark');
 // Small reflective bands on jacket and boots; no giant glowing surfaces.
 for(const x of [-.1,.1])box([.028,.075,.008],'cream',[x,1.09,.137]);
 flush(batches,root);
 let sign;
 if(cargo&&typeof document!=='undefined'){
  const c=document.createElement('canvas');c.width=512;c.height=160;const g=c.getContext('2d');g.fillStyle='#dccba7';g.fillRect(0,0,512,160);g.strokeStyle='#562e22';g.lineWidth=8;g.strokeRect(6,6,500,148);g.fillStyle='#562e22';g.font='bold 66px sans-serif';g.textAlign='center';g.fillText('BÁNH BAO',256,91);g.font='24px sans-serif';g.fillText('NÓNG • HẤP TẠI XE',256,133);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;textures.add(t);const mat=new T.MeshStandardMaterial({map:t,roughness:.9,side:T.DoubleSide});
  mats.sign=mat;const geo=new T.PlaneGeometry(.5,.156);owned.add(geo);sign=new T.Mesh(geo,mat);sign.position.set(0,1.02,-1.066);sign.rotation.y=Math.PI;root.add(sign);
 }
 let disposed=false;
 return {root,wheels,steering,headlightOrigin:new T.Vector3(0,.965,.565),footprint:Object.freeze({width:cargo?.99:.68,length:cargo?2.04:1.83,height:1.56}),
  update(pose={},dt=0){if(disposed)return;const travel=(Number.isFinite(pose.speed)?pose.speed:0)*Math.min(.1,Math.max(0,dt));wheels.forEach(w=>w.rotation.x+=travel/.296);steering.rotation.y=T.MathUtils.clamp(pose.steer||0,-.38,.38);},
  dispose(){if(disposed)return;disposed=true;root.removeFromParent();owned.forEach(g=>g.dispose());Object.values(mats).forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}
 };
}
