import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { APEC, APEC_BOUNDS, APEC_CENTER, APEC_SUPPORTS, MUSEUM, MUSEUM_ROOMS, ADMIN_CENTRE, FLAG_TOWER, NOVOTEL } from './landmark-data.js';
import { GeoBuilder } from './world.js';
import { adminGlassTexture, landmarkFlagTexture, skylineTexture, hotelGridTexture } from './textures.js';
import { polygonGeometry } from './city.js';
import { inside, bounds } from './geography.js';

// Merge each material into a handful of draw calls, including curved lattice beams.
class Parts {
  constructor() {
    this.items = [];
  }
  box(x, y, z, width, height, depth) {
    const g = new THREE.BoxGeometry(width, height, depth);
    g.translate(x, y, z);
    this.items.push(g);
  }
  beam(a, b, width = 0.16, depth = width) {
    const p = new THREE.Vector3(...a),
      q = new THREE.Vector3(...b),
      d = q.clone().sub(p);
    if (d.length() < 0.001) return;
    const g = new THREE.BoxGeometry(width, d.length(), depth);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(...p.add(q).multiplyScalar(0.5).toArray());
    this.items.push(g);
  }
  add(parent, material) {
    if (!this.items.length) return;
    const geometry = mergeGeometries(this.items);
    this.items.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  }
}
function label(w, parent, text, x, y, z, width, color = '#d8dbca') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = '#102124';
  c.fillRect(0, 0, 1024, 128);
  c.fillStyle = color;
  c.font = 'bold 42px Arial';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 512, 66, 980);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width / 8),
    w.mat({ map: texture, side: THREE.DoubleSide, emissive: 0x44443b, emissiveIntensity: 0.3 }),
  );
  m.position.set(x, y, z);
  parent.add(m);
}
export function buildLandmarks(w) {
  const group = new THREE.Group();
  group.name = 'Địa danh Đà Nẵng';
  w.add(group);
  buildApec(w, group);
  buildMuseum(w, group);
  buildHanTowers(w, group);
  w.landmarks = group;
}
function buildApec(w, parent) {
  const g = new THREE.Group();
  g.name = 'Cánh diều APEC';
  parent.add(g);
  const [cx, cz] = APEC_CENTER;
  const width = APEC_BOUNDS.x1 - APEC_BOUNDS.x0,
    depth = APEC_BOUNDS.z1 - APEC_BOUNDS.z0;
  const steel = new Parts(),
    foot = new Parts();
  // A flowing open lattice; the horizontal silhouette follows the OSM roof.
  // Heights are a visual approximation, rather than a surveyed roof surface.
  const at = (u, v) => [
    cx + (u * width) / 2,
    5.5 + 4.2 * Math.cos((u * Math.PI) / 2) * Math.cos((v * Math.PI) / 2) +
      2.6 * Math.sin((u * Math.PI) / 1.6) * Math.sin((v * Math.PI) / 1.6),
    cz + (v * depth) / 2,
  ];
  const count = w.quality === 'low' ? 16 : 24;
  for (let i = -count; i <= count; i++) {
    for (let j = -count; j < count; j++) {
      // Diamond grid instead of an opaque square roof. Clip to OSM silhouette.
      const u = i / count,
        v = j / count,
        du = 1 / count;
      const a = at(u, v),
        b = at(u + du, v + du),
        c = at(u - du, v + du);
      if (!inside(a[0], a[2], APEC.points)) continue;
      if (inside(b[0], b[2], APEC.points)) steel.beam(a, b, 0.12, 0.21);
      if (inside(c[0], c[2], APEC.points)) steel.beam(a, c, 0.12, 0.21);
    }
  }
  for (const [x, z] of APEC_SUPPORTS) {
    const top = at((x - cx) / (width / 2), (z - cz) / (depth / 2));
    steel.beam([x, 0.15, z], top, 0.65, 0.65);
    foot.box(x, 0.12, z, 2.1, 0.25, 2.1);
  }
  steel.add(g, w.mat({ color: 0xf1eee5, metalness: 0.55, roughness: 0.38, emissive: 0x615079, emissiveIntensity: 0.38 }));
  foot.add(g, w.mat({ color: 0xb6b9b6, roughness: 0.8 }));
  const plaza = new THREE.Mesh(
    polygonGeometry(APEC.points),
    w.mat({ map: w.tex.paving_color, color: 0xb1b3ae, roughness: 0.75 }),
  );
  plaza.position.y = 0.14;
  g.add(plaza);
  // Ground-level paved terrace keeps the current single-level navigation usable.
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.5, 5.7, 64), w.mat({ color: 0x989586, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(cx, 0.155, cz);
  g.add(ring);
  label(w, g, 'CÔNG VIÊN APEC', cx, 1.5, cz + depth / 2 + 2, 5.4);
}
function buildMuseum(w, parent) {
  const g = new THREE.Group();
  g.name = 'Bảo tàng Điêu khắc Chăm';
  g.position.set(MUSEUM.x, 0, MUSEUM.z);
  g.rotation.y = MUSEUM.angle;
  parent.add(g);
  const walls = new Parts(),
    trim = new Parts(),
    doors = new Parts(),
    roofs = new Parts();
  for (const [x, z, width, depth] of MUSEUM_ROOMS) {
    walls.box(x, 3, z, width, 6, depth);
    trim.box(x, 0.22, z, width + 0.5, 0.45, depth + 0.5);
    trim.box(x, 5.7, z, width + 0.5, 0.28, depth + 0.5);
    // Repeated narrow masonry bays, deep green shutters and colonial cornices.
    for (let u = -width / 2 + 2.5; u < width / 2 - 1; u += 4.2) {
      for (const side of [-1, 1]) {
        const zz = z + side * (depth / 2 + 0.04);
        doors.box(x + u, 2.4, zz, 1.5, 3.4, 0.08);
        trim.box(x + u - 1, 2.5, zz, 0.26, 4.3, 0.26);
        trim.box(x + u + 1, 2.5, zz, 0.26, 4.3, 0.26);
        trim.box(x + u, 4.55, zz, 2.25, 0.22, 0.26);
      }
    }
    // Hipped tiled roof: merge angled beams as low-poly roof slopes.
    const vertices = [
      [x - width / 2 - 0.5, 6, z - depth / 2 - 0.5],
      [x + width / 2 + 0.5, 6, z - depth / 2 - 0.5],
      [x + width / 2 + 0.5, 6, z + depth / 2 + 0.5],
      [x - width / 2 - 0.5, 6, z + depth / 2 + 0.5],
      [x - width / 2 + 4, 8.3, z],
      [x + width / 2 - 4, 8.3, z],
    ];
    const triangles = [
      [0, 1, 5],
      [0, 5, 4],
      [2, 3, 4],
      [2, 4, 5],
      [3, 0, 4],
      [1, 2, 5],
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        triangles.flatMap((t) => t.flatMap((i) => vertices[i])),
        3,
      ),
    );
    geometry.computeVertexNormals();
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(triangles.length * 6).fill(0), 2));
    roofs.items.push(geometry);
  }
  walls.add(
    g,
    w.mat({ map: w.tex.plaster_color, color: 0xe5bf68, roughness: 0.87, emissive: 0x392d14, emissiveIntensity: 0.12 }),
  );
  trim.add(g, w.mat({ color: 0xe6d3a2, roughness: 0.85 }));
  doors.add(g, w.mat({ color: 0x243e35, roughness: 0.75 }));
  roofs.add(g, w.mat({ color: 0x783e29, roughness: 0.94, side: THREE.DoubleSide }));
  const front = new Parts();
  front.box(0, 2.9, 8, 5.4, 5.8, 2.2);
  front.add(g, w.mat({ color: 0xe6c47a, roughness: 0.8 }));
  label(w, g, 'BẢO TÀNG ĐIÊU KHẮC CHĂM', 0, 4.9, 9.14, 9, '#ecd58c');
}

