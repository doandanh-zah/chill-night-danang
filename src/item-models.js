import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Authored geometry/text, metres. Every resource belongs to the receiving World;
// no module cache survives replay. Interaction IDs remain owned by drops/quest.
function texture(draw, width = 512, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function mesh(group, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m;
}
function tube(group, points, radius, mat) {
  return mesh(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 28, radius, 6, false), mat);
}

// Only static direct children: opening flaps and other animated nodes stay intact.
function batch(group) {
  const batches = new Map();
  for (const child of group.children) if (child.isMesh && !Array.isArray(child.material)) {
    if (!batches.has(child.material)) batches.set(child.material, []);
    batches.get(child.material).push(child);
  }
  for (const [material, children] of batches) {
    if (children.length < 2) continue;
    const geometries = children.map(child => {
      child.updateMatrix();
      return child.geometry.clone().applyMatrix4(child.matrix);
    });
    const merged = mergeGeometries(geometries);
    geometries.forEach(g => g.dispose());
    if (!merged) continue;
    for (const child of children) group.remove(child);
    // These source meshes have never rendered; only the merged geometry is uploaded.
    group.add(new THREE.Mesh(merged, material));
  }
  return group;
}

export function waterBottle(w) {
  const g = new THREE.Group(); g.name = 'water-bottle-model';
  // A closed lathed profile: concave base, ribbed body, shoulder and narrow neck.
  const profile = [[0, .004], [.025, .004], [.036, .008], [.038, .02]];
  for (const y of [.033,.054,.075,.096,.155,.177]) profile.push([.038,y],[.0355,y+.003],[.038,y+.007]);
  profile.push([.037,.187],[.032,.201],[.021,.217],[.015,.223],[.015,.245],[0,.245]);
  const plastic = w.mat({ color: 0x91b9c3, roughness: .24, metalness: .12 });
  mesh(g, new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 24), plastic);
  const label = texture((c,W,H) => {
    c.fillStyle='#e9ece0'; c.fillRect(0,0,W,H);
    c.fillStyle='#1e5d73'; c.fillRect(0,0,W,38); c.fillRect(0,H-35,W,35);
    c.fillStyle='#245168'; c.textAlign='center'; c.font='bold 44px sans-serif'; c.fillText('SÔNG HÀN',W/2,104);
    c.font='21px sans-serif'; c.fillText('NƯỚC UỐNG • 500 ml',W/2,145);
    c.strokeStyle='#67a8b6'; c.lineWidth=4;
    for(let k=0;k<3;k++){c.beginPath(); for(let x=0;x<W;x+=4)c.lineTo(x,175+k*10+Math.sin(x/32)*5);c.stroke();}
  });
  mesh(g, new THREE.CylinderGeometry(.0387,.0387,.065,24,1,true), w.mat({ map: label, roughness: .64 }),0,.123);
  const cap = w.mat({color:0x175b84,roughness:.55});
  mesh(g,new THREE.CylinderGeometry(.018,.018,.023,32),cap,0,.245);
  for(let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    const rib=mesh(g,new THREE.BoxGeometry(.002,.018,.002),cap,Math.cos(a)*.018,.245,Math.sin(a)*.018);
    rib.rotation.y=-a;
  }
  mesh(g,new THREE.CylinderGeometry(.0185,.0185,.004,24),cap,0,.229);
  return batch(g);
}

export function foldedMap(w) {
  const g = new THREE.Group(); g.name='folded-city-map';
  const map=texture((c,W,H)=>{
    c.fillStyle='#d9cfaf';c.fillRect(0,0,W,H);
    c.strokeStyle='#bbb295';c.lineWidth=2;
    for(let x=20;x<W;x+=27){c.beginPath();c.moveTo(x,50);c.lineTo(x-12,H);c.stroke();}
    for(let y=55;y<H;y+=22){c.beginPath();c.moveTo(0,y);c.lineTo(W,y+9);c.stroke();}
    c.strokeStyle='#80a8ac';c.lineWidth=53;c.beginPath();c.moveTo(W*.63,0);c.bezierCurveTo(W*.35,H*.4,W*.73,H*.7,W*.47,H);c.stroke();
    c.strokeStyle='#ad6c42';c.lineWidth=7;c.beginPath();c.moveTo(20,H*.53);c.lineTo(W-20,H*.57);c.stroke();
    c.fillStyle='#ece3c9';c.fillRect(12,8,260,44);c.fillStyle='#3e514c';c.font='bold 24px sans-serif';c.fillText('ĐÀ NẴNG / SÔNG HÀN',20,38);
    c.font='13px sans-serif';c.fillText('SƠ ĐỒ MINH HỌA',20,H-14);
    c.fillStyle='#993b2f';c.beginPath();c.arc(W*.35,H*.53,7,0,Math.PI*2);c.fill();
  },768,512);
  const geo=new THREE.PlaneGeometry(.38,.26,12,8); geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,.013+Math.abs(Math.sin((p.getX(i)+.19)/.38*Math.PI*3))*.018+Math.pow(p.getZ(i)/.13,4)*.006);
  geo.computeVertexNormals();
  mesh(g,geo,w.mat({map,roughness:1,side:THREE.DoubleSide}));
  return batch(g);
}

