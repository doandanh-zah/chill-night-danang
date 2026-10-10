import * as THREE from 'three';
import { glowTexture } from './textures.js';
import { mulberry32 } from './rng.js';
import { HAN_AXIS, LY_AXIS, CITY, project, inside } from './geography.js';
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
  buildSunWheel(g);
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
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8c969f, roughness: 0.7, side: THREE.DoubleSide });
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x444b55, roughness: 0.85, side: THREE.DoubleSide });
  const light = new THREE.MeshBasicMaterial({ color: ly ? 0xd8ecff : 0xe7d5a6, side: THREE.DoubleSide, fog: !ly });
  const steel = new THREE.MeshStandardMaterial({
    color: 0xc8d0d6,
    metalness: 0.6,
    roughness: 0.3,
    emissive: 0x284962,
    emissiveIntensity: 0.4,
  });
  // The OSM bridge ways end where the street resumes at grade: ramp the deck
  // from 0 m there to full height at the river bank, instead of a flat slab
  // floating 7-10 m above the approach roads.
  const h = deckProfile(axis, deck, ly ? 45 : 35);
  buildDeck(group, length, width, h, asphalt, concrete, light);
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
  group.userData = { kind, spanCount: 1, pivot, profile: h };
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
    // Spans and anchor heights are read off a night photo taken from Dragon
    // Bridge (near side-on): the east fan reaches ~255 m, the west fan lands
    // 85–240 m out and only grips the upper pylon, leaving an open triangle
    // under it. Lighting follows the same photo: red stays, orange pylon.
    const base = -length * 0.12,
      height = 145,
      lean = Math.tan((12 * Math.PI) / 180) * height,
      top = base - lean,
      at = (y) => base - (lean * y) / height;
    const pylonLit = new THREE.MeshBasicMaterial({ color: 0xff4a1a, fog: false });
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 4.6, (height - deck) / Math.cos((12 * Math.PI) / 180), 4), pylonLit);
    pylon.rotation.y = Math.PI / 4;
    pylon.scale.set(1, 1, 0.7);
    const wrap = new THREE.Group();
    wrap.position.set(at((height + deck) / 2), (height + deck) / 2, 0);
    wrap.rotation.z = (12 * Math.PI) / 180;
    wrap.add(pylon);
    group.add(wrap);
    beam([base, 0, 0], [at(deck), deck, 0], 3.4, concrete);
    const beacon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture('90,120,255'), fog: false, depthWrite: false, transparent: true }),
    );
    beacon.scale.setScalar(9);
    beacon.position.set(top, height + 1, 0);
    group.add(beacon);
    // East: a single plane on the deck centreline. West: two splayed planes.
    for (let i = 0; i < 22; i++) {
      const x = base + 255 - i * ((255 - 14) / 21);
      cable([at(55 + i * 3.9), 55 + i * 3.9, 0], [x, h(x) + 0.7, 0]);
    }
    for (const z of [-width * 0.4, width * 0.4])
      for (let i = 0; i < 12; i++) {
        const x = base - 85 - i * ((240 - 85) / 11);
        cable([at(95 + i * 3.8), 95 + i * 3.8, 0], [x, h(x) + 0.7, z]);
      }
    // Orange glare halos on the deck lamp heads (buildDeck spacing).
    const lampMat = new THREE.SpriteMaterial({ map: glowTexture('255,170,80'), fog: false, depthWrite: false, transparent: true });
    for (let x = -length / 2 + 12; x < length / 2 - 6; x += 30)
      for (const z of [-width / 2 + 0.4, width / 2 - 0.4]) {
        const lamp = new THREE.Sprite(lampMat);
        lamp.scale.setScalar(5);
        lamp.position.set(x, h(x) + 6.1, z);
        group.add(lamp);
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
  group.add(
    new THREE.LineSegments(
      cg,
      ly
        ? new THREE.LineBasicMaterial({ color: 0xff3020, fog: false, transparent: true, opacity: 0.8 })
        : new THREE.LineBasicMaterial({ color: 0xffe8bb }),
    ),
  );
  // Piers: 90 m in the river, 30 m under the raised land approaches.
  const river = CITY.waters.find((w) => w.id === 'relation/1891359');
  for (let x = -length / 2 + 15; x < length / 2 - 10; x += 15) {
    if (!ly && Math.abs(x - pivot) < 72) continue;
    const wx = axis.cx + axis.ux * x,
      wz = axis.cz + axis.uz * x,
      wet = river && inside(wx, wz, river.points);
    if (Math.round((x + length / 2 - 15) / 15) % (wet ? 6 : 2) || h(x) < 3) continue;
    const top = h(x) - 1.2,
      bottom = wet ? -4 : 0;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(wet ? 4 : 2.2, top - bottom, width * 0.65), concrete);
    pier.position.set(x, (top + bottom) / 2, 0);
    group.add(pier);
  }
}
// Deck height along the bridge's local x (-length/2 .. length/2).
function deckProfile(axis, deck, minRamp) {
  const river = CITY.waters.find((w) => w.id === 'relation/1891359');
  let w0 = null,
    w1 = null;
  for (let s = 0; s <= axis.length; s += 2) {
    const x = axis.a[0] + axis.ux * s,
      z = axis.a[1] + axis.uz * s;
    if (river && inside(x, z, river.points)) (w0 ??= s), (w1 = s);
  }
  const west = Math.max(minRamp, w0 ?? axis.length * 0.2),
    east = Math.max(minRamp, axis.length - (w1 ?? axis.length * 0.8));
  return (x) => {
    const s = x + axis.length / 2,
      e = Math.max(0, Math.min(1, s < west ? s / west : axis.length - s < east ? (axis.length - s) / east : 1));
    return 0.15 + (deck - 0.15) * e * e * (3 - 2 * e);
  };
}
function buildDeck(group, length, width, h, asphalt, concrete, light) {
  const top = new GeoBuilder(),
    sides = new GeoBuilder(),
    rails = new GeoBuilder();
  const uv = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  for (let x = -length / 2; x < length / 2 - 0.01; x += 6) {
    const e = Math.min(length / 2, x + 6),
      ya = h(x),
      yb = h(e);
    top.quad([x, ya, width / 2], [e, yb, width / 2], [e, yb, -width / 2], [x, ya, -width / 2], [0, 1, 0], uv);
    sides.quad([x, ya - 1.3, -width / 2], [e, yb - 1.3, -width / 2], [e, yb - 1.3, width / 2], [x, ya - 1.3, width / 2], [0, -1, 0], uv);
    for (const z of [-width / 2, width / 2]) {
      const n = [0, 0, Math.sign(z)];
      sides.quad([x, ya - 1.3, z], [e, yb - 1.3, z], [e, yb, z], [x, ya, z], n, uv);
      // Lit parapet rail follows the profile down to the street.
      rails.quad([x, ya + 0.95, z], [e, yb + 0.95, z], [e, yb + 1.2, z], [x, ya + 1.2, z], n, uv);
    }
  }
  group.add(new THREE.Mesh(top.build(), asphalt));
  group.add(new THREE.Mesh(sides.build(), concrete));
  group.add(new THREE.Mesh(rails.build(), light));
  // Lamp heads every 30 m on both kerbs.
  const heads = new GeoBuilder();
  for (let x = -length / 2 + 12; x < length / 2 - 6; x += 30)
    for (const z of [-width / 2 + 0.4, width / 2 - 0.4]) {
      const y = h(x);
      heads.box(x - 0.06, y, z - 0.06, x + 0.06, y + 6, z + 0.06);
      heads.box(x - 0.35, y + 6, z - 0.2, x + 0.35, y + 6.25, z + 0.2);
    }
  group.add(new THREE.Mesh(heads.build(), new THREE.MeshBasicMaterial({ color: 0xf2dca6 })));
}
// Sun Wheel, Asia Park: OSM node/12319954780, 115 m tall, 64 cabins (city
// portal). Rim diameter and frame are estimates. Seen from Dragon Bridge the
// wheel reads as a near-perfect circle, so its face points north.
function buildSunWheel(parent) {
  const [x, z] = project(16.0404681, 108.2284712);
  const g = new THREE.Group();
  g.name = 'Vòng quay Sun Wheel';
  g.position.set(x, 0, z);
  parent.add(g);
  const radius = 50,
    hubY = 64,
    segments = 64;
  const frame = new THREE.MeshStandardMaterial({ color: 0x59606a, roughness: 0.6, metalness: 0.4 });
  const lit = (color) => new THREE.LineBasicMaterial({ color, fog: false, transparent: true, opacity: 0.9 });
  const ring = (r, y = hubY) => {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y + Math.sin(a) * r, 0));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  };
  // Red/pink outer rim, white cabin ring, blue spokes, white hub.
  for (const dz of [-1.5, 1.5]) {
    const rim = new THREE.Line(ring(radius), lit(0xff3858));
    rim.position.z = dz;
    g.add(rim);
  }
  const tube = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.9, 6, 96), new THREE.MeshBasicMaterial({ color: 0xff3a5a, fog: false }));
  tube.position.y = hubY;
  g.add(tube);
  g.add(new THREE.Line(ring(radius * 0.93), lit(0xf2f4ff)));
  g.add(new THREE.Line(ring(radius * 0.22), lit(0x8fb0ff)));
  const spokes = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2,
      b = a;
    for (const dz of [-1.5, 1.5])
      spokes.push(Math.cos(a) * 3, hubY + Math.sin(a) * 3, dz, Math.cos(b) * radius, hubY + Math.sin(b) * radius, dz);
  }
  const spokeGeo = new THREE.BufferGeometry();
  spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokes, 3));
  g.add(new THREE.LineSegments(spokeGeo, lit(0x5f86ff)));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 5, 24), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false }));
  hub.rotation.x = Math.PI / 2;
  hub.position.y = hubY;
  g.add(hub);
  // 64 cabins hang just outside the rim.
  const cabin = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), new THREE.MeshBasicMaterial({ color: 0xcfe0ff, fog: false }), 64);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    cabin.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (radius + 2), hubY + Math.sin(a) * (radius + 2), 0));
  }
  g.add(cabin);
  // Unlit A-frame legs either side of the wheel plane.
  const leg = (from, to) => {
    const a = new THREE.Vector3(...from),
      d = new THREE.Vector3(...to).sub(a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, d.length(), 8), frame);
    mesh.position.copy(a).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(mesh);
  };
  for (const side of [-1, 1]) for (const lx of [-22, 22]) leg([lx, 0, side * 16], [0, hubY, side * 3]);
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
  const ux = (b[0] - a[0]) / length,
    uz = (b[1] - a[1]) / length;
  // Same at-grade ends as the other bridges; 6 m deck is an estimate.
  const h = deckProfile({ a, ux, uz, length }, 6, 30);
  for (let x = -length / 2; x < length / 2 - 0.01; x += 6) {
    const e = Math.min(length / 2, x + 6),
      ya = h(x),
      yb = h(e);
    const uv = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    geo.quad([x, ya, 3], [e, yb, 3], [e, yb, -3], [x, ya, -3], [0, 1, 0], uv);
    for (const z of [-3, 3]) geo.quad([x, ya - 1, z], [e, yb - 1, z], [e, yb, z], [x, ya, z], [0, 0, Math.sign(z)], uv);
  }
  for (let x = -length / 2; x < length / 2; x += 42)
    for (const z of [-3, 3]) {
      if (h(x) < 5.9 || h(Math.min(length / 2, x + 42)) < 5.9) continue;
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
