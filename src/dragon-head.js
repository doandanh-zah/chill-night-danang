import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dragonHeadProfiles } from './dragon-head-profiles.js';

// The source CAD head is a disconnected gold island beyond this bridge station.
export const DRAGON_HEAD_START = 268.1;
// The fully filled traced silhouette needs a smaller envelope than the sparse
// source CAD island. Preserve the lateral centre; station and lift are separate.
export const DRAGON_HEAD_SCALE = 0.72;

export function maskDragonEmissionAboveDeck(material) {
  const led = material.userData.dragonLED = {
    uDragonLedCut: { value: 1e6 }, uDragonLedSweep: { value: 0 },
    uDragonLedSpan: { value: new THREE.Vector2(491.842, 1081.515) },
    uDragonLedA: { value: new THREE.Color(1, 1, 1) }, uDragonLedB: { value: new THREE.Color(1, 1, 1) },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, led);
    shader.vertexShader = 'attribute float dragonDeckClearance; varying float vDragonDeckClearance; varying vec3 vDragonLEDWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvDragonDeckClearance = dragonDeckClearance;',
    ).replace('#include <project_vertex>', '#include <project_vertex>\nvDragonLEDWorld = (modelMatrix * vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = `varying float vDragonDeckClearance; varying vec3 vDragonLEDWorld;
      uniform float uDragonLedCut; uniform float uDragonLedSweep; uniform vec2 uDragonLedSpan;
      uniform vec3 uDragonLedA; uniform vec3 uDragonLedB;\n` + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float ledAlong = clamp((vDragonLEDWorld.x-uDragonLedSpan.x)/(uDragonLedSpan.y-uDragonLedSpan.x),0.0,1.0);
      float ledBlend = smoothstep(ledAlong-0.04,ledAlong+0.04,uDragonLedSweep);
      totalEmissiveRadiance *= mix(uDragonLedA,uDragonLedB,ledBlend)/max(uDragonLedA,vec3(0.001));
      totalEmissiveRadiance *= smoothstep(0.25,0.7,vDragonDeckClearance)*(1.0-smoothstep(uDragonLedCut-1.0,uDragonLedCut+1.0,vDragonLEDWorld.x));`,
    );
  };
  material.customProgramCacheKey = () => 'dragon-upper-led-night1-v2';
}

