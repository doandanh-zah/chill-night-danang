import * as THREE from 'three';
import { glowTexture } from './textures.js';
import { mulberry32 } from './rng.js';
import { HAN_AXIS, LY_AXIS, CITY, project } from './geography.js';
import { GeoBuilder } from './world.js';

// The skyline comes from OSM footprints/heights. Sky stays at astronomical distance.
export function buildSky(parent, level) {
  const g = new THREE.Group();
  parent.add(g);
  const cx = level.size.x / 2,
    cz = level.size.z / 2,
    rng = mulberry32(0x5ca1e);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(14000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader:
        'varying vec3 vDir; void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:
        'varying vec3 vDir; void main(){float h=clamp(vDir.y,-0.2,1.0);vec3 c=mix(vec3(0.035,0.045,0.07),vec3(0.004,0.008,0.022),smoothstep(0.0,0.45,h));c+=vec3(0.12,0.07,0.035)*exp(-max(h,0.0)*14.0);gl_FragColor=vec4(c,1.0);}',
    }),
  );
  sky.position.set(cx, 0, cz);
  sky.renderOrder = -10;
  g.add(sky);
  const positions = [];
  for (let i = 0; i < 900; i++) {
    const a = rng() * Math.PI * 2,
      y = 0.12 + rng() * 0.88,
      r = Math.sqrt(1 - y * y);
    positions.push(cx + Math.cos(a) * r * 13000, y * 13000, cz + Math.sin(a) * r * 13000);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xcfd8ff,
        size: 1.2,
        sizeAttenuation: false,
        fog: false,
        transparent: true,
        opacity: 0.6,
      }),
    ),
  );
  const moon = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture('220,230,255'), fog: false, depthWrite: false, transparent: true }),
  );
  moon.scale.setScalar(700);
  moon.position.set(cx - 3500, 6000, cz - 10000);
  g.add(moon);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(120, 32), new THREE.MeshBasicMaterial({ color: 0xdde6f7, fog: false }));
  disc.position.copy(moon.position);
  disc.lookAt(cx, 0, cz);
  g.add(disc);
  g.add(new THREE.HemisphereLight(0x617498, 0x10110d, 0.75));
  buildBridge(g, HAN_AXIS, 'han');
  buildBridge(g, LY_AXIS, 'ly');
  const old = CITY.roads.find((r) => r.bridge && /Nguyễn Văn Trỗi/.test(r.name));
  if (old) buildOldBridge(g, old);
  // Approximate mountain silhouettes at real GPS bearings; no invented lit towers.
  const mountain = new THREE.MeshBasicMaterial({ color: 0x080e17, fog: false });
  for (const [lat, lon, r, h] of [
    [16.111, 108.285, 2200, 590],
    [16.123, 108.3, 1500, 690],
    [16.098, 108.277, 1250, 380],
  ]) {
    const [x, z] = project(lat, lon);
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), mountain);
    m.position.set(x, h / 2 - 10, z);
    m.scale.z = 0.65;
    g.add(m);
  }
  return g;
}

function buildBridge(parent, axis, kind) {
  const group = new THREE.Group();
  group.name = kind === 'han' ? 'Cầu Sông Hàn' : 'Cầu Trần Thị Lý';
  group.position.set(axis.cx, 0, axis.cz);
  group.rotation.y = axis.angle;
  parent.add(group);
  const ly = kind === 'ly',
    length = axis.length,
    width = ly ? 34 : 13,
    deck = ly ? 10 : 7;
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8c969f, roughness: 0.7 });
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x444b55, roughness: 0.85 });
  const light = new THREE.MeshBasicMaterial({ color: ly ? 0xb8d9ff : 0xe7d5a6 });
  const steel = new THREE.MeshStandardMaterial({
    color: 0xc8d0d6,
    metalness: 0.6,
    roughness: 0.3,
    emissive: 0x284962,
    emissiveIntensity: 0.4,
  });
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(length, 1.2, width), asphalt);
  deckMesh.position.y = deck;
  group.add(deckMesh);
  for (const z of [-width / 2, width / 2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.3, 0.25), light);
    rail.position.set(0, deck + 1.2, z);
    group.add(rail);
  }
  const lines = [];
  const cable = (a, b) => lines.push(...a, ...b);
  const beam = (a, b, r, mat) => {
    const from = new THREE.Vector3(...a),
      to = new THREE.Vector3(...b),
      delta = to.clone().sub(from);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, delta.length(), 8), mat);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    group.add(m);
  };
  if (ly) {
    // Leaning single pylon with a 3-D fan of stays: recognisable sail silhouette.
    const base = -length * 0.12,
      top = base - 28,
      height = 142.8;
    beam([base, 0, 0], [top, height, 0], 2.6, steel);
    beam([base - 2, deck, 0], [top - 1, height, 0], 0.25, light);
    for (const z of [-width * 0.4, width * 0.4]) {
      for (let i = 0; i < 22; i++) {
        const end = -length * 0.44 + i * ((length * 0.87) / 21),
          y = height - i * 2;
        cable([top + ((height - y) / height) * 28, y, 0], [end, deck + 0.7, z]);
      }
    }
  } else {
    // Twin towers either side of the 123 m central swing span, fanned white stays.
    for (const x of [-61.5, 61.5]) {
      beam([x, deck, -width / 2 - 1], [x, 37, -1.2], 0.7, steel);
      beam([x, deck, width / 2 + 1], [x, 37, 1.2], 0.7, steel);
      beam([x, 37, -1.2], [x, 37, 1.2], 0.7, steel);
      for (const z of [-width / 2, width / 2])
        for (let j = 1; j <= 9; j++) for (const dir of [-1, 1]) cable([x, 36, z * 0.08], [x + dir * j * 9, deck + 0.6, z]);
    }
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: ly ? 0xc5e5ff : 0xffe8bb })));
  for (let x = -length / 2 + 30; x < length / 2; x += 90) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(4, deck + 3, width * 0.65), concrete);
    pier.position.set(x, (deck - 3) / 2, 0);
    group.add(pier);
  }
}
function buildOldBridge(parent, road) {
  const points = road.points,
    a = points.at(-1),
    b = points[0],
    length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const group = new THREE.Group();
  group.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
  group.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  parent.add(group);
  const geo = new GeoBuilder();
  geo.box(-length / 2, 5, -3, length / 2, 6, 3);
  for (let x = -length / 2; x < length / 2; x += 42)
    for (const z of [-3, 3]) {
      geo.quad(
        [x, 6, z],
        [x + 21, 12, z],
        [x + 42, 6, z],
        [x + 21, 6.4, z],
        [0, 0, 1],
        [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ],
      );
    }
  group.add(
    new THREE.Mesh(
      geo.build(),
      new THREE.MeshStandardMaterial({ color: 0xd1b74e, emissive: 0x6b4508, emissiveIntensity: 0.5, side: THREE.DoubleSide }),
    ),
  );
}
