import * as THREE from 'three';
import { CITY, DRAGON_AXIS, HAN_AXIS, LY_AXIS, bounds, roadDistance, inside, closestSegment } from './geography.js';
import { GeoBuilder } from './world.js';
import { mulberry32 } from './rng.js';
import { skylineTexture, tubeHouseTextures, TUBE_VARIANTS, grassTexture } from './textures.js';
import { FLOOR } from './map-data.js';
import { FRONTAGES, SIGN_NAMES, SIGN_COLUMNS, SIGN_ROWS } from './frontages.js';
import { APEC, ADMIN_CENTRE, FLAG_TOWER, NOVOTEL } from './landmark-data.js';
import { STREET_DETAILS } from './street-layout.js';
import { onDragonApproach, isWalkingStreet, riversidePark } from './street-space.js';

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
// Flat n-gon at a polyline vertex; hides the notch between two straight strips.
const unit = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return l < 0.05 ? null : [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
// Both side wedges at a bend: (p, p + n1·r, p + n2·r). The inner one is hidden.
function wedge(builder, p, d1, d2, r, y) {
  for (const side of [1, -1]) {
    const a = [p[0] - d1[1] * r * side, y, p[1] + d1[0] * r * side],
      b = [p[0] - d2[1] * r * side, y, p[1] + d2[0] * r * side],
      c = [p[0], y, p[1]];
    const up = (a[2] - c[2]) * (b[0] - c[0]) - (a[0] - c[0]) * (b[2] - c[2]) > 0;
    const [q, t] = up ? [a, b] : [b, a];
    builder.quad(c, q, t, t, [0, 1, 0], [c, q, t, t].map((v) => [v[0] / 3, v[2] / 3]));
  }
}
// OSM way endpoints shared by several ways, with each way's outgoing direction.
function junctions() {
  const map = new Map();
  for (const r of CITY.roads) {
    if (r.bridge || r.points.length < 2) continue;
    for (const [p, q] of [
      [r.points[0], r.points[1]],
      [r.points.at(-1), r.points.at(-2)],
    ]) {
      const d = unit(p, q);
      if (!d) continue;
      const key = `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({ r, p, d });
    }
  }
  return map;
}
function disc(builder, p, radius, y, sides = 6) {
  const at = (k) => {
    const a = (k / sides) * Math.PI * 2;
    return [p[0] + Math.cos(a) * radius, y, p[1] + Math.sin(a) * radius];
  };
  const uv = (v) => [v[0] / 3, v[2] / 3];
  for (let i = 0; i < sides; i += 2) {
    // (centre, i+2, i+1, i) winds both triangles to face up.
    const c = [p[0], y, p[1]],
      q = [at(i + 2), at(i + 1), at(i)];
    builder.quad(c, ...q, [0, 1, 0], [c, ...q].map(uv));
  }
}
// Spatial hash of drivable carriageway segments (for kerb/marking clipping).
function streetIndex() {
  const cells = new Map(),
    step = 24;
  for (const r of CITY.roads) {
    if (r.bridge || foot(r)) continue;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i],
        item = { id: r.id, a, b, width: r.width },
        pad = r.width / 2 + 1;
      for (let x = Math.floor((Math.min(a[0], b[0]) - pad) / step); x <= Math.floor((Math.max(a[0], b[0]) + pad) / step); x++)
        for (let z = Math.floor((Math.min(a[1], b[1]) - pad) / step); z <= Math.floor((Math.max(a[1], b[1]) + pad) / step); z++) {
          const key = `${x},${z}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(item);
        }
    }
  }
  return { near: (x, z) => cells.get(`${Math.floor(x / step)},${Math.floor(z / step)}`) || [] };
}
// OSM bridge ways without their own model: flyovers, footbridges, short spans.
// Big river bridges (and their sidewalk ways) are modelled elsewhere.
const MODELLED = [DRAGON_AXIS, HAN_AXIS, LY_AXIS];
export function minorBridges() {
  const river = CITY.waters.find((w) => w.id === 'relation/1891359');
  return CITY.roads.filter((r) => {
    if (!r.bridge || /Rồng|Sông Hàn|Trần Thị Lý|Nguyễn Văn Trỗi/.test(r.name)) return false;
    // Unnamed sidewalks running along a modelled bridge.
    return !MODELLED.some((axis) => r.points.every((p) => roadDistance(p[0], p[1], [axis.a, axis.b]).d < 26));
  }).map((r) => {
    const length = r.points.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - r.points[i - 1][0], p[1] - r.points[i - 1][1]) : 0), 0);
    const mid = r.points[Math.floor(r.points.length / 2)];
    const water = river && inside(mid[0], mid[1], river.points);
    // Flyovers reach 6.5 m (estimate); water spans an arched 1.6 m; land
    // footbridges/culverts stay at kerb height. Heights are not surveyed.
    const peak = /Cầu vượt/i.test(r.name) ? 6.5 : water ? 1.6 : 0.35;
    const ramp = Math.min(length / 2, peak > 3 ? 70 : 8);
    return { road: r, length, peak, ramp };
  });
}
function bridgeHeight(b, s) {
  const e = Math.min(s, b.length - s);
  if (e >= b.ramp) return b.peak;
  const t = Math.max(0, e / b.ramp);
  return b.peak * t * t * (3 - 2 * t);
}
function buildMinorBridges(w) {
  const deck = new GeoBuilder(),
    sides = new GeoBuilder(),
    rails = new GeoBuilder();
  let count = 0;
  for (const b of minorBridges()) {
    count++;
    const r = b.road,
      half = r.width / 2 + (foot(r) ? 0.3 : 1.5);
    let s = 0;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        c = r.points[i],
        len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.05) continue;
      const nx = -(c[1] - a[1]) / len,
        nz = (c[0] - a[0]) / len;
      for (let d = 0; d < len; d += 4) {
        const e = Math.min(len, d + 4),
          p = [a[0] + ((c[0] - a[0]) * d) / len, a[1] + ((c[1] - a[1]) * d) / len],
          q = [a[0] + ((c[0] - a[0]) * e) / len, a[1] + ((c[1] - a[1]) * e) / len];
        const yp = bridgeHeight(b, s + d) + 0.13,
          yq = bridgeHeight(b, s + e) + 0.13;
        strip(deck, p, q, half * 2, yp, yq);
        for (const side of [-1, 1]) {
          const P = [p[0] + nx * half * side, p[1] + nz * half * side],
            Q = [q[0] + nx * half * side, q[1] + nz * half * side];
          // Fascia from the deck down to ground/water, then a parapet rail.
          sides.quad([P[0], Math.min(0, yp - 1.2), P[1]], [Q[0], Math.min(0, yq - 1.2), Q[1]], [Q[0], yq, Q[1]], [P[0], yp, P[1]], [nx * side, 0, nz * side], [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ]);
          strip(rails, P, Q, 0.12, yp + 1.05, yq + 1.05);
        }
      }
      s += len;
    }
  }
  w.add(new THREE.Mesh(deck.build(), w.mat({ map: w.tex.road_color, color: 0x6d7076, roughness: 0.9, side: THREE.DoubleSide })));
  w.add(new THREE.Mesh(sides.build(), w.mat({ map: w.tex.concrete_color, color: 0x8f8b82, roughness: 0.95, side: THREE.DoubleSide })));
  w.add(new THREE.Mesh(rails.build(), w.mat({ color: 0xb9bdb8, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide })));
  w.minorBridgeCount = count;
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
  const parkMat = w.mat({ map: grassTexture(), color: 0x8a9a84, roughness: 1 });
  for (const p of CITY.parks) w.add(new THREE.Mesh(polygonGeometry(p.points), parkMat)).position.y = 0.015;
  const road = new GeoBuilder(),
    walking = new GeoBuilder(),
    sidewalk = new GeoBuilder(),
    markings = new GeoBuilder(),
    kerb = new GeoBuilder(),
    zebra = new GeoBuilder();
  const f = L.frame;
  // Ground pieces never pass through the Dragon Bridge ramps/deck footprint,
  // which collision already treats as one raised 38 m carriageway.
  const underRamp = (x, z) => {
    const { s, d } = f.local(x, z);
    return Math.abs(d) < f.halfW + 0.6 && s > f.start - f.rampWest - 0.5 && s < f.end + f.rampEast + 0.5;
  };
  const carriage = streetIndex();
  // Kerbs and lane dashes stop where another carriageway crosses them.
  const crossed = (x, z, id) => carriage.near(x, z).some((q) => q.id !== id && closestSegment(x, z, q.a, q.b).d < q.width / 2 + 0.05);
  const stats = { pieces: 0, clippedUnderRamp: 0, drawnUnderRamp: 0, clippedKerb: 0, joints: 0 };
  const pieces = (a, b, step, keep) => {
    // Split a segment into <= step pieces and merge consecutive kept pieces.
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.max(1, Math.ceil(len / step)),
      out = [];
    let from = null;
    for (let i = 0; i < n; i++) {
      const t0 = i / n,
        t1 = (i + 1) / n,
        m = [a[0] + (b[0] - a[0]) * (t0 + t1) * 0.5, a[1] + (b[1] - a[1]) * (t0 + t1) * 0.5];
      if (keep(m)) from ??= t0;
      else if (from !== null) out.push([from, t0]), (from = null);
    }
    if (from !== null) out.push([from, 1]);
    return out.map(([t0, t1]) => [
      [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0],
      [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1],
    ]);
  };
  const nearDragon = (a, b) => roadDistance((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, [DRAGON_AXIS.a, DRAGON_AXIS.b]).d < Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 40;
  for (const r of CITY.roads) {
    if (r.bridge) continue;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      const ramp = nearDragon(a, b);
      const open = ramp ? pieces(a, b, 1, (m) => !underRamp(...m)) : [[a, b]];
      // A footway cut at the bridge mouth is a zebra crossing on the ramp.
      if (ramp && foot(r)) zebraOnApproach(zebra, a, b, f);
      // Bạch Đằng walking street: paved like a plaza, no lane markings.
      const walk = isWalkingStreet(r);
      if (ramp && (open.length !== 1 || open[0][0] !== a || open[0][1] !== b)) stats.clippedUnderRamp++;
      const nx = -(b[1] - a[1]) / len,
        nz = (b[0] - a[0]) / len;
      for (const [p, q] of open) {
        stats.pieces++;
        if (underRamp((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) stats.drawnUnderRamp++;
        // OSM footpaths remain paths; each carriageway gets its own widths.
        strip(sidewalk, p, q, r.width + (foot(r) ? 0 : 6), 0.1, 0.1, 2.2);
        if (foot(r)) continue;
        strip(walk ? walking : road, p, q, r.width, 0.115, 0.115, walk ? 2.6 : 5);
        for (const sign of [-1, 1]) {
          const d = (r.width / 2 + 0.12) * sign,
            ka = [p[0] + nx * d, p[1] + nz * d],
            kb = [q[0] + nx * d, q[1] + nz * d];
          const kept = pieces(ka, kb, 2, (m) => !crossed(m[0], m[1], r.id));
          if (kept.length !== 1 || kept[0][0][0] !== ka[0]) stats.clippedKerb++;
          for (const [ka2, kb2] of kept) strip(kerb, ka2, kb2, 0.18, 0.17, 0.17);
        }
        const plen = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (r.width >= 8 && !walk) {
          const dx = (q[0] - p[0]) / plen,
            dz = (q[1] - p[1]) / plen;
          for (let d = 2; d < plen - 1; d += 9) {
            const m = [p[0] + dx * (d + 1.5), p[1] + dz * (d + 1.5)];
            if (crossed(m[0], m[1], r.id)) continue;
            strip(markings, [p[0] + dx * d, p[1] + dz * d], [p[0] + dx * Math.min(plen, d + 3), p[1] + dz * Math.min(plen, d + 3)], 0.13, 0.125, 0.125);
          }
        }
      }
    }
    // Bends: fill the outer wedge between consecutive strips (2 triangles each).
    for (let i = 1; i < r.points.length - 1; i++) {
      const p = r.points[i];
      if (underRamp(...p)) continue;
      const d1 = unit(r.points[i - 1], p),
        d2 = unit(p, r.points[i + 1]);
      if (!d1 || !d2 || d1[0] * d2[0] + d1[1] * d2[1] > 0.985) continue;
      stats.joints++;
      wedge(sidewalk, p, d1, d2, (r.width + (foot(r) ? 0 : 6)) / 2, 0.1);
      if (!foot(r)) wedge(isWalkingStreet(r) ? walking : road, p, d1, d2, r.width / 2, 0.115);
    }
  }
  // Angled junctions where separate OSM ways meet end to end get a round cap.
  for (const ends of junctions().values()) {
    if (ends.length < 2 || ends.every((e) => Math.abs(e.d[0] * ends[0].d[0] + e.d[1] * ends[0].d[1]) > 0.985)) continue;
    for (const { r, p } of ends) {
      if (underRamp(...p)) continue;
      stats.joints++;
      disc(sidewalk, p, (r.width + (foot(r) ? 0 : 6)) / 2, 0.1);
      if (!foot(r)) disc(isWalkingStreet(r) ? walking : road, p, r.width / 2, 0.115);
    }
  }
  w.roadStats = stats;
  const pavingMat = w.mat({ map: t.paving_color, normalMap: t.paving_normal, roughnessMap: t.paving_rough, color: 0xaaa39a, roughness: 1 });
  w.add(new THREE.Mesh(sidewalk.build(), pavingMat));
  // Warm granite setts for the walking street, distinct from grey sidewalks.
  w.add(
    new THREE.Mesh(
      walking.build(),
      w.mat({ map: t.paving_color, normalMap: t.paving_normal, roughnessMap: t.paving_rough, color: 0xc29a7a, roughness: 0.95 }),
    ),
  );
  w.add(new THREE.Mesh(zebra.build(), w.mat({ color: 0xc8c7b4, roughness: 0.9 })));
  buildRiversidePark(w, parkMat, pavingMat);
  // Night-damp asphalt: the roughness map lets lamps and torches pick out a sheen.
  w.add(new THREE.Mesh(road.build(), w.mat({ map: t.road_color, normalMap: t.road_normal, roughnessMap: t.road_rough, color: 0x72767c, roughness: 0.82 })));
  w.add(new THREE.Mesh(kerb.build(), w.mat({ color: 0xaaa9a0, roughness: 0.9 })));
  w.add(new THREE.Mesh(markings.build(), w.mat({ color: 0xd3cfb7, roughness: 0.9 })));
  buildMinorBridges(w);
  // Ramps follow the same profile as collision/players, and meet the street.
  const ramps = new GeoBuilder(),
    walls = new GeoBuilder(),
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
        // Retaining wall closes the gap between ramp edge and street below.
        const wa = f.world(s, d < 0 ? -19 : 19),
          wb = f.world(e, d < 0 ? -19 : 19),
          out = d < 0 ? -1 : 1;
        walls.quad([wa.x, -0.05, wa.z], [wb.x, -0.05, wb.z], [wb.x, yb + 0.6, wb.z], [wa.x, ya + 0.6, wa.z], [-DRAGON_AXIS.uz * out, 0, DRAGON_AXIS.ux * out], [
          [s / 4, 0],
          [e / 4, 0],
          [e / 4, (yb + 0.65) / 4],
          [s / 4, (ya + 0.65) / 4],
        ]);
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
  w.add(new THREE.Mesh(walls.build(), w.mat({ map: t.concrete_color, color: 0x9a968b, roughness: 0.95, side: THREE.DoubleSide })));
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
  w.add(new THREE.Mesh(fence.build(), w.mat({ map: t.steel_color, color: 0x555d5a, roughness: 0.85 })));
  buildStreetNames(w);
  buildStreetDetails(w);
}


// ---------- B's enterable buildings ----------
// `level.interiors` (owned by B/E) lists enterable footprints. Accepted entries:
// 'way/123' | { osmId | buildingId | id (string), door?: {x, z, edge?, width?} | [x, z],
// doorWidth?, edge? } — the shape E's interiors.js emits ({ id: n, osmId, door }).
// Each listed footprint keeps a real opening in its street wall: no facade,
// shutter or sign is drawn across it. Interiors themselves are not built here.
export const DOOR_HEIGHT = 2.6;
export function interiorDoors(level) {
  const doors = new Map();
  for (const entry of level?.interiors || []) {
    const id = typeof entry === 'string' ? entry : entry?.osmId ?? entry?.buildingId ?? (typeof entry?.id === 'string' ? entry.id : null);
    if (!id) continue;
    const d = (typeof entry === 'object' && (entry.door || entry.entrance)) || {};
    doors.set(id, { x: d.x ?? d[0], z: d.z ?? d[1], width: entry.doorWidth ?? d.width, edge: entry.edge ?? d.edge });
  }
  return doors;
}
// Opening [u0, u1] along an edge from a to b; centred unless a door point is given.
export function doorSpan(door, a, b, len) {
  const width = Math.min(door.width || 1.6, len - 0.6);
  let c = len / 2;
  if (Number.isFinite(door.x) && Number.isFinite(door.z))
    c = ((door.x - a[0]) * (b[0] - a[0]) + (door.z - a[1]) * (b[1] - a[1])) / len;
  c = Math.max(width / 2 + 0.3, Math.min(len - width / 2 - 0.3, c));
  return [c - width / 2, c + width / 2];
}
function nearestEdge(points, door) {
  let best = 0,
    distance = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = closestSegment(door.x, door.z, points[i], points[(i + 1) % points.length]).d;
    if (d < distance) (distance = d), (best = i);
  }
  return best;
}