// Side sheets trace the final illustrated reference; the photos from below define the
// five transverse jaw/forehead ribs. Fit them to the ORIGINAL CAD head bounds.
// No photograph is used as a texture. Offsets move the artwork without scaling it.
export function buildDragonHead(frame, ledColor, originalBounds, liftY = 0, advanceS = 0) {
  const group = new THREE.Group();
  group.name = 'Cầu Rồng — đầu thép nhiều lớp';
  const gold = new THREE.MeshStandardMaterial({ color: 0xf3bd1b, roughness: 0.58, metalness: 0.3, emissive: ledColor.clone(), emissiveIntensity: 0.14 });
  const shade = new THREE.MeshStandardMaterial({ color: 0xd99a20, roughness: 0.62, metalness: 0.32, emissive: ledColor.clone(), emissiveIntensity: 0.11 });
  const recess = new THREE.MeshStandardMaterial({ color: 0x301909, roughness: 0.88, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const eye = new THREE.MeshStandardMaterial({ color: 0xb7c9ca, roughness: 0.35, metalness: 0.48, emissive: 0x819b9e, emissiveIntensity: 0.035 });
  const ledMaterial = new THREE.MeshStandardMaterial({ color: 0xe4b83e, emissive: ledColor.clone(), emissiveIntensity: 0.14, roughness: 0.55 });
  [gold, shade, eye, ledMaterial].forEach(maskDragonEmissionAboveDeck);
  const parts = new Map([gold, shade, recess, eye, ledMaterial].map(m => [m, []]));
  const add = (g, material) => {
    if (g.index) { const expanded = g.toNonIndexed(); g.dispose(); g = expanded; }
    parts.get(material).push(g);
  };
  const xy = (x, y) => [(x - 145) / 45, (1350 - y) / 45];
  const xyz = (x, y, z) => [...xy(x, y), z];
  const outline = (start, commands) => {
    const s = new THREE.Shape(); s.moveTo(...xy(...start));
    for (const [op, ...args] of commands) {
      const pts = [];
      for (let i = 0; i < args.length; i += 2) pts.push(...xy(args[i], args[i + 1]));
      if (op === 'L') s.lineTo(...pts);
      if (op === 'Q') s.quadraticCurveTo(...pts);
      if (op === 'C') s.bezierCurveTo(...pts);
    }
    s.closePath(); return s;
  };
  const plate = (s, z, material = gold, depth = 0.18, dx = 0, dy = 0) => {
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.035, bevelThickness: 0.025, curveSegments: 8 });
    g.translate(dx, dy, z - depth / 2); add(g, material);
  };
  const tube = (points, radius, material = gold) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(curve, 28, radius, 8, false), material);
  };
  const boss = (x, y, z, r, material = gold, depth = 0.12) => {
    const g = new THREE.CylinderGeometry(r, r, depth, 24);
    g.rotateX(Math.PI / 2); g.translate(...xyz(x, y, z)); add(g, material);
  };

  const p = dragonHeadProfiles(outline);
  const holes = [[748,1007,18],[786,1053,18],[847,1078,18],[911,1087,18],[974,1084,18]];
  for (const [x,y,r] of holes) {
    const h = new THREE.Path(); h.absarc(...xy(x,y),r/45,0,Math.PI*2,true); p.cheek.holes.push(h);
  }
  const eyeRing = new THREE.Shape(); eyeRing.absarc(...xy(877,893),57/45,0,Math.PI*2,false);
  eyeRing.holes.push(new THREE.Path(p.eyeShape.getPoints(24)));
  // Six throat tubes terminate within the old head island. Original external
  // neck tubes and their bridge supports are untouched.
  for (const z of [-2.35,0,2.35]) {
    tube([xyz(370,1300,z),xyz(490,1160,z),xyz(730,1050,z),xyz(1020,986,z),xyz(1195,979,z)],0.52,shade);
    tube([xyz(370,1170,z),xyz(550,975,z),xyz(830,795,z),xyz(1090,767,z),xyz(1170,827,z)],0.52);
  }
  tube([xyz(1090,739,-4),xyz(1090,739,0),xyz(1090,739,4)],0.5);
  // Three inner jaws plus two outer cheeks reproduce the five transverse
  // plates in the real underside photo, leaving the mouth tunnel open.
  for (const z of [-2.1,0,2.1]) {
    plate(p.innerJaw,z,gold,0.22);
    plate(p.cloud,z,gold,0.24);
    plate(p.cloudRelief,z-0.2); plate(p.cloudRelief,z+0.2);
    boss(1165,830,z-0.22,40/45); boss(1165,830,z+0.22,40/45);
  }
  for (const side of [-1,1]) {
    plate(p.rear,side*3.2,shade,0.24);
    // Broad overlapping mane sheets retain the reference's swept slots and
    // curled rear tip instead of detached, narrow feathers.
    for (const [shape,z] of [[p.crest,3.45],[p.upperMane,3.65],[p.middleMane,3.75],[p.lowerMane,3.85],[p.bottomMane,3.65],[p.beardRibbon,3.45]]) plate(shape,side*z);
    plate(p.crestInset,side*3.58,gold,0.08);
    plate(p.face,side*4.02,shade,0.22);
    plate(p.mouth,side*4.18,recess,0.12);
    plate(p.lip,side*4.28,gold,0.16);
    plate(p.cheek,side*4.4,gold,0.18);
    plate(p.cloud,side*4.16,gold,0.22);
    plate(p.cloudRelief,side*4.4,gold,0.16);
    boss(1165,830,side*4.57,40/45);
    plate(p.brow,side*4.49,gold,0.16);
    boss(986,952,side*4.6,18/45);
    plate(eyeRing,side*4.4,gold,0.12);
    // Curved, pale heart insert recessed into a circular metal eye surround.
    const boundary=p.eyeShape.getPoints(24);
    if (boundary[0].distanceTo(boundary.at(-1))<1e-6) boundary.pop();
    if (THREE.ShapeUtils.isClockWise(boundary)) boundary.reverse();
    if (side<0) boundary.reverse();
    const centre=xy(879,894), positions=[...centre,side*4.18], uvs=[0.5,0.5], indices=[];
    for(const q of boundary) {positions.push(q.x,q.y,side*4.43);uvs.push((q.x-centre[0])/2+0.5,(q.y-centre[1])/2+0.5);}
    for(let i=0;i<boundary.length;i++) indices.push(0,i+1,(i+1)%boundary.length+1);
    const cup=new THREE.BufferGeometry();
    cup.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    cup.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    cup.setIndex(indices);cup.computeVertexNormals();add(cup,eye);
    for (const [x,y] of [[795,763],[770,808],[740,858],[737,916],[1023,993],[1065,980],[1104,963],[1141,944],[1179,933]]) boss(x,y,side*4.58,18/45);
    for (const [x,y,r] of holes) boss(x,y,side*4.12,r/45,shade,0.08);
    tube([xyz(398,1255,side*3.3),xyz(500,1138,side*3.5),xyz(655,1057,side*3.7)],0.035,ledMaterial);
  }
  const nozzle = new THREE.CylinderGeometry(0.42,0.56,1,20,1,true);
  nozzle.rotateZ(-Math.PI/2); nozzle.translate(...xyz(1160,901,0)); add(nozzle,recess);
  const nozzleBody=new THREE.SphereGeometry(0.65,16,10);
  nozzleBody.scale(1.25,0.9,0.9);nozzleBody.translate(...xyz(1118,901,0));add(nozzleBody,recess);
  const nozzleRim=new THREE.CylinderGeometry(0.44,0.44,0.12,20,1,true);
  nozzleRim.rotateZ(-Math.PI/2);nozzleRim.translate(...xyz(1182,901,0));add(nozzleRim,eye);
  for(const z of [-0.45,0.45]) tube([xyz(1105,756,z),xyz(1110,826,z),xyz(1118,880,z)],0.065,recess);
  let mouthPoint = new THREE.Vector3(...xyz(1186,901,0));
  for (const [material,gs] of parts) {
    const geometry=mergeGeometries(gs); gs.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=material===eye?'Đầu rồng — mắt nhạt':material===recess?'Đầu rồng — hốc và miệng':material===ledMaterial?'Đầu rồng — LED nhẹ':material===shade?'Đầu rồng — thép lớp trong':'Đầu rồng — thép vàng';
    group.add(mesh);
  }
  // Fit the traced artwork to a 72% envelope, then apply the explicit station
  // and elevation offsets used to join the head to its inclined neck.
  group.updateMatrixWorld(true);
  const drawnBounds=new THREE.Box3().setFromObject(group), drawnSize=drawnBounds.getSize(new THREE.Vector3());
  const size=originalBounds.getSize(new THREE.Vector3()).multiplyScalar(DRAGON_HEAD_SCALE);
  const centre=originalBounds.getCenter(new THREE.Vector3());
  const fittedBounds=new THREE.Box3(
    new THREE.Vector3(originalBounds.min.x+advanceS,originalBounds.min.y+liftY,centre.z-size.z/2),
    new THREE.Vector3(originalBounds.min.x+advanceS+size.x,originalBounds.min.y+liftY+size.y,centre.z+size.z/2),
  );
  const fit=new THREE.Matrix4().makeTranslation(-drawnBounds.min.x,-drawnBounds.min.y,-drawnBounds.min.z);
  fit.premultiply(new THREE.Matrix4().makeScale(size.x/drawnSize.x,size.y/drawnSize.y,size.z/drawnSize.z));
  group.children.forEach(o=>o.geometry.applyMatrix4(fit)); mouthPoint.applyMatrix4(fit);
  const anchor=frame.world(fittedBounds.min.x,fittedBounds.min.z);
  group.position.set(anchor.x,fittedBounds.min.y,anchor.z); group.rotation.y=frame.angle;
  group.updateMatrixWorld(true);
  const vertex=new THREE.Vector3();
  group.traverse(o=>{
    if(!o.isMesh||!o.material.emissiveIntensity)return;
    const pos=o.geometry.attributes.position, clearance=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++) { vertex.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld); clearance[i]=vertex.y-frame.heightAt(vertex.x,vertex.z); }
    o.geometry.setAttribute('dragonDeckClearance',new THREE.BufferAttribute(clearance,1));
  });
  mouthPoint=group.localToWorld(mouthPoint);
  const roots=[];
  for(const z of [-2.35,0,2.35]) for(const y of [1300,1170]) roots.push(group.localToWorld(new THREE.Vector3(...xyz(370,y,z)).applyMatrix4(fit)));
  return { group, mouth:mouthPoint, ledMaterial, ledMaterials:[gold,shade,ledMaterial], roots, liftY, originalBounds:originalBounds.clone(), fittedBounds };
}
