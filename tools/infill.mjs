// Procedural tube-house infill for street frontage that OSM leaves unmapped.
// This is invented scenery, not survey data: it never moves or replaces an OSM
// feature. Lots only occupy land outside every road corridor, water, park,
// pier, open compound and existing footprint, inside the downloaded bbox.

// Same widths the game uses: carriageway plus a 3 m sidewalk each side.
const SIDEWALK = 3;
const FRONT_GAP = 0.25;
// Frontage classes, in claim order: main streets take the corners first.
const CLASS = {
  trunk: { order: 0, depth: 20, floors: [3, 7], tall: 0.12 },
  primary: { order: 0, depth: 20, floors: [3, 7], tall: 0.12 },
  secondary: { order: 1, depth: 18, floors: [3, 6], tall: 0.06 },
  tertiary: { order: 1, depth: 18, floors: [2, 5], tall: 0.04 },
  unclassified: { order: 2, depth: 16, floors: [2, 4], tall: 0 },
  residential: { order: 2, depth: 16, floors: [2, 4], tall: 0.02 },
  living_street: { order: 3, depth: 12, floors: [1, 4], tall: 0 },
  service: { order: 3, depth: 12, floors: [1, 3], tall: 0 },
};
const LOT_WIDTHS = [4, 4.5, 5, 5, 4, 5.5, 4.5, 6, 5, 4];
const SKIP_SERVICE = new Set(['parking_aisle', 'driveway', 'drive-through', 'emergency_access']);
// Open compounds and grounds that are not rows of houses in the real city.
const OPEN = {
  amenity: new Set(['parking', 'school', 'kindergarten', 'college', 'university', 'hospital', 'clinic', 'place_of_worship', 'marketplace', 'townhall', 'police', 'fire_station', 'bus_station', 'fuel', 'grave_yard', 'monastery', 'prison', 'courthouse']),
  leisure: new Set(['park', 'pitch', 'playground', 'stadium', 'sports_centre', 'garden', 'swimming_pool', 'track', 'marina', 'golf_course', 'common', 'nature_reserve']),
  landuse: new Set(['grass', 'construction', 'brownfield', 'greenfield', 'cemetery', 'religious', 'military', 'railway', 'recreation_ground', 'village_green', 'meadow', 'farmland', 'forest', 'flowerbed', 'basin', 'reservoir', 'education']),
  natural: new Set(['water', 'wood', 'scrub', 'grassland', 'sand', 'beach', 'wetland', 'heath', 'bare_rock']),
  tourism: new Set(['attraction', 'museum', 'zoo', 'theme_park']),
  man_made: new Set(['pier', 'bridge', 'breakwater', 'works', 'wastewater_plant']),
  place: new Set(['square']),
  historic: new Set(['memorial', 'monument', 'archaeological_site', 'building']),
};
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

class Grid {
  constructor(x0, z0, x1, z1) {
    Object.assign(this, { x0, z0, W: Math.ceil(x1 - x0), H: Math.ceil(z1 - z0) });
    this.cells = new Uint8Array(this.W * this.H);
  }
  index(x, z) {
    const ix = Math.floor(x - this.x0),
      iz = Math.floor(z - this.z0);
    return ix < 0 || iz < 0 || ix >= this.W || iz >= this.H ? -1 : iz * this.W + ix;
  }
  get(x, z) {
    const i = this.index(x, z);
    return i < 0 ? 1 : this.cells[i];
  }
  set(x, z, v = 1) {
    const i = this.index(x, z);
    if (i >= 0) this.cells[i] = Math.max(this.cells[i], v);
  }
  // Even-odd scanline fill at cell centres; dilate marks the outline band too.
  polygon(points, v = 1, dilate = 0) {
    let z0 = Infinity,
      z1 = -Infinity;
    for (const p of points) (z0 = Math.min(z0, p[1])), (z1 = Math.max(z1, p[1]));
    for (let z = Math.floor(z0) + 0.5; z <= z1; z++) {
      const xs = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i],
          b = points[j];
        if (a[1] > z !== b[1] > z) xs.push(((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]);
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.floor(xs[k]) + 0.5; x <= xs[k + 1]; x++) this.set(x, z, v);
    }
    if (dilate) for (let i = 1; i < points.length; i++) this.corridor(points[i - 1], points[i], dilate, v);
  }
  corridor(a, b, r, v = 1) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz) || 1e-6,
      ux = dx / len,
      uz = dz / len;
    for (let s = -r; s <= len + r; s += 0.5)
      for (let d = -r; d <= r; d += 0.5) {
        // Rounded caps keep junction corners clear without blocking whole blocks.
        const over = s < 0 ? -s : s > len ? s - len : 0;
        if (over * over + d * d > r * r) continue;
        this.set(a[0] + ux * s - uz * d, a[1] + uz * s + ux * d, v);
      }
  }
}