// ---------- invented tube houses (tools/infill.mjs) ----------
const TUBE_PAINT = [0xf1ede0, 0xf0dc9c, 0xcadde6, 0xd5e8d2, 0xf0cdbf, 0xe4e4de, 0xe6cf8f, 0xc6d3e2, 0xf6f1e6, 0xe0c3a0, 0xb9d5c8, 0xe9b9a8];
const CANOPY = [0x2f4c47, 0x5e4033, 0x34465a, 0x6b6b5e].map((c) => new THREE.Color(c));
const WHITE = new THREE.Color(0xffffff);
// Roofs share the wall mesh (vertex colour) to save one draw call per chunk.
const ROOF = new THREE.Color(0x555852);
const playable = (x, z, level) => x > 0 && z > 0 && x < level.size.x && z < level.size.z;
function prism(builder, c, u, radius, length, y) {
  // Horizontal hexagonal tank (bồn nước inox) lying along u.
  const [ux, uz] = u,
    nx = -uz,
    nz = ux,
    ring = (s) =>
      Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2;
        return [c[0] + ux * s + nx * Math.cos(a) * radius, y + radius + Math.sin(a) * radius, c[1] + uz * s + nz * Math.cos(a) * radius];
      });
  const r0 = ring(-length / 2),
    r1 = ring(length / 2);
  for (let k = 0; k < 6; k++) {
    const j = (k + 1) % 6,
      a = (k + 0.5) / 6 * Math.PI * 2;
    builder.quad(r0[k], r1[k], r1[j], r0[j], [nx * Math.cos(a), Math.sin(a), nz * Math.cos(a)], [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
  }
  for (const [r, sign] of [
    [r0, -1],
    [r1, 1],
  ])
    for (const k of [0, 3])
      builder.quad(r[k], r[k + 1], r[k + 2], r[(k + 3) % 6], [ux * sign, 0, uz * sign], [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]);
}
// Footprints (OSM + infill) hashed by 32 m cell, with their roof heights.
let footprintCells = null;
function covered(self, x, z, height) {
  if (!footprintCells) {
    footprintCells = new Map();
    for (const b of CITY.buildings) {
      const box = bounds(b.points);
      for (let ix = Math.floor(box.x0 / 32); ix <= Math.floor(box.x1 / 32); ix++)
        for (let iz = Math.floor(box.z0 / 32); iz <= Math.floor(box.z1 / 32); iz++) {
          const key = `${ix},${iz}`;
          if (!footprintCells.has(key)) footprintCells.set(key, []);
          footprintCells.get(key).push({ b, box });
        }
    }
  }
  // A lower neighbour still leaves the upper part exposed; count it as open.
  return (footprintCells.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`) || []).some(
    ({ b, box }) => b !== self && x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1 && (b.height ?? 10) >= height - 0.5 && inside(x, z, b.points),
  );
}
function buildTubeHouse(w, lot, chunkAt, interiors) {
  const I = lot.infill,
    [f0, f1, b1, b0] = lot.points,
    [ux, uz] = I.u,
    [nx, nz] = I.n,
    W = I.width;
  const cx = (f0[0] + b1[0]) / 2,
    cz = (f0[1] + b1[1]) / 2,
    chunk = chunkAt(cx, cz),
    near = playable(cx, cz, w.level);
  const h = lot.height,
    top = h + FLOOR.parapet,
    g = FLOOR.ground;
  const pick = I.row * 7 + I.lot * 13 + I.style;
  const paint = new THREE.Color(TUBE_PAINT[pick % TUBE_PAINT.length]);
  const n = [nx, 0, nz];
  const at = (u, y, out = 0) => [f0[0] + ux * u + nx * out, y, f0[1] + uz * u + nz * out];
  const back = (u, y) => [b0[0] + ux * u, y, b0[1] + uz * u];
  const face = (builder, u0, u1, y0, y1, uv, color, out = 0) =>
    builder.quad(at(u0, y0, out), at(u1, y0, out), at(u1, y1, out), at(u0, y1, out), n, uv, color);
  const col = (v, u0 = 0, u1 = 1) => [(v + u0) / TUBE_VARIANTS + 0.002, (v + u1) / TUBE_VARIANTS - 0.002];
  w.cityStats.infill++;
  // Ground storey, with a gap when B lists this lot as enterable.
  const gv = (I.style * 3 + I.lot) % TUBE_VARIANTS,
    groundPaint = paint.clone().lerp(WHITE, 0.55);
  const door = interiors.get(lot.id);
  const span = door ? doorSpan(door, f0, f1, W) : null;
  const groundPart = (u0, u1, y0, y1) => {
    const [c0, c1] = col(gv, u0 / W, u1 / W);
    // Far districts: plain painted base, no extra facade mesh per chunk.
    if (!near)
      return face(chunk.walls, u0, u1, y0, y1, [
        [u0 / 3, y0 / 3],
        [u1 / 3, y0 / 3],
        [u1 / 3, y1 / 3],
        [u0 / 3, y1 / 3],
      ], groundPaint.clone().multiplyScalar(0.7), 0.01);
    face(chunk.tubeGround, u0, u1, y0, y1, [
      [c0, y0 / g],
      [c1, y0 / g],
      [c1, y1 / g],
      [c0, y1 / g],
    ], groundPaint, 0.01);
  };
  if (span) {
    w.cityStats.interiorDoors++;
    groundPart(0, span[0], 0, g);
    groundPart(span[1], W, 0, g);
    groundPart(span[0], span[1], DOOR_HEIGHT, g);
  } else groundPart(0, W, 0, g);
  if (I.floors > 1) {
    if (near) {
      const [c0, c1] = col(I.style);
      face(chunk.tubeUpper, 0, W, g, h, [
        [c0, 0],
        [c1, 0],
        [c1, I.floors - 1],
        [c0, I.floors - 1],
      ], paint, 0.01);
    } else
      // Districts outside the blackout keep their lights on.
      face(chunk.lit, 0.3, W - 0.3, g + 0.4, h - 0.3, [
        [0, 0],
        [W / 20, 0],
        [W / 20, (h - g) / 40],
        [0, (h - g) / 40],
      ]);
  }
  // Low quality, far districts: front + roof only (seen from across the river).
  const lean = !near && w.quality === 'low';
  if (!lean)
  face(chunk.walls, 0, W, h, top, [
    [0, 0],
    [W / 3, 0],
    [W / 3, 0.2],
    [0, 0.2],
  ], paint.clone().multiplyScalar(0.9), 0.012);
  // Side walls only where the neighbour in the row is lower or absent.
  const row = CITY.infill.rows[I.row].lots;
  const neighbourTop = (k) => {
    const other = row[k],
      [u0, width] = row[I.lot];
    if (!other) return 0;
    const touching = k < I.lot ? Math.abs(other[0] + other[1] - u0) < 0.15 : Math.abs(other[0] - (u0 + width)) < 0.15;
    return touching ? FLOOR.ground + (other[3] - 1) * FLOOR.upper + FLOOR.parapet : 0;
  };
  const sideColor = paint.clone().multiplyScalar(0.74);
  for (const [k, u] of [
    [I.lot - 1, 0],
    [I.lot + 1, W],
  ]) {
    const low = lean ? 0 : neighbourTop(k);
    if (lean || low >= top - 0.01) continue;
    const p = at(u, 0),
      q = back(u, 0),
      s = u === 0 ? -1 : 1;
    chunk.walls.quad([p[0], low, p[2]], [q[0], low, q[2]], [q[0], top, q[2]], [p[0], top, p[2]], [ux * s, 0, uz * s], [
      [0, low / 3],
      [I.depth / 3, low / 3],
      [I.depth / 3, top / 3],
      [0, top / 3],
    ], sideColor);
  }
  // Back wall only when nothing stands right behind it (back-to-back lots).
  if (!lean && !covered(lot, (b0[0] + b1[0]) / 2 - nx * 0.9, (b0[1] + b1[1]) / 2 - nz * 0.9, top))
  chunk.walls.quad(back(W, 0), back(0, 0), back(0, top), back(W, top), [-nx, 0, -nz], [
    [0, 0],
    [W / 3, 0],
    [W / 3, top / 3],
    [0, top / 3],
  ], sideColor);
  chunk.walls.quad(back(0, h), back(W, h), at(W, h), at(0, h), [0, 1, 0], [
    [b0[0] / 3, b0[1] / 3],
    [b1[0] / 3, b1[1] / 3],
    [f1[0] / 3, f1[1] / 3],
    [f0[0] / 3, f0[1] / 3],
  ], ROOF);
  if (!near) return;
  // Street-side detail: sheet-metal canopy over shop floors, balconies.
  if (!span && gv !== 4 && pick % 3) {
    const tint = CANOPY[pick % CANOPY.length];
    chunk.awnings.quad(at(0.15, 3.25), at(W - 0.15, 3.25), at(W - 0.15, 2.95, 1.1), at(0.15, 2.95, 1.1), [0, 1, 0], [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ], tint);
  }
  if ((I.style === 0 || I.style === 2) && I.floors > 1) {
    const slab = paint.clone().multiplyScalar(0.95);
    for (let k = 1; k < I.floors; k++) {
      const y = g + (k - 1) * FLOOR.upper;
      chunk.awnings.quad(at(0.2, y, 0), at(W - 0.2, y, 0), at(W - 0.2, y, 0.85), at(0.2, y, 0.85), [0, 1, 0], [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ], slab);
      face(chunk.awnings, 0.2, W - 0.2, y - 0.14, y + 0.95, [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ], slab.clone().multiplyScalar(0.85), 0.85);
    }
  }
  // Roof water tanks: the stainless cylinders that crown most Da Nang houses.
  if (pick % 9 < 5 && I.depth > 6) {
    const c = [f0[0] + ux * (W / 2) - nx * 2.6, f0[1] + uz * (W / 2) - nz * 2.6];
    prism(chunk.tanks, c, [ux, uz], 0.42, Math.min(1.5, W - 1), h + 0.35);
    chunk.fineMetal.box(c[0] - 0.5, h, c[1] - 0.5, c[0] + 0.5, h + 0.36, c[1] + 0.5, 'xXzZY');
  }
  const frontage = FRONTAGES.get(lot.id);
  if (frontage?.name && !span) {
    const si = SIGN_NAMES.indexOf(frontage.name),
      u = (si % SIGN_COLUMNS) / SIGN_COLUMNS,
      v = 1 - (Math.floor(si / SIGN_COLUMNS) + 1) / SIGN_ROWS;
    const padU = 2 / (SIGN_COLUMNS * 256),
      padV = 2 / (SIGN_ROWS * 64);
    face(chunk.signs, 0.2, W - 0.2, 3.3, 3.75, [
      [u + padU, v + padV],
      [u + 1 / SIGN_COLUMNS - padU, v + padV],
      [u + 1 / SIGN_COLUMNS - padU, v + 1 / SIGN_ROWS - padV],
      [u + padU, v + 1 / SIGN_ROWS - padV],
    ], undefined, 0.06);
    w.cityStats.infillSigns++;
  }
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
    side: THREE.DoubleSide,
  });
  // Windows, shutters, signs and trim sit 1–4 cm off the wall: beyond ~30 m
  // that is below depth precision and they flickered through the plaster
  // (z-fighting read as skewed, broken windows). A depth bias keeps every façade
  // layer in front of its wall at any distance.
  const decal = (m, k = 1) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1 * k, polygonOffsetUnits: -2 * k });
  const winMat = decal(w.mat({ map: t.window, roughness: 0.28, metalness: 0.25, side: THREE.DoubleSide }));
  const litMat = decal(new THREE.MeshBasicMaterial({ map: skyline, color: 0xa7b5ca, side: THREE.DoubleSide }));
  const shutterMat = decal(w.mat({ map: t.shutter, roughness: 0.65, side: THREE.DoubleSide }));
  const signMat = decal(w.mat({ map: t.sign, roughness: 0.7, side: THREE.DoubleSide }), 2);
  const metalMat = decal(w.mat({ color: 0x7f8584, metalness: 0.65, roughness: 0.5, side: THREE.DoubleSide }), 2);
  const awningMat = decal(w.mat({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 2);
  const tube = tubeHouseTextures();
  const tubeGroundMat = w.mat({ map: tube.ground, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const tubeUpperMat = w.mat({ map: tube.upper, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const tankMat = w.mat({ color: 0xc9ced0, metalness: 0.75, roughness: 0.32, side: THREE.DoubleSide });
  const palette = [0xc5bca5, 0xcbd4ce, 0xb7b7ae, 0xa6bac4, 0xc1a69e, 0xcec9b9];
  w.cityChunks = [];
  w.facadeDetailCounts = { decorated: 0, grilles: 0, roofUtilities: 0 };
  const hash = (s) => {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  const chunkAt = (cx, cz) => {
    const key = `${Math.floor(cx / 200)},${Math.floor(cz / 200)}`;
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
          shutters: new GeoBuilder(),
          signs: new GeoBuilder(),
          metal: new GeoBuilder(),
          awnings: new GeoBuilder(true),
          fineMetal: new GeoBuilder(),
          tubeGround: new GeoBuilder(true),
          tubeUpper: new GeoBuilder(true),
          tanks: new GeoBuilder(),
        }),
      );
    return chunk;
  };
  const interiors = interiorDoors(w.level);
  w.cityStats = { osm: 0, infill: 0, interiorDoors: 0, infillSigns: 0 };
  // Party walls: an edge two OSM outlines share is inside the block, and drawing
  // it twice in different colours flickered. Skip both copies.
  const edgeKey = (a, b) => {
    const ka = `${Math.round(a[0] * 10)},${Math.round(a[1] * 10)}`,
      kb = `${Math.round(b[0] * 10)},${Math.round(b[1] * 10)}`;
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  const edgeUse = new Map();
  for (const building of CITY.buildings) {
    if (building.infill) continue;
    const p = building.points.slice(0, -1);
    for (let i = 0; i < p.length; i++) {
      const k = edgeKey(p[i], p[(i + 1) % p.length]);
      edgeUse.set(k, (edgeUse.get(k) || 0) + 1);
    }
  }
  for (const building of CITY.buildings) {
    if ([APEC.id, ADMIN_CENTRE.podium, FLAG_TOWER.id, NOVOTEL.podium].includes(building.id)) continue;
    if (building.infill) {
      buildTubeHouse(w, building, chunkAt, interiors);
      continue;
    }
    w.cityStats.osm++;
    const p = building.points.slice(0, -1);
    if (p.length < 3) continue;
    const b = bounds(p),
      cx = (b.x0 + b.x1) / 2,
      cz = (b.z0 + b.z1) / 2,
      chunk = chunkAt(cx, cz);
    const frontage = FRONTAGES.get(building.id);
    const entry = interiors.get(building.id);
    if (entry && entry.edge === undefined && Number.isFinite(entry.x)) entry.edge = nearestEdge(p, entry);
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
      const opening = entry && i === (entry.edge ?? frontage.edge) && len >= 2.4 ? doorSpan(entry, a, b, len) : null;
      if (opening) {
        // Leave a real gap for B's enterable interiors: two jambs + lintel.
        w.cityStats.interiorDoors++;
        const wallPart = (u0, u1, y0, y1) =>
          chunk.walls.quad(
            [a[0] + dx * u0, y0, a[1] + dz * u0],
            [a[0] + dx * u1, y0, a[1] + dz * u1],
            [a[0] + dx * u1, y1, a[1] + dz * u1],
            [a[0] + dx * u0, y1, a[1] + dz * u0],
            n,
            [
              [u0 / 3, y0 / 3],
              [u1 / 3, y0 / 3],
              [u1 / 3, y1 / 3],
              [u0 / 3, y1 / 3],
            ],
            col,
          );
        if (opening[0] > 0.01) wallPart(0, opening[0], 0, h);
        if (opening[1] < len - 0.01) wallPart(opening[1], len, 0, h);
        wallPart(opening[0], opening[1], DOOR_HEIGHT, h);
      } else {
        // Street-level grime/contact shadow: the bottom 1.4 m darkens toward
        // the pavement, which grounds the boxes.
        const base = Math.min(1.4, h),
          foot = col.clone().multiplyScalar(0.5);
        chunk.walls.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], base, b[1]], [a[0], base, a[1]], n, [
          [0, 0],
          [len / 3, 0],
          [len / 3, base / 3],
          [0, base / 3],
        ], [foot, foot, col, col]);
        chunk.walls.quad([a[0], base, a[1]], [b[0], base, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], n, [
          [0, base / 3],
          [len / 3, base / 3],
          [len / 3, h / 3],
          [0, h / 3],
        ], col);
      }
      // Nearby low-rises: a concrete ledge at each floor line so façades read
      // with depth (not across a named shop's sign).
      if (near && h <= 45) {
        const ledge = col.clone().multiplyScalar(0.86),
          under = col.clone().multiplyScalar(0.55),
          o = 0.12,
          at = (u, yy, out) => [a[0] + dx * u + n[0] * out, yy, a[1] + dz * u + n[2] * out];
        for (let floor = 1; floor < floors; floor++) {
          if (floor === 1 && i === frontage.edge && frontage.name) continue;
          const y = floor * 3.3;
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
      if (h > 45 || !near) {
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
        if (i === frontage.edge && len >= 3 && !opening) {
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
    if (near && frontage.name && !(entry && (entry.edge ?? frontage.edge) === frontage.edge)) {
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
      const roof = chunk.walls,
        idx = roof.pos.length / 3;
      for (const i of tri) {
        roof.pos.push(p[i][0], h, p[i][1]);
        roof.nor.push(0, 1, 0);
        roof.uv.push(p[i][0] / 3, p[i][1] / 3);
        roof.col.push(ROOF.r, ROOF.g, ROOF.b);
      }
      roof.idx.push(idx, idx + 2, idx + 1);
    }
  }
  for (const c of chunks.values()) {
    const group = new THREE.Group(),
      detail = new THREE.Group(),
      fine = new THREE.Group();
    group.add(detail, fine);
    for (const [key, mat, isDetail] of [
      ['walls', wallMat, false],
      ['lit', litMat, false],
      ['windows', winMat, true],
      ['shutters', shutterMat, true],
      ['signs', signMat, true],
      ['metal', metalMat, true],
      ['awnings', awningMat, true],
      ['fineMetal', metalMat, true],
      ['tubeGround', tubeGroundMat, false],
      ['tubeUpper', tubeUpperMat, false],
      ['tanks', tankMat, true],
    ]) {
      if (c[key].empty) continue;
      (key === 'fineMetal' || key === 'tanks' ? fine : isDetail ? detail : group).add(new THREE.Mesh(c[key].build(), mat));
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
  w.add(new THREE.Mesh(rail.build(), w.mat({ color: 0xbfc7cb, metalness: 0.65, roughness: 0.4, side: THREE.DoubleSide })));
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
  w.add(new THREE.Mesh(white.build(), w.mat({ color: 0xc8c7b4, roughness: 0.9 })));
  w.add(new THREE.Mesh(poles.build(), w.mat({ color: 0x70787a, metalness: 0.55, roughness: 0.5 })));
  w.add(new THREE.Mesh(housings.build(), w.mat({ color: 0x11171b, roughness: 0.85 })));
  w.add(new THREE.Mesh(lenses.build(), new THREE.MeshBasicMaterial({ color: 0x856329, side: THREE.DoubleSide })));
  w.streetDetailCounts = { crossings, signals: w.level.props.filter((p) => p.type === 'signal').length };
}
