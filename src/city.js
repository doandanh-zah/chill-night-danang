import * as THREE from 'three';
import { CITY, DRAGON_AXIS, bounds, roadDistance, inside } from './geography.js';
import { GeoBuilder } from './world.js';
import { mulberry32 } from './rng.js';
import { skylineTexture, landmarkFlagTexture } from './textures.js';
import { FRONTAGES, SIGN_NAMES, SIGN_COLUMNS, SIGN_ROWS } from './frontages.js';
import { APEC } from './landmark-data.js';
import { STREET_DETAILS } from './street-layout.js';

const shapeOf = (points) => new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
export function polygonGeometry(points, holes = []) {
  const s = shapeOf(points);
  s.holes = holes.map((p) => new THREE.Path(p.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3, p.getZ(i) / 3);
  return g;
}
function strip(builder, a, b, width, yA, yB, uvScale = 5, color) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const nx = ((-dz / len) * width) / 2,
    nz = ((dx / len) * width) / 2;
  builder.quad(
    [a[0] + nx, yA, a[1] + nz],
    [b[0] + nx, yB, b[1] + nz],
    [b[0] - nx, yB, b[1] - nz],
    [a[0] - nx, yA, a[1] - nz],
    [0, 1, 0],
    [
      [0, 0],
      [len / uvScale, 0],
      [len / uvScale, width / uvScale],
      [0, width / uvScale],
    ],
    color,
  );
}
const foot = (r) => ['footway', 'pedestrian', 'path', 'steps', 'cycleway'].includes(r.kind);
export function buildCityGround(w) {
  const t = w.tex,
    L = w.level;
  // Exact river outline cut out of land; river is lower than the quays.
  const land = polygonGeometry(
    [
      [-4500, -5500],
      [5000, -5500],
      [5000, 14500],
      [-4500, 14500],
    ],
    CITY.waters.map((p) => p.points),
  );
  w.add(new THREE.Mesh(land, w.mat({ map: t.concrete_color, color: 0x535450, roughness: 1 }))).position.y = -0.04;
  const islandMat = w.mat({ map: t.concrete_color, color: 0x535450, roughness: 1 });
  for (const water of CITY.waters)
    for (const island of water.holes || []) w.add(new THREE.Mesh(polygonGeometry(island), islandMat)).position.y = -0.04;
  const parkMat = w.mat({ color: 0x26372a, roughness: 1 });
  for (const p of CITY.parks) w.add(new THREE.Mesh(polygonGeometry(p.points), parkMat)).position.y = 0.015;
  const road = new GeoBuilder(),
    sidewalk = new GeoBuilder(),
    markings = new GeoBuilder(),
    kerb = new GeoBuilder();
  for (const r of CITY.roads) {
    if (r.bridge) continue;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      // OSM footpaths remain paths; each carriageway gets its own widths.
      strip(sidewalk, a, b, r.width + (foot(r) ? 0 : 6), 0.1, 0.1, 2.2);
      if (foot(r)) continue;
      strip(road, a, b, r.width, 0.115, 0.115);
      const nx = -(b[1] - a[1]) / len,
        nz = (b[0] - a[0]) / len;
      for (const sign of [-1, 1]) {
        const d = (r.width / 2 + 0.12) * sign;
        strip(kerb, [a[0] + nx * d, a[1] + nz * d], [b[0] + nx * d, b[1] + nz * d], 0.18, 0.17, 0.17);
      }
      if (r.width >= 8) {
        for (let d = 2; d < len - 1; d += 9) {
          const dx = (b[0] - a[0]) / len,
            dz = (b[1] - a[1]) / len;
          strip(
            markings,
            [a[0] + dx * d, a[1] + dz * d],
            [a[0] + dx * Math.min(len, d + 3), a[1] + dz * Math.min(len, d + 3)],
            0.13,
            0.125,
            0.125,
          );
        }
      }
    }
  }
  w.add(
    new THREE.Mesh(
      sidewalk.build(),
      w.mat({ map: t.paving_color, normalMap: t.paving_normal, roughnessMap: t.paving_rough, color: 0xaaa39a, roughness: 1 }),
    ),
  );
  // Night-damp asphalt: the roughness map lets lamps and torches pick out a sheen.
  w.add(new THREE.Mesh(road.build(), w.mat({ map: t.road_color, normalMap: t.road_normal, roughnessMap: t.road_rough, color: 0x72767c, roughness: 0.82 })));
  w.add(new THREE.Mesh(kerb.build(), w.mat({ color: 0xaaa9a0, roughness: 0.9 })));
  w.addTiled(new THREE.Mesh(markings.build(), w.mat({ color: 0xd3cfb7, roughness: 0.9 })), 450);
  // Ramps follow the same profile as collision/players, and meet the street.
  const f = L.frame,
    ramps = new GeoBuilder(),
    edges = new GeoBuilder(),
    lines = new GeoBuilder();
  for (const [start, end] of [
    [f.start - f.rampWest, f.start],
    [f.end, f.end + f.rampEast],
  ]) {
    for (let s = start; s < end; s += 4) {
      const e = Math.min(end, s + 4),
        a = f.world(s),
        b = f.world(e),
        ya = f.heightAt(a.x, a.z),
        yb = f.heightAt(b.x, b.z);
      strip(ramps, [a.x, a.z], [b.x, b.z], 38, ya, yb);
      for (const d of [-18.5, 18.5]) {
        const ap = f.world(s, d),
          bp = f.world(e, d);
        strip(edges, [ap.x, ap.z], [bp.x, bp.z], 0.5, ya + 0.35, yb + 0.35);
      }
      for (const d of [-5.2, -10.5, 5.2, 10.5])
        if (Math.floor((s - start) / 4) % 3 !== 2) {
          const ap = f.world(s, d),
            bp = f.world(e, d);
          strip(lines, [ap.x, ap.z], [bp.x, bp.z], 0.14, ya + 0.02, yb + 0.02);
        }
    }
  }
  w.add(new THREE.Mesh(ramps.build(), w.mat({ map: t.road_color, color: 0x73767c, side: THREE.DoubleSide })));
  w.add(new THREE.Mesh(edges.build(), w.mat({ color: 0xc1bdac })));
  w.add(new THREE.Mesh(lines.build(), w.mat({ color: 0xd8d1ba })));
  // Visible perimeter: construction fencing, distinct from real buildings.
  const fence = new GeoBuilder();
  const landAt = (x, z) => !CITY.waters.some((w) => inside(x, z, w.points) && !(w.holes || []).some((h) => inside(x, z, h)));
  // Keep the river corridor visually continuous beyond the playable boundary.
  for (const z of [7, L.size.z - 8])
    for (let x = 7; x < L.size.x - 7; x += 4) {
      if (landAt(x + 2, z)) fence.box(x, 0, z, Math.min(x + 4, L.size.x - 7), 1.3, z + 1, 'zZY');
    }
  for (const x of [7, L.size.x - 8])
    for (let z = 8; z < L.size.z - 8; z += 4) {
      if (landAt(x, z + 2)) fence.box(x, 0, z, x + 1, 1.3, Math.min(z + 4, L.size.z - 8), 'xXY');
    }
  // The ground under the raised east end of the Dragon Bridge is fenced off,
  // matching the solid sides in level.js (no walking under, then up, the deck).
  for (let s = f.start - f.rampWest; s < f.end + f.rampEast; s += 2)
    for (const side of [-1, 1]) {
      const d = side * (f.halfW + 0.3),
        a = f.world(s, d),
        b = f.world(s + 2, d);
      const ha = f.heightAt(f.world(s).x, f.world(s).z),
        hb = f.heightAt(f.world(s + 2).x, f.world(s + 2).z);
      if (Math.max(ha, hb) < 0.45 || (!landAt(a.x, a.z) && !landAt(b.x, b.z))) continue;
      // Low on the ramp it is the embankment's side; higher up a 1.4 m fence.
      const ya = Math.min(1.4, ha),
        yb = Math.min(1.4, hb);
      const n = [-(b.z - a.z) / 2, 0, (b.x - a.x) / 2];
      const uv = [
        [0, 0],
        [0.5, 0],
        [0.5, yb / 4],
        [0, ya / 4],
      ];
      fence.quad([a.x, 0, a.z], [b.x, 0, b.z], [b.x, yb, b.z], [a.x, ya, a.z], n, uv);
      fence.quad([b.x, 0, b.z], [a.x, 0, a.z], [a.x, ya, a.z], [b.x, yb, b.z], [-n[0], 0, -n[2]], uv);
    }
  w.addTiled(new THREE.Mesh(fence.build(), w.mat({ map: t.steel_color, color: 0x555d5a, roughness: 0.85 })), 700);
  buildStreetNames(w);
  buildStreetDetails(w);
}