export function buildCarp(w) {
  const g = new THREE.Group();
  g.name = 'Cá Chép Hóa Rồng';
  const stone = w.mat({ map: w.tex.concrete_color, color: 0xe6e5db, roughness: 0.68 });
  const scaleMat = w.mat({ color: 0xc7c9c0, roughness: 0.8 });
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 1.25, 24), stone);
  pedestal.position.y = 0.625;
  g.add(pedestal);
  const profile = [
    [0, 0],
    [0.5, 0.15],
    [0.65, 0.65],
    [0.8, 1.5],
    [0.75, 2.4],
    [0.58, 3.1],
    [0.48, 3.8],
    [0.35, 4.3],
    [0, 4.5],
  ].map((p) => new THREE.Vector2(...p));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 20), stone);
  body.position.y = 1.25;
  g.add(body);
  // Layered fish scales, joined in one mesh rather than hundreds of draw calls.
  const scales = [];
  for (let row = 0; row < 8; row++)
    for (let j = 0; j < 12; j++) {
      const a = ((j + (row % 2) * 0.5) * Math.PI) / 6,
        y = 1.85 + row * 0.42,
        r = 0.72 - row * 0.024;
      const shape = new THREE.SphereGeometry(0.19, 6, 4);
      shape.scale(1, 1, 0.25);
      shape.rotateY(a);
      shape.translate(Math.sin(a) * r, y, Math.cos(a) * r);
      scales.push(shape);
    }
  const scaleGeo = mergeGeometries(scales);
  scales.forEach((s) => s.dispose());
  g.add(new THREE.Mesh(scaleGeo, scaleMat));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), stone);
  head.scale.set(1, 0.75, 1.1);
  head.position.set(0, 5.95, -0.35);
  g.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 8), stone);
  snout.scale.set(0.9, 0.55, 1.5);
  snout.position.set(0, 5.8, -1);
  g.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.7), stone);
  jaw.position.set(0, 5.45, -1.08);
  g.add(jaw);
  const eyesMat = w.mat({ color: 0x343a38, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyesMat);
    eye.position.set(side * 0.61, 6.12, -0.63);
    g.add(eye);
    const hornCurve = new THREE.CatmullRomCurve3(
      [
        [side * 0.44, 6.35, -0.1],
        [side * 0.6, 6.95, 0.1],
        [side * 0.38, 7.4, 0.45],
      ].map((p) => new THREE.Vector3(...p)),
    );
    g.add(new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.075, 6), stone));
    const whisker = new THREE.CatmullRomCurve3(
      [
        [side * 0.3, 5.8, -1.35],
        [side * 0.75, 5.65, -1.3],
        [side * 0.9, 5.35, -0.8],
      ].map((p) => new THREE.Vector3(...p)),
    );
    g.add(new THREE.Mesh(new THREE.TubeGeometry(whisker, 12, 0.05, 6), stone));
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.7, 3), stone);
    fin.position.set(side * 0.9, 2.65, 0.3);
    fin.rotation.z = side * 0.75;
    g.add(fin);
  }
  const waterCurve = new THREE.CatmullRomCurve3(
    [
      [0, 5.6, -1.42],
      [0, 5.05, -2.3],
      [0, 3.8, -3.3],
      [0, 1.1, -4.35],
      [0, -1.7, -4.9],
    ].map((p) => new THREE.Vector3(...p)),
  );
  const water = new THREE.Mesh(
    new THREE.TubeGeometry(waterCurve, 24, 0.055, 6),
    new THREE.MeshBasicMaterial({ color: 0xb7d9e4, transparent: true, opacity: 0.36, depthWrite: false }),
  );
  g.add(water);
  const s = w.level.statue;
  g.position.set(s.x, w.level.heightAt(s.x, s.z), s.z);
  g.rotation.y = Math.PI / 2;
  w.add(g);
}

