// OSM building outlines and road centrelines come from different mappers; with
// our estimated carriageway widths about one building in six in the playable
// area pokes into the road, some by 3 m (whole rows of tube houses standing on
// Nguyễn Bỉnh Khiêm). Walls then cut through the asphalt and the street
// collision narrows into snags. Before anything is built, every façade vertex
// inside a carriageway (plus a kerb lip) is moved back to the road edge.
// Pure and deterministic: every peer derives identical outlines.

const FOOT = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway']);
const LIP = 0.6; // kerb + a sliver of pavement in front of the façade
const STEP = 24; // spatial hash for road segments

function closest(x, z, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    d2 = dx * dx + dz * dz;
  const t = d2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / d2)) : 0;
  const px = a[0] + dx * t,
    pz = a[1] + dz * t;
  return { px, pz, d: Math.hypot(x - px, z - pz), dx, dz };
}

function area(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

function crosses(p) {
  const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const n = p.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = p[i],
        b = p[(i + 1) % n],
        c = p[j],
        d = p[(j + 1) % n];
      if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
    }
  return false;
}

export function fitBuildingsToRoads(data, skipIds = new Set()) {
  const segs = new Map();
  for (const r of data.roads) {
    if (r.bridge || FOOT.has(r.kind)) continue;
    const reach = r.width / 2 + LIP;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i];
      const x0 = Math.floor((Math.min(a[0], b[0]) - reach) / STEP),
        x1 = Math.floor((Math.max(a[0], b[0]) + reach) / STEP);
      const z0 = Math.floor((Math.min(a[1], b[1]) - reach) / STEP),
        z1 = Math.floor((Math.max(a[1], b[1]) + reach) / STEP);
      const seg = { a, b, reach };
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const k = `${x},${z}`;
          if (!segs.has(k)) segs.set(k, []);
          segs.get(k).push(seg);
        }
    }
  }
  const near = (x, z) => segs.get(`${Math.floor(x / STEP)},${Math.floor(z / STEP)}`) || [];
  let moved = 0,
    kept = 0;
  for (const building of data.buildings) {
    if (skipIds.has(building.id)) continue;
    const closed = building.points.length > 1 && building.points[0][0] === building.points.at(-1)[0] && building.points[0][1] === building.points.at(-1)[1];
    const p = (closed ? building.points.slice(0, -1) : building.points).map((q) => [q[0], q[1]]);
    if (p.length < 3) continue;
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length,
      cz = p.reduce((s, q) => s + q[1], 0) / p.length;
    // A building across a road (passage, arcade) is left exactly as mapped.
    if (near(cx, cz).some((s) => closest(cx, cz, s.a, s.b).d < s.reach)) continue;
    let changed = false;
    for (let pass = 0; pass < 2; pass++)
      for (const v of p)
        for (const s of near(v[0], v[1])) {
          const c = closest(v[0], v[1], s.a, s.b);
          if (c.d >= s.reach) continue;
          // Push away from the centreline, toward the side the building is on.
          const len = Math.hypot(c.dx, c.dz) || 1;
          let nx = -c.dz / len,
            nz = c.dx / len;
          if ((cx - c.px) * nx + (cz - c.pz) * nz < 0) {
            nx = -nx;
            nz = -nz;
          }
          const along = (v[0] - c.px) * nx + (v[1] - c.pz) * nz;
          const shift = s.reach - along;
          if (shift <= 0) continue;
          v[0] += nx * shift;
          v[1] += nz * shift;
          changed = true;
        }
    if (!changed) continue;
    const before = closed ? building.points.slice(0, -1) : building.points;
    if (crosses(p) || area(p) < area(before) * 0.45) {
      kept++;
      continue;
    }
    building.points = closed ? [...p, [p[0][0], p[0][1]]] : p;
    moved++;
  }
  return { moved, kept };
}