export function buildInfill({ elements, project, ring, polygons, roads, buildings, waters, parks, piers, bboxLatLon, keepOut = [] }) {
  const [lat0, lon0, lat1, lon1] = bboxLatLon;
  const [bx0, bz1] = project({ lat: lat0, lon: lon0 }),
    [bx1, bz0] = project({ lat: lat1, lon: lon1 });
  // 20 m inside the downloaded bbox: outside it, OSM buildings are simply absent.
  const lim = { x0: bx0 + 20, z0: bz0 + 20, x1: bx1 - 20, z1: bz1 - 20 };
  const grid = new Grid(bx0 - 50, bz0 - 50, bx1 + 50, bz1 + 50);
  // Cell values: 1 blocked feature, 3 road corridor, 4 water (max wins).
  for (const w of waters) {
    grid.polygon(w.points, 4);
    // Islands are land again; clear them before anything else claims cells.
    for (const h of w.holes || []) {
      const g = new Grid(grid.x0, grid.z0, grid.x0 + grid.W, grid.z0 + grid.H);
      g.polygon(h, 1);
      for (let i = 0; i < g.cells.length; i++) if (g.cells[i]) grid.cells[i] = 0;
    }
  }
  for (const p of [...parks, ...piers]) grid.polygon(p.points, 1, 0.5);
  for (const b of buildings) grid.polygon(b.points, 1, 0.8);
  let open = 0;
  for (const e of elements) {
    const t = e.tags || {};
    if (t.building || t['building:part'] || t.highway && t.area !== 'yes') continue;
    const area = t['area:highway'] || (t.highway && t.area === 'yes');
    if (!area && !Object.entries(OPEN).some(([k, set]) => set.has(t[k]))) continue;
    for (const points of polygons(e)) {
      grid.polygon(points, 1, 0.5);
      open++;
    }
  }
  for (const k of keepOut) grid.corridor([k.x, k.z], [k.x, k.z], k.r);
  // Every highway corridor, including footways and bridges, stays clear. The
  // raster (value 3) feeds the riverside rule; lots are tested exactly below.
  const segments = new Map();
  for (const r of roads) {
    const reach = r.bridge ? r.width / 2 + (/Rồng/.test(r.name) ? 22 : 7) : r.width / 2 + SIDEWALK;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i];
      grid.corridor(a, b, reach, 3);
      const item = { a, b, reach };
      for (let x = Math.floor((Math.min(a[0], b[0]) - reach) / 32); x <= Math.floor((Math.max(a[0], b[0]) + reach) / 32); x++)
        for (let z = Math.floor((Math.min(a[1], b[1]) - reach) / 32); z <= Math.floor((Math.max(a[1], b[1]) + reach) / 32); z++) {
          const key = `${x},${z}`;
          if (!segments.has(key)) segments.set(key, []);
          segments.get(key).push(item);
        }
    }
  }
  const pointSeg = (p, a, b) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l2 = dx * dx + dz * dz,
      t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0;
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
  };
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const segSeg = (a, b, c, d) =>
    cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
      ? 0
      : Math.min(pointSeg(a, c, d), pointSeg(b, c, d), pointSeg(c, a, b), pointSeg(d, a, b));
  const inQuad = (p, q) => {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const c = cross(q[i], q[(i + 1) % 4], p);
      if (c && sign && Math.sign(c) !== sign) return false;
      sign ||= Math.sign(c);
    }
    return true;
  };
  // Exact clearance from every street corridor (sidewalk included).
  const clearOfRoads = (q) => {
    const seen = new Set(),
      xs = q.map((c) => c[0]),
      zs = q.map((c) => c[1]);
    for (let x = Math.floor(Math.min(...xs) / 32); x <= Math.floor(Math.max(...xs) / 32); x++)
      for (let z = Math.floor(Math.min(...zs) / 32); z <= Math.floor(Math.max(...zs) / 32); z++)
      for (const sgm of segments.get(`${x},${z}`) || []) {
        if (seen.has(sgm)) continue;
        seen.add(sgm);
        if (inQuad(sgm.a, q)) return false;
        // 10 cm margin absorbs the 0.1 m / 0.001 rounding of stored rows.
        for (let i = 0; i < 4; i++) if (segSeg(q[i], q[(i + 1) % 4], sgm.a, sgm.b) < sgm.reach + 0.1) return false;
      }
    return true;
  };
  // Exact test against OSM outlines (the raster only gives ~1 m accuracy).
  const outlines = new Map();
  for (const b of buildings) {
    const xs = b.points.map((p) => p[0]),
      zs = b.points.map((p) => p[1]);
    const item = { points: b.points, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
    for (let x = Math.floor(item.box[0] / 32); x <= Math.floor(item.box[2] / 32); x++)
      for (let z = Math.floor(item.box[1] / 32); z <= Math.floor(item.box[3] / 32); z++) {
        const key = `${x},${z}`;
        if (!outlines.has(key)) outlines.set(key, []);
        outlines.get(key).push(item);
      }
  }
  const pointIn = (x, z, pts) => {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
      if (pts[i][1] > z !== pts[j][1] > z && x < ((pts[j][0] - pts[i][0]) * (z - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) hit = !hit;
    return hit;
  };
  const clearOfBuildings = (q) => {
    const xs = q.map((c) => c[0]),
      zs = q.map((c) => c[1]),
      seen = new Set();
    for (let x = Math.floor(Math.min(...xs) / 32); x <= Math.floor(Math.max(...xs) / 32); x++)
      for (let z = Math.floor(Math.min(...zs) / 32); z <= Math.floor(Math.max(...zs) / 32); z++)
        for (const b of outlines.get(`${x},${z}`) || []) {
          if (seen.has(b)) continue;
          seen.add(b);
          if (b.box[0] > Math.max(...xs) + 0.3 || b.box[2] < Math.min(...xs) - 0.3 || b.box[1] > Math.max(...zs) + 0.3 || b.box[3] < Math.min(...zs) - 0.3) continue;
          if (q.some(([px, pz]) => pointIn(px, pz, b.points)) || b.points.some((p) => inQuad(p, q))) return false;
          for (let i = 0; i < 4; i++)
            for (let j = 1; j < b.points.length; j++) if (segSeg(q[i], q[(i + 1) % 4], b.points[j - 1], b.points[j]) < 0.3) return false;
        }
    return true;
  };
  const tags = new Map(elements.filter((e) => e.type === 'way' && e.tags?.highway).map((e) => [`way/${e.id}`, e.tags]));
  const fronts = roads
    .filter((r) => !r.bridge && CLASS[r.kind] && !SKIP_SERVICE.has(tags.get(r.id)?.service) && tags.get(r.id)?.tunnel !== 'yes')
    .sort((a, b) => CLASS[a.kind].order - CLASS[b.kind].order || (a.id < b.id ? -1 : 1));
  const rows = [];
  let lots = 0;
  const free = (corners) => {
    // 0.5 m interior samples of the oriented lot quad.
    const [a, b, , d] = corners;
    const ux = b[0] - a[0],
      uz = b[1] - a[1],
      vx = d[0] - a[0],
      vz = d[1] - a[1];
    const lu = Math.hypot(ux, uz),
      lv = Math.hypot(vx, vz);
    // Static features get a 1 m rim because the 1 m raster rounds their
    // corridors outward. Lots are compared exactly with each other below.
    for (let s = 0.25; s < lu; s += 0.5)
      for (let t = 0.25; t < lv; t += 0.5) {
        const x = a[0] + (ux * s) / lu + (vx * t) / lv,
          z = a[1] + (uz * s) / lu + (vz * t) / lv;
        if (x < lim.x0 || x > lim.x1 || z < lim.z0 || z > lim.z1) return false;
        // Road corridors (3) are checked exactly by clearOfRoads.
        const v = grid.get(x, z);
        if (v && v !== 3 && s > 0.9 && s < lu - 0.8 && t > 1 && t < lv - 0.5) return false;
      }
    return true;
  };
  const placed = new Map();
  const key = (x, z) => `${Math.floor(x / 32)},${Math.floor(z / 32)}`;
  // Separating-axis test on two convex quads, shrunk 5 cm so neighbours may touch.
  const overlaps = (p, q) => {
    for (const poly of [p, q])
      for (let i = 0; i < 4; i++) {
        const a = poly[i],
          b = poly[(i + 1) % 4],
          ax = -(b[1] - a[1]),
          az = b[0] - a[0],
          l = Math.hypot(ax, az);
        const proj = (r) => r.map((c) => (c[0] * ax + c[1] * az) / l);
        const pp = proj(p),
          qq = proj(q);
        if (Math.max(...pp) - 0.05 <= Math.min(...qq) || Math.max(...qq) - 0.05 <= Math.min(...pp)) return false;
      }
    return true;
  };
  // Every bucket the candidate's bounds touch (corners alone can miss an overlap).
  const near = (corners) => {
    const out = new Set(),
      xs = corners.map((c) => c[0]),
      zs = corners.map((c) => c[1]);
    for (let x = Math.floor(Math.min(...xs) / 32); x <= Math.floor(Math.max(...xs) / 32); x++)
      for (let z = Math.floor(Math.min(...zs) / 32); z <= Math.floor(Math.max(...zs) / 32); z++)
        for (const item of placed.get(`${x},${z}`) || []) out.add(item);
    return out;
  };
  // Register the lot in every bucket its bounds touch, so queries by corner find it.
  const claim = (corners) => {
    const xs = corners.map((c) => c[0]),
      zs = corners.map((c) => c[1]);
    for (let x = Math.floor(Math.min(...xs) / 32); x <= Math.floor(Math.max(...xs) / 32); x++)
      for (let z = Math.floor(Math.min(...zs) / 32); z <= Math.floor(Math.max(...zs) / 32); z++) {
        const k = `${x},${z}`;
        if (!placed.has(k)) placed.set(k, []);
        placed.get(k).push(corners);
      }
  };

  // Riverside rule: a lot whose back faces the river with no street between
  // would sit on the quay promenade (e.g. Trần Hưng Đạo, Bạch Đằng), so skip it.
  const riverward = (corners, depth) => {
    const [f0, f1, b1, b0] = corners,
      bx = (b0[0] + b1[0]) / 2,
      bz = (b0[1] + b1[1]) / 2,
      dx = (b0[0] - f0[0]) / depth,
      dz = (b0[1] - f0[1]) / depth;
    for (let t = 1; t <= 60; t += 1) {
      const v = grid.get(bx + dx * t, bz + dz * t);
      if (v === 4) return true;
      if (v === 3) return false;
    }
    return false;
  };
  let riverside = 0;
  for (const road of fronts) {
    const cls = CLASS[road.kind],
      d0 = road.width / 2 + SIDEWALK + FRONT_GAP;
    for (let i = 1; i < road.points.length; i++) {
      const p = road.points[i - 1],
        q = road.points[i],
        len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 6) continue;
      const ux = (q[0] - p[0]) / len,
        uz = (q[1] - p[1]) / len;
      for (const side of [1, -1]) {
        // Facade normal points from the house to the street. Lots are tested in
        // the same rounded frame that is stored, so the data reproduces exactly.
        const U = [r3(ux), r3(uz)],
          N = [r3(side * -uz), r3(side * ux)],
          A = [r1(p[0] - side * -uz * d0), r1(p[1] - side * ux * d0)];
        const nx = N[0],
          nz = N[1];
        const seed = hash(`${road.id}:${i}:${side}`);
        let u = 0.5,
          k = 0,
          run = 0,
          runLimit = 8 + (seed % 9),
          row = null;
        while (u < len - 3.5) {
          const h = hash(`${seed}:${k++}`);
          const width = LOT_WIDTHS[h % LOT_WIDTHS.length] + (cls.tall && (h >>> 8) % 100 < cls.tall * 100 ? 2.5 : 0);
          if (u + width > len - 0.5) break;
          if (run >= runLimit) {
            // A kiệt (narrow alley) between runs of houses.
            u += 2.5 + ((h >>> 4) % 3) * 0.5;
            run = 0;
            runLimit = 8 + ((h >>> 12) % 9);
            row = null;
            continue;
          }
          let placed = null;
          for (let depth = cls.depth - ((h >>> 16) % 3) * 2; depth >= 8; depth -= 2) {
            const f0 = [A[0] + U[0] * u, A[1] + U[1] * u],
              f1 = [f0[0] + U[0] * width, f0[1] + U[1] * width];
            const corners = [f0, f1, [f1[0] - nx * depth, f1[1] - nz * depth], [f0[0] - nx * depth, f0[1] - nz * depth]];
            if (free(corners) && clearOfRoads(corners) && clearOfBuildings(corners) && ![...near(corners)].some((q) => overlaps(corners, q))) {
              if (riverward(corners, depth)) {
                riverside++;
                break;
              }
              placed = { corners, depth };
              break;
            }
          }
          if (!placed) {
            u += 1;
            row = null;
            continue;
          }
          claim(placed.corners);
          const tall = cls.tall && (h >>> 8) % 100 < cls.tall * 100;
          const [f0, f1] = cls.floors;
          const floors = tall ? 7 + ((h >>> 20) % 5) : f0 + ((h >>> 20) % (f1 - f0 + 1));
          if (!row) {
            row = { road: road.id, a: A, u: U, n: N, lots: [] };
            rows.push(row);
          }
          row.lots.push([r1(u), r1(width), placed.depth, floors, (h >>> 24) % 8]);
          lots++;
          run++;
          u += width;
        }
      }
    }
  }
  return { rows, stats: { rows: rows.length, lots, openAreas: open, riversideRejected: riverside } };
}