// ---------- Han River towers (outside the walkable box; seen from the banks) ----------
const ring = (points) => {
  const p = points.at(-1)[0] === points[0][0] && points.at(-1)[1] === points[0][1] ? points.slice(0, -1) : points;
  // Positive shoelace area in (x, z): (dz, -dx) is then the outward normal.
  let area = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area > 0 ? p : [...p].reverse();
};
const centroid = (p) => p.reduce((c, q) => [c[0] + q[0] / p.length, c[1] + q[1] / p.length], [0, 0]);
// Wall band between two rings (same vertex count); uv u runs along the perimeter.
function band(builder, lower, upper, y0, y1, uScale = 12, vScale = 12, v0 = 0) {
  let u = 0;
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length,
      a = lower[i],
      b = lower[j],
      c = upper[j],
      d = upper[i],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [b[1] - a[1], 0, -(b[0] - a[0])].map((v) => v / (len || 1));
    builder.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], n, [
      [u / uScale, v0 + y0 / vScale],
      [(u + len) / uScale, v0 + y0 / vScale],
      [(u + len) / uScale, v0 + y1 / vScale],
      [u / uScale, v0 + y1 / vScale],
    ]);
    u += len;
  }
}
function cap(builder, points, y) {
  const tris = THREE.ShapeUtils.triangulateShape(points.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const t of tris) {
    const i = builder.pos.length / 3;
    for (const k of t) {
      builder.pos.push(points[k][0], y, points[k][1]);
      builder.nor.push(0, 1, 0);
      builder.uv.push(points[k][0] / 6, points[k][1] / 6);
    }
    builder.idx.push(i, i + 2, i + 1);
  }
}
function buildHanTowers(w, parent) {
  const low = w.quality === 'low';
  // Administrative Centre: OSM podium outline and tower part, true heights.
  const podium = ADMIN_CENTRE.podiumPoints,
    towerPart = ADMIN_CENTRE.towerPoints;
  if (podium && towerPart) {
    const g = new THREE.Group();
    g.name = 'Trung tâm Hành chính TP Đà Nẵng';
    parent.add(g);
    const pr = ring(podium),
      base = new GeoBuilder(),
      baseTop = new GeoBuilder();
    band(base, pr, pr, 0, ADMIN_CENTRE.podiumHeight, 20, 40);
    cap(baseTop, pr, ADMIN_CENTRE.podiumHeight);
    const lit = skylineTexture();
    g.add(new THREE.Mesh(base.build(), new THREE.MeshBasicMaterial({ map: lit, color: 0xb8c4d6, side: THREE.DoubleSide })));
    g.add(new THREE.Mesh(baseTop.build(), w.mat({ color: 0x5c615f, roughness: 0.9, side: THREE.DoubleSide })));
    // One continuous glass loft, as in photos: slight bulge low down, then a
    // long taper to a rounded point that leans a little north (photo from the
    // river, north on the right). Plan = OSM building:part; profile estimated.
    const tr = ring(towerPart),
      [cx, cz] = centroid(tr);
    const y0 = ADMIN_CENTRE.podiumHeight,
      H = ADMIN_CENTRE.height,
      radius = Math.max(...tr.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    // Widest ~42 % up; ~73 % width at 80 %, ~43 % at 92 %, pointed tip (photo).
    const profile = (t) => (t < 0.42 ? 0.9 + 0.1 * Math.sin((t / 0.42) * (Math.PI / 2)) : Math.max(0, 1 - ((t - 0.42) / 0.58) ** 2.4) ** 0.7);
    const lean = (t) => radius * 0.22 * Math.max(0, (t - 0.42) / 0.58) ** 2;
    const rings = [],
      steps = low ? 24 : 44;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps,
        y = y0 + (H - y0) * t,
        sc = Math.max(0.015, profile(t));
      rings.push({ y, points: tr.map(([x, z]) => [cx + (x - cx) * sc, cz + (z - cz) * sc - lean(t)]) });
    }
    const shell = new GeoBuilder(),
      perimeter = tr.reduce((s, p, i) => s + Math.hypot(tr[(i + 1) % tr.length][0] - p[0], tr[(i + 1) % tr.length][1] - p[1]), 0),
      storey = (H - y0) / ADMIN_CENTRE.storeys;
    for (let k = 1; k < rings.length; k++) {
      const A = rings[k - 1],
        B = rings[k];
      let u = 0;
      for (let i = 0; i < tr.length; i++) {
        const j = (i + 1) % tr.length,
          len = Math.hypot(tr[j][0] - tr[i][0], tr[j][1] - tr[i][1]);
        const n = [tr[j][1] - tr[i][1], 0, -(tr[j][0] - tr[i][0])].map((v) => v / (len || 1));
        shell.quad([A.points[i][0], A.y, A.points[i][1]], [A.points[j][0], A.y, A.points[j][1]], [B.points[j][0], B.y, B.points[j][1]], [B.points[i][0], B.y, B.points[i][1]], n, [
          [u / perimeter, A.y / (storey * 8)],
          [(u + len) / perimeter, A.y / (storey * 8)],
          [(u + len) / perimeter, B.y / (storey * 8)],
          [u / perimeter, B.y / (storey * 8)],
        ]);
        u += len;
      }
    }
    g.add(new THREE.Mesh(shell.build(), new THREE.MeshBasicMaterial({ map: adminGlassTexture(), color: 0xb4c2d4, side: THREE.DoubleSide })));
    g.userData = { osm: [ADMIN_CENTRE.podium, ADMIN_CENTRE.tower], height: ADMIN_CENTRE.height, center: [cx, cz] };
  }
  buildNovotel(w, parent);
  // M Landmark: one centered star on the broad south facade; red LEDs on all other sides.
  const outline = FLAG_TOWER.points;
  if (outline) {
    const g = new THREE.Group();
    g.name = 'M Landmark / Courtyard Danang Han River';
    parent.add(g);
    const r = ring(outline),
      box = bounds(r),
      H = FLAG_TOWER.height;
    // Owner's photo: LED field from above the podium to under a white-lit
    // crown; one shared star projection across the broad south face, with
    // UV height referenced to the full 150 m tower so its centre is at 75 m.
    // Podium (10 m) and crown band (4 m) are estimated from the owner photo.
    const led0 = 10,
      led1 = H - 4;
    const flagFaces = new GeoBuilder(),
      washFaces = new GeoBuilder(),
      crownFaces = new GeoBuilder(),
      roof = new GeoBuilder();
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.3) continue;
      const nx = (b[1] - a[1]) / len,
        nz = -(b[0] - a[0]) / len;
      const n = [nx, 0, nz];
      const wall = (builder, y0, y1, uv) => builder.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, uv);
      const lit = (y0, y1) => [
        [0, y0 / 40],
        [len / 20, y0 / 40],
        [len / 20, y1 / 40],
        [0, y1 / 40],
      ];
      wall(washFaces, 0, led0, lit(0, led0));
      wall(crownFaces, led1, H, lit(led1, H));
      if (nz > 0.7) {
        const u = (p) => (p[0] - box.x0) / (box.x1 - box.x0);
        wall(flagFaces, led0, led1, [
          [u(a), led0/H],
          [u(b), led0/H],
          [u(b), led1/H],
          [u(a), led1/H],
        ]);
      } else wall(washFaces, led0, led1, [[0,led0/H],[1,led0/H],[1,led1/H],[0,led1/H]]);
    }
    cap(roof, r, H);
    const flagMat = new THREE.MeshBasicMaterial({ map: landmarkFlagTexture(), color: 0xd8d8d8, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagFaces.build(), flagMat);
    flag.name='M Landmark flagFront';
    g.add(flag);
    const red=new THREE.Mesh(washFaces.build(),new THREE.MeshBasicMaterial({map:landmarkFlagTexture(false),color:0xd8d8d8,side:THREE.DoubleSide}));red.name='M Landmark flagRed';g.add(red);
    const crownMesh=new THREE.Mesh(crownFaces.build(),new THREE.MeshBasicMaterial({color:0xe9eef2,side:THREE.DoubleSide}));crownMesh.name='M Landmark flagCrown';g.add(crownMesh);
    roof.box((box.x0+box.x1)/2-17,H,(box.z0+box.z1)/2-6,(box.x0+box.x1)/2+17,H+4,(box.z0+box.z1)/2+6);
    const roofMesh=new THREE.Mesh(roof.build(),w.mat({color:0x3d4247,roughness:0.8,side:THREE.DoubleSide}));roofMesh.name='M Landmark flagRoof';g.add(roofMesh);
    // LED crown outline along the roof edge.
    const crown = new Parts();
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length];
      crown.beam([a[0], H + 0.4, a[1]], [b[0], H + 0.4, b[1]], 0.45, 0.45);
    }
    crown.add(g, new THREE.MeshBasicMaterial({ color: 0xf4f6f8 }));
    g.userData = { osm: FLAG_TOWER.id, height: H, center: [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2] };
  }
}