// Facades use their real outlines. Untagged heights are explicitly estimates.
// Merge geometry in 200 m chunks so frustum/distance culling still works.
export function buildCityBuildings(w) {
  const chunks = new Map(),
    t = w.tex;
  const skyline = skylineTexture();
  const wallMat = w.mat({
    map: t.plaster_color,
    normalMap: t.plaster_normal,
    vertexColors: true,
    roughness: 0.87,
    side: THREE.DoubleSide,
  });
  // Windows, shutters, signs and trim sit 2–4 cm off the wall: far away that is
  // below depth precision and they flickered through the plaster (z-fighting).
  // A depth bias keeps every façade layer in front of its wall at any distance.
  const decal = (m, k = 1) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1 * k, polygonOffsetUnits: -2 * k });
  const winMat = decal(w.mat({ map: t.window, roughness: 0.28, metalness: 0.25, side: THREE.DoubleSide }));
  const litMat = decal(new THREE.MeshBasicMaterial({ map: skyline, color: 0xa7b5ca, side: THREE.DoubleSide }));
  // M Landmark / Courtyard at 58 Bạch Đằng, beside the west end of Han Bridge.
  // Self-lit facade colours keep the flag readable regardless of light direction.
  const flagRedMat = decal(new THREE.MeshBasicMaterial({ map: landmarkFlagTexture(false), color: 0xd8d8d8, side: THREE.DoubleSide }), 3);
  const flagFrontMat = decal(new THREE.MeshBasicMaterial({ map: landmarkFlagTexture(), color: 0xd8d8d8, side: THREE.DoubleSide }), 3);
  const flagCrownMat = new THREE.MeshBasicMaterial({ color: 0xdde8f3, side: THREE.DoubleSide });
  const flagRoofMat = w.mat({ color: 0x343b43, roughness: 0.8 });
  const shutterMat = decal(w.mat({ map: t.shutter, roughness: 0.65, side: THREE.DoubleSide }));
  const signMat = decal(w.mat({ map: t.sign, roughness: 0.7, side: THREE.DoubleSide }), 2);
  const roofMat = w.mat({ color: 0x555852, roughness: 1, side: THREE.DoubleSide });
  const metalMat = decal(w.mat({ color: 0x7f8584, metalness: 0.65, roughness: 0.5, side: THREE.DoubleSide }), 2);
  const awningMat = decal(w.mat({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 2);
  const palette = [0xc5bca5, 0xcbd4ce, 0xb7b7ae, 0xa6bac4, 0xc1a69e, 0xcec9b9];
  w.cityChunks = [];
  w.facadeDetailCounts = { decorated: 0, grilles: 0, roofUtilities: 0 };
  const hash = (s) => {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  // Party walls: an edge two outlines share is inside the block, and drawing
  // it twice in different colours flickered. Skip both copies.
  const edgeKey = (a, b) => {
    const ka = `${Math.round(a[0] * 10)},${Math.round(a[1] * 10)}`,
      kb = `${Math.round(b[0] * 10)},${Math.round(b[1] * 10)}`;
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  const edgeUse = new Map();
  for (const building of CITY.buildings) {
    if (building.id === APEC.id) continue;
    const p = building.points.slice(0, -1);
    for (let i = 0; i < p.length; i++) {
      const k = edgeKey(p[i], p[(i + 1) % p.length]);
      edgeUse.set(k, (edgeUse.get(k) || 0) + 1);
    }
  }
  for (const building of CITY.buildings) {
    if (building.id === APEC.id) continue;
    const p = building.points.slice(0, -1);
    if (p.length < 3) continue;
    const b = bounds(p),
      cx = (b.x0 + b.x1) / 2,
      cz = (b.z0 + b.z1) / 2,
      key = `${Math.floor(cx / 200)},${Math.floor(cz / 200)}`;
    let chunk = chunks.get(key);
    if (!chunk)
      chunks.set(
        key,
        (chunk = {
          cx: Math.floor(cx / 200) * 200 + 100,
          cz: Math.floor(cz / 200) * 200 + 100,
          walls: new GeoBuilder(true),
          windows: new GeoBuilder(),
          lit: new GeoBuilder(),
          flagRed: new GeoBuilder(),
          flagFront: new GeoBuilder(),
          flagCrown: new GeoBuilder(),
          flagRoof: new GeoBuilder(),
          shutters: new GeoBuilder(),
          signs: new GeoBuilder(),
          metal: new GeoBuilder(),
          awnings: new GeoBuilder(true),
          roof: new GeoBuilder(),
          fineMetal: new GeoBuilder(),
        }),
      );
    const bLandmarkWidth = b.x1 - b.x0, bLandmarkDepth = b.z1 - b.z0;
    if (building.id === 'way/754677605') chunk.flagRoof.box(cx - 17, 150, cz - 6, cx + 17, 154, cz + 6);
    const frontage = FRONTAGES.get(building.id);
    const seed = hash(building.id),
      rng = mulberry32(seed);
    const hotel = /hotel|khách sạn|Vanda/i.test(building.name),
      church = /Nhà thờ Chính tòa/.test(building.name);
    const h = building.height || (church ? 22 : hotel ? 35 : 9.9 + (seed % 4) * 3.3),
      floors = Math.max(1, Math.floor(h / 3.3));
    const col = new THREE.Color(church ? 0xd9919b : palette[seed % palette.length]);
    const near = cx > 0 && cz > 0 && cx < w.level.size.x && cz < w.level.size.z;
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.2 || edgeUse.get(edgeKey(a, b)) > 1) continue;
      const dx = (b[0] - a[0]) / len,
        dz = (b[1] - a[1]) / len,
        n = [-dz, 0, dx];
      const mx = (a[0] + b[0]) / 2,
        mz = (a[1] + b[1]) / 2;
      if (inside(mx + n[0] * 0.1, mz + n[2] * 0.1, p)) {
        n[0] *= -1;
        n[2] *= -1;
      }
      // Street-level grime/contact shadow: the bottom 1.4 m darkens toward the
      // pavement, which grounds the boxes. Nearby low-rises get a roof parapet
      // and a concrete ledge at each floor line, so façades read with depth.
      const detailed = near && h <= 45;
      const top = detailed ? h + 0.8 : h,
        base = Math.min(1.4, h),
        foot = col.clone().multiplyScalar(0.5);
      chunk.walls.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], base, b[1]], [a[0], base, a[1]], n, [
        [0, 0],
        [len / 3, 0],
        [len / 3, base / 3],
        [0, base / 3],
      ], [foot, foot, col, col]);
      chunk.walls.quad(
        [a[0], base, a[1]],
        [b[0], base, b[1]],
        [b[0], top, b[1]],
        [a[0], top, a[1]],
        n,
        [
          [0, base / 3],
          [len / 3, base / 3],
          [len / 3, top / 3],
          [0, top / 3],
        ],
        col,
      );
      if (detailed) {
        const inner = col.clone().multiplyScalar(0.72),
          ix = -n[0] * 0.2,
          iz = -n[2] * 0.2;
        chunk.walls.quad([b[0] + ix, h, b[1] + iz], [a[0] + ix, h, a[1] + iz], [a[0] + ix, top, a[1] + iz], [b[0] + ix, top, b[1] + iz], [-n[0], 0, -n[2]], [
          [0, 0],
          [len / 3, 0],
          [len / 3, 0.27],
          [0, 0.27],
        ], inner);
        chunk.walls.quad([a[0], top, a[1]], [b[0], top, b[1]], [b[0] + ix, top, b[1] + iz], [a[0] + ix, top, a[1] + iz], [0, 1, 0], [
          [0, 0],
          [len / 3, 0],
          [len / 3, 0.07],
          [0, 0.07],
        ], col);
        const ledge = col.clone().multiplyScalar(0.86),
          under = col.clone().multiplyScalar(0.55),
          o = 0.12;
        for (let floor = 1; floor < floors; floor++) {
          // The shop sign hangs across the first floor line of a named frontage.
          if (floor === 1 && i === frontage.edge && frontage.name) continue;
          const y = floor * 3.3;
          const at = (u, yy, out) => [a[0] + dx * u + n[0] * out, yy, a[1] + dz * u + n[2] * out];
          chunk.awnings.quad(at(0, y - 0.07, o), at(len, y - 0.07, o), at(len, y + 0.09, o), at(0, y + 0.09, o), n, [[0, 0], [1, 0], [1, 1], [0, 1]], ledge);
          chunk.awnings.quad(at(0, y + 0.09, o), at(len, y + 0.09, o), at(len, y + 0.09, 0), at(0, y + 0.09, 0), [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], ledge);
          chunk.awnings.quad(at(0, y - 0.07, 0), at(len, y - 0.07, 0), at(len, y - 0.07, o), at(0, y - 0.07, o), [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], under);
        }
      }
      const quad = (g, u0, u1, y0, y1, uv, out = 0.025) =>
        g.quad(
          [a[0] + dx * u0 + n[0] * out, y0, a[1] + dz * u0 + n[2] * out],
          [a[0] + dx * u1 + n[0] * out, y0, a[1] + dz * u1 + n[2] * out],
          [a[0] + dx * u1 + n[0] * out, y1, a[1] + dz * u1 + n[2] * out],
          [a[0] + dx * u0 + n[0] * out, y1, a[1] + dz * u0 + n[2] * out],
          n,
          uv,
        );
      if (building.id === 'way/754677605') {
        // The broad south-facing front overlooks Han Bridge. OSM divides it
        // into two edges: shared UV projection keeps one star across both.
        const centerAlong = (cx - a[0]) * dx + (cz - a[1]) * dz;
        const faceWidth = Math.abs(dx) > 0.8 ? bLandmarkWidth : bLandmarkDepth;
        const uv = (u, y) => [0.5 + (u - centerAlong) / faceWidth, 0.5 + (y - h / 2) / (h - 14)];
        const field = n[2] > 0.8 && len > 30 ? chunk.flagFront : chunk.flagRed;
        quad(field, 0, len, 10, h - 4, [uv(0, 10), uv(len, 10), uv(len, h - 4), uv(0, h - 4)], 0.08);
        quad(chunk.flagCrown, 0, len, h - 4, h - 2.7, [[0, 0], [1, 0], [1, 1], [0, 1]], 0.09);
      } else if (h > 45 || !near) {
        // One tiled window surface per wall, not thousands of separate windows.
        quad(chunk.lit, 0.6, len - 0.6, 3.4, h - 0.4, [
          [0, 0],
          [len / 20, 0],
          [len / 20, h / 40],
          [0, h / 40],
        ]);
      } else {
        const count = Math.max(1, Math.floor(len / 3.5)),
          spacing = len / count;
        for (let floor = 1; floor < floors; floor++)
          for (let j = 0; j < count; j++) {
            const u = (j + 0.5) * spacing,
              v = (seed + j + floor) % 4,
              ux = (v % 2) / 2,
              vy = Math.floor(v / 2) / 2;
            quad(chunk.windows, Math.max(0.3, u - 0.85), Math.min(len - 0.3, u + 0.85), floor * 3.3 + 0.65, floor * 3.3 + 2.45, [
              [ux, vy],
              [ux + 0.5, vy],
              [ux + 0.5, vy + 0.5],
              [ux, vy + 0.5],
            ]);
          }
        if (i === frontage.edge && len >= 3) {
          // Named businesses have shutters; homes keep a door and ground windows.
          if (frontage.name) {
            quad(chunk.shutters, 0.2, Math.min(len - 0.2, 5.5), 0.13, 2.7, [
              [0, 0],
              [1, 0],
              [1, 0.25],
              [0, 0.25],
            ]);
          } else {
            const u = Math.min(len / 2, 2);
            quad(chunk.windows, u - 0.6, u + 0.6, 0.13, 2.6, [
              [0, 0],
              [0.5, 0],
              [0.5, 0.5],
              [0, 0.5],
            ]);
          }
        }
        // Da Nang tube-house vocabulary: painted portals, party-wall seams,
        // tide marks and security grilles. Decoration follows OSM facade edges;
        // nothing at walking height projects more than 4 cm into the street.
        if (near && i === frontage.edge && len > 2.8 && len < 34) {
          w.facadeDetailCounts.decorated++;
          const style = seed % 5;
          const trim = col.clone().multiplyScalar(style === 0 ? 0.63 : 1.13);
          const faceColor = (u0,u1,y0,y1,color,out=0.035) => chunk.awnings.quad(
            [a[0]+dx*u0+n[0]*out,y0,a[1]+dz*u0+n[2]*out],
            [a[0]+dx*u1+n[0]*out,y0,a[1]+dz*u1+n[2]*out],
            [a[0]+dx*u1+n[0]*out,y1,a[1]+dz*u1+n[2]*out],
            [a[0]+dx*u0+n[0]*out,y1,a[1]+dz*u0+n[2]*out], n,
            [[0,0],[1,0],[1,1],[0,1]], color);
          for (const u of [0.04,len-0.23]) faceColor(u,u+0.18,0.12,Math.min(h,7),trim);
          faceColor(0.22,len-0.22,2.73,2.85,trim);
          // Uneven dark lower plaster records flood/damp wear, without signs.
          faceColor(0.02,len-0.02,0.03,0.14+(seed%7)*0.035,col.clone().multiplyScalar(0.48),0.016);
          if (style < 3) {
            for (let floor=1;floor<Math.min(floors,4);floor++) {
              const center = Math.min(len/2,2.3), bottom = floor*3.3+0.65;
              for (let u=center-0.73;u<center+0.76;u+=0.24) {
                quad(chunk.fineMetal,u,u+0.024,bottom,bottom+1.8,[[0,0],[1,0],[1,1],[0,1]],0.06);
                w.facadeDetailCounts.grilles++;
              }
              quad(chunk.fineMetal,center-0.8,center+0.8,bottom+0.85,bottom+0.88,[[0,0],[1,0],[1,1],[0,1]],0.063);
            }
          }
          // A few rooftop service boxes entirely inside existing roof footprints.
          // Fine geometry has its own short-distance culling gate.
          if (seed % 4 === 0 && len > 5) {
            const rx = mx-n[0]*1.1, rz = mz-n[2]*1.1;
            const corners = [[rx-.4,rz-.4],[rx+.4,rz-.4],[rx+.4,rz+.4],[rx-.4,rz+.4]];
            if (corners.every(([x,z])=>inside(x,z,p))) {
              chunk.fineMetal.box(rx-.38,h,rz-.38,rx+.38,h+0.75,rz+.38);
              w.facadeDetailCounts.roofUtilities++;
            }
          }
        }
        // Overhead details leave ground-level interaction/hiding approaches clear.
        if (near && i === frontage.edge && len > 4 && len < 32 && rng() < 0.42) {
          const u0 = 0.25,
            u1 = len - 0.25;
          const at = (u, y, out) => [a[0] + dx * u + n[0] * out, y, a[1] + dz * u + n[2] * out];
          const awningColor = new THREE.Color([0x304e49, 0x624335, 0x354859][seed % 3]);
          chunk.awnings.quad(
            at(u0, 3.2, 0),
            at(u1, 3.2, 0),
            at(u1, 2.8, 0.85),
            at(u0, 2.8, 0.85),
            [0, 1, 0],
            [
              [0, 0],
              [len / 3, 0],
              [len / 3, 1],
              [0, 1],
            ],
            awningColor,
          );
          if (floors >= 3) {
            for (let y = 6.6; y < h - 2; y += 6.6) {
              chunk.metal.quad(
                at(u0, y, 0),
                at(u1, y, 0),
                at(u1, y, 0.65),
                at(u0, y, 0.65),
                [0, 1, 0],
                [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0, 1],
                ],
              );
              for (const ry of [y + 0.1, y + 0.8])
                quad(
                  chunk.metal,
                  u0,
                  u1,
                  ry,
                  ry + 0.055,
                  [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                  ],
                  0.65,
                );
              for (let u = u0; u < u1; u += 0.5)
                quad(
                  chunk.metal,
                  u,
                  u + 0.045,
                  y,
                  y + 0.8,
                  [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                  ],
                  0.65,
                );
            }
          }
          // Wall-mounted AC unit, deterministic by building ID.
          if (len > 6)
            quad(
              chunk.metal,
              len - 1.9,
              len - 0.7,
              4.2,
              4.9,
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
              ],
              0.25,
            );
        }
      }
    }
    // One named frontage per business, rather than random adverts on every wall.
    if (near && frontage.name) {
      const a = p[frontage.edge],
        b = p[(frontage.edge + 1) % p.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / len,
        dz = (b[1] - a[1]) / len;
      let nx = -dz,
        nz = dx;
      const mx = (a[0] + b[0]) / 2,
        mz = (a[1] + b[1]) / 2;
      if (inside(mx + nx * 0.1, mz + nz * 0.1, p)) {
        nx = -nx;
        nz = -nz;
      }
      if (len > 2) {
        const si = SIGN_NAMES.indexOf(frontage.name),
          u = (si % SIGN_COLUMNS) / SIGN_COLUMNS,
          v = 1 - (Math.floor(si / SIGN_COLUMNS) + 1) / SIGN_ROWS;
        const half = Math.min(len / 2 - 0.15, 4.5),
          point = (d, y) => [mx + dx * d + nx * 0.08, y, mz + dz * d + nz * 0.08];
        const padU = 2 / (SIGN_COLUMNS * 256),
          padV = 2 / (SIGN_ROWS * 64);
        chunk.signs.quad(
          point(-half, 2.9),
          point(half, 2.9),
          point(half, 3.7),
          point(-half, 3.7),
          [nx, 0, nz],
          [
            [u + padU, v + padV],
            [u + 1 / SIGN_COLUMNS - padU, v + padV],
            [u + 1 / SIGN_COLUMNS - padU, v + 1 / SIGN_ROWS - padV],
            [u + padU, v + 1 / SIGN_ROWS - padV],
          ],
        );
      }
    }
    // Earcut retains non-rectangular roofs, courtyards and angled frontages.
    const contour = p.map(([x, z]) => new THREE.Vector2(x, z));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    for (const tri of tris) {
      const idx = chunk.roof.pos.length / 3;
      for (const i of tri) {
        chunk.roof.pos.push(p[i][0], h, p[i][1]);
        chunk.roof.nor.push(0, 1, 0);
        chunk.roof.uv.push(p[i][0] / 3, p[i][1] / 3);
      }
      chunk.roof.idx.push(idx, idx + 2, idx + 1);
    }
  }
  for (const c of chunks.values()) {
    const group = new THREE.Group(),
      detail = new THREE.Group(),
      fine = new THREE.Group();
    group.add(detail, fine);
    for (const [key, mat, isDetail] of [
      ['walls', wallMat, false],
      ['roof', roofMat, false],
      ['lit', litMat, false],
      ['flagRed', flagRedMat, false],
      ['flagFront', flagFrontMat, false],
      ['flagCrown', flagCrownMat, false],
      ['flagRoof', flagRoofMat, false],
      ['windows', winMat, true],
      ['shutters', shutterMat, true],
      ['signs', signMat, true],
      ['metal', metalMat, true],
      ['awnings', awningMat, true],
      ['fineMetal', metalMat, true],
    ]) {
      if (c[key].empty) continue;
      const mesh = new THREE.Mesh(c[key].build(), mat);
      if (key.startsWith('flag')) mesh.name = `M Landmark ${key}`;
      (key === 'fineMetal' ? fine : isDetail ? detail : group).add(mesh);
    }
    w.add(group);
    w.cityChunks.push({ group, detail, fine, cx: c.cx, cz: c.cz });
  }
}