export function cashNotes(w, value, id=0) {
  const g=new THREE.Group();g.name='folded-notes';
  const map=texture((c,W,H)=>{
    c.fillStyle=value===10000?'#ae8061':'#789492';c.fillRect(0,0,W,H);
    c.strokeStyle='#d8cbae';c.lineWidth=4;c.strokeRect(9,9,W-18,H-18);
    c.fillStyle='#e4d5b1';c.font='bold 66px serif';c.fillText(value===10000?'10.000':'5.000',20,106);
    c.font='18px sans-serif';c.fillText('CHILL NIGHT • ĐẠO CỤ',22,H-25);
    c.strokeStyle='#566757';c.lineWidth=2;
    for(let n=0;n<14;n++){c.beginPath();c.ellipse(W*.79,H*.46,18+n*5,15+n*3,n*.08,0,Math.PI*2);c.stroke();}
  });
  const mat=w.mat({map,roughness:.68,side:THREE.DoubleSide});
  for(let n=0;n<3;n++){
    const geo=new THREE.PlaneGeometry(.15,.07,8,2);geo.rotateX(-Math.PI/2);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,.004+Math.abs(p.getX(i))*.1+Math.sin(p.getX(i)*60+n)*.002);
    geo.computeVertexNormals();
    const m=mesh(g,geo,mat,(n-1)*.028,n*.002,n*.01);m.rotation.y=n*.4+id;
  }
  return batch(g);
}

export function bagDetails(w, group, body, flap) {
  // Retain the existing opening flap and quest references. Tailoring details
  // describe a worn canvas satchel without changing the collision footprint.
  const canvas=w.mat({color:0x384c46,roughness:.73});
  body.material=canvas; flap.material=canvas;
  const seam=w.mat({color:0x9b9278,roughness:1});
  const leather=w.mat({color:0x33271e,roughness:.7});
  const brass=w.mat({color:0x8b8060,metalness:.75,roughness:.4});
  for(const z of [-.13,.15])tube(group,[[-.23,.07,z],[-.24,.17,z],[-.17,.21,z],[0,.22,z],[.17,.21,z],[.24,.16,z],[.23,.07,z]],.0018,seam);
  for(const z of [-.09,.09])tube(group,[[-.13,.18,z],[-.10,.32,z],[0,.36,z],[.10,.32,z],[.13,.18,z]],.008,leather);
  tube(group,[[-.23,.14,-.02],[-.35,.018,.20],[0,.016,.33],[.31,.018,.19],[.23,.14,-.02]],.012,leather);
  for(const x of [-.12,.12]){
    mesh(flap,new THREE.BoxGeometry(.032,.007,.16),leather,x,.014,.035);
    const buckle=mesh(flap,new THREE.TorusGeometry(.018,.003,6,16),brass,x,.022,.09);buckle.rotation.x=-Math.PI/2;
  }
  const map=texture((c,W,H)=>{
    c.fillStyle='#ddd0a8';c.fillRect(0,0,W,H);c.strokeStyle='#736b55';c.strokeRect(10,10,W-20,H-20);
    c.fillStyle='#433f35';c.textAlign='center';c.font='bold 52px serif';c.fillText('VÉ QUA SÔNG',W/2,85);
    c.font='32px serif';c.fillText('CHUYẾN CUỐI',W/2,140);c.font='21px monospace';c.fillText('SÔNG HÀN  •  02:17',W/2,192);
  });
  return w.mat({map,roughness:1,side:THREE.DoubleSide});
}

export function hairpinModel(w) {
  const g=new THREE.Group();g.name='silver-flower-clip';
  const metal=w.mat({color:0xc1c5ca,metalness:.85,roughness:.24});
  for(const z of [-.009,.009])tube(g,[[-.065,.015,z],[-.03,.020,z],[.03,.022,z],[.065,.017,z]],.0028,metal);
  tube(g,[[-.065,.015,-.009],[-.072,.014,0],[-.065,.015,.009]],.0028,metal);
  const pin=mesh(g,new THREE.CylinderGeometry(.004,.004,.024,12),metal,-.05,.016);pin.rotation.x=Math.PI/2;
  const petalGeo=new THREE.SphereGeometry(.012,12,8);
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5,p=mesh(g,petalGeo,metal,.047+Math.cos(a)*.016,.025,Math.sin(a)*.016);
    p.scale.set(1.1,.25,.65);p.rotation.y=-a;
  }
  mesh(g,new THREE.SphereGeometry(.0055,12,8),w.mat({color:0x729b9b,metalness:.3,roughness:.2}),.047,.028,0);
  return batch(g);
}
