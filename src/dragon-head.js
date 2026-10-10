import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The source CAD head is a disconnected gold island beyond this bridge station.
export const DRAGON_HEAD_START = 268.1;

export function maskDragonEmissionAboveDeck(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float dragonDeckClearance; varying float vDragonDeckClearance;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvDragonDeckClearance = dragonDeckClearance;',
    );
    shader.fragmentShader = 'varying float vDragonDeckClearance;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(0.25, 0.7, vDragonDeckClearance);',
    );
  };
  material.customProgramCacheKey = () => 'dragon-upper-led-v1';
}

// Profiles are traced from the owner's second, wider side photograph. They are
// construction coordinates only, then fitted to the ORIGINAL CAD head bounds.
// No photograph is used as a texture and the bridge/neck placement is unchanged.
export function buildDragonHead(frame, ledColor, originalBounds) {
  const group = new THREE.Group();
  group.name = 'Cầu Rồng — đầu thép nhiều lớp';
  const gold = new THREE.MeshStandardMaterial({ color: 0xefbd30, roughness: 0.58, metalness: 0.3, emissive: 0xe8b72c, emissiveIntensity: 0.085 });
  const shade = new THREE.MeshStandardMaterial({ color: 0xc68a20, roughness: 0.62, metalness: 0.32, emissive: 0xb67c15, emissiveIntensity: 0.04 });
  const recess = new THREE.MeshStandardMaterial({ color: 0x301909, roughness: 0.88, emissiveIntensity: 0 });
  const eye = new THREE.MeshStandardMaterial({ color: 0xb7c9ca, roughness: 0.35, metalness: 0.48, emissive: 0x819b9e, emissiveIntensity: 0.035 });
  const ledMaterial = new THREE.MeshStandardMaterial({ color: 0xe4b83e, emissive: ledColor.clone(), emissiveIntensity: 0.14, roughness: 0.55 });
  [gold, shade, eye, ledMaterial].forEach(maskDragonEmissionAboveDeck);
  const parts = new Map([gold, shade, recess, eye, ledMaterial].map(m => [m, []]));
  const add = (g, material) => {
    if (g.index) { const expanded = g.toNonIndexed(); g.dispose(); g = expanded; }
    parts.get(material).push(g);
  };
  const xy = (x, y) => [(520 - x) / 10, (255 - y) / 10];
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
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.035, bevelThickness: 0.025, curveSegments: 12 });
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

  // Thin, individually curved ribbons behind the cheek, rather than one flat
  // serrated silhouette. Gaps expose the ochre steel layers beneath them.
  const crest = outline([368,88], [['C',371,66,397,65,409,85],['Q',433,88,452,83],['Q',461,88,464,99],['L',433,100],['L',463,115],['Q',437,111,405,111],['L',385,116]]);
  const upperRibbon = outline([392,117], [['Q',422,120,445,134],['Q',466,146,482,134],['C',484,108,506,104,516,121],['C',530,144,508,155,489,150],['Q',463,148,442,137],['Q',416,132,396,143]]);
  const middleRibbon = outline([393,142], [['Q',416,146,437,155],['Q',457,161,472,155],['L',495,162],['Q',481,174,464,170],['Q',426,162,396,164]]);
  const lowerRibbon = outline([391,164], [['Q',418,169,439,179],['Q',465,185,478,178],['L',493,186],['Q',466,198,443,189],['Q',413,179,393,184]]);
  const bottomRibbon = outline([390,184], [['Q',409,191,435,198],['Q',466,207,485,196],['L',501,204],['Q',475,219,450,212],['Q',417,204,394,201]]);
  const beardRibbon = outline([381,201], [['Q',404,203,422,223],['Q',441,240,457,234],['L',465,243],['Q',437,251,414,231],['Q',398,220,383,222]]);
  const beard = outline([268,147], [['L',262,160],['L',267,170],['L',262,182],['L',269,186],['Q',265,199,279,205],['L',276,185],['Q',282,190,284,204],['L',297,215],['L',293,194],['Q',300,206,307,216],['L',318,222],['L',309,203],['Q',329,215,332,229],['L',343,240],['L',338,222],['Q',356,233,366,250],['L',370,234],['Q',380,249,390,248],['L',388,231],['Q',407,247,420,252],['L',410,234],['L',391,202],['L',382,169],['L',332,139]]);
  const cheek = outline([262,147], [['L',274,128],['Q',280,122,287,128],['Q',306,142,327,140],['Q',328,115,339,102],['Q',351,90,365,84],['L',359,98],['Q',377,94,386,114],['Q',393,130,389,147],['L',401,165],['L',389,166],['L',391,190],['L',376,183],['L',374,203],['L',355,188],['L',345,196],['L',333,179],['L',325,188],['L',312,170],['L',305,177],['L',294,159],['L',290,168],['L',283,154],['L',273,154],['L',267,151]]);
  const muzzle = outline([274,119], [['Q',277,112,281,110],['Q',274,100,280,90],['C',286,77,301,77,309,86],['Q',319,88,328,102],['Q',332,108,337,109],['L',328,123],['Q',315,117,308,112],['Q',299,105,292,110],['Q',287,117,274,119]]);
  const cloud = outline([327,105], [['Q',318,98,310,85],['C',303,73,286,78,285,92],['C',283,102,293,111,300,108],['Q',305,107,305,101],['Q',314,109,327,112]]);
  const brow = outline([332,143], [['C',324,143,327,125,330,116],['C',334,101,349,92,365,84],['Q',361,96,352,102],['C',340,109,335,122,335,133],['Q',338,142,332,143]]);
  const eyeShape = outline([368,125], [['Q',352,125,348,120],['C',345,115,350,109,355,112],['C',353,104,364,105,366,113],['Q',370,118,368,125]]);
  const mouth = outline([275,118], [['Q',287,108,300,112],['Q',317,116,329,134],['L',327,142],['Q',309,137,297,130],['Q',286,125,273,133]]);
  const lip = outline([274,131], [['Q',284,126,291,133],['Q',307,143,326,141],['L',325,147],['Q',298,145,285,139],['L',268,142]]);
  const holes = [[313,158,0.42],[335,168,0.43],[358,174,0.4],[375,168,0.4]];
  for (const [x,y,r] of holes) { const h = new THREE.Path(); h.absarc(...xy(x,y),r,0,Math.PI*2,true); cheek.holes.push(h); }
  cheek.holes.push(new THREE.Path(eyeShape.getPoints(40)));

  // Six gold tubes stay inside the existing head envelope and join at its rear.
  for (const z of [-2.35,0,2.35]) {
    tube([xyz(520,255,z),xyz(488,225,z),xyz(425,184,z),xyz(355,153,z),xyz(279,143,z)],0.62,shade);
    tube([xyz(520,229,z),xyz(470,195,z),xyz(402,146,z),xyz(339,119,z),xyz(282,113,z)],0.62);
  }
  tube([xyz(279,115,-3.8),xyz(276,115,0),xyz(279,115,3.8)],0.55);
  tube([xyz(279,141,-3.8),xyz(276,141,0),xyz(279,141,3.8)],0.5,shade);
  for (const side of [-1,1]) {
    plate(beard,side*2.25,shade,0.24,-0.35,-0.45);
    plate(beard,side*2.85,gold,0.2);
    plate(beard,side*3.35,shade,0.2,0.12,0.55);
    for (const [s,z] of [[crest,3.5],[upperRibbon,3.5],[middleRibbon,3.65],[lowerRibbon,3.8],[bottomRibbon,3.95],[beardRibbon,3.45]]) plate(s,side*z);
    plate(mouth,side*3.85,recess,0.24);
    plate(lip,side*4.05);
    plate(cheek,side*4.25);
    plate(muzzle,side*4.15);
    plate(cloud,side*4.45);
    boss(300,91,side*4.62,0.93);
    plate(brow,side*4.52);
    plate(eyeShape,side*4.19,eye,0.08);
    const rim = eyeShape.getPoints(32).map(p=>[p.x,p.y,side*4.42]); rim.push(rim[0]); tube(rim,0.085);
    for (const [x,y] of [[373,100],[380,107],[387,116],[391,127],[391,139],[285,141],[295,146],[306,148],[317,148]]) boss(x,y,side*4.42,0.36);
    // Hole bottoms remain ochre steel and are recessed, not black decals.
    for (const [x,y,r] of holes) boss(x,y,side*3.95,r,shade,0.08);
    tube([xyz(505,243,side*3.3),xyz(460,214,side*3.5),xyz(416,187,side*3.9)],0.035,ledMaterial);
  }
  const nozzle = new THREE.CylinderGeometry(0.42,0.56,1,20,1,true);
  nozzle.rotateZ(Math.PI/2); nozzle.translate(...xyz(274,129,0)); add(nozzle,recess);
  let mouthPoint = new THREE.Vector3(...xyz(268.5,129,0));
  for (const [material,gs] of parts) {
    const geometry=mergeGeometries(gs); gs.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=material===eye?'Đầu rồng — mắt nhạt':material===recess?'Đầu rồng — hốc và miệng':material===ledMaterial?'Đầu rồng — LED nhẹ':material===shade?'Đầu rồng — thép lớp trong':'Đầu rồng — thép vàng';
    group.add(mesh);
  }
  // Fit all three dimensions and the absolute elevation to the removed source
  // island. The artwork cannot accidentally enlarge or lift the original head.
  group.updateMatrixWorld(true);
  const drawnBounds=new THREE.Box3().setFromObject(group), drawnSize=drawnBounds.getSize(new THREE.Vector3());
  const size=originalBounds.getSize(new THREE.Vector3());
  const fit=new THREE.Matrix4().makeTranslation(-drawnBounds.min.x,-drawnBounds.min.y,-drawnBounds.min.z);
  fit.premultiply(new THREE.Matrix4().makeScale(size.x/drawnSize.x,size.y/drawnSize.y,size.z/drawnSize.z));
  group.children.forEach(o=>o.geometry.applyMatrix4(fit)); mouthPoint.applyMatrix4(fit);
  const anchor=frame.world(originalBounds.min.x,originalBounds.min.z);
  group.position.set(anchor.x,originalBounds.min.y,anchor.z); group.rotation.y=frame.angle;
  group.updateMatrixWorld(true);
  const vertex=new THREE.Vector3();
  group.traverse(o=>{
    if(!o.isMesh||!o.material.emissiveIntensity)return;
    const pos=o.geometry.attributes.position, clearance=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++) { vertex.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld); clearance[i]=vertex.y-frame.heightAt(vertex.x,vertex.z); }
    o.geometry.setAttribute('dragonDeckClearance',new THREE.BufferAttribute(clearance,1));
  });
  mouthPoint=group.localToWorld(mouthPoint);
  return { group, mouth:mouthPoint, ledMaterial, originalBounds:originalBounds.clone() };
}