export function buildCityBanks(w) {
  const emb = new GeoBuilder(),
    rail = new GeoBuilder();
  const river = CITY.waters.find((p) => p.id === 'relation/1891359');
  if (!river) return;
  // Quays follow the OSM outline, including the Love pier indentation.
  const p = river.points;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i],
      mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (mid[0] < -500 || mid[0] > 2200 || mid[1] < -2000 || mid[1] > 2800) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / len,
      dz = (b[1] - a[1]) / len;
    const n = [-dz, 0, dx];
    emb.quad([a[0], -3, a[1]], [b[0], -3, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]], n, [
      [0, 0],
      [len / 3, 0],
      [len / 3, 1],
      [0, 1],
    ]);
    const nearBridge = roadDistance(mid[0], mid[1], [DRAGON_AXIS.a, DRAGON_AXIS.b]).d < 21;
    if (nearBridge) continue;
    for (const y of [0.5, 1.05]) strip(rail, a, b, 0.065, y, y);
    for (let s = 0; s < len; s += 2.4) {
      const x = a[0] + dx * s,
        z = a[1] + dz * s;
      rail.box(x - 0.045, 0, z - 0.045, x + 0.045, 1.1, z + 0.045, 'xXzZ', 1);
    }
  }
  w.add(new THREE.Mesh(emb.build(), w.mat({ map: w.tex.concrete_color, color: 0x9a968b, side: THREE.DoubleSide })));
  w.addTiled(new THREE.Mesh(rail.build(), w.mat({ color: 0xbfc7cb, metalness: 0.65, roughness: 0.4, side: THREE.DoubleSide })), 500);
  // OSM maps the pier as part of the bank, rather than a named highway.
  // Light only its existing outline, north of Dragon Bridge, next to the carp.
  const hearts = new THREE.SpriteMaterial({
    map: w.tex.heart,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const s = w.level.statue;
  const pierMat = w.mat({ map: w.tex.paving_color, color: 0xb4a398 });
  for (const pier of CITY.piers) {
    w.add(new THREE.Mesh(polygonGeometry(pier.points), pierMat)).position.y = 0.12;
    const near = Math.hypot(pier.points[0][0] - s.x, pier.points[0][1] - s.z) < 100;
    if (!near) continue;
    for (let i = 1; i < pier.points.length; i++) {
      const a = pier.points[i - 1],
        b = pier.points[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 2; d < len; d += 5) {
        const h = new THREE.Sprite(hearts);
        h.scale.setScalar(0.9);
        h.position.set(a[0] + ((b[0] - a[0]) * d) / len, 2.2, a[1] + ((b[1] - a[1]) * d) / len);
        w.add(h);
      }
    }
  }
}

function buildStreetNames(w) {
  const seen = new Set(),
    material = w.mat({ color: 0x193d68, roughness: 0.6 });
  for (const r of CITY.roads) {
    if (!r.name || r.bridge || seen.has(r.name)) continue;
    const i = r.points.findIndex((p) => p[0] > 20 && p[0] < 1580 && p[1] > 20 && p[1] < 1180);
    if (i < 0) continue;
    const p = r.points[i],
      q = r.points[i + 1] || r.points[i - 1];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 0.1) continue;
    const n = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    let site;
    for (const side of [1, -1]) {
      const x = p[0] + n[0] * (r.width / 2 + 2) * side,
        z = p[1] + n[1] * (r.width / 2 + 2) * side;
      if (!w.level.isOpen(w.level.cellAt(x, z))) continue;
      if ([...w.level.hides, ...w.level.fuses, ...w.level.props].some((o) => Math.hypot(o.x - x, o.z - z) < 1.4)) continue;
      site = { x, z, y: w.level.heightAt(x, z), angle: Math.atan2(n[0], n[1]) };
      break;
    }
    if (!site) continue;
    seen.add(r.name);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext('2d');
    g.fillStyle = '#154275';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#d8e7ed';
    g.lineWidth = 5;
    g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#eff5e8';
    g.font = 'bold 32px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(r.name.toLocaleUpperCase('vi'), 256, 66, 480);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.65),
      w.mat({ map: texture, side: THREE.DoubleSide, roughness: 0.6 }),
    );
    sign.position.set(site.x, site.y + 2.5, site.z);
    sign.rotation.y = site.angle;
    w.add(sign);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 6), material);
    pole.position.set(sign.position.x, site.y + 1.4, sign.position.z);
    w.add(pole);
  }
}

