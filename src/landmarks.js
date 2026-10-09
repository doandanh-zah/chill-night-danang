import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { APEC, APEC_BOUNDS, APEC_CENTER, APEC_SUPPORTS, MUSEUM, MUSEUM_ROOMS, ADMIN_CENTRE, FLAG_TOWER } from './landmark-data.js';
import { GeoBuilder } from './world.js';
import { cornTowerTexture, ledFlagTexture, skylineTexture } from './textures.js';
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
    // Shaft to 140 m, then a steel-and-glass crown tapering to 166.8 m
    // ("lighthouse" form per press descriptions; taper steps are estimated).
    const tr = ring(towerPart),
      [cx, cz] = centroid(tr),
      scaled = (k) => tr.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
    const shaft = new GeoBuilder(),
      crown = new GeoBuilder(),
      roof = new GeoBuilder();
    const shaftTop = 140;
    band(shaft, tr, tr, ADMIN_CENTRE.podiumHeight, shaftTop, 14, 14);
    const steps = [
      [shaftTop, 1],
      [147, 0.93],
      [154, 0.78],
      [160, 0.58],
      [164.5, 0.34],
      [ADMIN_CENTRE.height, 0.06],
    ];
    for (let i = 1; i < steps.length; i++) band(crown, scaled(steps[i - 1][1]), scaled(steps[i][1]), steps[i - 1][0], steps[i][0], 8, 6);
    cap(roof, scaled(steps.at(-1)[1]), ADMIN_CENTRE.height);
    const kernels = cornTowerTexture();
    g.add(new THREE.Mesh(shaft.build(), new THREE.MeshBasicMaterial({ map: kernels, color: 0xc9d0dc, side: THREE.DoubleSide })));
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c8, metalness: 0.7, roughness: 0.25, emissive: 0x6d93c2, emissiveIntensity: 0.55, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(crown.build(), crownMat));
    g.add(new THREE.Mesh(roof.build(), crownMat));
    // Vertical mullion ribs give the glazed shaft its banded silhouette.
    if (!low) {
      const ribs = new Parts();
      for (let i = 0; i < tr.length; i += 2) {
        const [x, z] = tr[i];
        ribs.beam([x, ADMIN_CENTRE.podiumHeight, z], [x, shaftTop, z], 0.35, 0.35);
      }
      ribs.add(g, w.mat({ color: 0xd9dde0, metalness: 0.5, roughness: 0.4, emissive: 0x30363c, emissiveIntensity: 0.4 }));
    }
    g.userData = { osm: [ADMIN_CENTRE.podium, ADMIN_CENTRE.tower], height: ADMIN_CENTRE.height, center: [cx, cz] };
  }
  // Courtyard by Marriott: LED body, flag on the faces seen from the Dragon Bridge.
  const outline = FLAG_TOWER.points;
  if (outline) {
    const g = new THREE.Group();
    g.name = 'Courtyard by Marriott Danang Han River';
    parent.add(g);
    const r = ring(outline),
      box = bounds(r),
      H = FLAG_TOWER.height;
    const flagFaces = new GeoBuilder(),
      washFaces = new GeoBuilder(),
      roof = new GeoBuilder();
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.3) continue;
      const nx = (b[1] - a[1]) / len,
        nz = -(b[0] - a[0]) / len;
      const n = [nx, 0, nz];
      // South (+z) faces show the flag across the whole facade width;
      // the narrow east face continues it. Exact faces are unverified.
      const south = nz > 0.7,
        east = nx > 0.7;
      if (south || east) {
        const span = south ? [box.x0, box.x1, 0] : [box.z0, box.z1, 1];
        const u = (p) => (p[span[2]] - span[0]) / (span[1] - span[0]);
        const ua = south ? u(a) : 1 - u(a),
          ub = south ? u(b) : 1 - u(b);
        flagFaces.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], n, [
          [ua, 0.02],
          [ub, 0.02],
          [ub, 1],
          [ua, 1],
        ]);
      } else
        washFaces.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], n, [
          [0, 0],
          [len / 20, 0],
          [len / 20, H / 40],
          [0, H / 40],
        ]);
    }
    cap(roof, r, H);
    const flagMat = new THREE.MeshBasicMaterial({ map: ledFlagTexture(), color: 0xd9d9d9, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagFaces.build(), flagMat);
    // Slow LED breathing; no per-frame texture upload.
    flag.onBeforeRender = () => flagMat.color.setScalar(0.78 + 0.07 * Math.sin(performance.now() / 1600));
    g.add(flag);
    g.add(new THREE.Mesh(washFaces.build(), new THREE.MeshBasicMaterial({ map: skylineTexture(), color: 0xe7d6b0, side: THREE.DoubleSide })));
    g.add(new THREE.Mesh(roof.build(), w.mat({ color: 0x3d4247, roughness: 0.8, side: THREE.DoubleSide })));
    // LED crown outline along the roof edge.
    const crown = new Parts();
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length];
      crown.beam([a[0], H + 0.4, a[1]], [b[0], H + 0.4, b[1]], 0.45, 0.45);
    }
    crown.add(g, new THREE.MeshBasicMaterial({ color: 0xffe6a8 }));
    g.userData = { osm: FLAG_TOWER.id, height: H, center: [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2] };
  }
}
