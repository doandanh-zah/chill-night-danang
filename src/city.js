import * as THREE from 'three';
import { CITY, DRAGON_AXIS, bounds, roadDistance, inside } from './geography.js';
import { GeoBuilder } from './world.js';
import { mulberry32 } from './rng.js';
import { buildingHash, buildingHeight, exposedBuildingEdges } from './building-massing.js';
import { skylineTexture, landmarkFlagTexture, grassTexture } from './textures.js';
import { FRONTAGES, SIGN_NAMES, SIGN_COLUMNS, SIGN_ROWS } from './frontages.js';
import { APEC } from './landmark-data.js';
import { STREET_DETAILS } from './street-layout.js';
import { inCarriageway, onDragonApproach, isWalkingStreet, riversidePark } from './street-space.js';
import { orientGeometryToNormals } from './miquang/city/geometry.js';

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
// Joined polygons (including block holes) share world-space UVs, so asphalt
// and paving do not restart their texture or leave cracks at OSM way splits.
function surfaceGeometry(polygons, scale = 3) {
  const merged = new GeoBuilder();
  for (const [outer, ...holes] of polygons) {
    const g = polygonGeometry(outer, holes), p = g.attributes.position;
    const offset = merged.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      merged.pos.push(p.getX(i), 0, p.getZ(i));
      merged.nor.push(0, 1, 0);
      merged.uv.push(p.getX(i) / scale, p.getZ(i) / scale);
    }
    for (const i of g.index.array) merged.idx.push(offset + i);
    g.dispose();
  }
  return merged.build();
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
// strip() for only the pieces of a-b where keep(x, z) holds (tested every ~1 m),
// so kerbs, markings and paving stop where another carriageway begins.
function clippedStrip(builder, a, b, width, y, keep, uvScale, piece = 1) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(1, Math.ceil(len / piece));
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let from = null;
  for (let k = 0; k <= n; k++) {
    const ok = k < n && keep(...at((k + 0.5) / n));
    if (ok && from === null) from = k / n;
    if (!ok && from !== null) {
      strip(builder, at(from), at(k / n), width, y, y, uvScale);
      from = null;
    }
  }
}
// Rows of [x0, x1] spans (one per metre of z) as one smooth surface: matching
// spans of neighbouring rows are joined by trapezoids instead of 1 m steps.
function spanSurface(builder, rows, spansOf, y, uvScale) {
  const uv = (x, z) => [x / uvScale, -z / uvScale];
  const quad = (a0, a1, z0, b0, b1, z1) =>
    builder.quad([b0, y, z1], [b1, y, z1], [a1, y, z0], [a0, y, z0], [0, 1, 0], [uv(b0, z1), uv(b1, z1), uv(a1, z0), uv(a0, z0)]);
  const match = (span, row) => row && spansOf(row).find(([a, b]) => a < span[1] && b > span[0]);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const zc = (row.z0 + row.z1) / 2;
    for (const span of spansOf(row)) {
      const next = match(span, rows[i + 1]);
      if (next) quad(span[0], span[1], zc, next[0], next[1], (rows[i + 1].z0 + rows[i + 1].z1) / 2);
      else quad(span[0], span[1], zc, span[0], span[1], row.z1);
      if (!match(span, rows[i - 1])) quad(span[0], span[1], row.z0, span[0], span[1], zc);
    }
  }
}
export function buildCityGround(w) {
  const stack = (mat, factor, units) => Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: units });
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
  const grass = grassTexture();
  const parkMat = w.mat({ map: grass, color: 0x8a9a84, roughness: 1 });
  for (const p of CITY.parks) w.add(new THREE.Mesh(polygonGeometry(p.points), parkMat)).position.y = 0.015;
  const markings = new GeoBuilder(),
    kerb = new GeoBuilder(),
    zebra = new GeoBuilder();
  const f = L.frame;
  const nearApproach = (a, b) => {
    const x0 = Math.min(a[0], b[0]) - 12,
      x1 = Math.max(a[0], b[0]) + 12;
    return x1 > f.world(f.start - f.rampWest - 25).x && x0 < f.world(f.end + f.rampEast + 25).x && Math.abs((a[1] + b[1]) / 2 - f.zc) < 80;
  };
  const offApproach = (x, z) => !onDragonApproach(x, z, 0.3);
  for (const r of CITY.roads) {
    if (r.bridge) continue;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      // OSM footpaths remain paths; each carriageway gets its own widths.
      // Paving under other asphalt is hidden, but not on the rising bridge
      // approach: there it is cut, and a footway crossing it is a zebra.
      if (nearApproach(a, b) && foot(r)) zebraOnApproach(zebra, a, b, f);
      if (foot(r)) continue;
      // Bạch Đằng walking street: paved like a plaza, no lane markings.
      const walk = isWalkingStreet(r);
      if (r.width >= 8 && !walk) {
        const own = (seg) => seg.id === r.id;
        const lineFree = (x, z) => !inCarriageway(x, z, 0.4, own);
        for (let d = 2; d < len - 1; d += 9) {
          const dx = (b[0] - a[0]) / len,
            dz = (b[1] - a[1]) / len;
          const p = [a[0] + dx * (d + 1.5), a[1] + dz * (d + 1.5)];
          if (!lineFree(...p)) continue;
          strip(
            markings,
            [a[0] + dx * d, a[1] + dz * d],
            [a[0] + dx * Math.min(len, d + 3), a[1] + dz * Math.min(len, d + 3)],
            0.13,
            0.035,
            0.035,
          );
        }
      }
    }
  }
  // Trace the outside of the unified carriageway: junction mouths stay open,
  // and kerbs wrap the block corners instead of crossing the next street.
  for (const polygon of CITY.streets.carriage)
    for (const ring of polygon)
      for (let i = 1; i < ring.length; i++) {
        clippedStrip(kerb, ring[i - 1], ring[i], 0.18, 0.17, offApproach, 5, 1);
        const a = ring[i - 1], b = ring[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > 0.05 && offApproach(...a) && offApproach(...b))
          kerb.quad([a[0], 0.02, a[1]], [b[0], 0.02, b[1]], [b[0], 0.17, b[1]], [a[0], 0.17, a[1]],
            [-(b[1] - a[1]) / len, 0, (b[0] - a[0]) / len], [[0, 0], [len / 5, 0], [len / 5, 0.15], [0, 0.15]]);
      }
  const pavingMat = w.mat({ map: t.paving_color, normalMap: t.paving_normal, roughnessMap: t.paving_rough, color: 0xaaa39a, roughness: 1 });
  w.addTiled(new THREE.Mesh(surfaceGeometry(CITY.streets.sidewalk, 2.2), pavingMat)).position.y = 0.14;
  // Warm granite setts for the walking street, distinct from grey sidewalks.
  w.addTiled(
    new THREE.Mesh(
      surfaceGeometry(CITY.streets.walking, 2.6),
      w.mat({ map: t.paving_color, normalMap: t.paving_normal, roughnessMap: t.paving_rough, color: 0xc29a7a, roughness: 0.95 }),
    ),
  ).position.y = 0.14;
  w.addTiled(new THREE.Mesh(zebra.build(), stack(w.mat({ color: 0xc8c7b4, roughness: 0.9 }), -3, -4)), 350);
  buildRiversidePark(w, parkMat, pavingMat);
  // Night-damp asphalt: the roughness map lets lamps and torches pick out a sheen.
  const asphalt = new THREE.Mesh(surfaceGeometry(CITY.streets.asphalt, 5), stack(w.mat({ map: t.road_color, normalMap: t.road_normal, roughnessMap: t.road_rough, color: 0x72767c, roughness: 0.82 }), -1, -1));
  asphalt.name = 'street-asphalt';
  w.addTiled(asphalt).position.y = 0.02;
  w.addTiled(new THREE.Mesh(kerb.build(), w.mat({ color: 0xaaa9a0, roughness: 0.9, side: THREE.DoubleSide })), 600);
  w.addTiled(new THREE.Mesh(markings.build(), stack(w.mat({ color: 0xd3cfb7, roughness: 0.9 }), -3, -4)), 450);
  // Ramps follow the same profile as collision/players, and meet the street.
  const ramps = new GeoBuilder(),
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
  const ramp = new THREE.Mesh(ramps.build(), stack(w.mat({ map: t.road_color, color: 0x73767c, side: THREE.DoubleSide }), -2, -2));
  ramp.name = 'dragon-approach-surface';
  w.add(ramp);
  w.add(new THREE.Mesh(edges.build(), w.mat({ color: 0xc1bdac })));
  const rampLines = new THREE.Mesh(lines.build(), stack(w.mat({ color: 0xd8d1ba }), -3, -4));
  rampLines.name = 'dragon-approach-markings';
  w.add(rampLines);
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

