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
  g.add(new THREE.HemisphereLight(0x6b7c9e, 0x232a27, 0.52));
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
    width = ly ? 35.5 : 12.9,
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
  // OSM divides Han into approach + rotating span + approach. Use the
  // middle segment as its pivot, not the midpoint of the entire road.
  const centreRoad =
    !ly &&
    axis.roads.reduce((a, b) =>
      Math.abs(a.points.at(-1)[0] - a.points[0][0]) < Math.abs(b.points.at(-1)[0] - b.points[0][0]) ? a : b,
    );
  const pivot = centreRoad
    ? ((centreRoad.points[0][0] + centreRoad.points.at(-1)[0]) / 2 - axis.cx) * axis.ux +
      ((centreRoad.points[0][1] + centreRoad.points.at(-1)[1]) / 2 - axis.cz) * axis.uz
    : 0;
  group.userData = { kind, spanCount: 1, pivot };
  const lines = [];
  const cable = (a, b) => lines.push(a[0] + pivot, a[1], a[2], b[0] + pivot, b[1], b[2]);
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
    // City engineering description: 145 m, 12° westward lean, three stay planes.
    const base = -length * 0.12,
      height = 145,
      lean = Math.tan((12 * Math.PI) / 180) * height,
      top = base - lean;
    beam([base, 0, 0], [top, height, 0], 2.6, steel);
    beam([base - 2, deck, 0], [top - 1, height, 0], 0.25, light);
    // East: a single plane on the deck centreline. West: two splayed planes.
    for (let i = 0; i < 24; i++) {
      const y = 62 + i * 3.4,
        px = base - (lean * y) / height;
      cable([px, y, 0], [base + 18 + i * ((length * 0.56) / 23), deck + 0.7, 0]);
    }
    for (const z of [-width * 0.4, width * 0.4])
      for (let i = 0; i < 18; i++) {
        const y = 75 + i * 3.8,
          px = base - (lean * y) / height;
        cable([px, y, 0], [base - 18 - i * ((length * 0.32) / 17), deck + 0.7, z]);
      }
  } else {
    const swingBeam = (a, b, r, mat) => beam([a[0] + pivot, a[1], a[2]], [b[0] + pivot, b[1], b[2]], r, mat);
    // Both steel A-frames sit above the central pivot, not at the ends of the
    // rotating span. The two cable-stayed halves total 122.7 m (city source).
    for (const z of [-width / 2 + 0.8, width / 2 - 0.8]) {
      for (const x of [-9, 9]) {
        swingBeam([x, deck, z], [0, 37, z], 0.5, steel);
        swingBeam([x, deck, z + 0.18], [0, 37, z + 0.18], 0.08, light);
      }
      for (let i = 1; i <= 9; i++)
        for (const dir of [-1, 1]) {
          cable([0, 35.5 - i * 0.32, z], [dir * i * 6.5, deck + 0.6, z]);
        }
    }
    // Cross-bracing visibly joins the two side frames into a single structure.
    for (const y of [deck + 1.5, 20, 29]) swingBeam([0, y, -width / 2 + 0.8], [0, y, width / 2 - 0.8], 0.18, steel);
    swingBeam([0, 34, -width / 2 + 0.8], [0, 34, width / 2 - 0.8], 0.35, steel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, deck + 2, 24), concrete);
    hub.position.set(group.userData.pivot, (deck - 2) / 2, 0);
    group.add(hub);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(8.55, 0.15, 5, 32), light);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(group.userData.pivot, deck - 0.8, 0);
    group.add(rim);
    for (const x of [-61.35, 61.35]) {
      const joint = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.1, width), steel);
      joint.position.set(x + group.userData.pivot, deck + 0.65, 0);
      group.add(joint);
    }
  }

  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: ly ? 0xc5e5ff : 0xffe8bb })));
  for (let x = -length / 2 + 30; x < length / 2; x += 90) {
    if (!ly && Math.abs(x - pivot) < 72) continue;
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