function buildStreetDetails(w) {
  const white = new GeoBuilder(),
    poles = new GeoBuilder(),
    housings = new GeoBuilder(),
    lenses = new GeoBuilder();
  const seen = [];
  let crossings = 0;
  for (const s of STREET_DETAILS.filter((s) => s.kind === 'crossing')) {
    if (!w.level.isOpen(w.level.cellAt(s.x, s.z)) || w.level.kind[w.level.cellAt(s.x, s.z)] === 5) continue;
    if (seen.some((p) => Math.hypot(p[0] - s.x, p[1] - s.z) < 5)) continue;
    seen.push([s.x, s.z]);
    crossings++;
    for (let d = -s.width / 2 + 0.4; d < s.width / 2 - 0.4; d += 0.8) {
      const x = s.x - s.uz * d,
        z = s.z + s.ux * d;
      strip(white, [x - s.ux * 1.5, z - s.uz * 1.5], [x + s.ux * 1.5, z + s.uz * 1.5], 0.38, 0.13, 0.13, 2);
    }
  }
  for (const p of w.level.props.filter((p) => p.type === 'signal')) {
    poles.box(p.x - 0.07, 0, p.z - 0.07, p.x + 0.07, 4.2, p.z + 0.07);
    housings.box(p.x - 0.19, 2.7, p.z - 0.2, p.x + 0.19, 3.9, p.z + 0.2);
    // Power outage: one subdued amber lens, the others remain dark.
    const right = [-p.uz, p.ux],
      x = p.x + p.ux * 0.23,
      z = p.z + p.uz * 0.23;
    lenses.quad(
      [x - right[0] * 0.095, 3.19, z - right[1] * 0.095],
      [x + right[0] * 0.095, 3.19, z + right[1] * 0.095],
      [x + right[0] * 0.095, 3.39, z + right[1] * 0.095],
      [x - right[0] * 0.095, 3.39, z - right[1] * 0.095],
      [p.ux, 0, p.uz],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    );
  }
  w.addTiled(new THREE.Mesh(white.build(), w.mat({ color: 0xc8c7b4, roughness: 0.9 })), 350);
  w.addTiled(new THREE.Mesh(poles.build(), w.mat({ color: 0x70787a, metalness: 0.55, roughness: 0.5 })), 700);
  w.addTiled(new THREE.Mesh(housings.build(), w.mat({ color: 0x11171b, roughness: 0.85 })), 700);
  w.addTiled(new THREE.Mesh(lenses.build(), new THREE.MeshBasicMaterial({ color: 0x856329, side: THREE.DoubleSide })), 700);
  w.streetDetailCounts = { crossings, signals: w.level.props.filter((p) => p.type === 'signal').length };
}