// Novotel: glazed podium, cream slab with balcony grid and a central glass
// strip (owner's photo), rooftop frame with a lit sign band up to the OSM 166 m.
function buildNovotel(w, parent) {
  const podium = NOVOTEL.podiumPoints,
    tower = NOVOTEL.towerPoints;
  if (!podium || !tower) return;
  const g = new THREE.Group();
  g.name = 'Novotel Danang Premier Han River';
  parent.add(g);
  const pr = ring(podium),
    tr = ring(tower),
    y0 = NOVOTEL.podiumHeight,
    H = NOVOTEL.height;
  const base = new GeoBuilder(),
    body = new GeoBuilder(),
    tops = new GeoBuilder();
  band(base, pr, pr, 0, y0, 20, 40);
  cap(tops, pr, y0);
  band(body, tr, tr, y0, H, 24, 24);
  cap(tops, tr, H);
  g.add(new THREE.Mesh(base.build(), new THREE.MeshBasicMaterial({ map: skylineTexture(), color: 0xc8d2dc, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(body.build(), new THREE.MeshBasicMaterial({ map: hotelGridTexture(), color: 0xc9c1ad, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(tops.build(), w.mat({ color: 0x4a4d50, roughness: 0.9, side: THREE.DoubleSide })));
  // Rooftop frame: posts round the roof edge and a light sign band.
  const frame = new Parts(),
    sign = new Parts();
  for (let i = 0; i < tr.length; i++) {
    const a = tr[i],
      b = tr[(i + 1) % tr.length],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < len; d += 4) {
      const x = a[0] + ((b[0] - a[0]) * d) / len,
        z = a[1] + ((b[1] - a[1]) * d) / len;
      frame.beam([x, H, z], [x, NOVOTEL.crownTop - 0.25, z], 0.35, 0.35);
    }
    frame.beam([a[0], NOVOTEL.crownTop - 0.25, a[1]], [b[0], NOVOTEL.crownTop - 0.25, b[1]], 0.5, 0.5);
    sign.beam([a[0], H + 2.5, a[1]], [b[0], H + 2.5, b[1]], 1.6, 0.3);
  }
  frame.add(g, w.mat({ color: 0xd8d3c6, roughness: 0.6, emissive: 0x3a3833, emissiveIntensity: 0.4 }));
  sign.add(g, new THREE.MeshBasicMaterial({ color: 0xdfe8f2 }));
  g.userData = { osm: [NOVOTEL.podium, NOVOTEL.tower], height: H, crownTop: NOVOTEL.crownTop, center: centroid(tr) };
}