// A footway crossing the Dragon Bridge mouth: zebra bars on the ramp surface.
function zebraOnApproach(builder, a, b, f) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / len,
    uz = (b[1] - a[1]) / len;
  // Bars lie along the traffic (bridge axis), spaced along the walking line.
  const tx = Math.cos(-f.angle),
    tz = Math.sin(-f.angle);
  for (let d = 0.4; d < len; d += 0.8) {
    const x = a[0] + ux * d,
      z = a[1] + uz * d;
    if (!onDragonApproach(x, z, -0.6)) continue;
    const y = f.heightAt(x, z) + 0.02;
    strip(builder, [x - tx * 1.4, z - tz * 1.4], [x + tx * 1.4, z + tz * 1.4], 0.4, y, y, 2);
  }
}

// West-bank riverside park (street-space.js): lawns between the riverside
// street and the walk, and the paved walk along the railing.
function buildRiversidePark(w, grassMat, pavingMat) {
  const rows = riversidePark(),
    lawn = new GeoBuilder(),
    walk = new GeoBuilder();
  spanSurface(lawn, rows, (r) => r.runs, 0.06, 4);
  spanSurface(walk, rows, (r) => (r.xr - r.inland > 0.5 ? [[r.runs.length ? r.runs.at(-1)[1] : r.inland, r.xr]] : []), 0.08, 2.2);
  w.add(new THREE.Mesh(lawn.build(), grassMat));
  w.add(new THREE.Mesh(walk.build(), pavingMat));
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
    side: THREE.FrontSide,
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
  const roofMat = w.mat({ color: 0x555852, roughness: 1, side: THREE.FrontSide });
  const metalMat = decal(w.mat({ color: 0x7f8584, metalness: 0.65, roughness: 0.5, side: THREE.DoubleSide }), 2);
  const awningMat = decal(w.mat({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 2);
  const palette = [0xc5bca5, 0xcbd4ce, 0xb7b7ae, 0xa6bac4, 0xc1a69e, 0xcec9b9];
  w.cityChunks = [];
  w.facadeDetailCounts = { decorated: 0, grilles: 0, roofUtilities: 0 };
  const renderBuildings = CITY.buildings.filter(b => ![APEC.id, 'way/295178275', 'way/295178280'].includes(b.id));
  const exposed = exposedBuildingEdges(renderBuildings);
  for (const building of CITY.buildings) {
    if (building.id === APEC.id || building.id === 'way/295178275' || building.id === 'way/295178280') continue;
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
    const seed = buildingHash(building.id),
      rng = mulberry32(seed);
    const church = /Nhà thờ Chính tòa/.test(building.name);
    const h = buildingHeight(building),
      floors = Math.max(1, Math.floor(h / 3.3));
    const col = new THREE.Color(church ? 0xd9919b : palette[seed % palette.length]);
    const near = cx > 0 && cz > 0 && cx < w.level.size.x && cz < w.level.size.z;
    for (const { a, b, index: i, base: wallBase } of exposed.get(building.id) || []) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.2) continue;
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
      const detailed = near && h <= 45 && (!building.procedural || i === frontage.edge);
      const top = h <= 45 ? h + 0.8 : h,
        base = Math.min(1.4, h),
        foot = col.clone().multiplyScalar(0.5);
      if (wallBase < base) chunk.walls.quad([a[0], wallBase, a[1]], [b[0], wallBase, b[1]], [b[0], base, b[1]], [a[0], base, a[1]], n, [
        [0, 0],
        [len / 3, 0],
        [len / 3, base / 3],
        [0, base / 3],
      ], [foot, foot, col, col]);
      chunk.walls.quad(
        [a[0], Math.max(base, wallBase), a[1]],
        [b[0], Math.max(base, wallBase), b[1]],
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
      if (wallBase > 0) continue;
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
      if (building.procedural && i !== frontage.edge) continue;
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
          // Fabric stripes and a hanging hem give the canopy a readable edge.
          // This is a procedural interpretation of observed shopfront details,
          // not a claim that this exact address has this canopy.
          const stripeColor = awningColor.clone().lerp(new THREE.Color(0xd2cbb5), 0.58);
          for (let u = u0; u < u1; u += 0.38) {
            const end = Math.min(u + 0.19, u1);
            chunk.awnings.quad(at(u,3.205,0),at(end,3.205,0),at(end,2.805,0.85),at(u,2.805,0.85),[0,1,0],[[0,0],[1,0],[1,1],[0,1]],stripeColor);
          }
          chunk.awnings.quad(at(u0,2.8,0.85),at(u1,2.8,0.85),at(u1,2.65,0.85),at(u0,2.65,0.85),n,[[0,0],[1,0],[1,1],[0,1]],awningColor);
          if (floors >= 3) {
            for (let y = 6.6; y < h - 2; y += 6.6) {
              // Concrete slab front/returns; railings no longer float on a plane.
              const slab = col.clone().multiplyScalar(0.73);
              chunk.awnings.quad(at(u0,y-.14,.65),at(u1,y-.14,.65),at(u1,y,.65),at(u0,y,.65),n,[[0,0],[1,0],[1,1],[0,1]],slab);
              for (const u of [u0,u1]) {
                chunk.awnings.quad(at(u,y-.14,0),at(u,y-.14,.65),at(u,y,.65),at(u,y,0),[dx,0,dz],[[0,0],[1,0],[1,1],[0,1]],slab);
                for (const ry of [y+.1,y+.8]) chunk.metal.quad(at(u,ry,0),at(u,ry,.65),at(u,ry+.055,.65),at(u,ry+.055,0),[dx,0,dz],[[0,0],[1,0],[1,1],[0,1]]);
              }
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
          // A shallow casing with returns and slats instead of a flat grey decal.
          if (len > 6) {
            const u0 = len-1.65, u1 = len-.75, y0=4.2, y1=4.78, out=.34;
            quad(chunk.metal,u0,u1,y0,y1,[[0,0],[1,0],[1,1],[0,1]],out);
            for (const y of [y0,y1]) chunk.metal.quad(at(u0,y,.04),at(u1,y,.04),at(u1,y,out),at(u0,y,out),[0,1,0],[[0,0],[1,0],[1,1],[0,1]]);
            for (const u of [u0,u1]) chunk.metal.quad(at(u,y0,.04),at(u,y0,out),at(u,y1,out),at(u,y1,.04),[dx,0,dz],[[0,0],[1,0],[1,1],[0,1]]);
            for(let y=y0+.07;y<y1-.04;y+=.07) quad(chunk.fineMetal,u0+.06,u1-.06,y,y+.018,[[0,0],[1,0],[1,1],[0,1]],out+.012);
          }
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
        const u0=u+padU,u1=u+1/SIGN_COLUMNS-padU;
        const leftU=dx*nz-dz*nx<0?u1:u0,rightU=dx*nz-dz*nx<0?u0:u1;
        chunk.signs.quad(
          point(-half, 2.9),
          point(half, 2.9),
          point(half, 3.7),
          point(-half, 3.7),
          [nx, 0, nz],
          [
            [leftU, v + padV],
            [rightU, v + padV],
            [rightU, v + 1 / SIGN_ROWS - padV],
            [leftU, v + 1 / SIGN_ROWS - padV],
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
      const [a,b,c]=tri.map(i=>p[i]);
      const up=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
      if (up >= 0) chunk.roof.idx.push(idx,idx+1,idx+2);
      else chunk.roof.idx.push(idx,idx+2,idx+1);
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
      if (key === 'roof') orientGeometryToNormals(mesh.geometry);
      mesh.name = `city-${key}`;
      if (key === 'walls' || key === 'roof') {
        mesh.userData.cityShell = true;
        mesh.userData.keepVisible = true; // retain native frustum, exempt tiny-detail layer masking
      }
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
      strip(white, [x - s.ux * 1.5, z - s.uz * 1.5], [x + s.ux * 1.5, z + s.uz * 1.5], 0.38, 0.035, 0.035, 2);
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
  w.addTiled(new THREE.Mesh(white.build(), w.mat({ color: 0xc8c7b4, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })), 350);
  w.addTiled(new THREE.Mesh(poles.build(), w.mat({ color: 0x70787a, metalness: 0.55, roughness: 0.5 })), 700);
  w.addTiled(new THREE.Mesh(housings.build(), w.mat({ color: 0x11171b, roughness: 0.85 })), 700);
  w.addTiled(new THREE.Mesh(lenses.build(), new THREE.MeshBasicMaterial({ color: 0x856329, side: THREE.DoubleSide })), 700);
  w.streetDetailCounts = { crossings, signals: w.level.props.filter((p) => p.type === 'signal').length };
}
